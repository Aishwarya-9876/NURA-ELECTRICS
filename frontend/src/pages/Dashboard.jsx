import ParticleField from '../components/ParticleField.jsx';
import ControlPanel from '../components/ControlPanel.jsx';
import LetterGrid from '../components/LetterGrid.jsx';
import EventLog from '../components/EventLog.jsx';
import RoundStats from '../components/RoundStats.jsx';
import RoundTimeline from '../components/RoundTimeline.jsx';
import { useSolverRun } from '../hooks/useSolverRun.js';

export default function Dashboard() {
  const { run, letters, events, busy, error, health, start, stop } = useSolverRun();
  const filled = letters.filter(Boolean).length;
  const activeIndex = letters.findIndex((l) => !l);

  return (
    <div className="app-shell">
      <ParticleField />
      <div className="aurora" aria-hidden="true" />
      <div className="scanlines" aria-hidden="true" />

      <header className="hero">
        <div className="hero__brand">
          <span className="brand-mark" aria-hidden="true" />
          <div>
            <p className="brand-kicker">Nurae · take-home</p>
            <h1 className="brand-title">Unreliable Letters</h1>
          </div>
        </div>
        <p className="hero__tagline">
          A MERN client that stitches thirty noisy WebSocket letters into one exact string.
        </p>
      </header>

      <main className="layout">
        <ControlPanel
          busy={busy}
          health={health}
          onTest={() => start('test')}
          onSubmit={() => start('submit')}
          onStop={stop}
        />

        {error && <div className="banner banner-error">{error}</div>}

        <RoundStats run={run} />

        <section className="board">
          <div className="board__head">
            <div>
              <p className="eyebrow">Secret buffer</p>
              <h2>Letter lattice</h2>
            </div>
            <div className="progress-ring" style={{ '--p': filled / 30 }}>
              <span>{filled}</span>
              <small>/30</small>
            </div>
          </div>
          <LetterGrid letters={letters} activeIndex={activeIndex} />
          <div className="answer-strip mono">
            {(letters.map((l) => l || '·').join('') || '······························')}
          </div>
        </section>

        <section className="split">
          <EventLog events={events} />
          <div className="timeline-wrap">
            <div className="event-log__head">
              <span className="eyebrow">Round history</span>
            </div>
            <RoundTimeline rounds={run?.rounds || []} />
          </div>
        </section>
      </main>

      <footer className="footer">
        <span>Token stays in backend/.env · never commit it</span>
        <span className="mono">{run?.runId ? `run ${run.runId.slice(0, 8)}` : 'no active run'}</span>
      </footer>
    </div>
  );
}
