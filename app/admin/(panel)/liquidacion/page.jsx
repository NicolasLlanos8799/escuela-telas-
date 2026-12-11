'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Empty, MonthPicker, PageHead, Spinner, useToast } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';

const thisMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).slice(0, 7);

function Percent({ teacher, onSaved }) {
  const [v, setV] = useState(teacher.percent ?? '');
  const [busy, setBusy] = useState(false);
  const [toastEl, toast] = useToast();
  useEffect(() => setV(teacher.percent ?? ''), [teacher.percent]);
  const changed = String(v) !== String(teacher.percent ?? '');
  async function save() {
    setBusy(true);
    try {
      await api(`/api/admin/catalog/teacher/${teacher.teacher_id}`, { method: 'PATCH', json: { commission_percent: v === '' ? null : Number(v) } });
      toast('Porcentaje guardado.'); onSaved();
    } catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  return (
    <div className="pct">
      {toastEl}
      <label className="small muted" htmlFor={`pct${teacher.teacher_id}`}>Porcentaje que cobra</label>
      <div className="row" style={{ gap: '.4rem' }}>
        <input id={`pct${teacher.teacher_id}`} type="number" min="0" max="100" step="0.01" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} style={{ width: '5.5rem' }} placeholder="—" />
        <span>%</span>
        {changed && <button className="btn btn-primary btn-sm" disabled={busy} onClick={save}>Guardar</button>}
      </div>
    </div>
  );
}

export default function Liquidacion() {
  const [period, setPeriod] = useState(thisMonth());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api(`/api/admin/payroll?period=${period}`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), [period]);
  useEffect(() => { setData(null); load(); }, [load]);

  const missing = data?.teachers.filter((t) => t.teacher_id && t.percent === null) || [];
  return (
    <>
      <PageHead title="Liquidación a profes" sub="Cuotas pagas por grupo y lo que le corresponde a cada profe">
        <MonthPicker value={period} onChange={setPeriod} />
      </PageHead>
      {error && <Alert kind="bad">{error}</Alert>}
      {!data && !error && <Spinner />}
      {data && (
        <>
          <div className="stats" style={{ marginBottom: '.8rem' }}>
            <div className="stat"><div className="l">Cuotas pagas</div><div className="n">{data.totals.paid} <span className="muted small">de {data.totals.total}</span></div></div>
            <div className="stat"><div className="l">Cobrado en el mes</div><div className="n">{formatMoney(data.totals.collected)}</div></div>
            <div className="stat"><div className="l">A pagar a profes</div><div className="n">{formatMoney(data.totals.owed)}</div></div>
          </div>
          <p className="muted small">Se cuentan las cuotas confirmadas como pagas, sobre el valor de la cuota (sin recargos por mora). Las que están en revisión o pendientes todavía no suman.</p>
          {missing.length > 0 && <Alert kind="warn">Falta cargar el porcentaje de: {missing.map((t) => t.name).join(', ')}.</Alert>}
          {data.teachers.length === 0 && <div className="card"><Empty title="Sin cuotas en este mes">Cuando se generen las cuotas, vas a ver acá cuántas se pagaron en cada grupo.</Empty></div>}
          {data.teachers.map((t) => (
            <div className="card" key={t.teacher_id ?? 'none'}>
              <div className="row between" style={{ alignItems: 'flex-end' }}>
                <div>
                  <h3 style={{ margin: 0 }}>{t.name}</h3>
                  <div className="muted small">{t.paid} de {t.total} cuotas pagas · cobrado {formatMoney(t.collected)}</div>
                </div>
                {t.teacher_id && <Percent teacher={t} onSaved={load} />}
              </div>
              <table className="t cards" style={{ marginTop: '.8rem' }}>
                <thead><tr><th>Grupo</th><th className="num">Pagas</th><th className="num">En revisión</th><th className="num">Pendientes</th><th className="num">Cobrado</th><th className="num">Le corresponde</th></tr></thead>
                <tbody>
                  {t.rows.map((r) => (
                    <tr key={r.key}>
                      <td data-l="Grupo"><strong>{r.program}</strong><div className="muted small">{r.group}</div></td>
                      <td className="num" data-l="Pagas"><strong>{r.paid}</strong> / {r.total}</td>
                      <td className="num" data-l="En revisión">{r.review || '—'}</td>
                      <td className="num" data-l="Pendientes">{r.pending || '—'}</td>
                      <td className="num" data-l="Cobrado">{formatMoney(r.collected)}</td>
                      <td className="num" data-l="Le corresponde">{r.owed === null ? <span className="muted small">sin %</span> : formatMoney(r.owed)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr>
                  <td><strong>Total de {t.name}</strong></td>
                  <td className="num" data-l="Pagas"><strong>{t.paid}</strong> / {t.total}</td><td></td><td></td>
                  <td className="num" data-l="Cobrado"><strong>{formatMoney(t.collected)}</strong></td>
                  <td className="num" data-l="Le corresponde"><strong>{t.owed === null ? '—' : formatMoney(t.owed)}</strong></td>
                </tr></tfoot>
              </table>
            </div>
          ))}
        </>
      )}
    </>
  );
}
