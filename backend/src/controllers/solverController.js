const solverService = require('../services/solverService');

async function startTest(req, res, next) {
  try {
    const run = await solverService.startRun('test');
    res.status(201).json({ success: true, run });
  } catch (err) {
    next(err);
  }
}

async function startSubmit(req, res, next) {
  try {
    const run = await solverService.startRun('submit');
    res.status(201).json({ success: true, run });
  } catch (err) {
    next(err);
  }
}

async function getRun(req, res, next) {
  try {
    const run = await solverService.getRun(req.params.runId);
    if (!run) return res.status(404).json({ error: 'not_found', message: 'Run not found' });
    res.json({ success: true, run });
  } catch (err) {
    next(err);
  }
}

async function listRuns(req, res, next) {
  try {
    const runs = await solverService.listRuns();
    res.json({ success: true, runs });
  } catch (err) {
    next(err);
  }
}

async function stopRun(req, res, next) {
  try {
    const run = await solverService.stopRun(req.params.runId);
    if (!run) return res.status(404).json({ error: 'not_found', message: 'Run not found' });
    res.json({ success: true, run });
  } catch (err) {
    next(err);
  }
}

function streamRun(req, res, next) {
  try {
    const { runId } = req.params;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    send({ level: 'info', message: 'SSE connected', runId });

    // Replay recent events
    solverService.getRun(runId).then((run) => {
      if (run && run.events) {
        run.events.slice(-100).forEach(send);
      }
    });

    const unsubscribe = solverService.subscribe(runId, send);

    const heartbeat = setInterval(() => {
      res.write(`: ping\n\n`);
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  } catch (err) {
    next(err);
  }
}

async function health(req, res) {
  res.json({
    ok: true,
    tokenConfigured: Boolean(process.env.TOKEN && process.env.TOKEN !== 'your_token_here'),
    baseUrl: process.env.BASE_URL,
  });
}

module.exports = {
  startTest,
  startSubmit,
  getRun,
  listRuns,
  stopRun,
  streamRun,
  health,
};
