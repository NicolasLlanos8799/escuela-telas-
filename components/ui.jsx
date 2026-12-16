'use client';
// Piezas de interfaz compartidas por la cuenta de las familias y el panel.
import { useEffect, useState, useCallback } from 'react';

export function Field({ label, hint, error, children, className = '' }) {
  return (
    <div className={`field${error ? ' invalid' : ''} ${className}`}>
      {label && <label>{label}</label>}
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="err" role="alert">{error}</span>}
    </div>
  );
}

export function Alert({ kind = 'info', children }) {
  if (!children) return null;
  return <div className={`alert ${kind}`} role={kind === 'bad' ? 'alert' : 'status'}>{children}</div>;
}

export function Badge({ kind = '', children }) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

export function Spinner() {
  return <div className="loading"><span className="spinner" aria-label="Cargando" /></div>;
}

export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between" style={{ marginBottom: '.6rem' }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar">Cerrar</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Aviso flotante: const [toast, show] = useToast(); {toast} */
export function useToast() {
  const [t, setT] = useState(null);
  const show = useCallback((text, kind = '') => {
    setT({ text, kind });
    setTimeout(() => setT(null), 3600);
  }, []);
  return [t ? <div className={`toast ${t.kind}`} role="status">{t.text}</div> : null, show];
}

export function StatusBadge({ status }) {
  const map = {
    paid: ['ok', 'Pagada'], pending: ['warn', 'Pendiente'], overdue: ['bad', 'Vencida'], review: ['info', 'En revisión'],
    waived: ['', 'Sin cargo'], active: ['ok', 'Inscripta'], baja: ['', 'De baja'], rejected: ['bad', 'Rechazada'],
    pendiente: ['warn', 'A revisar'], aprobado: ['ok', 'Aprobada'], observado: ['bad', 'Observada'],
  };
  const [kind, label] = map[status] || ['', status];
  return <Badge kind={kind}>{label}</Badge>;
}

/**
 * Diálogo de confirmación propio (reemplaza confirm()/prompt() del navegador).
 *   const [confirmEl, confirm] = useConfirm();
 *   if (!(await confirm({ title, text, okLabel, danger, reason: { label, required } }))) return;
 * Con `reason` pide un texto y devuelve el string (o false si cancela).
 */
