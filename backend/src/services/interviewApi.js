const config = require('../config');

async function apiRequest(path, { method = 'GET', body, query } = {}) {
  const url = new URL(path, config.baseUrl);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    });
  }

  const headers = {
    Authorization: `Bearer ${config.token}`,
    Accept: 'application/json',
  };

  const init = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, init);
  } catch (networkErr) {
    const err = new Error(networkErr.message || 'fetch failed');
    err.status = 0;
    err.code = 'network_error';
    err.cause = networkErr;
    throw err;
  }

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!res.ok) {
    const err = new Error((data && data.message) || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data && data.error;
    err.data = data;
    throw err;
  }

  return data;
}

function startTest() {
  return apiRequest('/test', { method: 'POST' });
}

function startSubmit() {
  return apiRequest('/submit', { method: 'POST' });
}

function recoverLetter(roundId, counter) {
  return apiRequest('/messages', {
    method: 'GET',
    query: { round_id: roundId, counter },
  });
}

function postAnswer(roundId, answer) {
  return apiRequest('/round/answer', {
    method: 'POST',
    body: { round_id: roundId, answer },
  });
}

module.exports = {
  apiRequest,
  startTest,
  startSubmit,
  recoverLetter,
  postAnswer,
};
