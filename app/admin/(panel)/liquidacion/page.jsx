'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Empty, Field, MonthPicker, PageHead, Pager, Spinner, Stat, usePager, Select } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR } from '@/lib/dates';

function Situation({ s }) {
  if (s.status === 'paid') return <span className="badge ok">Pagó{s.paid_at ? ` el ${formatDateAR(String(s.paid_at).slice(0, 10))}` : ''}</span>;
  if (s.status === 'review') return <span className="badge warn">Transferencia en revisión</span>;
  if (s.status === 'waived') return <span className="badge">Sin cargo</span>;
  if (s.overdue) return <span className="badge bad">Atrasada {s.days_late} día{s.days_late === 1 ? '' : 's'}{s.blocked ? ' · no puede ingresar' : ''}</span>;
  return <span className="badge warn">Pendiente · vence el {formatDateAR(s.due_date)}</span>;
}

const thisMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).slice(0, 7);

function Terms({ teacher }) {
  return (
    <div className="small terms">
      <div>Cuota: <strong>{teacher.percent === null ? 'sin %' : `${teacher.percent}%`}</strong>{teacher.tiers.length > 0 && <span className="muted"> ({teacher.students} alumnas pagas)</span>}</div>
      <div>Inscripción: <strong>{teacher.inscriptionPercent}%</strong></div>
      <a href="/admin/profes">Editar condiciones</a>
    </div>
  );
}

