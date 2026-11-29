const express = require('express');
const solverController = require('../controllers/solverController');

const router = express.Router();

router.get('/health', solverController.health);
router.post('/test', solverController.startTest);
router.post('/submit', solverController.startSubmit);
router.get('/runs', solverController.listRuns);
router.get('/runs/:runId', solverController.getRun);
router.post('/runs/:runId/stop', solverController.stopRun);
router.get('/runs/:runId/stream', solverController.streamRun);

module.exports = router;
