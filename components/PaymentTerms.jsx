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
    [`Pasado el ${block}`, 'No se puede ingresar'],
  ];

  const rules = [
    ['Faltas', 'No hay reintegro si el alumno no asistió a clase por causas personales.'],
    ['Clase suelta', 'Se abona antes de realizarla.'],
    ['Clase de prueba', 'Se abona antes de realizarla. Si continuás, se descuenta de la inscripción.'],
    ['Inscripción', 'La abonan los nuevos alumnos y quienes hayan dejado de tomar clases por 2 meses o más.'],
    ['Bajas', 'Si no querés continuar, tenés que darte de baja antes de que comience el mes. De lo contrario, la cuota debe ser abonada.'],
  ];

  return (
    <section className="ifa-terms" id="condiciones">
      <h2>Condiciones de pago</h2>
      <div className="ifa-terms-cols">
        <div className="ifa-terms-fee">
          <h3>Cuota mensual</h3>
          <dl>
            {tiers.map(([days, text]) => <div key={days}><dt>{days}</dt><dd>{text}</dd></div>)}
          </dl>
        </div>
        <div className="ifa-terms-rules">
          {rules.map(([title, text]) => <details key={title}><summary>{title}</summary><p>{text}</p></details>)}
        </div>
      </div>
    </section>
  );
}
