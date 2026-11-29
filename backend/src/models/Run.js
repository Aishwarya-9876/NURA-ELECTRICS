const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    level: { type: String, default: 'info' },
    message: String,
    data: mongoose.Schema.Types.Mixed,
  },
  { _id: false }
);

const roundSchema = new mongoose.Schema(
  {
    roundId: String,
    roundNumber: Number,
    case: Number,
    type: String,
    status: String,
    answer: String,
    letters: [String],
    recoveryCalls: { type: Number, default: 0 },
    extraPings: { type: Number, default: 0 },
    feedback: mongoose.Schema.Types.Mixed,
    events: [eventSchema],
  },
  { _id: false }
);

const runSchema = new mongoose.Schema(
  {
    runId: { type: String, required: true, unique: true, index: true },
    mode: { type: String, enum: ['test', 'submit'], required: true },
    status: {
      type: String,
      enum: ['running', 'passed', 'failed', 'error', 'interrupted'],
      default: 'running',
    },
    submissionId: String,
    rounds: [roundSchema],
    result: mongoose.Schema.Types.Mixed,
    startedAt: { type: Date, default: Date.now },
    finishedAt: Date,
    error: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Run', runSchema);
