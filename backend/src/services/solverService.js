const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const { startTest, startSubmit, postAnswer } = require('./interviewApi');
const WsClient = require('./wsClient');
const RoundSolver = require('./roundSolver');
const runStore = require('./runStore');

/**
 * Orchestrates practice (1 round) and submission (10 rounds) sessions.
 * Emits live events to SSE subscribers via runStore.
 */
class SolverService {
  constructor() {
    this.activeControllers = new Map(); // runId -> AbortController
  }

  assertToken() {
    if (!config.token || config.token === 'your_token_here') {
      const err = new Error('Set TOKEN in backend/.env');
      err.status = 400;
      err.code = 'missing_token';
      throw err;
    }
  }

  async startRun(mode) {
    this.assertToken();

    // Only one local solver at a time
    for (const [id, ctrl] of this.activeControllers) {
      const run = await runStore.get(id);
      if (run && run.status === 'running') {
        const err = new Error(`A local run is already active (${id})`);
        err.status = 409;
        err.code = 'local_run_in_progress';
        throw err;
      }
      this.activeControllers.delete(id);
      ctrl.abort();
    }

    // Hit the interview API first so 409/403 surface to the UI immediately
    let bootstrap;
    try {
      bootstrap = mode === 'submit' ? await startSubmit() : await startTest();
    } catch (err) {
      err.status = err.status || 502;
      throw err;
    }

    const runId = uuidv4();
    const controller = new AbortController();
    this.activeControllers.set(runId, controller);

    const run = {
      runId,
      mode,
      status: 'running',
      submissionId: bootstrap.submission_id || null,
      rounds: [],
      result: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      error: null,
      events: [],
    };

    await runStore.create(run);
    runStore.emit(runId, {
      level: 'info',
      message: `Starting ${mode} run`,
      data: { runId, mode, submissionId: run.submissionId },
    });

    setImmediate(() => {
      this._execute(runId, mode, controller.signal, bootstrap).catch(async (err) => {
        runStore.emit(runId, {
          level: 'error',
          message: err.message,
          data: { code: err.code, status: err.status },
        });
        await runStore.update(runId, {
          status: 'error',
          error: err.message,
          finishedAt: new Date().toISOString(),
        });
        this.activeControllers.delete(runId);
      });
    });

    return runStore.get(runId);
  }

  async _execute(runId, mode, signal, bootstrap) {
    const ws = new WsClient({
      onEvent: (e) => runStore.emit(runId, e),
    });

    try {
      if (mode === 'test') {
        await this._playRound(runId, ws, bootstrap.round, 1, signal, 'open');
        await runStore.update(runId, {
          status: (await this._lastRoundPassed(runId)) ? 'passed' : 'failed',
          finishedAt: new Date().toISOString(),
        });
      } else {
        let round = bootstrap.round;
        let roundNumber = round.round_number || 1;

        while (round && !signal.aborted) {
          const type = round.type || (roundNumber <= 5 ? 'open' : 'hidden');
          const answerResult = await this._playRound(runId, ws, round, roundNumber, signal, type);

          if (answerResult.submission_complete) {
            await runStore.update(runId, {
              status: answerResult.result && answerResult.result.overall === 'passed' ? 'passed' : 'failed',
              result: answerResult.result,
              finishedAt: new Date().toISOString(),
            });
            break;
          }

          round = answerResult.next_round;
          roundNumber = round ? round.round_number : roundNumber + 1;
        }

        const current = await runStore.get(runId);
        if (current && current.status === 'running') {
          await runStore.update(runId, {
            status: 'interrupted',
            finishedAt: new Date().toISOString(),
          });
        }
      }
    } finally {
      ws.close();
      this.activeControllers.delete(runId);
      runStore.emit(runId, { level: 'info', message: 'Run finished' });
    }
  }

  async _lastRoundPassed(runId) {
    const run = await runStore.get(runId);
    if (!run || !run.rounds.length) return false;
    return run.rounds[run.rounds.length - 1].status === 'passed';
  }

  async _playRound(runId, ws, roundMeta, roundNumber, signal, type) {
    const roundId = roundMeta.round_id;
    runStore.emit(runId, {
      level: 'info',
      message: `Round ${roundNumber} started`,
      data: { roundId, case: roundMeta.case, type, deadline: roundMeta.deadline },
    });

    const roundRecord = {
      roundId,
      roundNumber,
      case: roundMeta.case,
      type,
      status: 'running',
      answer: '',
      letters: Array(30).fill(null),
      recoveryCalls: 0,
      extraPings: 0,
      feedback: null,
      events: [],
    };
    await runStore.pushRound(runId, roundRecord);

    const solver = new RoundSolver({
      ws,
      round: roundMeta,
      signal,
      onEvent: (e) => {
        runStore.emit(runId, e);
        runStore.pushRoundEvent(runId, roundId, e);
      },
    });

    let snapshot;
    try {
      snapshot = await solver.solve();
    } catch (err) {
      snapshot = err.snapshot || solver.snapshot();
      runStore.emit(runId, {
        level: 'error',
        message: `Solve error: ${err.message}`,
        data: { code: err.code, missing: err.missing },
      });
    }

    // Keep positional fidelity — never strip gaps (that shifts later letters left)
    const raw = String(snapshot.answer || '')
      .toUpperCase()
      .replace(/[^A-Z?]/g, '')
      .slice(0, 30);
    const padded = (raw + '??????????????????????????????').slice(0, 30);

    runStore.emit(runId, {
      level: 'info',
      message: `Submitting answer for round ${roundNumber}`,
      data: { answer: padded, recoveryCalls: snapshot.recoveryCalls, extraPings: snapshot.extraPings },
    });

    let result;
    try {
      result = await postAnswer(roundId, padded);
    } catch (err) {
      await runStore.patchRound(runId, roundId, {
        status: 'failed',
        answer: padded,
        letters: snapshot.letters,
        recoveryCalls: snapshot.recoveryCalls,
        extraPings: snapshot.extraPings,
        feedback: { error: err.code || err.message, data: err.data },
      });
      throw err;
    }

    const passed = result.passed === true || result.status === 'passed';
    await runStore.patchRound(runId, roundId, {
      status: passed ? 'passed' : 'failed',
      answer: padded,
      letters: snapshot.letters,
      recoveryCalls: snapshot.recoveryCalls,
      extraPings: snapshot.extraPings,
      feedback: result.feedback || null,
    });

    runStore.emit(runId, {
      level: passed ? 'info' : 'warn',
      message: `Round ${roundNumber} ${passed ? 'PASSED' : 'FAILED'}`,
      data: {
        status: result.status,
        feedback: result.feedback,
        nextRound: result.next_round ? result.next_round.round_id : null,
      },
    });

    // Live letter board update
    runStore.emit(runId, {
      level: 'letters',
      message: 'letters',
      data: { letters: snapshot.letters, roundId, roundNumber },
    });

    return result;
  }

  async stopRun(runId) {
    const ctrl = this.activeControllers.get(runId);
    if (ctrl) ctrl.abort();
    await runStore.update(runId, {
      status: 'interrupted',
      finishedAt: new Date().toISOString(),
    });
    return runStore.get(runId);
  }

  getRun(runId) {
    return runStore.get(runId);
  }

  listRuns() {
    return runStore.list();
  }

  subscribe(runId, listener) {
    return runStore.subscribe(runId, listener);
  }
}

module.exports = new SolverService();
