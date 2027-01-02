# IFA Acrobacias — inscripciones y cuotas

App web (Next.js 15 + Postgres) para una escuela de telas acrobáticas: catálogo de clases con grupos fijos,
cupos, inscripción anual con documentación, cuotas mensuales con vencimiento y recargo, baja, y panel de la
dueña con cuotas separadas por profe. Está armada sobre la arquitectura de `matterhornflow` pero es una app independiente: **no toca el sitio MATTERFLOW**.

## Qué hace

- **Familias**: crean cuenta, cargan alumnas (menores con datos del responsable), suben DNI y certificado médico,
  se inscriben a una o más clases (se valida cupo y que los horarios no se pisen) o a un **plan de Competencia** (Básico, Amateur, Premium, Premium Pro o Libre).
- **Cuotas**: se generan al inscribirse y cada mes por cron. Se pagan del 1 al 10 (configurable) por
  transferencia con comprobante (la dueña aprueba) (no hay pago online). Aviso el día 1, aviso "hoy es el último día",
  aviso de vencida. Pasado el vencimiento se suma recargo (10 % por defecto, o monto fijo).
- **Baja**: la alumna se da de baja sola; libera el cupo y cancela las cuotas de meses futuros. La del mes en
  curso queda (la dueña puede condonarla desde el panel).
- **Panel de la dueña** (`/admin`): resumen, cuotas por profe/estado/mes (con CSV), alumnas y documentación,
  grupos/precios/cupos (con opción de aplicar el nuevo precio a inscriptas vigentes), aprobación de Competencia,
  configuración.

## Funciones extra

- **Disciplinas** (`/admin/disciplinas`): cada clase pertenece a una (sus grupos la heredan). Se crean, editan,
  ordenan y ocultan desde el panel, y cada una es una tarjeta de la portada y de `/actividades`. Requiere `npm run db:schema` en la base ya instalada.
- **Lista de espera**: si un grupo está completo, la familia se anota. Al liberarse un lugar (baja, rechazo,
  más cupo) se le ofrece a la primera de la fila y queda **reservado** `waitlist_hold_hours` horas (48 por
  defecto, en Configuración); nadie puede saltearla. Si no se inscribe a tiempo, pasa a la siguiente. El cron
  también vence las ofertas. La competencia no tiene lista de espera (se aprueba a mano).
- **Renovación anual**: Configuración → *Abrir renovación*. Las alumnas actuales renuevan con un click
  (`/account/renovar`) en el mismo grupo y con el precio vigente; sus lugares quedan reservados antes de la
  inscripción general. *Cerrar y abrir inscripción* pasa el año vigente al siguiente y reinicia la lista de
  espera. Las cuotas del año nuevo las genera el cron desde enero. La competencia renovada vuelve a quedar pendiente de aprobación.
- **Inscripción manual** (`/admin/inscribir`): la dueña inscribe por teléfono o en persona, con familia nueva
  o existente. Puede confirmar competencia directo y pasarse del cupo. Si la familia es nueva y tiene email,
  recibe un enlace para crear su contraseña (también se muestra para pasarlo por WhatsApp).
- **Panel de profes** (`/profe`): Clases y grupos → editar la profe → *Darle acceso* (necesita email). Ve sus
  grupos, sus alumnas (contacto de emergencia y nota médica, sin DNI) y si pagaron o están vencidas. Es solo
  lectura y no ve montos de otras profes ni comprobantes.

## Competencia del año regular

La alumna elige en dos pasos: **1) el plan** (Básico, Amateur, Premium, Premium Pro o Libre) y **2) el turno**
(**Grupo 1 · turno tarde** o **Grupo 2 · turno noche**). El turno fija todos los horarios que incluye el plan: ya no se eligen de a uno.

- Cada plan suma componentes: Básico = armado de secuencia · Amateur = + entrenamiento abierto (práctica del viernes) ·
  Premium = + fuerza (gym) · Premium Pro = + técnica · **Libre** = acceso a los horarios de los dos grupos (no elige
  grupo ni ocupa cupo).
- Panel (Clases y grupos → Competencia): cada horario se carga con su **grupo/turno** y su **componente**; cada plan
  tiene sus componentes marcados, su precio y, si es Libre, la opción *acceso a los dos grupos*. Cupo: 45 por horario.
- Sigue quedando pendiente de aprobación, y la dueña puede cambiar de plan o de grupo desde la ficha de la alumna.
- Requiere `npm run db:schema` en la base ya instalada: renombra los Plan 1–5 a los nombres nuevos y marca
  Grupo 1 = turno tarde y Grupo 2 = turno noche según el horario de cada clase. Los precios de los planes se cargan desde el panel.

## Clase suelta

Para las clases comunes (no Competencia) hay tres formas de cursar: **clase de prueba** (primera vez, $15.000, se descuenta de
la inscripción si continúa), **inscripción mensual** y **clase suelta** (`/clase-suelta`, también en el menú y en cada actividad).

