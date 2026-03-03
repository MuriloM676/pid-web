# PID Control Simulator

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat-square&logo=node.js)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite)
![Recharts](https://img.shields.io/badge/Recharts-2.8-22B5BF?style=flat-square)
![Express](https://img.shields.io/badge/Express-4.18-000000?style=flat-square&logo=express)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

> An industrial-grade, real-time **PID controller simulation platform** built as a full-stack portfolio project. Tune proportional-integral-derivative gains interactively, observe animated system responses, and compare tuning methods side-by-side — all in a visually striking SCADA/HMI-inspired interface.

---

## Screenshot

<!-- Replace with actual screenshot -->
```
╔═══════════════════════════════════════════════════════════╗
║  PLANT MODEL    │   REALTIME RESPONSE CHART   │  METRICS  ║
║  ─────────────  │   ─────────────────────────  │  ───────  ║
║  🚀 Altitude    │     ░░░░░░░░░░░░░░           │  Rise 1.2s║
║  🌡️ Temperature │   ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾         │  OS   8%  ║
║  ⚙️ Motor Speed │  ╱                          │  SS   0.1  ║
║                 │                             │           ║
║  Kp ██████░░░  │   — Setpoint  ▬ Output      │  ITAE 42  ║
║  Ki ███░░░░░░  │   ▪ Error                   │  [GOOD]    ║
║  Kd █████░░░░  │                             │           ║
╚═══════════════════════════════════════════════════════════╝
```

---

## Features

- **Real-time animated chart** — simulation data rendered in progressive 5-point chunks, giving a live oscilloscope feel
- **Three plant models** — discretized transfer functions for altitude, temperature, and motor speed control
- **Full PID engine** — discrete implementation with anti-windup, derivative filtering (Tustin method), and output saturation
- **Tuning method comparison** — Manual vs. Ziegler-Nichols vs. Auto-tune overlaid on a single chart with ITAE ranking
- **Performance metrics** — rise time, overshoot %, settling time, steady-state error, ITAE index with status badges
- **Industrial HMI aesthetic** — dark SCADA-inspired interface with amber/cyan accents, scan-line animation, JetBrains Mono data font
- **Mobile responsive** — stacks vertically on screens <768px

---

## Tech Stack

| Layer     | Technology |
|-----------|-----------|
| Frontend  | React 18 + Vite 5 |
| Charts    | Recharts 2.8 |
| HTTP      | Axios |
| Backend   | Node.js 18 + Express 4.18 |
| Fonts     | JetBrains Mono, Rajdhani (Google Fonts) |

---

## How to Run

### Prerequisites
- Node.js ≥ 18.0

### 1. Start the Backend API

```bash
cd backend
npm install
npm start
# API running at http://localhost:3001
```

For development with auto-reload:
```bash
npm run dev   # requires nodemon (installed as devDependency)
```

### 2. Start the Frontend

```bash
cd frontend
npm install
npm run dev
# App running at http://localhost:5173
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### 3. Build for Production

```bash
cd frontend
npm run build   # outputs to frontend/dist/
```

---

## API Reference

| Method | Endpoint        | Description |
|--------|-----------------|-------------|
| GET    | `/api/health`   | Health check |
| GET    | `/api/systems`  | List available plant models |
| POST   | `/api/simulate` | Run single PID simulation |
| POST   | `/api/compare`  | Run 3-method comparison |

### POST `/api/simulate` — Request Body

```json
{
  "systemId": "altitude",
  "Kp": 1.2,
  "Ki": 0.1,
  "Kd": 2.5,
  "setpoint": 100
}
```

### POST `/api/simulate` — Response

```json
{
  "system": { "id": "altitude", "name": "Altitude Control" },
  "gains": { "Kp": 1.2, "Ki": 0.1, "Kd": 2.5 },
  "setpoint": 100,
  "data": [
    { "t": 0, "setpoint": 100, "output": 0, "error": 100, "p_term": 120, "i_term": 0, "d_term": 0, "control_signal": 120 },
    ...
  ],
  "metrics": {
    "riseTime": 1.25,
    "overshoot": 7.4,
    "settlingTime": 3.8,
    "steadyStateError": 0.04,
    "itae": 287.3
  }
}
```

---

## Plant Models

### 1. Altitude Control — `G(s) = 1 / (s² + 0.5s)`

A second-order integrating plant representing a drone or rocket under thrust control. The double-integrating behaviour means constant thrust produces continuously accelerating motion, not steady velocity. The `0.5s` term models aerodynamic drag. This system is **inherently unstable** without feedback and requires well-tuned derivative action to avoid runaway overshoot.

**State-space:**
```
ẋ₁ = x₂              (velocity → position)
ẋ₂ = -0.5x₂ + u      (acceleration with drag damping)
y   = x₁              (altitude output)
```

### 2. Temperature Control — `G(s) = 2 / (10s + 1)` with 2-step delay

A first-order lag (static gain K=2, time constant τ=10 s) with transport delay. Models an industrial oven where a heater increases temperature and a sensor measures it downstream with a 2-step Euler delay. Large integral gains can cause windup and oscillation — this system benefits from conservative Ki tuning.

**State-space:**
```
ẋ = (-x + 2u) / 10    (first-order thermal lag)
y  = x(t - 2Δt)       (delayed measurement)
```

### 3. Motor Speed Control — `G(s) = 100 / (0.1s + 1)`

A fast first-order system with high gain (K=100) and small time constant (τ=0.1 s). Represents a DC brushed motor's angular velocity response to armature voltage. The high open-loop gain means even small `Kp` produces aggressive responses; derivative filtering is essential to prevent noise-induced chatter.

**State-space:**
```
ẋ = (-x + 100u) / 0.1   (10x damping + high gain)
y  = x                   (angular velocity)
```

---

## PID Controller — Explained for Non-Control Engineers

A **PID controller** continuously calculates the difference between a desired setpoint and the measured process output (called the "error"), then computes a corrective action based on three terms:

| Term | Formula | Effect |
|------|---------|--------|
| **Proportional** (P) | `Kp × e(t)` | Reacts proportionally to current error. Large Kp = fast but oscillatory response. |
| **Integral** (I) | `Ki × ∫e dt` | Accumulates past errors, eliminating steady-state offset. Too large → windup & oscillation. |
| **Derivative** (D) | `Kd × de/dt` | Anticipates future error by reacting to rate of change. Dampes oscillation but amplifies noise. |

**Anti-windup** prevents the integral from "winding up" to large values when the actuator is saturated — the integrator is clamped to ±100.

**Derivative filtering** (N=20 coefficient, Tustin-discretized 1st-order IIR) prevents the `Kd × de/dt` term from amplifying high-frequency measurement noise.

---

## Ziegler-Nichols Auto-Tuning

The Ziegler-Nichols method determines gains by finding the **ultimate gain** (Ku) — the proportional gain at which the system oscillates persistently — and the **oscillation period** (Tu):

| System      | Ku  | Tu   | Computed Kp | Computed Ki | Computed Kd |
|-------------|-----|------|-------------|-------------|-------------|
| Altitude    | 8   | 3.2  | 4.8         | 3.0         | 1.92        |
| Temperature | 4   | 12.0 | 2.4         | 0.4         | 3.6         |
| Motor Speed | 15  | 0.8  | 9.0         | 22.5        | 0.9         |

Formulas (classic PID):
- `Kp = 0.6 × Ku`
- `Ki = 1.2 × Ku / Tu`
- `Kd = 0.075 × Ku × Tu`

Z-N tends to produce aggressive designs — compare with Auto-tune (conservative baseline: Kp=2, Ki=0.5, Kd=1) and your manual tuning via the **Comparison** panel.

---

## Project Structure

```
pid-simulator/
├── backend/
│   ├── server.js           # Express REST API, CORS, routing
│   ├── pidController.js    # Discrete PID engine + metrics computation
│   ├── systems.js          # Plant model state-space equations
│   └── package.json
└── frontend/
    ├── index.html
    ├── vite.config.js
    ├── package.json
    └── src/
        ├── main.jsx
        ├── App.jsx              # Root layout (3-column)
        ├── components/
        │   ├── SystemSelector.jsx   # Plant model picker
        │   ├── PIDSliders.jsx       # Gain controls + formula preview
        │   ├── RealtimeChart.jsx    # Animated recharts LineChart
        │   ├── MetricsPanel.jsx     # HMI readouts with status badges
        │   └── ComparisonPanel.jsx  # 3-method overlay + table
        ├── hooks/
        │   └── useSimulation.js     # Simulation state + animation
        ├── utils/
        │   └── zieglerNichols.js    # ZN formula utilities
        └── styles/
            └── main.css             # Industrial HMI CSS design system
```

---

## License

MIT — free to use, modify, and include in portfolio projects.
