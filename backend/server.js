/**
 * @file server.js
 * @description PID Simulation REST API — Express server
 *
 * Routes:
 *   GET  /api/systems          → list available plant models
 *   POST /api/simulate         → run single PID simulation
 *   POST /api/compare          → run 3-method comparison (Manual / ZN / Auto-tune)
 *   GET  /api/health           → health check
 */

'use strict';

const express = require('express');
const cors    = require('cors');
const { runPID, computeMetrics } = require('./pidController');
const { listSystems, getSystem } = require('./systems');

const app  = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ───────────────────────────────────────────────────────────────

app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:4173', 'http://127.0.0.1:5173'],
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
}));

app.use(express.json({ limit: '1mb' }));

// ─── Request logger ───────────────────────────────────────────────────────────

app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ─── Validation helpers ───────────────────────────────────────────────────────

/**
 * Validates and sanitises PID gain values from request body.
 * @param {Object} body
 * @returns {{ Kp: number, Ki: number, Kd: number, error: string|null }}
 */
function validateGains(body) {
  const Kp = parseFloat(body.Kp);
  const Ki = parseFloat(body.Ki);
  const Kd = parseFloat(body.Kd);

  if (!Number.isFinite(Kp) || Kp < 0 || Kp > 1000) {
    return { error: 'Kp must be a finite number in [0, 1000]' };
  }
  if (!Number.isFinite(Ki) || Ki < 0 || Ki > 500) {
    return { error: 'Ki must be a finite number in [0, 500]' };
  }
  if (!Number.isFinite(Kd) || Kd < 0 || Kd > 500) {
    return { error: 'Kd must be a finite number in [0, 500]' };
  }
  return { Kp, Ki, Kd, error: null };
}

// ─── Routes ───────────────────────────────────────────────────────────────────

/**
 * GET /api/health
 * Simple health check — useful for container liveness probes.
 */
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime() });
});

/**
 * GET /api/systems
 * Returns metadata about all available plant models.
 * Response: Array<{ id, name, subtitle, dt, steps, setpoint, description }>
 */
app.get('/api/systems', (_req, res) => {
  res.json({ systems: listSystems() });
});

/**
 * POST /api/simulate
 * Runs a single PID simulation for the specified system and gains.
 *
 * Request body:
 *   {
 *     systemId {string} - one of 'altitude' | 'temperature' | 'motor'
 *     Kp       {number}
 *     Ki       {number}
 *     Kd       {number}
 *     setpoint {number} [optional, defaults to system default]
 *   }
 *
 * Response:
 *   {
 *     system  {Object} - system metadata
 *     gains   {Object} - { Kp, Ki, Kd }
 *     data    {Array}  - time-series from runPID()
 *     metrics {Object} - from computeMetrics()
 *   }
 */
app.post('/api/simulate', (req, res) => {
  const { systemId } = req.body;

  const system = getSystem(systemId);
  if (!system) {
    return res.status(400).json({ error: `Unknown system: "${systemId}". Valid: altitude, temperature, motor` });
  }

  const { Kp, Ki, Kd, error: gainError } = validateGains(req.body);
  if (gainError) return res.status(400).json({ error: gainError });

  const setpoint = Number.isFinite(parseFloat(req.body.setpoint))
    ? parseFloat(req.body.setpoint)
    : system.setpoint;

  try {
    const data = runPID({
      Kp, Ki, Kd,
      setpoint,
      steps:        system.steps,
      dt:           system.dt,
      plantUpdate:  system.update.bind(system),
      initialState: { ...system.initialState },
    });

    const metrics = computeMetrics(data, setpoint);

    return res.json({
      system:  { id: system.id, name: system.name, subtitle: system.subtitle },
      gains:   { Kp, Ki, Kd },
      setpoint,
      data,
      metrics,
    });
  } catch (err) {
    console.error('Simulation error:', err);
    return res.status(500).json({ error: 'Simulation failed: ' + err.message });
  }
});

