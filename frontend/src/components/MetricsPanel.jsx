/**
 * @file MetricsPanel.jsx
 * @description HMI-style performance metrics readout after each simulation.
 * Displays rise time, overshoot, settling time, steady-state error, and ITAE
 * with colour-coded quality badges (green / amber / red).
 */

import React from 'react';

/**
 * Determines the badge quality class based on a metric value and thresholds.
 * @param {number|null} value      - Metric value.
 * @param {Array}       thresholds - [ goodMax, warnMax ] — below goodMax = good, below warnMax = warn, else bad.
 * @param {boolean}     [inverse]  - If true, lower is better (default).
 * @returns {'good'|'warn'|'bad'|'neutral'}
 */
function quality(value, [goodMax, warnMax], inverse = true) {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'neutral';
  if (inverse) {
    if (value <= goodMax) return 'good';
    if (value <= warnMax) return 'warn';
    return 'bad';
  }
  // Higher is better (not currently used but available)
  if (value >= goodMax) return 'good';
  if (value >= warnMax) return 'warn';
  return 'bad';
}

/**
 * Single metric card component.
 */
function MetricCard({ label, value, unit, badge, badgeText, fullWidth }) {
  const displayVal = value === null || value === undefined ? '—' :
    typeof value === 'number' ? value.toFixed(value < 10 ? 3 : 1) : value;

  return (
    <div className={`metric-card${fullWidth ? ' itae-card' : ''}`}>
      <div className="metric-label">{label}</div>
      <div className="metric-value">
        {displayVal}
        {value !== null && value !== undefined && unit && (
          <span className="metric-unit">{unit}</span>
        )}
      </div>
      {badge && (
        <div className={`metric-badge ${badge}`}>{badgeText}</div>
      )}
    </div>
  );
}

/**
 * MetricsPanel component.
 * @param {Object|null} props.metrics  - Metrics object from useSimulation, or null.
 * @param {boolean}     props.isLoading - True while simulation is pending.
 */
export default function MetricsPanel({ metrics, isLoading }) {
  const hasMetrics = metrics && !isLoading;

  // Compute quality badges for each metric
  const riseQ    = hasMetrics ? quality(metrics.riseTime,         [1, 5])    : null;
  const overQ    = hasMetrics ? quality(metrics.overshoot,        [5, 20])   : null;
  const settleQ  = hasMetrics ? quality(metrics.settlingTime,     [2, 8])    : null;
  const ssErrQ   = hasMetrics ? quality(metrics.steadyStateError, [0.5, 2])  : null;
  const itaeQ    = hasMetrics ? quality(metrics.itae,             [100, 500]): null;

  const BADGE_TEXT = { good: 'Good', warn: 'Marginal', bad: 'Poor', neutral: 'N/A' };

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Performance Metrics</span>
        {isLoading && <span className="panel-badge" style={{ color: 'var(--color-cyan)' }}>Computing…</span>}
        {!isLoading && hasMetrics && <span className="panel-badge">Complete</span>}
      </div>

      {isLoading && (
        <div className="loading-bar" style={{ marginBottom: '12px' }} />
      )}

      {!hasMetrics && !isLoading && (
        <div style={{
          textAlign: 'center',
          padding: '24px 0',
          fontFamily: 'var(--font-mono)',
          fontSize: '11px',
          color: 'var(--color-text-muted)',
        }}>
          Run a simulation to see metrics.
        </div>
      )}

      {hasMetrics && (
        <div className="metrics-grid">
          <MetricCard
            label="Rise Time"
            value={metrics.riseTime}
            unit="s"
            badge={riseQ}
            badgeText={BADGE_TEXT[riseQ]}
          />
          <MetricCard
            label="Overshoot"
            value={metrics.overshoot}
            unit="%"
            badge={overQ}
            badgeText={BADGE_TEXT[overQ]}
          />
          <MetricCard
            label="Settling Time"
            value={metrics.settlingTime}
            unit="s"
            badge={settleQ}
            badgeText={BADGE_TEXT[settleQ]}
          />
          <MetricCard
            label="Steady-State Err"
            value={metrics.steadyStateError}
            unit=""
            badge={ssErrQ}
            badgeText={BADGE_TEXT[ssErrQ]}
          />
          <MetricCard
            label="ITAE Index"
            value={metrics.itae}
            unit=""
            badge={itaeQ}
            badgeText={BADGE_TEXT[itaeQ]}
            fullWidth
          />
        </div>
      )}
    </div>
  );
}
