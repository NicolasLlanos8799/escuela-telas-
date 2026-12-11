export default function NotFound() {
  return (
    <div className="auth-wrap">
      <div className="card auth-card center">
        <h1>No encontramos esa página</h1>
        <p className="muted">Puede que el enlace esté vencido o mal escrito.</p>
        <a className="btn btn-primary" href="/">Volver al inicio</a>
      </div>
    </div>
  );
}
