/**
 * @file zieglerNichols.js
 * @description Ziegler-Nichols PID auto-tuning utility for the PID Simulator frontend.
 *
 * The classic Ziegler-Nichols frequency-response method determines PID gains
 * by finding the "ultimate" (critical) gain Ku at which the closed-loop system
 * begins to oscillate, and measuring the oscillation period Tu.
 *
 * Classic PID formulas (Z-N table):
 *   Kp = 0.6  · Ku
 *   Ki = 1.2  · Ku / Tu   (= Kp / (0.5·Tu), expressed as gain coefficient)
 *   Kd = 0.075 · Ku · Tu  (= Kp · 0.125·Tu)
 *
 * Note: Z-N tends to produce aggressive, oscillatory designs.
 * It serves here as a contrast to manual and auto-tune results.
 */

'use strict';

/**
 * Known ultimate gain and period for each plant model.
 * Derived from frequency-domain analysis or empirical step-response tests.
 * @type {Object.<string, { Ku: number, Tu: number }>}
 */
export const ZN_PARAMS = {
  altitude:    { Ku: 8,  Tu: 3.2,  label: 'Altitude'     },
  temperature: { Ku: 4,  Tu: 12,   label: 'Temperature'  },
  motor:       { Ku: 15, Tu: 0.8,  label: 'Motor Speed'  },
};

/**
 * Computes Ziegler-Nichols classic PID gains for a given system.
 *
 * @param {string} systemId - One of 'altitude' | 'temperature' | 'motor'.
 * @returns {{
 *   Kp: number,
 *   Ki: number,
 *   Kd: number,
 *   Ku: number,
 *   Tu: number
 * }} Computed gains and the underlying Ku/Tu used.
 *
 * @throws {Error} If systemId is not recognized.
 *
 * @example
 * const gains = computeZNGains('motor');
 * // → { Kp: 9, Ki: 22.5, Kd: 0.9, Ku: 15, Tu: 0.8 }
 */
export function computeZNGains(systemId) {
  const params = ZN_PARAMS[systemId];
  if (!params) {
    throw new Error(`Unknown system "${systemId}" for Ziegler-Nichols calculation.`);
  }

  const { Ku, Tu } = params;

  return {
    Kp: parseFloat((0.6   * Ku).toFixed(4)),
    Ki: parseFloat((1.2   * Ku / Tu).toFixed(4)),
    Kd: parseFloat((0.075 * Ku * Tu).toFixed(4)),
    Ku,
    Tu,
  };
}

/**
 * Returns the "Auto-tune" heuristic baseline gains.
 * These represent a safe, conservative starting point for any system.
 * Kp=2 provides moderate proportional response,
 * Ki=0.5 gives slow integration to eliminate steady-state error,
 * Kd=1 adds light derivative damping.
 *
 * @returns {{ Kp: number, Ki: number, Kd: number }}
 */
export function autoTuneGains() {
  return { Kp: 2, Ki: 0.5, Kd: 1 };
}
