'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Empty, PageHead, Pager, Spinner, usePager, useConfirm, useToast } from '@/components/ui';
import { api } from '@/lib/clientApi';

function GroupList({ g, entries, act }) {
  const pager = usePager(entries, 10);
  return (
    <div className="item">
      <div className="item-head"><div><h3>{g.label || 'Grupo'}</h3><div className="meta">{g.schedule} · {entries.length} en espera</div></div></div>
      <div className="item-body">
        <div className="table-wrap cards">
          <table className="t cards"><thead><tr><th>#</th><th>Alumna</th><th>Cuenta</th><th>Estado</th><th></th></tr></thead>
            <tbody>{pager.rows.map((e) => (
              <tr key={e.id}>
                <td data-l="Lugar">{e.position ?? '—'}</td>
                <td data-l="Alumna"><strong>{e.last_name}, {e.first_name}</strong></td>
                <td data-l="Cuenta">{e.client_name}<div className="muted small">{[e.client_phone, e.client_email].filter(Boolean).join(' · ')}</div></td>
                <td data-l="Estado">{e.status === 'offered' ? <Badge kind="ok" wrap>Lugar reservado hasta {new Date(e.offer_expires_at).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</Badge> : <Badge kind="warn">Esperando</Badge>}</td>
                <td className="num act"><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-ok btn-sm" onClick={() => act(e, 'enroll')}>Inscribir ya</button><button className="btn btn-quiet danger btn-sm" onClick={() => act(e, 'cancel')}>Sacar</button></div></td>
              </tr>
            ))}</tbody></table>
        </div>
        <Pager pager={pager} />
      </div>
    </div>
  );
}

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
      {groups.length === 0 && <div className="card"><Empty title="No hay nadie en lista de espera">Cuando un grupo se llene, se pueden anotar desde su cuenta.</Empty></div>}
      {confirmEl}
      {groups.map((g) => <GroupList key={g.id} g={g} entries={data.entries.filter((e) => e.group_id === g.id)} act={act} />)}
      {toastEl}
    </>
  );
}
