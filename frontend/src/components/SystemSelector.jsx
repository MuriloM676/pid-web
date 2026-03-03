/**
 * @file SystemSelector.jsx
 * @description Plant model selector panel — choose between Altitude, Temperature, and Motor Speed.
 */

import React from 'react';

/** System metadata for display (mirrors backend systems.js) */
const SYSTEMS = [
  {
    id: 'altitude',
    name: 'Altitude Control',
    sub: 'G(s) = 1/(s²+0.5s)',
    desc: '2nd order · Slow integrating',
    icon: '🚀',
  },
  {
    id: 'temperature',
    name: 'Temperature Control',
    sub: 'G(s) = 2/(10s+1) + delay',
    desc: '1st order · Transport lag',
    icon: '🌡️',
  },
  {
    id: 'motor',
    name: 'Motor Speed Control',
    sub: 'G(s) = 100/(0.1s+1)',
    desc: '1st order · Fast dynamics',
    icon: '⚙️',
  },
];

/**
 * SystemSelector component.
 * @param {Object}   props
 * @param {string}   props.selectedId  - Currently active system ID.
 * @param {Function} props.onChange    - (id: string) => void
 */
export default function SystemSelector({ selectedId, onChange }) {
  return (
    <div className="panel panel--amber-glow">
      <div className="panel-header">
        <span className="panel-title">Plant Model</span>
        <span className="panel-badge">Select System</span>
      </div>

      <div className="system-list">
        {SYSTEMS.map((sys) => (
          <button
            key={sys.id}
            className={`system-card${selectedId === sys.id ? ' active' : ''}`}
            onClick={() => onChange(sys.id)}
            aria-pressed={selectedId === sys.id}
            title={sys.desc}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
              <span style={{ fontSize: '16px' }}>{sys.icon}</span>
              <span className="system-card-name">{sys.name}</span>
            </div>
            <div className="system-card-sub">{sys.sub}</div>
            <div style={{ marginTop: '3px', fontSize: '10px', color: 'var(--color-text-muted)' }}>
              {sys.desc}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
