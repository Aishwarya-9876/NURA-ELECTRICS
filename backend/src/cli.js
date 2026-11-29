/**
 * Headless CLI for practice / submission without the UI.
 * Usage: node src/cli.js test | submit
 */
const config = require('./config');
const { connectDB } = require('./config/db');
const solverService = require('./services/solverService');

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const mode = (process.argv[2] || 'test').toLowerCase();
  if (!['test', 'submit'].includes(mode)) {
    console.error('Usage: node src/cli.js [test|submit]');
    process.exit(1);
  }

  if (!config.token) {
    console.error('TOKEN missing in .env');
    process.exit(1);
  }

  await connectDB();
  const run = await solverService.startRun(mode);
  console.log(`Run started: ${run.runId} (${mode})`);

  const unsub = solverService.subscribe(run.runId, (e) => {
    const tag = (e.level || 'info').toUpperCase().padEnd(5);
    const extra = e.data ? ` ${JSON.stringify(e.data)}` : '';
    console.log(`[${tag}] ${e.message}${extra}`);
  });

  while (true) {
    const current = await solverService.getRun(run.runId);
    if (!current || current.status !== 'running') {
      console.log('\n=== FINAL ===');
      console.log(JSON.stringify(current, null, 2));
      unsub();
      process.exit(current && current.status === 'passed' ? 0 : 1);
    }
    await sleep(500);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
