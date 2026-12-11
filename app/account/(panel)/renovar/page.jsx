'use client';
import { useEffect, useState } from 'react';
import { Alert, Spinner } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';

export default function Renovar() {
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState({});
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api('/api/account/renewals').then((d) => {
    setData(d);
    setPicked(Object.fromEntries(d.items.filter((i) => !i.renewed).map((i) => [i.id, true])));
  }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (!data) return error ? <Alert kind="bad">{error}</Alert> : <Spinner />;
  if (!data.open) return <><div className="page-head"><h1>Renovación</h1></div><Alert kind="info">Por ahora no hay una renovación abierta. Cuando la escuela la habilite te avisamos.</Alert></>;

  const ids = Object.keys(picked).filter((k) => picked[k]).map(Number);
  const students = [...new Set(data.items.map((i) => i.student))];

  async function submit() {
    setBusy(true); setError('');
    try { const d = await api('/api/account/renewals', { method: 'POST', json: { ids } }); setResults(d.results); await load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="page-head"><h1>Renovación {data.year}</h1></div>
      <p className="muted">Asegurá el lugar para {data.year} en el mismo grupo y horario. Se renueva con el precio vigente y la primera cuota se genera en el primer mes de cobro del año.</p>
      <Alert kind="bad">{error}</Alert>
      {results && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          {results.map((r) => <p key={r.id} style={{ margin: '.2rem 0' }}>{r.ok ? '✓' : '✗'} {r.label}{r.already ? ' — ya estaba renovada' : r.ok && r.status === 'pending' ? ' — pendiente de aprobación de la profe' : r.ok ? ' — renovada' : ` — ${r.error}`}</p>)}
        </div>
      )}
      {data.items.length === 0 && <Alert kind="info">No tenés inscripciones activas para renovar.</Alert>}
      {students.map((name) => (
        <div className="card" key={name}>
          <strong>{name}</strong>
          {data.items.filter((i) => i.student === name).map((i) => (
            <label key={i.id} className={`opt${picked[i.id] ? ' sel' : ''}${i.renewed ? ' off' : ''}`} style={{ marginTop: '.5rem' }}>
              <input type="checkbox" disabled={i.renewed} checked={!!picked[i.id]} onChange={(e) => setPicked({ ...picked, [i.id]: e.target.checked })} />
              <span className="grow">{i.label}<br /><span className="muted small">{i.renewed ? 'Ya renovada ✓' : `${formatMoney(i.monthly_fee)} por mes (puede cambiar si se actualizó el precio)`}</span></span>
            </label>
          ))}
        </div>
      ))}
      {ids.length > 0 && <button className="btn btn-primary" style={{ marginTop: '1rem' }} disabled={busy} onClick={submit}>{busy ? 'Renovando…' : `Renovar ${ids.length} clase${ids.length > 1 ? 's' : ''} para ${data.year}`}</button>}
    </>
  );
}
