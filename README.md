# Ship Radar Digital System Simulator

Interactive educational simulator for a **Ship Radar Digital System** built with **React**, **TypeScript**, **Tailwind CSS**, **HTML5 Canvas**, and **Three.js**. Designed for Digital Systems Engineering and Marine Engineering (*Teknik Perkapalan*) coursework, the application models a 4-state Finite State Machine (`S0`–`S3`), 11 deterministic guard-condition transitions, ARPA collision risk evaluation (`CPA` & `TCPA`), and both an **Inside View** bridge radar console and an **Outside View** 3D maritime ocean visualization.

---

## Features

- **Inside View (Bridge Radar Console)**:
  - Circular **PPI (Plan Position Indicator)** radar display (`HTML5 Canvas`) with 360° rotating sweep (active strictly in `S1`), range rings (`3`, `6`, `12`, `24 NM`), 8 azimuth bearings (`000°`–`315°`), own-ship kinematics, target blips, movement trails, and velocity vectors.
  - **Interactive 4-Node FSM Diagram** (`SVG`) with directional guard arrows and active transition highlights.
  - **Live 11-Row FSM Truth Table** highlighting matching guard conditions in real time + **Transition History Log** with CSV export.
  - **8-Subsystem Hardware Matrix** (`Power Supply`, `Transmitter`, `Antenna`, `Receiver`, `Signal Processor`, `Display Unit`, `ARPA`, `Alarm`) synchronized to the active FSM state.
  - **Target & ARPA Manager** supporting moving vessels, stationary buoys, sea clutter/noise, `CPA`/`TCPA` collision risk thresholds, and a toggleable **Web Audio API** collision alarm.
- **Outside View (3D Maritime Environment)**:
  - Interactive **Three.js** WebGL scene featuring a multi-part commercial cargo ship, animated ocean waves, `OrbitControls` camera rotation/zoom, and 4 camera presets (`3/4 Maritime`, `Radar Mast`, `Aerial Scope`, `Bow Chase`).
  - Bridge-mounted radar antenna synchronized with `S1` rotation, expanding cyan RF transmit pulses (`S1`), amber reflected echo waves returning from target vessels (`S2`), and target detection/collision rings (`S3`).

---

## Architecture & Tech Stack

- **Frontend & UI**: React 19, TypeScript, Tailwind CSS v4, Lucide React
- **2D Radar & Diagrams**: HTML5 2D Canvas (`RadarDisplay.tsx`), Inline SVG (`FsmDiagram.tsx`)
- **3D Engine**: Three.js (`OutsideShipView.tsx`, `src/three/shipModels.ts`)
- **Simulation & FSM Logic (Client-Side)**: Pure TypeScript modules in `src/engine/` (`fsm.ts`, `arpa.ts`, `audioAlarm.ts`)
- **Build Tool**: Vite 8
- **Backend / Database / API**: **None.** All FSM transitions, radar kinematics, ARPA calculations, procedural 3D textures, and Web Audio alerts run 100% client-side in the browser with in-memory React state.

### Project Structure

```text
/
├── index.html
├── metadata.json
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── components/
    │   ├── ComponentStatusPanel.tsx
    │   ├── FsmDiagram.tsx
    │   ├── FsmStateMonitor.tsx
    │   ├── OutsideShipView.tsx
    │   ├── RadarDisplay.tsx
    │   ├── TargetArpaPanel.tsx
    │   ├── TopControlBar.tsx
    │   └── TruthTableAndLog.tsx
    ├── engine/
    │   ├── arpa.ts
    │   ├── audioAlarm.ts
    │   └── fsm.ts
    ├── three/
    │   └── shipModels.ts
    └── types/
        └── radar.ts
```

---

## Finite State Machine (FSM) Specification

| State | Name | Description |
|---|---|---|
| `S0` | `OFF/STANDBY` | Power supply active; transmitter & antenna OFF. Awaits `P = 1`. |
| `S1` | `TRANSMIT_SCAN` | Transmitter emits RF pulses; antenna rotates 360° scanning for echoes (`E`). |
| `S2` | `ECHO_PROCESSING` | Receiver & signal processor filter echo and validate target vs noise (`R`). |
| `S3` | `DISPLAY_UPDATE` | PPI plots validated blips, ARPA evaluates `CPA`/`TCPA`, awaits cycle completion (`C`). |

Inputs: `P` (Power), `E` (Echo Detection), `R` (Echo Validation), `C` (Scan Cycle Completion). Setting `P = 0` from any state returns the system to `S0`.

---

## Running Locally

### Prerequisites
- Node.js `18+` (recommended `20+` or `22+`)
- `npm`

### Installation & Development
```bash
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

### Type Check & Production Build
```bash
npm run lint
npm run build
```
The production static bundle will be output to `/dist`, which can be deployed directly to any static hosting provider (Vercel, Netlify, GitHub Pages, Cloudflare Pages, or Google Cloud Run).
