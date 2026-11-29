const WebSocket = require('ws');
const config = require('../config');

/**
 * Persistent WebSocket client for the interview API.
 * Every outbound message is a ping. Inbound letter/error frames are queued.
 */
class WsClient {
  constructor({ onEvent } = {}) {
    this.onEvent = onEvent || (() => {});
    this.ws = null;
    this.queue = [];
    this.waiters = [];
    this.connecting = null;
    this.closedByUs = false;
    this.generation = 0;
  }

  emit(level, message, data) {
    this.onEvent({ level, message, data, at: new Date().toISOString() });
  }

  async connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.connecting) return this.connecting;

    this.connecting = new Promise((resolve, reject) => {
      this.closedByUser = false;
      const gen = ++this.generation;
      const ws = new WebSocket(config.wsUrl);

      const fail = (err) => {
        if (this.connecting) {
          this.connecting = null;
          reject(err);
        }
      };

      ws.on('open', () => {
        this.ws = ws;
        this.connecting = null;
        this.emit('info', 'WebSocket connected');
        resolve();
      });

      ws.on('message', (raw) => {
        if (gen !== this.generation) return;
        let msg;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          this.emit('warn', 'Non-JSON WS frame ignored', { raw: String(raw).slice(0, 200) });
          return;
        }
        this._push(msg);
      });

      ws.on('close', (code, reason) => {
        if (gen !== this.generation) return;
        this.emit('warn', 'WebSocket closed', {
          code,
          reason: reason ? reason.toString() : '',
        });
        this.ws = null;
        if (!this.closedByUser && code === 1011) {
          // Injected fault — reconnect lazily on next send/drain
        }
      });

      ws.on('error', (err) => {
        this.emit('error', 'WebSocket error', { message: err.message });
        fail(err);
      });
    });

    return this.connecting;
  }

  _push(msg) {
    if (this.waiters.length) {
      const waiter = this.waiters.shift();
      clearTimeout(waiter.timer);
      waiter.resolve(msg);
      return;
    }
    this.queue.push(msg);
  }

  async ensureOpen() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      await this.connect();
    }
  }

  async sendPing(payload = 'ping') {
    await this.ensureOpen();
    this.ws.send(payload);
  }

  /**
   * Wait up to `ms` for the next WS message. Returns null on timeout.
   */
  async nextMessage(ms) {
    if (this.queue.length) return this.queue.shift();

    await this.ensureOpen().catch(() => null);
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      await new Promise((r) => setTimeout(r, Math.min(ms, 200)));
      if (this.queue.length) return this.queue.shift();
      return null;
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.timer === timer);
        if (idx >= 0) this.waiters.splice(idx, 1);
        resolve(this.queue.length ? this.queue.shift() : null);
      }, ms);

      this.waiters.push({ resolve, timer });
    });
  }

  /**
   * Drain messages for `ms` milliseconds, invoking handler for each.
   */
  async drain(ms, handler) {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      const remaining = deadline - Date.now();
      const msg = await this.nextMessage(remaining);
      if (!msg) break;
      if (handler) await handler(msg);
    }
  }

  clearQueue() {
    this.queue = [];
  }

  close() {
    this.closedByUser = true;
    this.waiters.forEach((w) => {
      clearTimeout(w.timer);
      w.resolve(null);
    });
    this.waiters = [];
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        /* ignore */
      }
    }
    this.ws = null;
  }
}

module.exports = WsClient;
