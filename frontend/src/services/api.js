const API_BASE = import.meta.env.VITE_API_BASE || '/api';

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
  } catch {
    const err = new Error(
      'Cannot reach backend. Start it with: cd backend && npm run dev (port 5000).'
    );
    err.code = 'backend_unreachable';
    err.status = 0;
    throw err;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.code = data.error;
    err.status = res.status;
    throw err;
  }
  return data;
}

export function getHealth() {
  return request('/health');
}

export function startTest() {
  return request('/test', { method: 'POST' });
}

export function startSubmit() {
  return request('/submit', { method: 'POST' });
}

export function getRun(runId) {
  return request(`/runs/${runId}`);
}

export function listRuns() {
  return request('/runs');
}

export function stopRun(runId) {
  return request(`/runs/${runId}/stop`, { method: 'POST' });
}

export function streamRun(runId, onEvent) {
  const es = new EventSource(`${API_BASE}/runs/${runId}/stream`);
  es.onmessage = (ev) => {
    try {
      onEvent(JSON.parse(ev.data));
    } catch {
      /* ignore */
    }
  };
  es.onerror = () => {
    /* browser will retry; UI polls as fallback */
  };
  return () => es.close();
}
