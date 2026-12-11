# Escuela de Telas — inscripciones y cuotas

App web (Next.js 15 + Postgres) para una escuela de telas acrobáticas: catálogo de clases con grupos fijos,
cupos, inscripción anual con documentación, cuotas mensuales con vencimiento y recargo, baja, y panel de la
dueña con cuotas separadas por profe. Está armada sobre la arquitectura de `matterhornflow` (y el webhook de
Mercado Pago de `bookea-saas`) pero es una app independiente: **no toca el sitio MATTERFLOW**.

## Qué hace

- **Familias**: crean cuenta, cargan alumnas (menores con datos del responsable), suben DNI y certificado médico,
  se inscriben a una o más clases (se valida cupo y que los horarios no se pisen) o a un **Plan 1–5 de Competencia**.
- **Cuotas**: se generan al inscribirse y cada mes por cron. Se pagan del 1 al 10 (configurable) por
  transferencia con comprobante (la dueña aprueba) o Mercado Pago. Aviso el día 1, aviso "hoy es el último día",
  aviso de vencida. Pasado el vencimiento se suma recargo (10 % por defecto, o monto fijo).
- **Baja**: la alumna se da de baja sola; libera el cupo y cancela las cuotas de meses futuros. La del mes en
  curso queda (la dueña puede condonarla desde el panel).
- **Panel de la dueña** (`/admin`): resumen, cuotas por profe/estado/mes (con CSV), alumnas y documentación,
  grupos/precios/cupos (con opción de aplicar el nuevo precio a inscriptas vigentes), aprobación de Competencia,
  configuración.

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
`RESEND_API_KEY` / `EMAIL_FROM` (emails), claves VAPID (`node scripts/generate-vapid-keys.js`) para push,
`MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET`.

**Vercel**: Root Directory = `escuela-telas`. `vercel.json` programa el cron `/api/cron/fees` (09:00 y 12:00
hora Argentina); Vercel manda `Authorization: Bearer $CRON_SECRET`. Webhook de Mercado Pago:
`/api/webhooks/mercadopago`.

## Lo que tiene que cargar la dueña antes de abrir

1. **Precios**: el seed deja todas las cuotas en $0 (el cliente no pasó montos). Panel → Grupos.
2. **Nombre de la escuela** y **datos para transferir** (alias/CBU) en Configuración.
3. **Cupo de los grupos de Competencia**: no vino en el pedido; quedó en 16 por defecto.
4. Resend (emails) y VAPID (push) si quieren avisos; sin canal configurado la app funciona igual.

## Decisiones

- DNI y certificados se guardan **privados en Postgres** (no en un blob público) y solo se sirven por rutas
  autenticadas (familia dueña o admin). Máx. 2 MB, se valida el contenido real (PNG/JPG/WebP/PDF); las fotos se
  comprimen en el navegador.
- El recargo se fija por fecha de **envío del comprobante**: si la familia informó la transferencia a tiempo no
  paga recargo aunque la dueña la apruebe tarde. Los links de Mercado Pago vencen al fin del día para que el
  recargo siempre coincida con el día de pago.
- Competencia queda **pendiente de aprobación** y recién ahí se genera la cuota del plan.
- Cada cuota guarda la profe del grupo, por eso el reporte por profe no cambia si después se reasignan grupos.

## Pruebas

```bash
npm test                         # lógica pura (recargos, vencimientos, horarios, validaciones)
npm run build && npm start       # contra una base DESCARTABLE:
node scripts/e2e.mjs             # 48 chequeos de punta a punta (borra familias/alumnas/cuotas)
```
