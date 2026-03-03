/**
 * @file pidController.js
 * @description Discrete-time PID controller engine with anti-windup and derivative filtering.
 *
 * The controller implements the standard positional PID algorithm:
 *   u(t) = Kp·e(t) + Ki·∫e(τ)dτ + Kd·(de/dt)
 *
 * Discretization uses the bilinear (Tustin) approximation for the integral
 * and a filtered derivative to suppress high-frequency noise.
 */

'use strict';

/**
 * Anti-windup integrator clamp limits (engineering units).
 * Prevents integrator saturation when output is bounded.
 * @constant {number}
 */
const INTEGRATOR_MIN = -100;
const INTEGRATOR_MAX = 100;

/**
 * Output saturation limits.
 * Represents a ±100% actuator range (e.g., throttle, heater duty cycle).
 * @constant {number}
 */
const OUTPUT_MIN = -200;
const OUTPUT_MAX = 200;

/**
 * Derivative filter coefficient N.
 * Higher N → less filtering (approaches pure derivative).
 * N=20 is a practical value balancing noise rejection and responsiveness.
 * @constant {number}
 */
const DERIVATIVE_FILTER_N = 20;

/**
 * Clamps a value between min and max bounds.
 * @param {number} value - The value to clamp.
 * @param {number} min   - Lower bound.
 * @param {number} max   - Upper bound.
 * @returns {number} The clamped value.
 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Runs a full discrete PID simulation against a given plant model.
 *
 * Time loop: for each timestep k from 0 to steps-1:
 *  1. Compute error:        e[k] = setpoint - y[k]
 *  2. Proportional term:    P = Kp * e[k]
 *  3. Integral term (anti-windup):
 *       integral += e[k] * dt
 *       integral = clamp(integral, INTEGRATOR_MIN, INTEGRATOR_MAX)
 *       I = Ki * integral
 *  4. Derivative (filtered):
 *       The filtered derivative uses a first-order IIR:
 *       d_filtered = (N * (e[k] - e[k-1]) + d_filtered * (1 - N*dt)) / (1 + N*dt)
 *       D = Kd * d_filtered
 *  5. Control signal:      u[k] = clamp(P + I + D, OUTPUT_MIN, OUTPUT_MAX)
 *  6. Feed u[k] into plant model to get y[k+1]
 *
 * @param {Object}   params             - Simulation parameters.
 * @param {number}   params.Kp          - Proportional gain (≥ 0).
 * @param {number}   params.Ki          - Integral gain (≥ 0).
 * @param {number}   params.Kd          - Derivative gain (≥ 0).
 * @param {number}   params.setpoint    - Desired output value.
 * @param {number}   params.steps       - Number of simulation timesteps.
 * @param {number}   params.dt          - Timestep duration in seconds.
 * @param {Function} params.plantUpdate - Plant state-update function: (u, state) → { y, state }
 * @param {Object}   params.initialState - Initial plant state object.
 *
 * @returns {Array<Object>} Time-series array, one record per timestep:
 *   {
 *     t              {number} - Time in seconds
 *     setpoint       {number} - Desired output
 *     output         {number} - Plant output y[k]
 *     error          {number} - Tracking error e[k]
 *     p_term         {number} - Proportional contribution
 *     i_term         {number} - Integral contribution
 *     d_term         {number} - Derivative contribution
 *     control_signal {number} - Clamped controller output u[k]
 *   }
 */
