/**
 * @file systems.js
 * @description Plant (process) models for the PID simulator.
 *
 * Each model exposes:
 *   - id        {string}   Unique identifier
 *   - name      {string}   Display name
 *   - dt        {number}   Recommended timestep (seconds)
 *   - steps     {number}   Number of simulation steps
 *   - setpoint  {number}   Default target value
 *   - initialState {Object} Initial plant state (all zeros = at rest)
 *   - update    {Function} Euler-discretized state-update: (u, state) → { y, state }
 *   - description {string} Human-readable transfer function & context
 *
 * Transfer functions are discretized using the Forward Euler method:
 *   ẋ ≈ (x[k+1] - x[k]) / dt  →  x[k+1] = x[k] + dt * f(x[k], u[k])
 */

'use strict';

/** Hard output clamp to prevent numeric explosion under high gains */
const PLANT_OUTPUT_MAX = 1e6;

/**
 * Safely limits a value to ±PLANT_OUTPUT_MAX.
 * @param {number} v
 * @returns {number}
 */
function guard(v) {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-PLANT_OUTPUT_MAX, Math.min(PLANT_OUTPUT_MAX, v));
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SYSTEM 1 — Altitude Control  (Rocket / Drone)
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Continuous-time transfer function:
 *   G(s) = 1 / (s² + 0.5s)
 *
 * This represents a double-integrating plant with damping, typical of
 * altitude control for a vertical-thrust vehicle where:
 *   - The integrating behaviour means a constant thrust produces
 *     continuously accelerating motion (not just steady velocity).
 *   - The 0.5s term models aerodynamic drag providing some natural damping.
 *
 * State-space form (controllable canonical):
 *   ẋ₁ = x₂                    (velocity)
 *   ẋ₂ = -0.5·x₂ + u           (acceleration, damped by drag)
 *   y   = x₁                   (altitude = output)
 *
 * Euler discretization (dt = 0.05 s):
 *   x₁[k+1] = x₁[k] + dt * x₂[k]
 *   x₂[k+1] = x₂[k] + dt * (-0.5·x₂[k] + u[k])
 *   y[k]    = x₁[k]
 *
 * @type {Object}
 */
const altitudeSystem = {
  id: 'altitude',
  name: 'Altitude Control',
  subtitle: 'Rocket / Drone — G(s) = 1/(s²+0.5s)',
  dt: 0.05,
  steps: 600,             // 30 s — slow double integrator; needs extra time to settle
  setpoint: 100,          // target altitude in metres
  initialState: { x1: 0, x2: 0 },

  /**
   * Advances altitude plant one timestep.
   * @param {number} u     - Control signal (thrust command, %).
   * @param {Object} state - { x1: altitude, x2: velocity }.
   * @param {number} dt    - Timestep in seconds.
   * @returns {{ y: number, state: Object }}
   */
  update(u, state, dt) {
    const x1  = guard(state.x1);
    const x2  = guard(state.x2);
    const nx2 = x2 + dt * (-0.5 * x2 + u);
    const nx1 = x1 + dt * x2;
    return { y: guard(nx1), state: { x1: guard(nx1), x2: guard(nx2) } };
  },

  description: 'Second-order integrating plant. Models altitude of a drone/rocket under thrust control with aerodynamic drag. Sluggish and prone to overshoot — requires careful derivative action.',
};

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SYSTEM 2 — Temperature Control  (Industrial Oven / Process)
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Continuous-time transfer function:
 *   G(s) = 2 / (10s + 1)  with a 2-step pure delay
 *
 * A first-order lag with static gain=2 and time constant τ=10 s.
 * The 2-step delay (Pade approximation implemented as shift register)
 * models transport delay in piping / thermal mass distribution.
 *
 * State-space form:
 *   τ·ẋ = -x + K·u   →   ẋ = (-x + 2u) / 10
 *   y   = x(t - 2·dt)   (output delayed by 2 timesteps)
 *
 * Euler discretization (dt = 0.05 s):
 *   x[k+1] = x[k] + dt * (-x[k] + 2·u_delayed[k]) / 10
 *   y[k]   = delay_buffer[0]   (2-step shift register)
 *
 * @type {Object}
 */
