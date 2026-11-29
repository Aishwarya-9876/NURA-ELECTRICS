import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../services/api';

const emptyLetters = () => Array(30).fill(null);

export function useSolverRun() {
  const [run, setRun] = useState(null);
  const [letters, setLetters] = useState(emptyLetters);
  const [events, setEvents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [health, setHealth] = useState(null);
  const unsubRef = useRef(null);
  const pollRef = useRef(null);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await api.getHealth();
      setHealth(h);
    } catch (err) {
      setHealth({ ok: false, message: err.message });
    }
  }, []);

  useEffect(() => {
    refreshHealth();
    const id = setInterval(refreshHealth, 4000);
    return () => clearInterval(id);
  }, [refreshHealth]);

  const ingestEvent = useCallback((e) => {
    setEvents((prev) => [...prev.slice(-199), e]);
    if (e.level === 'letters' && e.data?.letters) {
      setLetters(e.data.letters);
    }
    if (e.message?.startsWith('Letter ') && e.data?.counter && e.data?.letter) {
      setLetters((prev) => {
        const next = [...prev];
        const i = e.data.counter - 1;
        if (next[i] == null) next[i] = e.data.letter;
        return next;
      });
    }
    if (e.message?.startsWith('Recovered letter') && e.data?.counter && e.data?.letter) {
      setLetters((prev) => {
        const next = [...prev];
        next[e.data.counter - 1] = e.data.letter;
        return next;
      });
    }
    if (e.level === 'state' && e.data) {
      setRun((prev) => (prev ? { ...prev, ...e.data } : prev));
    }
  }, []);

  const attach = useCallback(
    (runId) => {
      if (unsubRef.current) unsubRef.current();
      if (pollRef.current) clearInterval(pollRef.current);

      unsubRef.current = api.streamRun(runId, ingestEvent);

      pollRef.current = setInterval(async () => {
        try {
          const { run: latest } = await api.getRun(runId);
          setRun(latest);
          const last = latest.rounds?.[latest.rounds.length - 1];
          if (last?.letters?.some(Boolean)) setLetters(last.letters);
          if (latest.status !== 'running') {
            setBusy(false);
            clearInterval(pollRef.current);
          }
        } catch {
          /* ignore transient */
        }
      }, 1200);
    },
    [ingestEvent]
  );

  useEffect(() => {
    return () => {
      if (unsubRef.current) unsubRef.current();
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const start = useCallback(
    async (mode) => {
      setError(null);
      setBusy(true);
      setEvents([]);
      setLetters(emptyLetters());
      try {
        await refreshHealth();
        const fn = mode === 'submit' ? api.startSubmit : api.startTest;
        const { run: created } = await fn();
        setRun(created);
        attach(created.runId);
        return created;
      } catch (err) {
        setBusy(false);
        const tip =
          err.code === 'submission_in_progress'
            ? ' A remote submission is still finishing — wait up to a few minutes, then retry practice.'
            : err.code === 'backend_unreachable' || err.status === 0
              ? ' Keep backend running: cd backend && npm run dev'
              : '';
        setError(`${err.message}${tip}`);
        throw err;
      }
    },
    [attach, refreshHealth]
  );

  const stop = useCallback(async () => {
    if (!run?.runId) return;
    try {
      const { run: stopped } = await api.stopRun(run.runId);
      setRun(stopped);
      setBusy(false);
    } catch (err) {
      setError(err.message);
    }
  }, [run]);

  return {
    run,
    letters,
    events,
    busy,
    error,
    health,
    start,
    stop,
    refreshHealth,
  };
}
