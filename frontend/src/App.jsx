/**
 * @file App.jsx
 * @description Root application component — Industrial PID Control Room layout.
 *
 * Three-column layout:
 *   LEFT  (280px): SystemSelector + PIDSliders + setpoint + run/reset buttons
 *   CENTER (flex): RealtimeChart (main view)
 *   RIGHT (320px): MetricsPanel + ComparisonPanel
 */

import React, { useState, useCallback, useEffect } from 'react';
import SystemSelector  from './components/SystemSelector.jsx';
import PIDSliders      from './components/PIDSliders.jsx';
import RealtimeChart   from './components/RealtimeChart.jsx';
import MetricsPanel    from './components/MetricsPanel.jsx';
import ComparisonPanel from './components/ComparisonPanel.jsx';
import { useSimulation } from './hooks/useSimulation.js';
import axios from 'axios';

/**
 * Default PID gains and setpoints per system.
 *
 * Gains are tuned to produce stable, visually informative step responses
 * with dt=0.05s Euler discretization:
 *
 * Altitude (2nd order integrating, slow):
 *   - Kp=1.2 gives strong proportional push
 *   - Kd=2.5 provides essential derivative damping for the double integrator
 *   - Ki=0.1 eliminates steady-state bias without windup
 *
 * Temperature (1st order with delay, medium):
 *   - Conservative Kp/Ki to avoid windup through the τ=10s lag
 *
 * Motor (1st order, fast, high gain K=100):
 *   - Kp must be very small (Kp*1000 must stay << output limit of 200)
 *   - Ki=0.1 drives integral to u_ss=10 at saturation (100*10=1000=setpoint)
 *   - Kd=0 avoids derivative kick amplification on large initial step error
 */
const SYSTEM_DEFAULTS = {
  altitude:    { Kp: 1.2,   Ki: 0.1,  Kd: 2.5,  setpoint: 100  },
  // Temperature: Ki≥1 required so integral saturation limit (±100)
  // provides u_ss = Ki×100 = 100 ≥ setpoint/K = 200/2 = 100
  temperature: { Kp: 0.5,   Ki: 1.0,  Kd: 2.0,  setpoint: 200  },
  motor:       { Kp: 0.001, Ki: 0.1,  Kd: 0.0,  setpoint: 1000 },
};