/**
 * POST /api/compare
 * Runs three PID configurations against the same system and returns all results.
 *
 * Methods compared:
 *   1. Manual    — user-supplied Kp/Ki/Kd
 *   2. Ziegler-Nichols — computed from system's Ku/Tu (classic PID formulas)
 *   3. Auto-tune — simple heuristic baseline (Kp=2, Ki=0.5, Kd=1)
 *
 * Ziegler-Nichols PID formulas (classic):
 *   Kp = 0.6 · Ku
 *   Ki = 1.2 · Ku / Tu
 *   Kd = 0.075 · Ku · Tu
 *
 * Ultimate gain / period per system:
 *   altitude:    Ku=8,  Tu=3.2
 *   temperature: Ku=4,  Tu=12
 *   motor:       Ku=15, Tu=0.8
 *
 * Request body: same as /api/simulate
 * Response:
 *   {
 *     system     {Object}
 *     setpoint   {number}
 *     methods: [
 *       { method, gains, data, metrics }  × 3
 *     ]
 *   }
 */

/** Ziegler-Nichols parameters per system */
const ZN_PARAMS = {
  altitude:    { Ku: 8,  Tu: 3.2  },
  temperature: { Ku: 4,  Tu: 12   },
  motor:       { Ku: 15, Tu: 0.8  },
};

/**
 * Computes classic Ziegler-Nichols PID gains from Ku and Tu.
 * @param {number} Ku - Ultimate gain
 * @param {number} Tu - Oscillation period (seconds)
 * @returns {{ Kp: number, Ki: number, Kd: number }}
 */
function zieglerNicholsGains(Ku, Tu) {
  return {
    Kp: parseFloat((0.6  * Ku).toFixed(4)),
    Ki: parseFloat((1.2  * Ku / Tu).toFixed(4)),
    Kd: parseFloat((0.075 * Ku * Tu).toFixed(4)),
  };
}

app.post('/api/compare', (req, res) => {
  const { systemId } = req.body;

  const system = getSystem(systemId);
  if (!system) {
    return res.status(400).json({ error: `Unknown system: "${systemId}"` });
  }

  const { Kp, Ki, Kd, error: gainError } = validateGains(req.body);
  if (gainError) return res.status(400).json({ error: gainError });

  const setpoint = Number.isFinite(parseFloat(req.body.setpoint))
    ? parseFloat(req.body.setpoint)
    : system.setpoint;

  const znParam = ZN_PARAMS[systemId] || { Ku: 5, Tu: 2 };
  const znGains = zieglerNicholsGains(znParam.Ku, znParam.Tu);

  const configurations = [
    { method: 'Manual',          gains: { Kp, Ki, Kd } },
    { method: 'Ziegler-Nichols', gains: znGains },
    { method: 'Auto-tune',       gains: { Kp: 2, Ki: 0.5, Kd: 1 } },
  ];

  try {
    const results = configurations.map(({ method, gains: g }) => {
      const data    = runPID({
        Kp: g.Kp, Ki: g.Ki, Kd: g.Kd,
        setpoint,
        steps:        system.steps,
        dt:           system.dt,
        plantUpdate:  system.update.bind(system),
        initialState: { ...system.initialState },
      });
      const metrics = computeMetrics(data, setpoint);
      return { method, gains: g, data, metrics };
    });

    // Sort methods by ITAE ascending (lower = better) for table ranking
    results.sort((a, b) => a.metrics.itae - b.metrics.itae);
    // Mark the best method
    if (results.length > 0) results[0].isBest = true;

    return res.json({
      system:   { id: system.id, name: system.name, subtitle: system.subtitle },
      setpoint,
      methods:  results,
    });
  } catch (err) {
    console.error('Comparison error:', err);
    return res.status(500).json({ error: 'Comparison failed: ' + err.message });
  }
});

// ─── 404 handler ─────────────────────────────────────────────────────────────

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ─── Global error handler ─────────────────────────────────────────────────────

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start server ─────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n╔════════════════════════════════════════╗`);
  console.log(`║  PID Simulator API  →  port ${PORT}       ║`);
  console.log(`╚════════════════════════════════════════╝\n`);
  console.log('Available routes:');
  console.log(`  GET  http://localhost:${PORT}/api/health`);
  console.log(`  GET  http://localhost:${PORT}/api/systems`);
  console.log(`  POST http://localhost:${PORT}/api/simulate`);
  console.log(`  POST http://localhost:${PORT}/api/compare\n`);
});

module.exports = app;
