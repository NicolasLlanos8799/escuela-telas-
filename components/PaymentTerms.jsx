// Condiciones de pago de la portada. Los días y recargos salen de
// Panel → Configuración → Cuotas y pagos, así la web nunca contradice lo que se cobra.
import { getSettings } from '@/lib/settings';
import { formatMoney } from '@/lib/money';

export default async function PaymentTerms() {
  const s = await getSettings();
  const due = Number(s.fee_due_day);
  const tier1 = Number(s.surcharge_tier1_until_day);
  const block = Number(s.block_after_day);
  const surcharge = (value) => {
    if (!(value > 0)) return 'Sin recargo';
    return s.surcharge_type === 'fixed' ? `${formatMoney(value)} de recargo` : `${String(value).replace('.', ',')}% de recargo`;
  };
  const tiers = [
    [`Del 1 al ${due}`, 'Sin recargo'],
    [`Del ${due + 1} al ${tier1}`, surcharge(s.surcharge_value)],
    [`Del ${tier1 + 1} al ${block}`, surcharge(s.surcharge2_value)],
    [`Pasado el ${block}`, 'No se puede ingresar a clase'],
  ];

  return (
    <section className="ifa-terms" id="condiciones">
      <div className="ifa-section-heading">
        <div>
          <p className="ifa-eyebrow">ANTES DE INSCRIBIRTE</p>
          <h2>Condiciones de pago.</h2>
        </div>
      </div>

      <div className="ifa-terms-fee">
        <h3>Cuota mensual</h3>
        <dl>
          {tiers.map(([days, text]) => <div key={days}><dt>{days}</dt><dd>{text}</dd></div>)}
        </dl>
        <p>No hay reintegro si el alumno no asistió a clase por causas personales.</p>
      </div>

      <div className="ifa-terms-list">
        <div>
          <h3>Clase suelta</h3>
          <p>Se abona antes de realizarla.</p>
        </div>
        <div>
          <h3>Clase de prueba</h3>
          <p>Se abona antes de realizarla. Si continuás, se descuenta de la inscripción.</p>
        </div>
        <div>
          <h3>Inscripción</h3>
          <p>La abonan los nuevos alumnos y quienes hayan dejado de tomar clases por 2 meses o más.</p>
        </div>
        <div>
          <h3>Bajas</h3>
          <p>Si no querés continuar, tenés que darte de baja antes de que comience el mes. De lo contrario, la cuota debe ser abonada.</p>
        </div>
      </div>
    </section>
  );
}
