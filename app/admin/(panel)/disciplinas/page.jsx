'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Empty, Field, Modal, PageHead, Spinner, useConfirm, useToast } from '@/components/ui';
import { api } from '@/lib/clientApi';

function EditModal({ item, onClose, onSaved }) {
  const [v, setV] = useState({ title: item.title || '', tag: item.tag || '', description: item.description || '', about: item.about || '', active: item.active ?? true });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setV({ ...v, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function save() {
    if (!v.title.trim() || !v.description.trim()) return setError('Completá el nombre y la frase de la tarjeta.');
    setBusy(true); setError(null);
    try {
      await api(`/api/admin/catalog/discipline${item.id ? `/${item.id}` : ''}`, { method: item.id ? 'PATCH' : 'POST', json: v });
      onSaved(item.id ? 'Guardado.' : 'Disciplina creada. Ahora elegila en sus clases (Clases y grupos).');
    } catch (e) { setError(e.message); setBusy(false); }
  }

  return (
    <Modal title={item.id ? 'Editar disciplina' : 'Nueva disciplina'} onClose={onClose}>
      <Alert kind="bad">{error}</Alert>
      <Field label="Nombre" hint="Ej.: Aro aéreo"><input maxLength={60} value={v.title} onChange={set('title')} /></Field>
      <Field label="Etiqueta (opcional)" hint="Palabra corta arriba de la tarjeta. Ej.: AÉREO"><input maxLength={30} value={v.tag} onChange={set('tag')} /></Field>
      <Field label="Frase de la tarjeta" hint="Una línea corta que invite a entrar."><input maxLength={160} value={v.description} onChange={set('description')} /></Field>
      <Field label="De qué se trata (opcional)" hint="Se muestra al entrar a la disciplina. Dejá una línea en blanco entre párrafos."><textarea rows={7} maxLength={4000} value={v.about} onChange={set('about')} /></Field>
      <label className="check" style={{ marginBottom: '.9rem' }}><input type="checkbox" checked={v.active} onChange={set('active')} /><span>Visible en la web</span></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-dark" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}

export default function Disciplinas() {
  const [cat, setCat] = useState(null);
  const [editing, setEditing] = useState(null);
  const [toastEl, toast] = useToast();
  const [confirmEl, confirm] = useConfirm();
  const load = useCallback(() => api('/api/admin/catalog').then(setCat), []);
  useEffect(() => { load(); }, [load]);
  if (!cat) return <Spinner />;
  const list = cat.disciplines;
  if (!list) return <><PageHead title="Disciplinas" /><Alert kind="bad">Falta actualizar la base de datos (npm run db:schema) para poder editar las disciplinas.</Alert></>;

  async function run(fn, msg) {
    try { await fn(); if (msg) toast(msg); } catch (e) { toast(e.message, 'bad'); }
    load();
  }
  const patch = (id, json) => api(`/api/admin/catalog/discipline/${id}`, { method: 'PATCH', json });
  // Cambia de lugar y renumera toda la lista
  const move = (i, step) => run(() => {
    const next = [...list];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    return Promise.all(next.map((d, n) => (d.sort_order === n ? null : patch(d.id, { sort_order: n }))));
  });
  async function remove(d) {
    if (cat.programs.some((p) => p.discipline_id === d.id)) return toast('Tiene clases: pasalas a otra disciplina antes de eliminarla, o dejala oculta.', 'bad');
    if (!(await confirm({ title: 'Eliminar disciplina', text: `¿Eliminar "${d.title}"? Se quita del panel y de la web.`, okLabel: 'Eliminar', danger: true }))) return;
    run(() => api(`/api/admin/catalog/discipline/${d.id}`, { method: 'DELETE' }), 'Eliminada.');
  }
  const loose = cat.programs.filter((p) => p.active && !p.discipline_id);

  return (
    <>
      <PageHead title="Disciplinas" sub="Qué se enseña. Cada una es una tarjeta de la portada y de Actividades" />
      <div className="sec-head">
        <p className="muted small" style={{ margin: 0 }}>Cada clase pertenece a una disciplina: se elige en <a href="/admin/grupos">Clases y grupos</a>.</p>
        <button className="btn btn-primary btn-sm" onClick={() => setEditing({})}>+ Nueva disciplina</button>
      </div>
      {loose.length > 0 && <Alert kind="info">Falta elegirles disciplina en Clases y grupos: {loose.map((p) => p.name).join(', ')}.</Alert>}
      {list.length === 0 && <div className="card"><Empty title="Todavía no hay disciplinas">Creá la primera con el botón de arriba.</Empty></div>}
      {list.map((d, i) => {
        const classes = cat.programs.filter((p) => p.discipline_id === d.id);
        return (
          <div className={`item${d.active ? '' : ' off'}`} key={d.id}>
            <div className="item-head">
              <div>
                <h3>{d.title} {!d.active && <Badge>Oculta</Badge>}</h3>
                <div className="muted small">{d.description}</div>
                <div className="facts"><span><b>Clases:</b> {classes.map((p) => p.name).join(', ') || <span className="badge warn">Ninguna todavía</span>}</span></div>
              </div>
              <div className="item-actions">
                <button className="btn btn-quiet btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Subir ${d.title}`}>↑</button>
                <button className="btn btn-quiet btn-sm" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Bajar ${d.title}`}>↓</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setEditing(d)}>Editar</button>
                <button className="btn btn-ghost btn-sm" onClick={() => run(() => patch(d.id, { active: !d.active }), d.active ? 'Oculta: ya no se ve en la web.' : 'Visible en la web.')}>{d.active ? 'Ocultar' : 'Mostrar'}</button>
                {d.active && <a className="btn btn-quiet btn-sm" href={`/actividades/${d.slug}`} target="_blank" rel="noreferrer">Ver</a>}
                <button className="btn btn-quiet danger btn-sm" onClick={() => remove(d)}>Eliminar</button>
              </div>
            </div>
          </div>
        );
      })}
      {confirmEl}
      {editing && <EditModal item={editing} onClose={() => setEditing(null)} onSaved={(msg) => { setEditing(null); toast(msg); load(); }} />}
      {toastEl}
    </>
  );
}
