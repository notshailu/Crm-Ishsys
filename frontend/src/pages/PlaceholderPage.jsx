export default function PlaceholderPage({ title, description }) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{description}</p>
        </div>
      </div>
      <div className="card">
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          Module ready for upcoming phase implementation.
        </p>
      </div>
    </div>
  );
}
