/**
 * @file RealtimeChart.jsx
 * @description Animated real-time chart visualizing PID simulation output.
 * Uses recharts LineChart with toggleable traces, dual Y-axes, custom tooltip,
 * and industrial HMI styling.
 */

import React, { useState, useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, ReferenceLine,
} from 'recharts';

/** Color constants matching the CSS design system */
const COLORS = {
  setpoint: '#FFFFFF',
  output:   '#FFB700',
  error:    '#FF3B3B',
  p_term:   '#FFB700',
  i_term:   '#00D4FF',
  d_term:   '#39FF14',
  grid:     'rgba(255,183,0,0.06)',
  axis:     'rgba(110,118,129,0.8)',
};

/** Axis tick style */
const TICK_STYLE = {
  fontFamily: 'var(--font-mono)',
  fontSize:   10,
  fill:       '#6e7681',
};

/**
 * Custom tooltip component for recharts.
 * @param {Object} props - Recharts tooltip render props.
 */
function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="custom-tooltip">
      <div className="tooltip-time">t = {Number(label).toFixed(2)} s</div>
      {payload.map((entry, i) => (
        <div className="tooltip-row" key={i}>
          <div className="tooltip-dot" style={{ background: entry.color }} />
          <span className="tooltip-key">{entry.name}:</span>
          <span className="tooltip-val">{Number(entry.value).toFixed(4)}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * RealtimeChart component.
 * @param {Object}  props
 * @param {Array}   props.data      - Animated simulation data from useSimulation.
 * @param {boolean} props.isRunning - Whether animation is in progress.
 * @param {number}  props.setpoint  - Target value for reference line.
 */
export default function RealtimeChart({ data, isRunning, setpoint }) {
  // Trace visibility toggles
  const [visible, setVisible] = useState({
    setpoint: true,
    output:   true,
    error:    false,
    p_term:   false,
    i_term:   false,
    d_term:   false,
  });

  const toggleTrace = (key) => {
    setVisible((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const hasData = data && data.length > 0;

  // Determine Y-axis domain dynamically from data
  const yDomain = useMemo(() => {
    if (!hasData) return ['auto', 'auto'];
    const vals = data.flatMap((d) => [d.output, d.setpoint]);
    const min  = Math.min(...vals);
    const max  = Math.max(...vals);
    const pad  = (max - min) * 0.15 || 10;
    return [min - pad, max + pad];
  }, [data, hasData]);

  const errorDomain = useMemo(() => {
    if (!hasData) return ['auto', 'auto'];
    const errs = data.map((d) => d.error);
    const max  = Math.max(...errs.map(Math.abs));
    return [-max * 1.3, max * 1.3];
  }, [data, hasData]);

  /** Toggle buttons configuration */
  const TOGGLES = [
    { key: 'setpoint', label: 'Setpoint', color: 'white' },
    { key: 'output',   label: 'Output',   color: 'amber' },
    { key: 'error',    label: 'Error',    color: 'red'   },
    { key: 'p_term',   label: 'P-term',   color: 'amber' },
    { key: 'i_term',   label: 'I-term',   color: 'cyan'  },
    { key: 'd_term',   label: 'D-term',   color: 'green' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Trace toggles */}
      <div className="toggle-row" style={{ paddingLeft: '16px' }}>
        {TOGGLES.map(({ key, label, color }) => (
          <button
            key={key}
            className={`toggle-btn ${color}${visible[key] ? ' active' : ''}`}
            onClick={() => toggleTrace(key)}
            title={`Toggle ${label} trace`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Chart area */}
      <div className="chart-wrapper" style={{ flex: 1 }}>
        {/* Animated scan line is CSS ::after pseudo-element */}
        {!hasData ? (
          <div className="chart-idle">
            <div className="chart-idle-icon">📡</div>
            <div className="chart-idle-text">AWAITING SIMULATION DATA</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'rgba(110,118,129,0.5)' }}>
              Configure gains and press RUN SIMULATION
            </div>
          </div>
        ) : (
          <div className="chart-inner">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data}
                margin={{ top: 20, right: 60, bottom: 20, left: 10 }}
              >
                <CartesianGrid
                  strokeDasharray="4 4"
                  stroke={COLORS.grid}
                  vertical
                />

                <XAxis
                  dataKey="t"
                  tick={TICK_STYLE}
                  tickLine={false}
                  axisLine={{ stroke: COLORS.axis }}
                  label={{
                    value: 'Time (s)',
                    position: 'insideBottom',
                    offset: -8,
                    style: { ...TICK_STYLE, fontSize: 11 },
                  }}
                  tickFormatter={(v) => v.toFixed(1)}
                />

                {/* Primary Y-axis: setpoint & output */}
                <YAxis
                  yAxisId="main"
                  domain={yDomain}
                  tick={TICK_STYLE}
                  tickLine={false}
                  axisLine={{ stroke: COLORS.axis }}
                  width={60}
                  tickFormatter={(v) => v.toFixed(1)}
                />

                {/* Secondary Y-axis: error and PID terms */}
                <YAxis
                  yAxisId="error"
                  orientation="right"
                  domain={errorDomain}
                  tick={TICK_STYLE}
                  tickLine={false}
                  axisLine={{ stroke: COLORS.axis }}
                  width={55}
                  tickFormatter={(v) => v.toFixed(2)}
                />

                <Tooltip
                  content={<CustomTooltip />}
                  cursor={{ stroke: 'rgba(255,183,0,0.3)', strokeWidth: 1, strokeDasharray: '4 4' }}
                />

                {/* Setpoint reference line */}
                {setpoint !== undefined && (
                  <ReferenceLine
                    yAxisId="main"
                    y={setpoint}
                    stroke="rgba(255,255,255,0.12)"
                    strokeDasharray="8 4"
                  />
                )}

                {/* Setpoint trace */}
                {visible.setpoint && (
                  <Line
                    yAxisId="main"
                    type="monotone"
                    dataKey="setpoint"
                    name="Setpoint"
                    stroke={COLORS.setpoint}
                    strokeWidth={1.5}
                    strokeDasharray="6 3"
                    dot={false}
                    isAnimationActive={false}
                    style={{ filter: 'drop-shadow(0 0 4px rgba(255,255,255,0.3))' }}
                  />
                )}

                {/* Output trace */}
                {visible.output && (
                  <Line
                    yAxisId="main"
                    type="monotone"
                    dataKey="output"
                    name="Output"
                    stroke={COLORS.output}
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                    style={{ filter: `drop-shadow(0 0 6px ${COLORS.output})` }}
                  />
                )}

                {/* Error trace (secondary axis) */}
                {visible.error && (
                  <Line
                    yAxisId="error"
                    type="monotone"
                    dataKey="error"
                    name="Error"
                    stroke={COLORS.error}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                    style={{ filter: `drop-shadow(0 0 4px ${COLORS.error})` }}
                  />
                )}

                {/* P-term trace (secondary axis) */}
                {visible.p_term && (
                  <Line
                    yAxisId="error"
                    type="monotone"
                    dataKey="p_term"
                    name="P-term"
                    stroke="#FF9B00"
                    strokeWidth={1}
                    strokeDasharray="3 2"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}

                {/* I-term trace (secondary axis) */}
                {visible.i_term && (
                  <Line
                    yAxisId="error"
                    type="monotone"
                    dataKey="i_term"
                    name="I-term"
                    stroke={COLORS.i_term}
                    strokeWidth={1}
                    strokeDasharray="3 2"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}

                {/* D-term trace (secondary axis) */}
                {visible.d_term && (
                  <Line
                    yAxisId="error"
                    type="monotone"
                    dataKey="d_term"
                    name="D-term"
                    stroke={COLORS.d_term}
                    strokeWidth={1}
                    strokeDasharray="3 2"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Running progress shimmer at bottom */}
        {isRunning && (
          <div
            className="loading-bar"
            style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
          />
        )}
      </div>
    </div>
  );
}
