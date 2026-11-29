const config = require('../config');
const { recoverLetter } = require('./interviewApi');

const LETTER_COUNT = config.letters;

/**
 * Sequential round solver.
 *
 * Never advances past counter N until letter N is known (via WS or recovery).
 * Waits long enough before recovery to avoid wasted calls (letter still in flight).
 */
class RoundSolver {
  constructor({ ws, round, onEvent, signal }) {
    this.ws = ws;
    this.round = round;
    this.roundId = round.round_id;
    this.onEvent = onEvent || (() => {});
    this.signal = signal;

    this.letters = Array(LETTER_COUNT).fill(null);
    this.source = Array(LETTER_COUNT).fill(null);
    this.assignedCount = 0;
    this.pingsSent = 0;
    this.recoveryCalls = 0;
    this.extraPings = 0;
  }

  log(level, message, data) {
    this.onEvent({
      level,
      message,
      data,
      roundId: this.roundId,
      at: new Date().toISOString(),
    });
  }

  throwIfAborted() {
    if (this.signal && this.signal.aborted) {
      const err = new Error('Round aborted');
      err.code = 'aborted';
      throw err;
    }
  }

  remainingMs() {
    if (!this.round.deadline) return 60_000;
    return Math.max(0, this.round.deadline - Date.now());
  }

  hasAll() {
    return this.letters.every((l) => l !== null);
  }

  answer() {
    return this.letters.map((l) => (l == null ? '?' : l)).join('');
  }

  snapshot() {
    return {
      letters: [...this.letters],
      answer: this.answer(),
      pingsSent: this.pingsSent,
      serverAssigned: this.assignedCount,
      recoveryCalls: this.recoveryCalls,
      extraPings: this.extraPings,
      filled: this.letters.filter(Boolean).length,
      complete: this.hasAll(),
    };
  }

  handleMessage(msg) {
    if (!msg || msg.round_id !== this.roundId) return;

    if (msg.type === 'letter') {
      const c = msg.counter;
      if (typeof c !== 'number' || c < 1 || c > LETTER_COUNT) return;

      this.assignedCount = Math.max(this.assignedCount, c);

      if (this.letters[c - 1] === null) {
        this.letters[c - 1] = String(msg.letter || '').toUpperCase();
        this.source[c - 1] = 'ws';
        this.log('info', `Letter ${c} via WS`, { counter: c, letter: this.letters[c - 1] });
      } else {
        this.log('debug', `Duplicate counter ${c} ignored`, { counter: c });
      }
      return;
    }

    if (msg.type === 'error') {
      if (msg.error === 'round_full') {
        this.extraPings += 1;
        this.assignedCount = LETTER_COUNT;
        this.log('error', 'round_full — extra ping counted', msg);
      } else {
        this.log('warn', `WS error: ${msg.error}`, msg);
      }
    }
  }

  async drain(ms) {
    this.throwIfAborted();
    if (ms <= 0) return;
    await this.ws.drain(ms, (msg) => this.handleMessage(msg));
  }

  async sleep(ms) {
    if (ms <= 0) return;
    await new Promise((r) => setTimeout(r, ms));
  }

  async ensureWs() {
    try {
      await this.ws.ensureOpen();
    } catch {
      await this.ws.connect();
    }
  }