export function useConfirm() {
  const [st, setSt] = useState(null);
  const [reason, setReason] = useState('');
  const confirm = useCallback((opts) => new Promise((resolve) => { setReason(''); setSt({ ...opts, resolve }); }), []);
  const close = (v) => { st.resolve(v); setSt(null); };
  const el = st ? (
    <Modal title={st.title || 'Confirmar'} onClose={() => close(false)}>
      {st.text && <p style={{ marginTop: 0 }}>{st.text}</p>}
      {st.reason && (
        <Field label={st.reason.label || 'Motivo'}>
          <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={st.reason.placeholder || ''} />
        </Field>
      )}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={() => close(false)}>{st.cancelLabel || 'Cancelar'}</button>
        <button
          className={`btn ${st.danger ? 'btn-danger-solid' : 'btn-dark'}`}
          disabled={Boolean(st.reason?.required) && !reason.trim()}
          onClick={() => close(st.reason ? reason.trim() : true)}
        >{st.okLabel || 'Confirmar'}</button>
      </div>
    </Modal>
  ) : null;
  return [el, confirm];
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Selector de mes: flechas para ir de a uno y, al tocar el mes, un panel con los 12 meses
 *  y flechas de año para saltar directo. value/onChange usan 'YYYY-MM'. */
export function MonthPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(String(value || '').slice(0, 4)) || new Date().getFullYear());
  useEffect(() => { if (value) setYear(Number(value.slice(0, 4))); }, [value]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!e.target.closest?.('.monthpick')) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!value) return null;
  const [y, m] = value.split('-').map(Number);
  const pad = (n) => String(n).padStart(2, '0');
  const shift = (d) => { const t = new Date(Date.UTC(y, m - 1 + d, 1)); onChange(`${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`); };
  return (
    <div className="monthpick" role="group" aria-label="Mes">
      <button type="button" className="mp-arrow" onClick={() => shift(-1)} aria-label="Mes anterior">‹</button>
      <button type="button" className="mp-label" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{MESES[m - 1]} {y} <span aria-hidden="true">▾</span></button>
      <button type="button" className="mp-arrow" onClick={() => shift(1)} aria-label="Mes siguiente">›</button>
      {open && (
        <div className="mp-pop">
          <div className="mp-year">
            <button type="button" className="mp-arrow" onClick={() => setYear(year - 1)} aria-label="Año anterior">‹</button>
            <strong>{year}</strong>
            <button type="button" className="mp-arrow" onClick={() => setYear(year + 1)} aria-label="Año siguiente">›</button>
          </div>
          <div className="mp-grid">
            {MESES.map((n, i) => (
              <button key={n} type="button" className={`mp-m${year === y && i + 1 === m ? ' on' : ''}`} onClick={() => { onChange(`${year}-${pad(i + 1)}`); setOpen(false); }}>{n.slice(0, 3)}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Pestañas de filtro con subrayado y contador, en una sola fila (se desliza en celular). items: [valor, etiqueta, contador?] */
export function Tabs({ items, value, onChange }) {
  return (
    <div className="seg" role="tablist">
      {items.map(([v, label, n]) => (
        <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}{n !== undefined && n !== null && <span className="n">{n}</span>}
        </button>
      ))}
    </div>
  );
}

/** Encabezado de página: título + subtítulo + acciones a la derecha. */
export function PageHead({ title, sub, children }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{sub && <p className="muted" style={{ margin: '.2rem 0 0' }}>{sub}</p>}</div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

/** Estado vacío con mensaje y acción opcional. */
export function Empty({ title, children }) {
  return <div className="empty"><strong>{title}</strong>{children && <p className="muted small" style={{ margin: '.3rem 0 0' }}>{children}</p>}</div>;
}

/** Indicador (tarjeta de número). Con `href` o `onClick` se vuelve clickeable (filtro rápido). */
export function Stat({ l, n, sub, kind = '', href, onClick, on = false }) {
  const body = <><div className="l">{l}</div><div className="n">{n}</div>{sub && <div className="small muted">{sub}</div>}</>;
  const cls = `stat ${kind}${on ? ' on' : ''}`;
  if (href) return <a className={cls} href={href}>{body}</a>;
  if (onClick) return <button type="button" className={cls} onClick={onClick} aria-pressed={on}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** Título de sección dentro de una página: título + descripción + enlace/acción a la derecha. */
export function SectionHead({ title, sub, children }) {
  return (
    <div className="sec-head">
      <h2>{title}</h2>
      {children && <div className="row">{children}</div>}
      {sub && <p className="sub">{sub}</p>}
    </div>
  );
}

/**
 * Paginación de tablas: 10 filas por página.
 *   const pg = usePager(rows, 10, filtrosComoTexto);
 *   pg.rows.map(...)  +  <Pager pager={pg} />
 * Vuelve a la página 1 cuando cambia `resetKey` (filtros) o la cantidad de filas.
 */
export function usePager(items, size = 10, resetKey = '') {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  useEffect(() => { setPage(1); }, [resetKey, items.length]);
  const cur = Math.min(page, pages);
  return { rows: items.slice((cur - 1) * size, cur * size), page: cur, pages, total: items.length, size, setPage };
}

export function Pager({ pager }) {
  const { page, pages, total, size, setPage } = pager;
  if (total <= size) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  // 1 … 4 5 6 … 12
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const go = (n) => { setPage(n); };
  return (
    <nav className="pager" aria-label="Paginación">
      <span className="pager-info">Mostrando {from}–{to} de {total}</span>
      <div className="pager-btns">
        <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => go(page - 1)}>Anterior</button>
        <span className="pager-nums">
          {nums.map((n, i) => (
            <span key={n} style={{ display: 'contents' }}>
              {i > 0 && n - nums[i - 1] > 1 && <span className="gap" aria-hidden="true">…</span>}
              <button type="button" className={`pg${n === page ? ' on' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button>
            </span>
          ))}
        </span>
        <span className="pager-of">{page} / {pages}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => go(page + 1)}>Siguiente</button>
      </div>
    </nav>
  );
}