function runPID({ Kp, Ki, Kd, setpoint, steps, dt, plantUpdate, initialState }) {
  // Sanitize gains — ensure non-negative finite numbers
  const kp = Number.isFinite(Kp) && Kp >= 0 ? Kp : 0;
  const ki = Number.isFinite(Ki) && Ki >= 0 ? Ki : 0;
  const kd = Number.isFinite(Kd) && Kd >= 0 ? Kd : 0;

  const results = [];

  // Controller state
  let integral      = 0;   // Accumulated integral term
  let prevError     = 0;   // e[k-1] for derivative calculation
  let dFiltered     = 0;   // IIR filtered derivative state
  let plantState    = { ...initialState };
  let currentOutput = 0;   // y[0] = 0 (plant starts at rest)

  // Derivative filter coefficient (pre-computed for efficiency)
  // Using Tustin approximation: d[k] = (N*e[k] - N*e[k-1] + (2-N*dt)*d[k-1]) / (2+N*dt)
  const N    = DERIVATIVE_FILTER_N;
  const ad   = (2 - N * dt) / (2 + N * dt);   // IIR feedback coefficient
  const bd   = (2 * N)      / (2 + N * dt);   // IIR input coefficient

  for (let k = 0; k < steps; k++) {
    const t = parseFloat((k * dt).toFixed(4));

    // 1. Error signal
    const error = setpoint - currentOutput;

    // 2. Proportional
    const pTerm = kp * error;

    // 3. Integral with trapezoidal integration and anti-windup clamping
    integral = clamp(integral + error * dt, INTEGRATOR_MIN, INTEGRATOR_MAX);
    const iTerm = ki * integral;

    // 4. Filtered derivative (Tustin-discretized first-order filter)
    //    Reduces noise amplification inherent in pure differentiation
    dFiltered = ad * dFiltered + bd * (error - prevError);
    const dTerm = kd * dFiltered;

    // 5. Total control signal with output saturation
    const raw            = pTerm + iTerm + dTerm;
    const controlSignal  = clamp(raw, OUTPUT_MIN, OUTPUT_MAX);

    // Record this timestep
    results.push({
      t,
      setpoint,
      output:         parseFloat(currentOutput.toFixed(6)),
      error:          parseFloat(error.toFixed(6)),
      p_term:         parseFloat(pTerm.toFixed(6)),
      i_term:         parseFloat(iTerm.toFixed(6)),
      d_term:         parseFloat(dTerm.toFixed(6)),
      control_signal: parseFloat(controlSignal.toFixed(6)),
    });

    // 6. Advance plant state (pass dt so plant update uses correct timestep)
    const next    = plantUpdate(controlSignal, plantState, dt);
    plantState    = next.state;
    currentOutput = next.y;

    prevError = error;
  }

  return results;
}

/**
 * Computes performance metrics from a completed simulation time-series.
 *
 * @param {Array<Object>} data     - Output of runPID().
 * @param {number}        setpoint - The target value used in simulation.
 * @returns {Object} Metrics object:
 *   {
 *     riseTime       {number|null} - Time to go from 10% to 90% of setpoint (s)
 *     overshoot      {number}      - (peak - setpoint) / setpoint × 100 (%)
 *     settlingTime   {number|null} - First time output stays within ±2% band (s)
 *     steadyStateError {number}    - Mean error over final 10% of simulation
 *     itae           {number}      - Integral Time-weighted Absolute Error
 *   }
 */
function computeMetrics(data, setpoint) {
  if (!data || data.length === 0) {
    return { riseTime: null, overshoot: 0, settlingTime: null, steadyStateError: 0, itae: 0 };
  }

  const sp     = Math.abs(setpoint) > 1e-9 ? setpoint : 1;
  const band   = Math.abs(sp) * 0.02;       // ±2% settling band
  const lo10   = sp * 0.10;
  const hi90   = sp * 0.90;

  let riseStart    = null;
  let riseEnd      = null;
  let peakOutput   = -Infinity;
  let settlingTime = null;
  let itae         = 0;
  let inBand       = false;
  let bandStart    = null;

  for (let i = 0; i < data.length; i++) {
    const { t, output, error } = data[i];

    // ITAE: ∫ t·|e(t)| dt  (trapezoidal, simplified to rectangular)
    const dt = i > 0 ? t - data[i - 1].t : 0;
    itae += t * Math.abs(error) * dt;

    // Peak tracking (for overshoot)
    if (output > peakOutput) peakOutput = output;

    // Rise time: time from first crossing 10% to first crossing 90%
    if (riseStart === null && output >= lo10) riseStart = t;
    if (riseStart !== null && riseEnd === null && output >= hi90) riseEnd = t;

    // Settling time: last time output exits ±2% band
    if (Math.abs(output - sp) <= band) {
      if (!inBand) { inBand = true; bandStart = t; }
    } else {
      inBand = false;
      bandStart = null;
    }
  }

  // Settling time = time when it permanently enters the band
  // We find the last exit and take the entry just after it
  settlingTime = bandStart;

  // Steady-state error: average error over last 10% of simulation
  const tail      = data.slice(Math.floor(data.length * 0.9));
  const ssError   = tail.reduce((sum, d) => sum + Math.abs(d.error), 0) / tail.length;

  // Overshoot (only if output exceeded setpoint from below)
  const overshoot = sp > 0 && peakOutput > sp
    ? ((peakOutput - sp) / sp) * 100
    : 0;

  return {
    riseTime:         riseEnd !== null && riseStart !== null ? parseFloat((riseEnd - riseStart).toFixed(3)) : null,
    overshoot:        parseFloat(overshoot.toFixed(2)),
    settlingTime:     settlingTime !== null ? parseFloat(settlingTime.toFixed(3)) : null,
    steadyStateError: parseFloat(ssError.toFixed(4)),
    itae:             parseFloat(itae.toFixed(4)),
  };
}

module.exports = { runPID, computeMetrics };
