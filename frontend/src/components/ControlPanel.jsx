export default function ControlPanel({ busy, onTest, onSubmit, onStop, health }) {
  const apiOk = Boolean(health?.ok);
  const tokenOk = Boolean(health?.tokenConfigured);
  const canStart = apiOk && !busy;

  return (
    <section className="control-panel">
      <div className="control-panel__copy">
        <p className="eyebrow">Mission control</p>
        <h2>Recover the secret under noise</h2>
        <p className="lede">
          Thirty uppercase letters. Dropped replies, delayed frames, duplicates, and
          disconnects. The client sends exactly thirty pings and recovers only when a
          counter is about to leave the five-step window.
        </p>
      </div>

      {!apiOk && (
        <div className="banner banner-error">
          Backend offline. Open a second terminal and run:{' '}
          <span className="mono">cd backend; npm run dev</span>
        </div>
      )}

      <div className="control-panel__actions">
        <button className="btn btn-primary" disabled={!canStart} onClick={onTest}>
          <span className="btn__glow" aria-hidden="true" />
          Run practice
        </button>
        <button className="btn btn-accent" disabled={!canStart} onClick={onSubmit}>
          <span className="btn__glow" aria-hidden="true" />
          Submit 10 rounds
        </button>
        <button className="btn btn-ghost" disabled={!busy} onClick={onStop}>
          Abort
        </button>
      </div>

      <div className="status-pills">
        <span className={`pill ${apiOk ? 'pill-ok' : 'pill-bad'}`}>
          API {apiOk ? 'online' : 'offline'}
        </span>
        <span className={`pill ${tokenOk ? 'pill-ok' : 'pill-warn'}`}>
          Token {tokenOk ? 'ready' : 'missing'}
        </span>
        <span className={`pill ${busy ? 'pill-busy' : 'pill-idle'}`}>
          {busy ? 'solving…' : 'idle'}
        </span>
      </div>
    </section>
  );
}
