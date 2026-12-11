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
