/**
 * @file PIDSliders.jsx
 * @description Interactive PID gain controls with synced sliders and numeric inputs.
 * Displays a live formula preview showing the current PID equation.
 */

import React, { useCallback } from 'react';

/** Slider configuration for each gain parameter */
const SLIDER_CONFIG = [
  {
    key:       'Kp',
    label:     'Kp — Proportional',
    shortLabel:'Kp',
    color:     'amber',
    min:       0,
    max:       20,
    step:      0.1,
    symbol:    'e(t)',
  },
  {
    key:       'Ki',
    label:     'Ki — Integral',
    shortLabel:'Ki',
    color:     'cyan',
    min:       0,
    max:       5,
    step:      0.01,
    symbol:    '∫e dt',
  },
  {
    key:       'Kd',
    label:     'Kd — Derivative',
    shortLabel:'Kd',
    color:     'green',
    min:       0,
    max:       10,
    step:      0.05,
    symbol:    'ė(t)',
  },
];

/**
 * Formats a gain value for display (up to 3 decimal places, strips trailing zeros).
 * @param {number} v
 * @returns {string}
 */
function fmtGain(v) {
  return parseFloat(v.toFixed(3)).toString();
}

/**
 * Computes the CSS background gradient percentage for a range input.
 * Browsers don't natively expose the fill %, so we compute it inline.
 * @param {number} val
 * @param {number} min
 * @param {number} max
 * @returns {string} CSS percentage string
 */
function pct(val, min, max) {
  return `${((val - min) / (max - min)) * 100}%`;
}

/**
 * PIDSliders component.
 * @param {Object}   props
 * @param {number}   props.Kp         - Current Kp value.
 * @param {number}   props.Ki         - Current Ki value.
 * @param {number}   props.Kd         - Current Kd value.
 * @param {Function} props.onChange   - ({ Kp, Ki, Kd }) => void
 */
export default function PIDSliders({ Kp, Ki, Kd, onChange }) {
  const gains = { Kp, Ki, Kd };

  /**
   * Handles slider or numeric input change.
   * @param {string} key - 'Kp'|'Ki'|'Kd'
   * @param {string|number} raw - New value from event
   * @param {number} min
   * @param {number} max
   */
  const handleChange = useCallback((key, raw, min, max) => {
    const num = parseFloat(raw);
    if (isNaN(num)) return;
    const clamped = Math.max(min, Math.min(max, num));
    onChange({ Kp, Ki, Kd, [key]: parseFloat(clamped.toFixed(4)) });
  }, [Kp, Ki, Kd, onChange]);

  return (
    <div className="panel panel--amber-glow">
      <div className="panel-header">
        <span className="panel-title">PID Gains</span>
        <span className="panel-badge">Tuning</span>
      </div>

      <div className="slider-group">
        {SLIDER_CONFIG.map(({ key, label, color, min, max, step }) => {
          const val = gains[key];
          return (
            <div className="slider-item" key={key}>
              <div className="slider-label-row">
                <span className={`slider-label ${color}`}>{label}</span>
                <input
                  type="number"
                  className="slider-value-input"
                  value={fmtGain(val)}
                  min={min}
                  max={max}
                  step={step}
                  onChange={(e) => handleChange(key, e.target.value, min, max)}
                  aria-label={`${key} gain value`}
                />
              </div>

              <input
                type="range"
                className={color}
                min={min}
                max={max}
                step={step}
                value={val}
                style={{ '--pct': pct(val, min, max) }}
                onChange={(e) => handleChange(key, e.target.value, min, max)}
                aria-label={`${key} slider`}
              />

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontFamily: 'var(--font-mono)',
                fontSize: '9px',
                color: 'var(--color-text-muted)',
              }}>
                <span>{min}</span>
                <span>{max}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live formula preview */}
      <div className="formula-preview">
        <div style={{ color: 'var(--color-text-muted)', marginBottom: '4px', fontSize: '9px', letterSpacing: '1px', textTransform: 'uppercase' }}>
          Controller Output
        </div>
        <div>
          u(t) ={' '}
          <span className="f-kp">{fmtGain(Kp)}</span>
          <span style={{ color: 'var(--color-text-muted)' }}>·e </span>
          {Ki > 0 && (
            <>
              <span style={{ color: 'var(--color-text-muted)' }}>+ </span>
              <span className="f-ki">{fmtGain(Ki)}</span>
              <span style={{ color: 'var(--color-text-muted)' }}>·∫e·dt </span>
            </>
          )}
          {Kd > 0 && (
            <>
              <span style={{ color: 'var(--color-text-muted)' }}>+ </span>
              <span className="f-kd">{fmtGain(Kd)}</span>
              <span style={{ color: 'var(--color-text-muted)' }}>·ė</span>
            </>
          )}
        </div>
        <div style={{ marginTop: '6px', fontSize: '10px', color: 'var(--color-text-muted)' }}>
          <span style={{ color: 'var(--color-amber)' }}>P</span> +{' '}
          <span style={{ color: 'var(--color-cyan)'  }}>I</span> +{' '}
          <span style={{ color: 'var(--color-green)' }}>D</span> with anti-windup · N=20 filter
        </div>
      </div>
    </div>
  );
}
