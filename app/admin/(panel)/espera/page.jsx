'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Empty, PageHead, Spinner, useConfirm, useToast } from '@/components/ui';
import { api } from '@/lib/clientApi';

export default function Espera() {
  const [data, setData] = useState(null);
  const [toastEl, toast] = useToast();
  const [confirmEl, confirm] = useConfirm();
  const load = useCallback(() => api('/api/admin/waitlist').then(setData), []);
  useEffect(() => { load(); }, [load]);
  if (!data) return <Spinner />;

  async function act(e, action) {
    if (action === 'cancel' && !(await confirm({ title: 'Sacar de la lista', text: `¿Sacar a ${e.first_name} de la lista de espera?`, okLabel: 'Sacar', danger: true }))) return;
    if (action === 'enroll' && !(await confirm({ title: 'Inscribir ahora', text: `¿Inscribir a ${e.first_name} ahora en ${e.label}? Puede pasarse del cupo.`, okLabel: 'Inscribir' }))) return;
    try { await api(`/api/admin/waitlist/${e.id}`, { method: 'PATCH', json: { action } }); toast(action === 'enroll' ? 'Inscripta.' : 'Listo.'); load(); }
    catch (err) { toast(err.message, 'bad'); }
  }

  const groups = [...new Map(data.entries.map((e) => [e.group_id, { id: e.group_id, label: e.label, schedule: e.schedule }])).values()];
  return (
    <>
      <PageHead title="Lista de espera" sub="Personas esperando un lugar, por grupo" />
      <p className="muted">Cuando se libera un lugar, se le ofrece a la primera de la fila y queda reservado {data.holdHours} horas. {data.enabled ? '' : 'La lista está desactivada en Configuración.'}</p>
      {groups.length === 0 && <div className="card"><Empty title="No hay nadie en lista de espera">Cuando un grupo se llene, las familias pueden anotarse desde su cuenta.</Empty></div>}
      {confirmEl}
      {groups.map((g) => (
        <div className="card" key={g.id}>
          <h3 style={{ margin: 0 }}>{g.label} <span className="muted small">{g.schedule}</span></h3>
          <div className="table-wrap" style={{ marginTop: '.7rem' }}>
            <table className="t"><thead><tr><th>#</th><th>Alumna</th><th>Familia</th><th>Estado</th><th></th></tr></thead>
              <tbody>{data.entries.filter((e) => e.group_id === g.id).map((e) => (
                <tr key={e.id}>
                  <td>{e.position ?? '—'}</td>
                  <td><strong>{e.last_name}, {e.first_name}</strong></td>
                  <td>{e.client_name}<div className="muted small">{[e.client_phone, e.client_email].filter(Boolean).join(' · ')}</div></td>
                  <td>{e.status === 'offered' ? <Badge kind="ok">Lugar reservado hasta {new Date(e.offer_expires_at).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</Badge> : <Badge kind="warn">Esperando</Badge>}</td>
                  <td className="num"><button className="btn btn-ghost btn-sm" onClick={() => act(e, 'enroll')}>Inscribir ya</button> <button className="btn btn-ghost btn-sm" onClick={() => act(e, 'cancel')}>Sacar</button></td>
                </tr>
              ))}</tbody></table>
          </div>
        </div>
      ))}
      {toastEl}
    </>
  );
}
