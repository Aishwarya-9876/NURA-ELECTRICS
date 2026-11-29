const { EventEmitter } = require('events');
const Run = require('../models/Run');
const { isDbConnected } = require('../config/db');

/**
 * Dual store: MongoDB when available, otherwise in-memory Map.
 * Also fans out live events for SSE.
 */
class RunStore {
  constructor() {
    this.memory = new Map();
    this.bus = new EventEmitter();
    this.bus.setMaxListeners(100);
  }

  getSync(runId) {
    return this.memory.get(runId) || null;
  }

  async create(run) {
    this.memory.set(run.runId, { ...run, events: run.events || [] });
    if (isDbConnected()) {
      try {
        await Run.create(run);
      } catch (err) {
        console.warn('[runStore] create failed:', err.message);
      }
    }
    return this.memory.get(run.runId);
  }

  async get(runId) {
    if (this.memory.has(runId)) return this.memory.get(runId);
    if (isDbConnected()) {
      const doc = await Run.findOne({ runId }).lean();
      if (doc) {
        this.memory.set(runId, doc);
        return doc;
      }
    }
    return null;
  }

  async list() {
    if (isDbConnected()) {
      try {
        const docs = await Run.find().sort({ createdAt: -1 }).limit(50).lean();
        return docs;
      } catch {
        /* fall through */
      }
    }
    return [...this.memory.values()].sort(
      (a, b) => new Date(b.startedAt) - new Date(a.startedAt)
    );
  }

  async update(runId, patch) {
    const current = this.memory.get(runId) || (await this.get(runId));
    if (!current) return null;
    const next = { ...current, ...patch };
    this.memory.set(runId, next);
    if (isDbConnected()) {
      try {
        await Run.findOneAndUpdate({ runId }, { $set: patch }, { new: true });
      } catch (err) {
        console.warn('[runStore] update failed:', err.message);
      }
    }
    this.emit(runId, { level: 'state', message: 'run_updated', data: patch });
    return next;
  }

  async pushRound(runId, round) {
    const current = await this.get(runId);
    if (!current) return null;
    current.rounds = current.rounds || [];
    current.rounds.push(round);
    this.memory.set(runId, current);
    if (isDbConnected()) {
      try {
        await Run.findOneAndUpdate({ runId }, { $push: { rounds: round } });
      } catch (err) {
        console.warn('[runStore] pushRound failed:', err.message);
      }
    }
    this.emit(runId, { level: 'state', message: 'round_added', data: round });
    return current;
  }

  async patchRound(runId, roundId, patch) {
    const current = await this.get(runId);
    if (!current) return null;
    current.rounds = (current.rounds || []).map((r) =>
      r.roundId === roundId ? { ...r, ...patch } : r
    );
    this.memory.set(runId, current);
    if (isDbConnected()) {
      try {
        const doc = await Run.findOne({ runId });
        if (doc) {
          const idx = doc.rounds.findIndex((r) => r.roundId === roundId);
          if (idx >= 0) {
            Object.assign(doc.rounds[idx], patch);
            await doc.save();
          }
        }
      } catch (err) {
        console.warn('[runStore] patchRound failed:', err.message);
      }
    }
    this.emit(runId, { level: 'state', message: 'round_updated', data: { roundId, ...patch } });
    return current;
  }

  async pushRoundEvent(runId, roundId, event) {
    const current = await this.get(runId);
    if (!current) return;
    const round = (current.rounds || []).find((r) => r.roundId === roundId);
    if (round) {
      round.events = round.events || [];
      round.events.push(event);
    }
    current.events = current.events || [];
    current.events.push(event);
    // Cap memory growth
    if (current.events.length > 2000) current.events.splice(0, current.events.length - 1500);
  }

  emit(runId, event) {
    const enriched = { ...event, runId, at: event.at || new Date().toISOString() };
    const current = this.memory.get(runId);
    if (current) {
      current.events = current.events || [];
      current.events.push(enriched);
    }
    this.bus.emit(`run:${runId}`, enriched);
    this.bus.emit('run:*', enriched);
  }

  subscribe(runId, listener) {
    const key = `run:${runId}`;
    this.bus.on(key, listener);
    return () => this.bus.off(key, listener);
  }
}

module.exports = new RunStore();
