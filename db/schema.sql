-- ============================================================================
-- ESQUEMA — Escuela de acrobacia en telas
-- Inscripciones anuales, grupos con cupo, cuotas mensuales y bajas.
--
-- Postgres 14+ (probado en 16). Idempotente: se puede correr más de una vez
-- (`npm run db:schema`). Convención de días: 0=domingo … 6=sábado.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Configuración de la escuela (una sola fila, id = 1)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
  id                         INTEGER      PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name              VARCHAR(150) NOT NULL DEFAULT 'IFA Acrobacias',
  business_subtitle          VARCHAR(150),
  phone                      VARCHAR(50),
  address                    VARCHAR(255),
  timezone                   VARCHAR(50)  NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  notify_owner_email         VARCHAR(150),
  notify_owner_email_enabled BOOLEAN      NOT NULL DEFAULT true,

  -- Inscripciones: se hacen una sola vez por año.
  enrollment_year            INTEGER      NOT NULL DEFAULT EXTRACT(YEAR FROM now())::int,
  enrollment_open            BOOLEAN      NOT NULL DEFAULT true,

  -- Cuotas: se abonan del día 1 al `fee_due_day` de cada mes.
  fee_due_day                INTEGER      NOT NULL DEFAULT 10 CHECK (fee_due_day BETWEEN 1 AND 28),
  surcharge_type             VARCHAR(10)  NOT NULL DEFAULT 'percent' CHECK (surcharge_type IN ('percent', 'fixed')),
  surcharge_value            NUMERIC(10,2) NOT NULL DEFAULT 10 CHECK (surcharge_value >= 0),
  -- Cuota del mes en que se inscribe alguien después del vencimiento:
  -- vence a los N días de la inscripción (sin recargo hasta entonces).
  new_enrollment_grace_days  INTEGER      NOT NULL DEFAULT 3 CHECK (new_enrollment_grace_days >= 0),
  notify_fee_open            BOOLEAN      NOT NULL DEFAULT true,   -- aviso el día 1
  require_docs               BOOLEAN      NOT NULL DEFAULT false,  -- exigir DNI y certificado para inscribirse
  last_overdue_digest        CHAR(7),                              -- período del último resumen de morosas al dueño
  -- Meses del año en que se generan cuotas (1–12). Por defecto todos; si la
  -- escuela cierra en verano, se destildan enero y febrero desde Configuración.
  billing_months             INTEGER[]    NOT NULL DEFAULT '{1,2,3,4,5,6,7,8,9,10,11,12}',

  -- Cómo se paga
  payment_instructions       TEXT,        -- alias / CBU / titular, se muestra en "Mis cuotas"
  mp_enabled                 BOOLEAN      NOT NULL DEFAULT true,   -- sólo funciona si hay MERCADOPAGO_ACCESS_TOKEN

  -- Acceso del panel (un solo dueño)
  admin_password_hash        TEXT,
  password_reset_token       TEXT,
  password_reset_expires     TIMESTAMPTZ,
  updated_at                 TIMESTAMPTZ  NOT NULL DEFAULT now()
);

INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Profesoras
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS teachers (
  id         SERIAL       PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  email      VARCHAR(150),
  active     BOOLEAN      NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Clases (programas) y sus grupos
--   programs → "Clase de Tela Infantil · Multinivel · Prof. Tati Argüello"
--   groups   → "Grupo 2 · lunes y miércoles 19:30–21:00 · cupo 16 · $X"
--
-- kind = 'regular'     → la alumna elige un grupo y paga la cuota del grupo.
-- kind = 'competencia' → se contrata un PLAN (competition_plans); los grupos
--                        son los horarios de cada componente del plan.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS programs (
  id          SERIAL       PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,                 -- "Tela infantil"
  level_label VARCHAR(120),                          -- "Multinivel", "Nivel intermedio y avanzado"
  teacher_id  INTEGER      REFERENCES teachers(id) ON DELETE SET NULL,
  kind        VARCHAR(12)  NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular', 'competencia')),
  description TEXT,
  min_age     INTEGER,                               -- informativo (ej. infantil)
  max_age     INTEGER,
  active      BOOLEAN      NOT NULL DEFAULT true,
  sort_order  INTEGER      NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS class_groups (
  id          SERIAL        PRIMARY KEY,
  program_id  INTEGER       NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  label       VARCHAR(80),                           -- "Grupo 1" (vacío si hay uno solo)
  days        INTEGER[]     NOT NULL,                -- {1,3} = lunes y miércoles
  start_time  TIME          NOT NULL,
  end_time    TIME          NOT NULL,
  capacity    INTEGER       NOT NULL CHECK (capacity >= 1),
  monthly_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (monthly_fee >= 0), -- ignorado en competencia (cobra el plan)
  component   VARCHAR(30),                           -- sólo competencia: entrenamiento | preparacion_fisica | tecnica | practica_libre
  active      BOOLEAN       NOT NULL DEFAULT true,
  sort_order  INTEGER       NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  CHECK (cardinality(days) >= 1)
);

CREATE INDEX IF NOT EXISTS idx_class_groups_program ON class_groups(program_id);

-- Planes de la cuota de competencia. `items` dice cuántos grupos de cada
-- componente incluye: [{"component":"entrenamiento","count":2}, …]
CREATE TABLE IF NOT EXISTS competition_plans (
  id          SERIAL        PRIMARY KEY,
  program_id  INTEGER       NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  name        VARCHAR(80)   NOT NULL,                -- "Plan 3"
  description TEXT,
  monthly_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (monthly_fee >= 0),
  items       JSONB         NOT NULL DEFAULT '[]'::jsonb,
  active      BOOLEAN       NOT NULL DEFAULT true,
  sort_order  INTEGER       NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Responsables con cuenta (ver también clientAuth.js).
-- Una cuenta puede inscribir a varias alumnas (hijas, hermanas…).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS clients (
  id                   SERIAL       PRIMARY KEY,
  name                 VARCHAR(150) NOT NULL,
  email                VARCHAR(150),
  phone                VARCHAR(50),
  notes                TEXT,
  password_hash        TEXT,
  email_verified       BOOLEAN      NOT NULL DEFAULT false,
  verify_token         TEXT,
  verify_expires       TIMESTAMPTZ,
  reset_token          TEXT,
  reset_expires        TIMESTAMPTZ,
  active               BOOLEAN      NOT NULL DEFAULT true,
  last_login_at        TIMESTAMPTZ,
  notify_push_enabled  BOOLEAN      NOT NULL DEFAULT true,
  notify_email_enabled BOOLEAN      NOT NULL DEFAULT true,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_clients_email ON clients (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS client_sessions (
  id         SERIAL      PRIMARY KEY,
  client_id  INTEGER     NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  token_hash TEXT        NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_sessions_client ON client_sessions(client_id);

-- ---------------------------------------------------------------------------
-- Archivos (DNI, certificado médico, comprobantes de transferencia).
-- Se guardan en la base —no en un bucket público— porque son datos sensibles
-- (a menudo de menores). Sólo se sirven por rutas con sesión: la dueña del
-- archivo (responsable) o el panel admin. Tope de 3 MB por archivo.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS files (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  filename   VARCHAR(200) NOT NULL,
  mime       VARCHAR(100) NOT NULL,
  size       INTEGER      NOT NULL,
  data       BYTEA        NOT NULL,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Alumnas. `client_id` = la cuenta responsable (madre/padre/tutor o la
-- propia alumna si es adulta).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS students (
  id                      SERIAL       PRIMARY KEY,
  client_id               INTEGER      NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  first_name              VARCHAR(100) NOT NULL,
  last_name               VARCHAR(100) NOT NULL,
  dni                     VARCHAR(20)  NOT NULL,
  birth_date              DATE         NOT NULL,
  phone                   VARCHAR(50),
  email                   VARCHAR(150),
  address                 VARCHAR(255),
  health_insurance        VARCHAR(150),            -- obra social / prepaga
  emergency_name          VARCHAR(150) NOT NULL,
  emergency_phone         VARCHAR(50)  NOT NULL,
  medical_notes           TEXT,                    -- alergias, lesiones, medicación
  -- Sólo si es menor de edad
  guardian_name           VARCHAR(150),
  guardian_dni            VARCHAR(20),
  guardian_phone          VARCHAR(50),
  image_consent           BOOLEAN      NOT NULL DEFAULT false,  -- uso de fotos/videos
  terms_accepted_at       TIMESTAMPTZ,
  dni_file_id             UUID         REFERENCES files(id) ON DELETE SET NULL,
  medical_file_id         UUID         REFERENCES files(id) ON DELETE SET NULL,
  docs_status             VARCHAR(12)  NOT NULL DEFAULT 'pendiente' CHECK (docs_status IN ('pendiente', 'aprobado', 'observado')),
  docs_note               TEXT,                    -- motivo si queda "observado"
  admin_notes             TEXT,
  created_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_students_client ON students(client_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_students_dni ON students(regexp_replace(dni, '\D', '', 'g'));

-- ---------------------------------------------------------------------------
-- Inscripciones (una alumna puede tener varias: por ejemplo Tela juvenil +
-- Flexibilidad). El grupo queda fijo para todo el año.
--
--   kind = 'group' → program_id + un grupo en enrollment_groups
--   kind = 'plan'  → competencia: plan_id + un grupo por cada ítem del plan
--
-- `teacher_id`, `label` y `monthly_fee` son SNAPSHOTS: si después cambia el
-- precio o la profe, las cuotas ya generadas y el historial no se alteran.
-- status: pending (esperando aprobación de la escuela — competencia)
--         active · baja · rejected
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS enrollments (
  id          SERIAL        PRIMARY KEY,
  student_id  INTEGER       NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year        INTEGER       NOT NULL,
  kind        VARCHAR(8)    NOT NULL CHECK (kind IN ('group', 'plan')),
  program_id  INTEGER       NOT NULL REFERENCES programs(id),
  plan_id     INTEGER       REFERENCES competition_plans(id),
  teacher_id  INTEGER       REFERENCES teachers(id) ON DELETE SET NULL,
  label       VARCHAR(255)  NOT NULL,
  monthly_fee NUMERIC(10,2) NOT NULL,
  status      VARCHAR(10)   NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'baja', 'rejected')),
  enrolled_at TIMESTAMPTZ   NOT NULL DEFAULT now(),
  approved_at TIMESTAMPTZ,
  baja_at     TIMESTAMPTZ,
  baja_reason TEXT,
  baja_by     VARCHAR(10),                       -- 'client' | 'admin'
  CHECK ((kind = 'plan') = (plan_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_status ON enrollments(status);
-- Una alumna no puede estar dos veces en la misma clase el mismo año.
CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollment_program
  ON enrollments(student_id, program_id, year) WHERE status IN ('pending', 'active');

CREATE TABLE IF NOT EXISTS enrollment_groups (
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  group_id      INTEGER NOT NULL REFERENCES class_groups(id),
  PRIMARY KEY (enrollment_id, group_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollment_groups_group ON enrollment_groups(group_id);

-- ---------------------------------------------------------------------------
-- Cuotas mensuales — una por inscripción y mes.
--
-- status: pending → (la alumna avisa su transferencia) review → paid
--         waived (sin cargo) · cancelled (baja antes del mes)
--
-- `surcharge` se fija en el momento en que se paga o se informa el pago
-- (nunca se recalcula después), por eso la fecha que cuenta es
-- `submitted_at` y no cuándo la escuela lo aprueba.
-- teacher_id se copia de la inscripción: es lo que permite que cada profe
-- controle las cuotas de sus grupos.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fees (
  id               SERIAL        PRIMARY KEY,
  enrollment_id    INTEGER       NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  student_id       INTEGER       NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id       INTEGER       REFERENCES teachers(id) ON DELETE SET NULL,
  period           CHAR(7)       NOT NULL,                   -- 'YYYY-MM'
  description      VARCHAR(255)  NOT NULL,
  amount           NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  due_date         DATE          NOT NULL,
  status           VARCHAR(10)   NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'review', 'paid', 'waived', 'cancelled')),
  surcharge        NUMERIC(10,2) NOT NULL DEFAULT 0,
  paid_amount      NUMERIC(10,2),
  paid_at          TIMESTAMPTZ,
  paid_method      VARCHAR(20),                              -- mercadopago | transferencia | efectivo | otro
  submitted_at     TIMESTAMPTZ,                              -- cuando la alumna informó el pago
  proof_file_id    UUID          REFERENCES files(id) ON DELETE SET NULL,
  mp_payment_id    VARCHAR(40),
  note             TEXT,
  reminder_open_at    TIMESTAMPTZ,
  reminder_last_at    TIMESTAMPTZ,
  reminder_overdue_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id, period)
);

CREATE INDEX IF NOT EXISTS idx_fees_period ON fees(period);
CREATE INDEX IF NOT EXISTS idx_fees_status ON fees(status);
CREATE INDEX IF NOT EXISTS idx_fees_teacher ON fees(teacher_id, period);
CREATE INDEX IF NOT EXISTS idx_fees_student ON fees(student_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fees_mp_payment ON fees(mp_payment_id) WHERE mp_payment_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Notificaciones push (ver lib/push.js y lib/clientPush.js)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_push_subscriptions (
  id           SERIAL      PRIMARY KEY,
  endpoint     TEXT        NOT NULL UNIQUE,
  p256dh       TEXT        NOT NULL,
  auth         TEXT        NOT NULL,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_push_subscriptions (
  id           SERIAL      PRIMARY KEY,
  client_id    INTEGER     NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  endpoint     TEXT        NOT NULL UNIQUE,
  p256dh       TEXT        NOT NULL,
  auth         TEXT        NOT NULL,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_push_client ON client_push_subscriptions(client_id);

-- ============================================================================
-- v2 — lista de espera, renovación anual y acceso de profes
-- ============================================================================

-- Configuración nueva
ALTER TABLE settings ADD COLUMN IF NOT EXISTS waitlist_enabled    BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS waitlist_hold_hours INTEGER NOT NULL DEFAULT 48 CHECK (waitlist_hold_hours BETWEEN 1 AND 720);
-- Renovación: mientras está abierta, las alumnas actuales pueden asegurar su
-- lugar del año siguiente (renewal_year) antes de que se abra la inscripción general.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS renewal_open BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS renewal_year INTEGER;

-- Acceso de las profes (sólo lectura de sus grupos y cuotas)
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_token   TEXT;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_expires TIMESTAMPTZ;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS uq_teachers_email ON teachers (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS teacher_sessions (
  id         SERIAL      PRIMARY KEY,
  teacher_id INTEGER     NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  token_hash TEXT        NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_teacher_sessions_teacher ON teacher_sessions(teacher_id);

-- ---------------------------------------------------------------------------
-- Lista de espera por grupo (sólo clases regulares).
--   waiting   → en la fila, por orden de llegada
--   offered   → se liberó un lugar: queda RESERVADO hasta offer_expires_at
--   enrolled  → se inscribió
--   expired   → no aprovechó la oferta a tiempo
--   cancelled → salió de la lista (ella o la escuela)
-- Mientras una oferta está vigente cuenta como lugar ocupado para el resto.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS waitlist (
  id               SERIAL      PRIMARY KEY,
  group_id         INTEGER     NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  student_id       INTEGER     NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year             INTEGER     NOT NULL,
  status           VARCHAR(10) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'offered', 'enrolled', 'expired', 'cancelled')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  offered_at       TIMESTAMPTZ,
  offer_expires_at TIMESTAMPTZ,
  notified_at      TIMESTAMPTZ,
  closed_at        TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_waitlist_open ON waitlist(group_id, student_id) WHERE status IN ('waiting', 'offered');
CREATE INDEX IF NOT EXISTS idx_waitlist_group ON waitlist(group_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_waitlist_student ON waitlist(student_id);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS instagram VARCHAR(100);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS tiktok VARCHAR(100);
-- Porcentaje de las cuotas cobradas que le corresponde a cada profe (liquidación mensual)
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS commission_percent NUMERIC(5,2) CHECK (commission_percent BETWEEN 0 AND 100);

-- Cursos de temporada (ej. verano): fechas y pago único de inscripción
ALTER TABLE programs    ADD COLUMN IF NOT EXISTS starts_on DATE;
ALTER TABLE programs    ADD COLUMN IF NOT EXISTS ends_on   DATE;
ALTER TABLE programs    ADD COLUMN IF NOT EXISTS enrollment_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (enrollment_fee >= 0);
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS enrollment_fee NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE fees        ADD COLUMN IF NOT EXISTS inscription_amount NUMERIC(10,2) NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- v3 — condiciones de pago escalonadas e historia de la escuela
--   · Del día 1 al `fee_due_day` (10): sin recargo.
--   · Del 11 al `surcharge_tier1_until_day` (20): recargo `surcharge_value` (10 %).
--   · Del 21 al `block_after_day` (30): recargo `surcharge2_value` (20 %).
--   · Pasado `block_after_day`: la alumna no puede ingresar hasta regularizar.
-- `surcharge_type` (porcentaje o monto fijo) vale para los dos escalones.
-- ---------------------------------------------------------------------------
ALTER TABLE settings ADD COLUMN IF NOT EXISTS surcharge2_value            NUMERIC(10,2) NOT NULL DEFAULT 20 CHECK (surcharge2_value >= 0);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS surcharge_tier1_until_day   INTEGER       NOT NULL DEFAULT 20 CHECK (surcharge_tier1_until_day BETWEEN 1 AND 31);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS block_after_day             INTEGER       NOT NULL DEFAULT 30 CHECK (block_after_day BETWEEN 1 AND 31);
-- Texto de "Nuestra historia" de la web pública (párrafos separados por una línea en blanco)
ALTER TABLE settings ADD COLUMN IF NOT EXISTS about_text TEXT;

-- ---------------------------------------------------------------------------
-- v3 — condiciones de pago a profes
--   commission_percent  → % de la CUOTA que cobra la profe (ya existía)
--   inscription_percent → % de la INSCRIPCIÓN que cobra la profe (null = 0)
--   commission_tiers    → opcional: el % de la cuota sube según la cantidad de
--     alumnas con cuota paga en el mes. [{"min":16,"percent":60}] = desde 16
--     alumnas cobra 60 % de la cuota. Sin tramos, vale el porcentaje fijo.
-- ---------------------------------------------------------------------------
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS inscription_percent NUMERIC(5,2) CHECK (inscription_percent BETWEEN 0 AND 100);
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS commission_tiers JSONB NOT NULL DEFAULT '[]'::jsonb;

-- ---------------------------------------------------------------------------
-- v3 — clase de prueba (con cuenta o como invitada, sin registrarse)
--   Se reserva un grupo y un día concreto, se paga ANTES de la clase (transferencia
--   con comprobante, o en efectivo en la escuela) y, si la persona después se
--   inscribe, el importe se descuenta de la inscripción.
--   status: pending (falta pagar) → review (mandó comprobante) → paid (confirmada)
--           → attended (vino) · cancelled
--   `token` es el enlace privado con el que quien reservó sin cuenta ve su reserva
--   y sube el comprobante.
-- ---------------------------------------------------------------------------
ALTER TABLE settings ADD COLUMN IF NOT EXISTS trial_price   NUMERIC(10,2) NOT NULL DEFAULT 15000 CHECK (trial_price >= 0);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS trial_enabled BOOLEAN       NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS trial_classes (
  id                   SERIAL        PRIMARY KEY,
  token                UUID          NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  group_id             INTEGER       REFERENCES class_groups(id) ON DELETE SET NULL,
  program_id           INTEGER       REFERENCES programs(id)     ON DELETE SET NULL,
  teacher_id           INTEGER       REFERENCES teachers(id)     ON DELETE SET NULL,
  label                VARCHAR(250)  NOT NULL,                  -- "Tela infantil — Lunes y miércoles de 18:30 a 19:30 hs"
  class_date           DATE          NOT NULL,
  full_name            VARCHAR(150)  NOT NULL,
  email                VARCHAR(150)  NOT NULL,
  phone                VARCHAR(50)   NOT NULL,
  birth_date           DATE,
  guardian_name        VARCHAR(150),                            -- si es menor de edad
  notes                TEXT,
  client_id            INTEGER       REFERENCES clients(id) ON DELETE SET NULL,  -- si reservó con su cuenta
  amount               NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  status               VARCHAR(10)   NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'review', 'paid', 'attended', 'cancelled')),
  proof_file_id        UUID,
  submitted_at         TIMESTAMPTZ,
  paid_at              TIMESTAMPTZ,
  paid_method          VARCHAR(20),
  note                 TEXT,
  credit_enrollment_id INTEGER       REFERENCES enrollments(id) ON DELETE SET NULL, -- inscripción en la que se descontó
  credit_amount        NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_trial_date       ON trial_classes(class_date, status);
CREATE INDEX IF NOT EXISTS idx_trial_group_date ON trial_classes(group_id, class_date);
CREATE INDEX IF NOT EXISTS idx_trial_email      ON trial_classes(lower(email));

-- v4: quien inscribe a otra persona no carga su DNI; el certificado se recuerda hasta que se suba.
ALTER TABLE students ALTER COLUMN dni DROP NOT NULL;
ALTER TABLE students ADD COLUMN IF NOT EXISTS docs_reminded_at TIMESTAMPTZ;

-- v4: la dueña también es profe; aparece en la liquidación con su 100 % pero no suma a lo que se paga a profes.
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT false;

-- v4: asistencia. Una "clase dada" por grupo y día, y la marca de cada alumna.
CREATE TABLE IF NOT EXISTS class_sessions (
  id                  SERIAL      PRIMARY KEY,
  group_id            INTEGER     NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  session_date        DATE        NOT NULL,
  status              VARCHAR(10) NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'cancelled')), -- cancelled = no se dio la clase
  note                TEXT,
  taken_by_teacher_id INTEGER     REFERENCES teachers(id) ON DELETE SET NULL,
  taken_by_admin      BOOLEAN     NOT NULL DEFAULT false,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (group_id, session_date)
);
CREATE TABLE IF NOT EXISTS attendance (
  session_id INTEGER    NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
  student_id INTEGER    NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status     VARCHAR(8) NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
  PRIMARY KEY (session_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS attendance_min_percent INTEGER NOT NULL DEFAULT 80; -- mínimo en competencia

-- ---------------------------------------------------------------------------
-- v5 — disciplinas: qué se enseña. Cada clase pertenece a una (programs.discipline_id;
-- sus grupos la heredan) y cada disciplina es una tarjeta de la web pública.
-- La carga inicial corre una sola vez, al crear la tabla: así no revive las
-- disciplinas que después se borren desde el panel.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('disciplines') IS NULL THEN
    CREATE TABLE disciplines (
      id          SERIAL       PRIMARY KEY,
      slug        VARCHAR(80)  NOT NULL UNIQUE,            -- /actividades/<slug>
      title       VARCHAR(60)  NOT NULL,
      tag         VARCHAR(30),                             -- "AÉREO"
      description VARCHAR(160) NOT NULL,                   -- frase de la tarjeta
      about       TEXT,                                    -- párrafos separados por una línea en blanco
      active      BOOLEAN      NOT NULL DEFAULT true,
      sort_order  INTEGER      NOT NULL DEFAULT 0,
      created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
    );
    INSERT INTO disciplines (slug, title, tag, description, about, sort_order) VALUES
      ('telas', 'Telas', 'AÉREO', 'Fuerza, coordinación y expresión en el aire.',
       E'La acrobacia en telas combina fuerza, flexibilidad y expresión. Aprendés a trepar, a sostenerte con nudos y a armar figuras en el aire, paso a paso.\n\nHay grupos por edad, desde los más chicos hasta adultos. No hace falta experiencia para empezar en los niveles iniciales.', 0),
      ('tela-y-cuerda', 'Tela y cuerda', 'AÉREO', 'Explorá nuevas formas de movimiento y altura.',
       E'Una clase que suma la cuerda aérea al trabajo en tela. Cada elemento pide otros agarres y otra manera de moverse, y entre los dos ampliás tu repertorio.\n\nSe trabaja la fuerza, la técnica y la confianza en altura, a tu ritmo.', 1),
      ('flexibilidad', 'Flexibilidad', 'MOVIMIENTO', 'Movilidad, elongación y conciencia corporal.',
       E'Un espacio dedicado a ganar amplitud de movimiento con elongación y ejercicios de movilidad, cuidando las articulaciones.\n\nSirve como complemento de las disciplinas aéreas y también si solo querés moverte mejor.', 2),
      ('competencia', 'Competencia', 'EQUIPO', 'Entrenamiento y preparación para ir más allá.',
       E'El equipo de competencia entrena técnica, preparación física y puesta en escena para presentarse en torneos.\n\nEs un espacio exclusivo para quienes integran el equipo: la inscripción queda pendiente hasta que la profe la confirma.', 3);

    ALTER TABLE programs ADD COLUMN discipline_id INTEGER REFERENCES disciplines(id) ON DELETE RESTRICT;
    -- Las clases que ya existían quedan donde se venían mostrando.
    UPDATE programs SET discipline_id = (SELECT id FROM disciplines WHERE slug = CASE
      WHEN kind = 'competencia' THEN 'competencia'
      WHEN lower(name) LIKE '%cuerda%' THEN 'tela-y-cuerda'
      WHEN lower(name) LIKE 'tela%' THEN 'telas'
      WHEN lower(name) LIKE 'flexib%' THEN 'flexibilidad'
    END);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- v6 — competencia del año regular: la alumna elige un PLAN (Básico, Amateur,
-- Premium, Premium Pro o Libre) y después un TURNO: Grupo 1 (Violeta, tarde) o
-- Grupo 2 (Naranja, noche). El grupo fija todos los horarios que incluye el plan: ya no se
-- eligen de a uno.
--   class_groups.shift       → a qué grupo de color pertenece el horario
--   competition_plans.all_shifts → plan Libre: acceso a los horarios de ambos grupos
--   enrollments.shift        → el grupo de color que eligió la alumna
-- ---------------------------------------------------------------------------
ALTER TABLE class_groups ADD COLUMN IF NOT EXISTS shift VARCHAR(10) CHECK (shift IN ('violeta', 'naranja'));
ALTER TABLE competition_plans ADD COLUMN IF NOT EXISTS all_shifts BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS shift VARCHAR(10) CHECK (shift IN ('violeta', 'naranja'));

-- Datos ya cargados con la estructura anterior (Plan 1–5, Grupo 1 y Grupo 2 sueltos):
-- Grupo 1 = Violeta = turno tarde (empieza antes de las 18:30) · Grupo 2 = Naranja = turno noche.
-- Se decide por el horario, no por el nombre viejo, y los grupos pasan a llamarse Grupo 1 / Grupo 2.
-- La pretemporada (starts_on) no se toca: sus planes siguen eligiéndose grupo por grupo.
UPDATE class_groups g SET shift = CASE WHEN g.start_time < TIME '18:30' THEN 'violeta' ELSE 'naranja' END
  FROM programs p WHERE p.id = g.program_id AND p.kind = 'competencia' AND p.starts_on IS NULL AND g.shift IS NULL AND g.component IS NOT NULL;
UPDATE class_groups g SET label = CASE g.shift WHEN 'violeta' THEN 'Grupo 1' ELSE 'Grupo 2' END
  FROM programs p WHERE p.id = g.program_id AND p.kind = 'competencia' AND p.starts_on IS NULL AND g.shift IS NOT NULL
   AND (g.label IS NULL OR g.label IN ('Grupo 1', 'Grupo 2', 'Grupo Violeta', 'Grupo Naranja'));
UPDATE class_groups g SET capacity = 45
  FROM programs p WHERE p.id = g.program_id AND p.kind = 'competencia' AND p.starts_on IS NULL AND g.capacity = 16;
UPDATE competition_plans SET name = 'Básico', description = 'Armado de secuencia ×2 (2 veces 2 horas) · 4 horas semanales' WHERE name = 'Plan 1';
UPDATE competition_plans SET name = 'Amateur', description = 'Armado de secuencia + entrenamiento abierto ×3 (2 veces 2 horas + 1 día de práctica) · 6 horas semanales' WHERE name = 'Plan 2';
UPDATE competition_plans SET name = 'Premium', description = 'Armado de secuencia + entrenamiento abierto + entrenamiento de fuerza ×3 (2 veces 3 horas + 1 día de práctica) · 8 horas semanales' WHERE name = 'Plan 3';
UPDATE competition_plans SET name = 'Premium Pro', description = 'Armado de secuencia + entrenamiento abierto + fuerza + técnica ×4 (2 veces 3 horas + 2 veces 2 horas) · 10 horas semanales' WHERE name = 'Plan 4';
UPDATE competition_plans SET name = 'Libre', all_shifts = true, description = 'Libre acceso ×5 · hasta 24 horas semanales. Incluye todos los horarios de Competencia, en los dos turnos. No incluye clases de otras profes ni de otras disciplinas (Tela infantil, Tela juvenil, Flexibilidad…): esas se contratan aparte.' WHERE name = 'Plan 5';
UPDATE enrollments e SET shift = x.shift
  FROM (SELECT eg.enrollment_id, MIN(g.shift) AS shift
          FROM enrollment_groups eg JOIN class_groups g ON g.id = eg.group_id
         GROUP BY eg.enrollment_id HAVING COUNT(DISTINCT g.shift) = 1 AND MIN(g.shift) IS NOT NULL) x
 WHERE x.enrollment_id = e.id AND e.kind = 'plan' AND e.shift IS NULL;

-- ---------------------------------------------------------------------------
-- v7 — apertura de inscripción por clase: hasta esa fecha la clase se muestra en
-- la web (apagada, con el aviso) pero nadie puede inscribirse. Vacía = abierta.
-- Sirve para publicar los horarios del año regular antes de que abra marzo.
-- ---------------------------------------------------------------------------
ALTER TABLE programs ADD COLUMN IF NOT EXISTS enrollment_opens_on DATE;

-- ---------------------------------------------------------------------------
-- v8 — clase suelta: una sola clase, sin inscribirse por mes. Se reserva y se paga
-- como la clase de prueba (trial_classes.kind = 'suelta'), a un valor por clase
-- (programs.single_class_fee; 0 = no se ofrece). Si la persona es nueva o pasaron
-- 60 días sin clases se suma la inscripción de la clase (inscription_amount).
-- ---------------------------------------------------------------------------
ALTER TABLE programs ADD COLUMN IF NOT EXISTS single_class_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (single_class_fee >= 0);
ALTER TABLE trial_classes ADD COLUMN IF NOT EXISTS kind VARCHAR(10) NOT NULL DEFAULT 'prueba' CHECK (kind IN ('prueba', 'suelta'));
ALTER TABLE trial_classes ADD COLUMN IF NOT EXISTS inscription_amount NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (inscription_amount >= 0);