  /** Keep draining until letter arrives or timeout elapses. */
  async waitForLetter(counter, ms) {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      if (this.letters[counter - 1] !== null) return true;
      await this.drain(Math.min(120, deadline - Date.now()));
    }
    return this.letters[counter - 1] !== null;
  }

  /**
   * @returns {'ok'|'not_received'|'expired'|'error'|'skipped'}
   */
  async recover(counter, { retries = 2 } = {}) {
    this.throwIfAborted();
    if (this.letters[counter - 1] !== null) return 'skipped';

    // Long pre-wait — wasted if the letter is still on the wire
    await this.waitForLetter(counter, config.preRecoveryWaitMs);
    if (this.letters[counter - 1] !== null) return 'skipped';

    let lastStatus = 'error';

    for (let attempt = 1; attempt <= retries; attempt++) {
      this.throwIfAborted();
      if (this.letters[counter - 1] !== null) return 'skipped';

      // Final micro-drain right before burning the call
      await this.drain(200);
      if (this.letters[counter - 1] !== null) return 'skipped';

      this.recoveryCalls += 1;
      this.log('info', `Recovery call for counter ${counter}`, { counter, attempt });

      try {
        const data = await recoverLetter(this.roundId, counter);
        const letter = String(data.letter || '').toUpperCase();
        if (this.letters[counter - 1] === null) {
          this.letters[counter - 1] = letter;
          this.source[counter - 1] = 'recovery';
        }
        this.assignedCount = Math.max(this.assignedCount, counter);
        this.log('info', `Recovered letter ${counter}`, { counter, letter });
        return 'ok';
      } catch (err) {
        lastStatus =
          err.status === 404
            ? 'not_received'
            : err.status === 410
              ? 'expired'
              : 'error';

        this.log('warn', `Recovery attempt ${attempt} failed for ${counter}`, {
          counter,
          code: err.code,
          status: err.status,
          message: err.message,
        });

        if (err.status === 404 || err.status === 410 || err.status === 409) {
          return lastStatus;
        }

        await this.waitForLetter(counter, 250 * attempt);
        if (this.letters[counter - 1] !== null) return 'skipped';
      }
    }

    return lastStatus;
  }

  async obtain(target, attempt = 1) {
    this.throwIfAborted();
    if (this.letters[target - 1] !== null) return;
    if (attempt > 4) {
      const err = new Error(`Gave up obtaining counter ${target}`);
      err.code = 'stuck';
      throw err;
    }

    // Already assigned (disconnect / prior ping) — wait hard, then recover once
    if (this.assignedCount >= target) {
      await this.waitForLetter(target, config.delayDrainMs + config.preRecoveryWaitMs);
      if (this.letters[target - 1] !== null) return;
      const status = await this.recover(target);
      if (this.letters[target - 1] !== null) return;
      if (status === 'expired') {
        const err = new Error(`Counter ${target} expired before recovery`);
        err.code = 'expired';
        throw err;
      }
      if (status !== 'not_received') return;
      // fall through to ping if belief was wrong
    }

    if (this.assignedCount >= LETTER_COUNT) {
      await this.waitForLetter(target, config.finalDrainMs);
      if (this.letters[target - 1] !== null) return;
      await this.recover(target);
      return;
    }

    await this.ensureWs();
    const expected = this.assignedCount + 1;
    await this.ws.sendPing(`ping ${expected}`);
    this.pingsSent += 1;
    this.log('debug', `Ping sent (#${this.pingsSent})`, {
      pingsSent: this.pingsSent,
      expected,
      target,
    });

    await this.drain(config.responseWaitMs);

    let disconnected = !this.ws.ws || this.ws.ws.readyState !== 1;
    if (disconnected) {
      this.log('warn', 'Disconnect after ping', { expected, target });
      // Server often counted the ping; late letter may arrive on the new socket
      this.assignedCount = Math.max(this.assignedCount, expected);
      await this.sleep(200);
      try {
        await this.ws.connect();
      } catch {
        await this.sleep(300);
        await this.ws.connect();
      }
      // Late letters are routed to the newest connection — wait generously
      await this.waitForLetter(target, config.delayDrainMs + 800);
    } else {
      await this.waitForLetter(target, config.delayDrainMs);
    }

    if (this.letters[target - 1] !== null) return;

    // Later counter seen ⇒ ours was assigned but dropped
    if (this.assignedCount > target) {
      this.assignedCount = Math.max(this.assignedCount, expected);
      await this.waitForLetter(target, config.preRecoveryWaitMs);
      if (this.letters[target - 1] !== null) return;
      await this.recover(target);
      return;
    }

    // Still nothing — one recovery (covers drop + counted-disconnect)
    const status = await this.recover(expected);
    if (this.letters[target - 1] !== null) return;

    if (status === 'not_received') {
      this.log('warn', `Ping for ${expected} was not counted — retrying`, {
        expected,
        attempt,
      });
      // Undo optimistic assign from disconnect path
      if (this.assignedCount === expected) {
        this.assignedCount = expected - 1;
      }
      return this.obtain(target, attempt + 1);
    }

    if (status === 'ok' || status === 'skipped') return;

    // Transient recovery failure — drain then one last recover
    await this.waitForLetter(target, config.finalDrainMs);
    if (this.letters[target - 1] !== null) return;
    this.assignedCount = Math.max(this.assignedCount, expected);
    await this.recover(target, { retries: 3 });
  }

  async solve() {
    this.log('info', 'Round solve started', {
      roundId: this.roundId,
      deadline: this.round.deadline,
      remainingMs: this.remainingMs(),
    });

    await this.ws.connect();
    this.ws.clearQueue();

    for (let n = 1; n <= LETTER_COUNT; n++) {
      this.throwIfAborted();
      if (this.remainingMs() < 1500) break;
      if (this.letters[n - 1] !== null) continue;

      await this.obtain(n);

      if (this.letters[n - 1] === null) {
        this.log('error', `Failed to obtain letter ${n}`, this.snapshot());
        break;
      }
    }

    if (!this.hasAll()) {
      await this.drain(config.finalDrainMs);
      for (let n = 1; n <= LETTER_COUNT; n++) {
        if (this.letters[n - 1] === null && this.assignedCount - n < 5) {
          await this.recover(n, { retries: 3 });
        }
      }
    }

    if (!this.hasAll()) {
      const missing = this.letters
        .map((l, i) => (l === null ? i + 1 : null))
        .filter(Boolean);
      const err = new Error(`Incomplete letters: missing ${missing.join(',')}`);
      err.code = 'incomplete';
      err.missing = missing;
      err.snapshot = this.snapshot();
      throw err;
    }

    this.log('info', 'Round complete — all letters collected', this.snapshot());
    return this.snapshot();
  }
}

module.exports = RoundSolver;
