'use client';
// Piezas de interfaz compartidas por la cuenta de las familias y el panel.
import { useEffect, useLayoutEffect, useRef, useState, useCallback, useId, Children, isValidElement } from 'react';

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
          <div className="mp-short">
            {[['Este mes', 0], ['Mes pasado', -1]].map(([n, d]) => { const t = new Date(); const x = new Date(t.getFullYear(), t.getMonth() + d, 1); return <button key={n} type="button" onClick={() => { onChange(`${x.getFullYear()}-${pad(x.getMonth() + 1)}`); setOpen(false); }}>{n}</button>; })}
          </div>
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

/** Barra de filtros: arriba el mes (opcional) y la búsqueda; abajo los filtros como píldoras
 *  (<Select pill label="…">). Muestra "Limpiar filtros" cuando onClear viene definido. */
export function FilterBar({ period, onPeriod, search, onSearch, searchPlaceholder = 'Buscar…', onClear, children }) {
  return (
    <div className="filterbar">
      {(period !== undefined || onSearch) && (
        <div className="fb-top">
          {period !== undefined && <MonthPicker value={period} onChange={onPeriod} />}
          {onSearch && <div className="fb-search"><input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={searchPlaceholder} aria-label="Buscar" /></div>}
        </div>
      )}
      <div className="fb-pills">
        {children}
        {onClear && <button type="button" className="fb-clear" onClick={onClear}>Limpiar filtros</button>}
      </div>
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


/* ==========================================================================
   Selectores propios (reemplazan al <select> y al <input type="date"> del navegador).
   Mantienen la misma interfaz: value + onChange(e) con e.target.value.
   ========================================================================== */

/** Posiciona un panel flotante (position: fixed) bajo el campo, o arriba si no entra. */
function usePopup(open, close, anchorRef, popRef, minWidth) {
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const a = anchorRef.current.getBoundingClientRect();
    const h = popRef.current ? popRef.current.offsetHeight : 260;
    const w = Math.max(a.width, minWidth || 0);
    const below = window.innerHeight - a.bottom;
    const up = below < h + 12 && a.top > below;
    const left = Math.max(8, Math.min(a.left, window.innerWidth - w - 8));
    const room = (up ? a.top : below) - 12;
    setPos({ left, width: w, maxHeight: Math.max(160, room), ...(up ? { bottom: window.innerHeight - a.top + 4 } : { top: a.bottom + 4 }) });
  }, [open, anchorRef, popRef, minWidth]);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!anchorRef.current?.contains(e.target) && !popRef.current?.contains(e.target)) close(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchorRef.current?.querySelector('button')?.focus(); } };
    const scroll = (e) => { if (!popRef.current?.contains(e.target)) close(); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', close);
    };
  }, [open, close, anchorRef, popRef]);
  return pos;
}

const textOf = (ch) => Children.toArray(ch).map((x) => (typeof x === 'object' ? '' : String(x))).join('');
function collectOptions(children, out = []) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === 'option') out.push({ value: String(c.props.value ?? textOf(c.props.children)), label: textOf(c.props.children), disabled: !!c.props.disabled });
    else if (c.props?.children) collectOptions(c.props.children, out);
  });
  return out;
}