export default function App() {
  // ── Local state ─────────────────────────────────────────────────────────────
  const [systemId,  setSystemId]  = useState('altitude');
  const [gains,     setGains]     = useState(SYSTEM_DEFAULTS['altitude']);
  const [setpointStr, setSetpointStr] = useState(String(SYSTEM_DEFAULTS['altitude'].setpoint));
  const [backendOk, setBackendOk] = useState(null); // null=checking, true=ok, false=down

  // ── Simulation hook ──────────────────────────────────────────────────────────
  const {
    data,
    isRunning,
    isLoading,
    metrics,
    error,
    run,
    reset,
    runComparison,
    comparisonData,
    isComparing,
  } = useSimulation();

  // ── Backend health check on mount ───────────────────────────────────────────
  useEffect(() => {
    axios.get('/api/health', { timeout: 3000 })
      .then(() => setBackendOk(true))
      .catch(() => setBackendOk(false));
  }, []);

  // ── System change handler ────────────────────────────────────────────────────
  const handleSystemChange = useCallback((id) => {
    setSystemId(id);
    const defaults = SYSTEM_DEFAULTS[id];
    setGains({ Kp: defaults.Kp, Ki: defaults.Ki, Kd: defaults.Kd });
    setSetpointStr(String(defaults.setpoint));
    reset();
  }, [reset]);

  // ── Run simulation ───────────────────────────────────────────────────────────
  const handleRun = useCallback(() => {
    const sp = parseFloat(setpointStr);
    if (!Number.isFinite(sp)) return;
    run({ systemId, ...gains, setpoint: sp });
  }, [run, systemId, gains, setpointStr]);

  // ── Run comparison ───────────────────────────────────────────────────────────
  const handleCompare = useCallback(() => {
    const sp = parseFloat(setpointStr);
    if (!Number.isFinite(sp)) return;
    runComparison({ systemId, ...gains, setpoint: sp });
  }, [runComparison, systemId, gains, setpointStr]);

  // ── Keyboard shortcut: Enter = run ──────────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Enter' && !isLoading && !isRunning) handleRun();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleRun, isLoading, isRunning]);

  const isActive = isRunning || isLoading;
  const setpoint = parseFloat(setpointStr) || SYSTEM_DEFAULTS[systemId].setpoint;

  return (
    <div className="app-shell">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="app-header">
        <div className="header-wordmark">
          <div className="header-logo">PID</div>
          <div>
            <div className="header-title">Control Simulator</div>
            <div className="header-subtitle">Industrial Process Control Platform · v1.0</div>
          </div>
        </div>

        <div className="header-status">
          <div className={`status-dot${backendOk === false ? '' : ''}`}
               style={{ background: backendOk === false ? 'var(--color-red)' : 'var(--color-green)' }}
          />
          {backendOk === null   && 'CONNECTING…'}
          {backendOk === true   && 'API ONLINE'}
          {backendOk === false  && (
            <span style={{ color: 'var(--color-red)' }}>API OFFLINE — Start backend on :3001</span>
          )}
        </div>
      </header>

      {/* ── Main Layout ────────────────────────────────────────────────────── */}
      <main className="app-main">

        {/* LEFT COLUMN */}
        <aside className="sidebar-left">

          <SystemSelector selectedId={systemId} onChange={handleSystemChange} />

          <PIDSliders
            Kp={gains.Kp}
            Ki={gains.Ki}
            Kd={gains.Kd}
            onChange={setGains}
          />

          {/* Setpoint input */}
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Setpoint</span>
              <span className="panel-badge">Target</span>
            </div>
            <div className="setpoint-row">
              <span className="setpoint-label">Reference</span>
              <input
                type="number"
                className="setpoint-input"
                value={setpointStr}
                onChange={(e) => setSetpointStr(e.target.value)}
                onBlur={() => {
                  const v = parseFloat(setpointStr);
                  if (!Number.isFinite(v)) setSetpointStr(String(SYSTEM_DEFAULTS[systemId].setpoint));
                }}
                step="any"
                aria-label="Setpoint value"
              />
            </div>
          </div>

          {/* Error banner */}
          {error && (
            <div className="error-msg">
              ⚠ {error}
            </div>
          )}

          {/* Run / Reset buttons */}
          <button
            className={`btn-run${isActive ? ' running' : ''}`}
            onClick={handleRun}
            disabled={isActive}
            title="Run PID Simulation (Enter)"
          >
            {isLoading ? 'LOADING…' : isRunning ? 'SIMULATING…' : 'RUN SIMULATION'}
          </button>

          <button
            className="btn-secondary"
            onClick={reset}
            disabled={isActive}
          >
            Reset
          </button>

          {/* Gains info text */}
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            color: 'var(--color-text-muted)',
            lineHeight: 1.6,
            paddingBottom: '4px',
          }}>
            <div>dt = 0.05 s · 200 steps</div>
            <div>Anti-windup ±100</div>
            <div>Derivative filter N=20</div>
            <div style={{ marginTop: '4px', color: 'rgba(110,118,129,0.5)' }}>
              Press Enter to run
            </div>
          </div>

        </aside>

        {/* CENTER COLUMN */}
        <section className="center-column">
          <RealtimeChart
            data={data}
            isRunning={isRunning}
            setpoint={setpoint}
          />
        </section>

        {/* RIGHT COLUMN */}
        <aside className="sidebar-right">
          <MetricsPanel
            metrics={metrics}
            isLoading={isLoading}
          />

          <ComparisonPanel
            comparisonData={comparisonData}
            isComparing={isComparing}
            onCompare={handleCompare}
            disabled={isActive}
          />
        </aside>

      </main>
    </div>
  );
}
