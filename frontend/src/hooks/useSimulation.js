/**
 * @file useSimulation.js
 * @description React custom hook that drives the PID simulation lifecycle.
 *
 * Responsibilities:
 *   - POST to /api/simulate with current gains and system
 *   - Animate chart data in 5-point chunks every 50ms for real-time feel
 *   - Expose comparison data via /api/compare
 *   - Compute and expose performance metrics
 *
 * Returned interface:
 *   {
 *     data         {Array}   - Animated chart data points (grows during sim)
 *     fullData     {Array}   - Complete dataset returned from API
 *     isRunning    {boolean} - True while animation is in progress
 *     isLoading    {boolean} - True while API request is in flight
 *     metrics      {Object}  - Performance metrics object
 *     error        {string}  - Error message, or null
 *     run          {Function} - Triggers a simulation: run({ systemId, Kp, Ki, Kd, setpoint })
 *     reset        {Function} - Clears all data and state
 *     runComparison {Function} - Triggers comparison: runComparison({ systemId, Kp, Ki, Kd, setpoint })
 *     comparisonData {Object|null} - { system, setpoint, methods }
 *     isComparing  {boolean}
 *   }
 */

import { useState, useRef, useCallback } from 'react';
import axios from 'axios';

const API_BASE    = '/api';
const CHUNK_SIZE  = 5;    // data points pushed per tick
const TICK_MS     = 50;   // ms between animation ticks

/**
 * Custom hook for PID simulation state management.
 * @returns {Object} Simulation controls and reactive state.
 */
export function useSimulation() {
  const [data,           setData]           = useState([]);
  const [fullData,       setFullData]       = useState([]);
  const [isRunning,      setIsRunning]      = useState(false);
  const [isLoading,      setIsLoading]      = useState(false);
  const [metrics,        setMetrics]        = useState(null);
  const [error,          setError]          = useState(null);
  const [comparisonData, setComparisonData] = useState(null);
  const [isComparing,    setIsComparing]    = useState(false);

  // Ref to hold the animation interval so we can cancel it on reset
  const animIntervalRef = useRef(null);
  // Ref to track current animation position in fullData
  const animIndexRef    = useRef(0);
  // Ref to hold full data during animation
  const fullDataRef     = useRef([]);

  /**
   * Cancels any in-progress animation interval.
   */
  const cancelAnimation = useCallback(() => {
    if (animIntervalRef.current) {
      clearInterval(animIntervalRef.current);
      animIntervalRef.current = null;
    }
  }, []);

  /**
   * Starts the animated reveal of fullData in CHUNK_SIZE increments.
   * @param {Array} allData - Complete time-series from API.
   */
  const startAnimation = useCallback((allData) => {
    cancelAnimation();
    animIndexRef.current = 0;
    fullDataRef.current  = allData;
    setIsRunning(true);
    setData([]);

    animIntervalRef.current = setInterval(() => {
      animIndexRef.current = Math.min(
        animIndexRef.current + CHUNK_SIZE,
        fullDataRef.current.length
      );

      setData(fullDataRef.current.slice(0, animIndexRef.current));

      if (animIndexRef.current >= fullDataRef.current.length) {
        cancelAnimation();
        setIsRunning(false);
      }
    }, TICK_MS);
  }, [cancelAnimation]);

  /**
   * Runs a single PID simulation.
   * @param {Object} params
   * @param {string} params.systemId  - Plant model identifier.
   * @param {number} params.Kp        - Proportional gain.
   * @param {number} params.Ki        - Integral gain.
   * @param {number} params.Kd        - Derivative gain.
   * @param {number} params.setpoint  - Target setpoint value.
   */
  const run = useCallback(async ({ systemId, Kp, Ki, Kd, setpoint }) => {
    cancelAnimation();
    setIsLoading(true);
    setError(null);
    setMetrics(null);
    setData([]);
    setFullData([]);
    setComparisonData(null);

    try {
      const res = await axios.post(`${API_BASE}/simulate`, {
        systemId,
        Kp: parseFloat(Kp),
        Ki: parseFloat(Ki),
        Kd: parseFloat(Kd),
        setpoint: parseFloat(setpoint),
      });

      const { data: apiData, metrics: apiMetrics } = res.data;
      setFullData(apiData);
      setMetrics(apiMetrics);
      fullDataRef.current = apiData;
      startAnimation(apiData);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Simulation request failed';
      setError(msg);
      setIsRunning(false);
    } finally {
      setIsLoading(false);
    }
  }, [cancelAnimation, startAnimation]);

  /**
   * Runs a three-method comparison (Manual / Ziegler-Nichols / Auto-tune).
   * @param {Object} params - Same shape as run().
   */
  const runComparison = useCallback(async ({ systemId, Kp, Ki, Kd, setpoint }) => {
    setIsComparing(true);
    setError(null);

    try {
      const res = await axios.post(`${API_BASE}/compare`, {
        systemId,
        Kp: parseFloat(Kp),
        Ki: parseFloat(Ki),
        Kd: parseFloat(Kd),
        setpoint: parseFloat(setpoint),
      });

      setComparisonData(res.data);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Comparison request failed';
      setError(msg);
    } finally {
      setIsComparing(false);
    }
  }, []);

  /**
   * Resets all simulation state to initial conditions.
   */
  const reset = useCallback(() => {
    cancelAnimation();
    setData([]);
    setFullData([]);
    setMetrics(null);
    setError(null);
    setComparisonData(null);
    setIsRunning(false);
    setIsLoading(false);
    setIsComparing(false);
    animIndexRef.current = 0;
    fullDataRef.current  = [];
  }, [cancelAnimation]);

  return {
    data,
    fullData,
    isRunning,
    isLoading,
    metrics,
    error,
    run,
    reset,
    runComparison,
    comparisonData,
    isComparing,
  };
}