/** Desplegable: se usa igual que <select>, con <option> adentro. */
export function Select({ value, onChange, children, disabled, className = '', id, pill = false, label, 'aria-label': ariaLabel }) {
  const opts = collectOptions(children);
  const cur = String(value ?? '');
  const sel = opts.find((o) => o.value === cur);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const anchor = useRef(null); const pop = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const pos = usePopup(open, close, anchor, pop);
  const uid = useId();

  useEffect(() => {
    if (!open || !pos) return;
    pop.current?.querySelector('[data-hi="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, hi, pos]);

  const openIt = () => { if (disabled) return; setHi(Math.max(0, opts.findIndex((o) => o.value === cur))); setOpen(true); };
  const pick = (o) => { if (o.disabled) return; setOpen(false); anchor.current?.querySelector('button')?.focus(); if (o.value !== cur) onChange?.({ target: { value: o.value } }); };
  const step = (d) => { let i = hi; for (let n = 0; n < opts.length; n++) { i = (i + d + opts.length) % opts.length; if (!opts[i].disabled) break; } setHi(i); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) openIt(); else step(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!open) openIt(); else if (opts[hi]) pick(opts[hi]); }
    else if (e.key === 'Home' && open) { e.preventDefault(); setHi(0); }
    else if (e.key === 'End' && open) { e.preventDefault(); setHi(opts.length - 1); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const i = opts.findIndex((o, k) => k > (open ? hi : -1) && o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      const j = i >= 0 ? i : opts.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (j >= 0) { if (open) setHi(j); else pick(opts[j]); }
    }
  };

  return (
    <div className={`xsel${pill ? ' xpill' : ''} ${className}`} ref={anchor}>
      <button type="button" id={id} className={`xsel-btn${sel && sel.value === '' ? ' ph' : ''}${pill && sel && sel.value !== '' ? ' active' : ''}`} disabled={disabled} aria-label={ariaLabel || label}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? uid : undefined}
        onClick={() => (open ? setOpen(false) : openIt())} onKeyDown={onKey}>
        {label && <span className="xsel-lbl">{label}</span>}
        <span className="xsel-val">{sel ? sel.label : ''}</span>
        <svg className="xsel-ico" width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <ul className="xpop xlist" id={uid} role="listbox" ref={pop} style={pos ? { ...pos, position: 'fixed' } : { position: 'fixed', visibility: 'hidden', top: 0, left: 0 }}>
          {opts.map((o, i) => (
            <li key={o.value + ':' + i} role="option" aria-selected={o.value === cur} aria-disabled={o.disabled || undefined}
              data-hi={i === hi} className={`xopt${o.value === cur ? ' sel' : ''}${i === hi ? ' hi' : ''}${o.disabled ? ' off' : ''}`}
              onMouseEnter={() => setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
              <span>{o.label || '\u00a0'}</span>{o.value === cur && <span aria-hidden="true">✓</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const MESES_CAL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parseIso = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null; };
const todayIso = () => { const t = new Date(); return iso(t.getFullYear(), t.getMonth(), t.getDate()); };

/** Calendario propio: se usa igual que <input type="date"> (value 'AAAA-MM-DD', min, max). */
export function DateInput({ value, onChange, min, max, disabled, className = '', id, placeholder = 'dd/mm/aaaa' }) {
  const cur = parseIso(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('days');
  const [nav, setNav] = useState({ y: 2000, m: 0 });
  const anchor = useRef(null); const pop = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const pos = usePopup(open, close, anchor, pop, 288);

  const openIt = () => {
    if (disabled) return;
    const base = cur || parseIso(todayIso());
    setNav({ y: base.y, m: base.m }); setView('days'); setOpen(true);
  };
  const out = (v) => (min && v < min) || (max && v > max);
  const set = (v) => { setOpen(false); anchor.current?.querySelector('button')?.focus(); onChange?.({ target: { value: v } }); };
  const shift = (dm) => setNav(({ y, m }) => { const t = y * 12 + m + dm; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; });

  const first = (new Date(nav.y, nav.m, 1).getDay() + 6) % 7;
  const total = new Date(nav.y, nav.m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  const yearBase = Math.floor(nav.y / 12) * 12;
  const t = todayIso();

  return (
    <div className={`xsel xdate ${className}`} ref={anchor}>
      <button type="button" id={id} className={`xsel-btn${cur ? '' : ' ph'}`} disabled={disabled} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openIt())}>
        <span className="xsel-val">{cur ? `${pad(cur.d)}/${pad(cur.m + 1)}/${cur.y}` : placeholder}</span>
        <svg className="xsel-ico" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M3 8.5h14M7 2.8v3M13 2.8v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div className="xpop xcal" role="dialog" aria-label="Elegir fecha" ref={pop} style={pos ? { ...pos, position: 'fixed' } : { position: 'fixed', visibility: 'hidden', top: 0, left: 0 }}>
          <div className="xcal-head">
            <button type="button" className="xcal-nav" aria-label="Anterior" onClick={() => (view === 'days' ? shift(-1) : view === 'months' ? setNav((n) => ({ ...n, y: n.y - 1 })) : setNav((n) => ({ ...n, y: n.y - 12 })))}>‹</button>
            <button type="button" className="xcal-title" onClick={() => setView(view === 'days' ? 'months' : view === 'months' ? 'years' : 'days')}>
              {view === 'days' ? `${MESES_CAL[nav.m]} ${nav.y}` : view === 'months' ? nav.y : `${yearBase} – ${yearBase + 11}`}
            </button>
            <button type="button" className="xcal-nav" aria-label="Siguiente" onClick={() => (view === 'days' ? shift(1) : view === 'months' ? setNav((n) => ({ ...n, y: n.y + 1 })) : setNav((n) => ({ ...n, y: n.y + 12 })))}>›</button>
          </div>
          {view === 'days' && (
            <div className="xcal-grid">
              {DIAS.map((d) => <span key={d} className="xcal-dow">{d}</span>)}
              {cells.map((d, i) => {
                if (!d) return <span key={'e' + i} />;
                const v = iso(nav.y, nav.m, d);
                return <button type="button" key={v} disabled={out(v)} className={`xcal-day${v === value ? ' sel' : ''}${v === t ? ' today' : ''}`} onClick={() => set(v)}>{d}</button>;
              })}
            </div>
          )}
          {view === 'months' && (
            <div className="xcal-pick">
              {MESES_CAL.map((n, i) => <button type="button" key={n} className={`xcal-cell${cur && cur.y === nav.y && cur.m === i ? ' sel' : ''}`} onClick={() => { setNav({ y: nav.y, m: i }); setView('days'); }}>{n.slice(0, 3)}</button>)}
            </div>
          )}
          {view === 'years' && (
            <div className="xcal-pick">
              {Array.from({ length: 12 }, (_, i) => yearBase + i).map((y) => <button type="button" key={y} className={`xcal-cell${cur && cur.y === y ? ' sel' : ''}`} onClick={() => { setNav({ y, m: nav.m }); setView('months'); }}>{y}</button>)}
            </div>
          )}
          <div className="xcal-foot">
            <button type="button" className="xcal-link" disabled={out(t)} onClick={() => set(t)}>Hoy</button>
            {value ? <button type="button" className="xcal-link" onClick={() => set('')}>Borrar</button> : null}
          </div>
        </div>
      )}
    </div>
  );
}
