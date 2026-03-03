/**
 * @file ComparisonPanel.jsx
 * @description Side-by-side PID tuning method comparison.
 * Shows Manual, Ziegler-Nichols, and Auto-tune results overlaid on one chart
 * and in a sortable table. The best method (lowest ITAE) is highlighted.
 */

import React, { useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

/** Line colours for each method */
const METHOD_COLORS = {
  'Manual':          '#FFB700',
  'Ziegler-Nichols': '#00D4FF',
  'Auto-tune':       '#39FF14',
};

const TICK_STYLE = {
  fontFamily: 'var(--font-mono)',
  fontSize: 10,
  fill: '#6e7681',
};

/**
 * Merges multiple method time-series into a single array for recharts.
 * Each method contributes an "output" field namespaced by method name.
 * @param {Array} methods - Array of method objects from /api/compare.
 * @returns {Array<Object>} Unified data array.
 */
function mergeMethodData(methods) {
  if (!methods || methods.length === 0) return [];
  const len = methods[0].data.length;
  const merged = [];
  for (let i = 0; i < len; i++) {
    const row = { t: methods[0].data[i].t, setpoint: methods[0].data[i].setpoint };
    methods.forEach((m) => {
      row[m.method] = m.data[i]?.output ?? 0;
    });
    merged.push(row);
  }
  return merged;
}

/**
 * Formats a metric value for table display.
 * @param {number|null} v
 * @param {string} [unit]
 */
function fmt(v, unit = '') {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v.toFixed(3)}${unit}`;
}

/**
 * Comparison table row.
 */
function TableRow({ method, gains, metrics, isBest }) {
  return (
    <tr className={isBest ? 'best' : ''} title={isBest ? 'Best method by ITAE' : ''}>
      <td style={{ color: METHOD_COLORS[method], fontWeight: 600 }}>{method}</td>
      <td style={{ color: 'var(--color-text-muted)', fontSize: '10px' }}>
        {gains.Kp}/{gains.Ki}/{gains.Kd}
      </td>
      <td>{fmt(metrics.riseTime, 's')}</td>
      <td>{fmt(metrics.overshoot, '%')}</td>
      <td>{fmt(metrics.settlingTime, 's')}</td>
      <td>{fmt(metrics.steadyStateError)}</td>
      <td style={{ color: isBest ? 'var(--color-green)' : 'inherit', fontWeight: isBest ? 700 : 400 }}>
        {fmt(metrics.itae)}
      </td>
    </tr>
  );
}

/**
 * ComparisonPanel component.
 * @param {Object|null} props.comparisonData - From useSimulation.runComparison()
 * @param {boolean}     props.isComparing    - Request in progress
 * @param {Function}    props.onCompare      - () => void — triggers the comparison
 * @param {boolean}     props.disabled       - Disable compare button while sim runs
 */
export default function ComparisonPanel({ comparisonData, isComparing, onCompare, disabled }) {
  const mergedData = useMemo(() => {
    if (!comparisonData) return [];
    return mergeMethodData(comparisonData.methods);
  }, [comparisonData]);

  const hasData = mergedData.length > 0;

  // Compute setpoint for ZN info panel
  const setpoint    = comparisonData?.setpoint;
  const systemName  = comparisonData?.system?.name;

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Method Comparison</span>
        {isComparing && (
          <span className="panel-badge" style={{ color: 'var(--color-cyan)' }}>Running…</span>
        )}
      </div>

      <div className="compare-btn-row">
        <button
          className="btn-secondary"
          onClick={onCompare}
          disabled={disabled || isComparing}
          title="Compare Manual, Ziegler-Nichols, and Auto-tune methods"
        >
          {isComparing ? 'Comparing…' : 'Run Comparison'}
        </button>
        {systemName && (
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            color: 'var(--color-text-muted)',
            display: 'flex',
            alignItems: 'center',
          }}>
            {systemName}
          </span>
        )}
      </div>

      {isComparing && <div className="loading-bar" style={{ marginBottom: '12px' }} />}

      {!hasData && !isComparing && (
        <div style={{
          textAlign: 'center',
          padding: '20px 0',
          fontFamily: 'var(--font-mono)',
          fontSize: '11px',
          color: 'var(--color-text-muted)',
        }}>
          Click "Run Comparison" to compare tuning methods.
        </div>
      )}

      {hasData && (
        <>
          {/* Legend */}
          <div className="method-legend" style={{ marginBottom: '10px' }}>
            {comparisonData.methods.map((m) => (
              <div className="method-legend-item" key={m.method}>
                <div
                  className="legend-line"
                  style={{
                    background: METHOD_COLORS[m.method],
                    boxShadow: `0 0 6px ${METHOD_COLORS[m.method]}`,
                  }}
                />
                <span style={{ color: METHOD_COLORS[m.method] }}>{m.method}</span>
                {m.isBest && (
                  <span style={{ color: 'var(--color-green)', fontSize: '10px' }}>★ Best</span>
                )}
              </div>
            ))}
          </div>

          {/* Overlay chart */}
          <div style={{ height: '200px', marginBottom: '16px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mergedData} margin={{ top: 6, right: 8, bottom: 6, left: 0 }}>
                <CartesianGrid stroke="rgba(255,183,0,0.05)" strokeDasharray="4 4" />
                <XAxis
                  dataKey="t"
                  tick={TICK_STYLE}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(110,118,129,0.4)' }}
                  tickFormatter={(v) => v.toFixed(1)}
                />
                <YAxis
                  tick={TICK_STYLE}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(110,118,129,0.4)' }}
                  width={55}
                  tickFormatter={(v) => v.toFixed(1)}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-bg-panel)',
                    border: '1px solid var(--color-border-bright)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '11px',
                    borderRadius: '4px',
                  }}
                  formatter={(val, name) => [Number(val).toFixed(3), name]}
                  labelFormatter={(l) => `t = ${Number(l).toFixed(2)} s`}
                />
                {/* Setpoint */}
                <Line
                  type="monotone"
                  dataKey="setpoint"
                  name="Setpoint"
                  stroke="rgba(255,255,255,0.3)"
                  strokeDasharray="5 3"
                  strokeWidth={1}
                  dot={false}
                  isAnimationActive={false}
                />
                {comparisonData.methods.map((m) => (
                  <Line
                    key={m.method}
                    type="monotone"
                    dataKey={m.method}
                    name={m.method}
                    stroke={METHOD_COLORS[m.method]}
                    strokeWidth={m.isBest ? 2.5 : 1.5}
                    dot={false}
                    isAnimationActive={true}
                    animationDuration={1200}
                    style={{ filter: m.isBest ? `drop-shadow(0 0 5px ${METHOD_COLORS[m.method]})` : undefined }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Comparison table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="comparison-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Kp/Ki/Kd</th>
                  <th>Rise (s)</th>
                  <th>Overshoot</th>
                  <th>Settling (s)</th>
                  <th>SS Err</th>
                  <th>ITAE ↑</th>
                </tr>
              </thead>
              <tbody>
                {/* Already sorted by ITAE (best first) from backend */}
                {comparisonData.methods.map((m) => (
                  <TableRow
                    key={m.method}
                    method={m.method}
                    gains={m.gains}
                    metrics={m.metrics}
                    isBest={!!m.isBest}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <div style={{
            marginTop: '8px',
            fontFamily: 'var(--font-mono)',
            fontSize: '9px',
            color: 'var(--color-text-muted)',
            textAlign: 'right',
          }}>
            ★ Best method = lowest ITAE  · Sorted ascending
          </div>
        </>
      )}
    </div>
  );
}