function TeacherCard({ t }) {
  const pager = usePager(t.rows, 10);
  return (
    <div className="item">
      <div className="item-head">
        <div>
          <h3>{t.name} {t.is_owner && <span className="badge info">Dueña · no se suma a lo que se paga a profes</span>}</h3>
          <div className="meta">{t.paid} de {t.total} cuotas pagas · cobrado {formatMoney(t.collected)}</div>
        </div>
        {t.teacher_id && <Terms teacher={t} />}
      </div>
      <div className="item-body">
        <div className="table-wrap cards">
          <table className="t cards">
            <thead><tr><th>Grupo</th><th className="num">Pagas</th><th className="num">En revisión</th><th className="num">Pendientes</th><th className="num">Cuotas cobradas</th><th className="num">Inscripciones</th><th className="num">Le corresponde</th></tr></thead>
            <tbody>
              {pager.rows.flatMap((r) => [
                <tr key={r.key}>
                  <td data-l="Grupo"><strong>{r.program}</strong><div className="muted small">{r.group}</div></td>
                  <td className="num" data-l="Pagas"><strong>{r.paid}</strong> / {r.total}</td>
                  <td className="num" data-l="En revisión">{r.review || '—'}</td>
                  <td className="num" data-l="Pendientes">{r.pending || '—'}</td>
                  <td className="num" data-l="Cuotas cobradas">{formatMoney(r.collected)}</td>
                  <td className="num" data-l="Inscripciones">{r.inscription > 0 ? formatMoney(r.inscription) : '—'}</td>
                  <td className="num" data-l="Le corresponde">{r.owed === null ? <span className="muted small">sin %</span> : <strong>{formatMoney(r.owed)}</strong>}</td>
                </tr>,
                <tr key={`${r.key}-d`} className="sub-row">
                  <td colSpan={7} style={{ paddingTop: 0 }}>
                    <details>
                      <summary className="small">Ver alumnas de este grupo ({r.students.length}){r.students.some((s) => s.overdue) ? ` · ${r.students.filter((s) => s.overdue).length} atrasada(s)` : ''}</summary>
                      <ul className="detail-list">
                        {r.students.map((s) => (
                          <li key={s.fee_id}>
                            <span>{s.name}{s.detail && <span className="muted small"> · {s.detail}</span>}</span>
                            <span className="row"><span className="small">{formatMoney(s.total)}</span><Situation s={s} /></span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </td>
                </tr>,
              ])}
            </tbody>
            <tfoot><tr>
              <td data-l="Total"><strong>Total de {t.name}</strong></td>
              <td className="num" data-l="Pagas"><strong>{t.paid}</strong> / {t.total}</td><td></td><td></td>
              <td className="num" data-l="Cuotas cobradas"><strong>{formatMoney(t.collected)}</strong></td>
              <td className="num" data-l="Inscripciones"><strong>{t.inscription > 0 ? formatMoney(t.inscription) : '—'}</strong></td>
              <td className="num" data-l="Le corresponde"><strong>{t.owed === null ? '—' : formatMoney(t.owed)}</strong></td>
            </tr></tfoot>
          </table>
        </div>
        <Pager pager={pager} />
      </div>
    </div>
  );
}

export default function Liquidacion() {
  const [period, setPeriod] = useState(thisMonth());
  const [area, setArea] = useState('');
  const [season, setSeason] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api(`/api/admin/payroll?period=${period}${area ? `&area=${area}` : ''}${season ? `&season=${season}` : ''}`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), [period, area, season]);
  useEffect(() => { setData(null); load(); }, [load]);
  const teachersPager = usePager(data?.teachers || [], 10, `${period}|${area}|${season}`);

  const missing = data?.teachers.filter((t) => t.teacher_id && t.percent === null) || [];
  return (
    <>
      <PageHead title="Liquidación a profes" sub="Cuotas pagas por grupo y lo que le corresponde a cada profe" />
      <div className="toolbar"><div className="filters">
        <Field label="Mes" className="fixed"><MonthPicker value={period} onChange={setPeriod} /></Field>
        <Field label="Área"><Select value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todo</option><option value="general">Clases generales</option><option value="competencia">Competencia</option></Select></Field>
        <Field label="Período"><Select value={season} onChange={(e) => setSeason(e.target.value)}><option value="">Todo</option><option value="verano">Verano / Pretemporada</option><option value="regular">Año regular</option></Select></Field>
      </div></div>
      {error && <Alert kind="bad">{error}</Alert>}
      {!data && !error && <Spinner />}
      {data && (
        <>
          <div className="stats" style={{ marginBottom: '.8rem' }}>
            <Stat l="Cuotas pagas" n={<>{data.totals.paid} <span className="muted small">de {data.totals.total}</span></>} />
            <Stat kind="ok" l="Cobrado en el mes" n={formatMoney(data.totals.collected)} />
            <Stat kind="warn" l="A pagar a profes" n={formatMoney(data.totals.owed)} />
            {data.totals.ownerOwed > 0 && <Stat l="De sus grupos (dueña)" n={formatMoney(data.totals.ownerOwed)} />}
          </div>
          {!area && <div className="stats" style={{ marginBottom: '.8rem' }}>
            {Object.keys(data.byMethod || {}).length > 0 && <Stat l="Cobrado por medio de pago" n={<span className="small">{Object.entries(data.byMethod).map(([k, v]) => <div key={k}>{k === 'efectivo' ? 'Efectivo' : k === 'transferencia' ? 'Transferencia' : k === 'mercadopago' ? 'Mercado Pago' : 'Otro'}: {formatMoney(v)}</div>)}</span>} />}
            <Stat l="Clases generales · cobrado" n={formatMoney(data.areas.general.collected)} sub={`${data.areas.general.paid} de ${data.areas.general.total} cuotas`} />
            <Stat l="Competencia · cobrado" n={formatMoney(data.areas.competencia.collected)} sub={`${data.areas.competencia.paid} de ${data.areas.competencia.total} cuotas`} />
          </div>}
          <p className="muted small">Se cuentan las cuotas confirmadas como pagas, sobre su valor (sin recargos por mora), con el porcentaje de la cuota de cada profe; la inscripción se liquida aparte con su propio porcentaje. Las cuotas en revisión o pendientes todavía no suman.</p>
          {missing.length > 0 && <Alert kind="warn">Falta cargar el porcentaje de: {missing.map((t) => t.name).join(', ')}. <a href="/admin/profes">Cargarlo en Profes</a></Alert>}
          {data.teachers.length === 0 && <div className="card"><Empty title="Sin cuotas en este mes">Cuando se generen las cuotas, vas a ver acá cuántas se pagaron en cada grupo.</Empty></div>}
          <div style={{ marginTop: '1rem' }}>
            {teachersPager.rows.map((t) => <TeacherCard key={t.teacher_id ?? 'none'} t={t} />)}
          </div>
          <Pager pager={teachersPager} />
        </>
      )}
    </>
  );
}
