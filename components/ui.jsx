'use client';
// Piezas de interfaz compartidas por la cuenta de las familias y el panel.
import { useEffect, useState, useCallback } from 'react';
import { formatMoney } from '@/lib/money';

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

export function Modal({ title, onClose, children, wide = false, side = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  if (side) {
    return (
      <div className="drawer-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className="drawer-panel" role="dialog" aria-modal="true" aria-label={title}>
          <div className="row between" style={{ marginBottom: '.6rem' }}>
            <h2 style={{ margin: 0 }}>{title}</h2>
            <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar">✕</button>
          </div>
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between" style={{ marginBottom: '.6rem' }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar">✕</button>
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
    waived: ['', 'Condonada'], active: ['ok', 'Inscripta'], baja: ['', 'De baja'], rejected: ['bad', 'Rechazada'],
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

/** Selector de mes "‹ Diciembre 2026 ›" en español. value/onChange usan 'YYYY-MM'. */
export function MonthPicker({ value, onChange }) {
  if (!value) return null;
  const [y, m] = value.split('-').map(Number);
  const shift = (d) => { const t = new Date(Date.UTC(y, m - 1 + d, 1)); onChange(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`); };
  return (
    <div className="monthpick" role="group" aria-label="Mes">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => shift(-1)} aria-label="Mes anterior">‹</button>
      <span>{MESES[m - 1]} {y}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => shift(1)} aria-label="Mes siguiente">›</button>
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

const METHODS = [['efectivo', 'Efectivo', 'var(--ok)'], ['transferencia', 'Transferencia', 'var(--info)'], ['mercadopago', 'Mercado Pago', 'var(--rose)'], ['otro', 'Otro', 'var(--muted)']];

/** Reparto de lo cobrado por medio de pago. byMethod: { efectivo: { amount, count? } | número, ... } */
export function PaidSplit({ byMethod, title = 'Cómo se cobró' }) {
  const rows = METHODS.map(([k, l, c]) => {
    const v = byMethod?.[k];
    const o = typeof v === 'number' ? { amount: v } : v;
    return o && o.amount ? [k, l, c, o.amount, o.count] : null;
  }).filter(Boolean);
  const total = rows.reduce((a, r) => a + r[3], 0);
  if (!total) return null;
  return (
    <section className="card paid-split" aria-label={title} style={{ marginBottom: '1rem' }}>
      <div className="row between"><h3 style={{ margin: 0 }}>{title}</h3><span className="muted small">{formatMoney(total)} cobrados</span></div>
      <div className="split-bar" role="img" aria-label="Reparto por medio de pago">
        {rows.map(([k, , c, amt]) => <i key={k} style={{ width: `${(amt / total) * 100}%`, background: c }} />)}
      </div>
      <div className="split-grid">
        {rows.map(([k, l, c, amt, n]) => (
          <div key={k} className="split-item">
            <span className="dot" style={{ background: c }} />
            <div><div className="small muted">{l}</div><strong>{formatMoney(amt)}</strong>
              <div className="small muted">{n !== undefined ? `${n} ${n === 1 ? 'cuota' : 'cuotas'} · ` : ''}{Math.round((amt / total) * 100)} %</div></div>
          </div>
        ))}
      </div>
    </section>
  );
}
