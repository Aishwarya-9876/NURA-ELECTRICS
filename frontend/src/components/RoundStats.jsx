export default function RoundStats({ run }) {
  const rounds = run?.rounds || [];
  const current = rounds[rounds.length - 1];
  const filled = (current?.letters || []).filter(Boolean).length;

  return (
    <section className="round-stats">
      <div className="stat">
        <span className="stat__label">Mode</span>
        <span className="stat__value">{run?.mode || '—'}</span>
      </div>
      <div className="stat">
        <span className="stat__label">Status</span>
        <span className={`stat__value status-${run?.status || 'idle'}`}>
          {run?.status || 'idle'}
        </span>
      </div>
      <div className="stat">
        <span className="stat__label">Round</span>
        <span className="stat__value">
          {current ? `${current.roundNumber || rounds.length}` : '—'}
          {run?.mode === 'submit' ? ' / 10' : ''}
        </span>
      </div>
      <div className="stat">
        <span className="stat__label">Filled</span>
        <span className="stat__value">{filled} / 30</span>
      </div>
      <div className="stat">
        <span className="stat__label">Recoveries</span>
        <span className="stat__value">{current?.recoveryCalls ?? 0}</span>
      </div>
      <div className="stat">
        <span className="stat__label">Extra pings</span>
        <span className="stat__value">{current?.extraPings ?? 0}</span>
      </div>
    </section>
  );
}