- **Valor por clase**: se carga en Clases y grupos → Editar clase → *Valor de clase suelta* (0 = no se ofrece).
- **Reserva**: se elige actividad y horario (día con cupo, desde mañana) y se paga **antes** por transferencia con comprobante
  o en efectivo; la dueña confirma desde `/admin/pruebas` (*Pruebas y sueltas*). La puede tomar cualquiera, sin prueba previa ni
  cuota mensual, siempre que cumpla el rango de edad de la clase. Con cuenta, se elige la alumna cargada y su edad se calcula sola.
- **Inscripción**: la clase suelta también la paga quien es nueva o estuvo 60 días sin clases (se suma al valor de la clase). Una clase
  suelta reciente cuenta como "venir a la escuela": no se vuelve a cobrar inscripción si después se inscribe por mes.
- Requiere `npm run db:schema`.

## Condiciones de pago, profes y clase de prueba

- **Recargo escalonado**: del 1 al 10 sin recargo; del 11 al 20 recargo del 10 %; del 21 al 30 del 20 %; pasado el 30 la
  alumna no puede ingresar hasta abonar (igual puede pagar). Porcentajes y días en Configuración → Cuotas y recargo.
- **Inscripción**: la pagan las alumnas nuevas y las que dejaron de tomar clases 60 días o más (los meses sin cobro no
  cuentan). El monto se define por clase (Clases y grupos → Editar clase → Inscripción).
- **Profes** (`/admin/profes`): la dueña agrega o quita profes, les asigna las clases que dan y fija, para cada una, el
  % de la **cuota** y el % de la **inscripción**. El % de la cuota puede subir por tramos según las alumnas con cuota paga
  en el mes (ej.: desde 16 alumnas, 60 %). La liquidación mensual (`/admin/liquidacion`) usa esos porcentajes.
- **Clase de prueba** (`/prueba`, valor en Configuración, $15.000 por defecto): la puede reservar cualquier persona, con
  o sin cuenta. Elige actividad y día (desde mañana, con cupo), paga **antes** de la clase por transferencia con
  comprobante (o en efectivo en la escuela) y la dueña confirma desde `/admin/pruebas`. Las reservas sin pagar se
  cancelan solas pasado el día. Si después se inscribe, el importe se descuenta de la inscripción (por su cuenta o por
  el mismo email).

## Puesta en marcha

```bash
cd escuela-telas
cp .env.example .env.local     # completar (ver abajo)
npm install
npm run db:schema              # idempotente
npm run db:seed                # carga profes, clases y planes del cliente (no pisa nada si ya hay datos)
npm run dev
```

Variables: `DATABASE_URL`, `SESSION_SECRET` (obligatoria: sin ella el panel queda bloqueado), `ADMIN_PASSWORD`
(contraseña inicial; luego se cambia desde el panel), `NEXT_PUBLIC_BASE_URL`, `CRON_SECRET`, opcionales:
`RESEND_API_KEY` / `EMAIL_FROM` (emails), claves VAPID (`node scripts/generate-vapid-keys.js`) para push,.

**Vercel**: Root Directory = `escuela-telas`. `vercel.json` programa el cron `/api/cron/fees` (09:00 y 12:00
hora Argentina); Vercel manda `Authorization: Bearer $CRON_SECRET`.

## Lo que tiene que cargar la dueña antes de abrir

1. **Precios**: el seed deja todas las cuotas en $0 (el cliente no pasó montos). Panel → Grupos.
2. **Nombre de la escuela** y **datos para transferir** (alias/CBU) en Configuración.
3. **Cupo de los grupos de Competencia**: no vino en el pedido; quedó en 16 por defecto (en competencia es 45).
4. Resend (emails) y VAPID (push) si quieren avisos; sin canal configurado la app funciona igual.

## Decisiones

- DNI y certificados se guardan **privados en Postgres** (no en un blob público) y solo se sirven por rutas
  autenticadas (familia dueña o admin). Máx. 2 MB, se valida el contenido real (PNG/JPG/WebP/PDF); las fotos se
  comprimen en el navegador.
- El recargo se fija por fecha de **envío del comprobante**: si la familia informó la transferencia a tiempo no
  paga recargo aunque la dueña la apruebe tarde.
- Competencia queda **pendiente de aprobación** y recién ahí se genera la cuota del plan.
- Cada cuota guarda la profe del grupo, por eso el reporte por profe no cambia si después se reasignan grupos.

## Pruebas

```bash
npm test                         # lógica pura (recargos, vencimientos, horarios, validaciones)
npm run build && npm start       # contra una base DESCARTABLE:
node scripts/e2e.mjs             # 48 chequeos de punta a punta (borra familias/alumnas/cuotas)
node scripts/e2e-v2.mjs          # 50 chequeos: lista de espera, carga manual, renovación y profes
```