const temperatureSystem = {
  id: 'temperature',
  name: 'Temperature Control',
  subtitle: 'Oven / Process — G(s) = 2/(10s+1) + delay',
  dt: 0.5,               // larger step: 0.5 s — stable for τ=10s, covers 250s total
  steps: 500,            // 500 × 0.5s = 250s ≈ 25 time constants, enough to settle
  setpoint: 200,          // target temperature in °C
  initialState: { x: 0, delay: [0, 0] },

  /**
   * Advances temperature plant one timestep.
   * @param {number} u     - Control signal (heater power, %).
   * @param {Object} state - { x: temperature state, delay: [d1, d2] shift register }.
   * @param {number} dt    - Timestep in seconds.
   * @returns {{ y: number, state: Object }}
   */
  update(u, state, dt) {
    const K        = 2;
    const tau      = 10;
    const x        = guard(state.x);
    const delay    = [...state.delay];

    // 2-step delay: oldest sample is output
    const y        = guard(delay[0]);

    // Update shift register: [d1, d2] → [d2, current_x]
    const newDelay = [delay[1], x];

    // Euler step for 1st-order lag
    const nx = x + dt * ((-x + K * u) / tau);

    return { y, state: { x: guard(nx), delay: newDelay } };
  },

  description: 'First-order lag with transport delay. Models an industrial oven where heater power affects temperature gradually (τ=10s) and a sensor is located downstream with 2-step delay. Classic process-control challenge.',
};

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SYSTEM 3 — Motor Speed Control  (DC Motor)
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Continuous-time transfer function:
 *   G(s) = 100 / (0.1s + 1)
 *
 * A fast first-order system with high gain (K=100) and small time constant (τ=0.1 s).
 * Represents a DC motor's speed response to armature voltage:
 *   - High gain means aggressive response — easily over-tuned.
 *   - Small τ means fast dynamics; the system settles in ~0.5 s.
 *
 * State-space form:
 *   τ·ẋ = -x + K·u   →   ẋ = (-x + 100u) / 0.1 = -10x + 1000u
 *   y   = x
 *
 * Euler discretization (dt = 0.05 s):
 *   x[k+1] = x[k] + dt * (-10·x[k] + 1000·u[k])
 *   y[k]   = x[k]
 *
 * @type {Object}
 */
const motorSystem = {
  id: 'motor',
  name: 'Motor Speed Control',
  subtitle: 'DC Motor — G(s) = 100/(0.1s+1)',
  dt: 0.05,
  steps: 200,
  setpoint: 1000,         // target speed in RPM
  initialState: { x: 0 },

  /**
   * Advances DC motor plant one timestep.
   * @param {number} u     - Control signal (armature voltage, %).
   * @param {Object} state - { x: angular velocity state }.
   * @param {number} dt    - Timestep in seconds.
   * @returns {{ y: number, state: Object }}
   */
  update(u, state, dt) {
    const K   = 100;
    const tau = 0.1;
    const x   = guard(state.x);
    const nx  = x + dt * ((-x + K * u) / tau);
    return { y: guard(x), state: { x: guard(nx) } };
  },

  description: 'Fast first-order system with high gain. Models a DC brushed motor\'s speed response to voltage. Very responsive — even small gains produce quick setpoint tracking; large Kd can cause oscillation.',
};

/**
 * Registry of all available plant models.
 * @type {Object.<string, Object>}
 */
const SYSTEMS = {
  altitude:    altitudeSystem,
  temperature: temperatureSystem,
  motor:       motorSystem,
};

/**
 * Returns a safe serialisable summary of all systems (omits the update function).
 * @returns {Array<Object>}
 */
function listSystems() {
  return Object.values(SYSTEMS).map(({ id, name, subtitle, dt, steps, setpoint, description }) => ({
    id, name, subtitle, dt, steps, setpoint, description,
  }));
}

/**
 * Retrieves a system by id.
 * @param {string} id
 * @returns {Object|null}
 */
function getSystem(id) {
  return SYSTEMS[id] || null;
}

module.exports = { SYSTEMS, listSystems, getSystem };
