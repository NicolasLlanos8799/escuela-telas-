'use client';
import { useEffect, useState } from 'react';
import { Alert, Badge, Empty, PageHead, Pager, Spinner, Tabs, usePager, Select } from '@/components/ui';
import AttendanceSheet from '@/components/AttendanceSheet';
import { api } from '@/lib/clientApi';

function ProgramCard({ p, min }) {
  const pager = usePager(p.students, 10);
  return (
    <div className="item">
      <div className="item-head"><div><h3>{p.name}</h3><div className="meta">{p.teacher_name ? `Prof. ${p.teacher_name}` : 'Sin profe'} · {p.students.length} alumna{p.students.length === 1 ? '' : 's'}</div></div></div>
      <div className="item-body">
        <div className="table-wrap cards">
          <table className="t cards">
            <thead><tr><th>Alumna</th><th>Grupos</th><th className="num">Clases dadas</th><th className="num">Vino</th><th className="num">Faltó</th><th className="num">Con aviso</th><th className="num">Asistencia</th></tr></thead>
            <tbody>
              {pager.rows.map((s) => (
                <tr key={s.student_id}>
                  <td data-l="Alumna"><strong>{s.name}</strong></td>
                  <td data-l="Grupos" className="small">{s.groups.join(' · ') || '—'}</td>
                  <td className="num" data-l="Clases dadas">{s.held}</td><td className="num" data-l="Vino">{s.present}</td><td className="num" data-l="Faltó">{s.absent}</td><td className="num" data-l="Con aviso">{s.excused}</td>
                  <td className="num" data-l="Asistencia">{s.percent === null ? <span className="muted small">sin datos</span> : <Badge kind={s.below ? 'bad' : p.kind === 'competencia' ? 'ok' : 'info'}>{s.percent} %{s.below ? ` · bajo el ${min} %` : ''}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} />
      </div>
    </div>
  );
}

export default function Asistencia() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('resumen');
  const [groupId, setGroupId] = useState('');
  const [kind, setKind] = useState('competencia');
  const load = () => api('/api/admin/attendance/report').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (error) return <Alert kind="bad">{error}</Alert>;
  if (!data) return <Spinner />;

  const progs = data.programs.filter((p) => (kind === 'competencia') === (p.kind === 'competencia'));
  const low = data.programs.filter((p) => p.kind === 'competencia').flatMap((p) => p.students.filter((s) => s.below).map((s) => ({ ...s, program: p.name })));
  return (
    <>
      <PageHead title="Asistencia" sub={`Porcentaje de asistencia de cada alumna. En competencia el mínimo es ${data.min} %.`} />
      <Tabs value={tab} onChange={setTab} items={[['resumen', 'Resumen por clase'], ['lista', 'Tomar o corregir lista']]} />

      {tab === 'resumen' && (
        <>
          {low.length > 0 && <Alert kind="bad">Bajo el {data.min} % en competencia: {low.map((s) => `${s.name} (${s.percent} %)`).join(' · ')}</Alert>}
          <div style={{ margin: '0 0 .8rem' }}>
            <Tabs value={kind} onChange={setKind} items={[['competencia', 'Competencia'], ['regular', 'Clases comunes']]} />
          </div>
          {progs.length === 0 && <div className="card"><Empty title="Todavía no hay alumnas inscriptas">Cuando haya inscripciones, vas a ver acá su asistencia.</Empty></div>}
          {progs.map((p) => <ProgramCard key={p.id} p={p} min={data.min} />)}
          <p className="muted small">Cuentan solo las clases que se dieron: las suspendidas no entran. La falta con aviso cuenta como falta.</p>
        </>
      )}

      {tab === 'lista' && (
        <div className="card">
          <label className="field"><span className="label">Grupo</span>
            <Select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">Elegí un grupo…</option>
              {data.groups.map((g) => <option key={g.id} value={g.id}>{g.program_name}{g.label ? ` · ${g.label}` : ''}{g.component ? ` (${g.component})` : ''}</option>)}
            </Select>
          </label>
          {groupId && <AttendanceSheet key={groupId} apiBase="/api/admin/attendance" groupId={Number(groupId)} onSaved={load} />}
        </div>
      )}
    </>
  );
}
