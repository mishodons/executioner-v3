# V1 → V2 Chart Replication Guide

This sandbox contains `PriceChartPro.tsx`, a direct port of the "TradingView feel" from Executioner V1 into a V2-compatible React component.

## Key Improvements over Default V2 Chart:
- **Candlestick Series**: Real-time candlesticks with volume histograms.
- **Historical Data**: Automatically fetches 24h-168h of historical data from Hyperliquid Info API on load/interval change.
- **2D Grab Panning**: Hold the LEFT MOUSE BUTTON on the chart (not the axis) and drag vertically to override the auto-scale and pan the price range manually. **(V1's signature physics hack).**
- **Y-Axis Scroll Zoom**: Hover over the right price scale and use the MOUSE WHEEL to contract/expand the price margins.
- **Interval Switcher**: Quick toggle between 1m, 5m, 15m, 1h, 1d (updates data instantly).
- **OHLC Display**: Real-time hover display of Open, High, Low, Close prices.
- **Double-Click Reset**: Double-click the chart area to reset the auto-scale and time-scale.
- **Dotted Price Lines**: Horizontal dotted lines now appear for each armed setup automatically.

## Pro Components in Sandbox:
- **`PriceChartPro.tsx`**: Advanced chart.
- **`ArmFormPro.tsx`**: A direct fix for the "Click-to-Populate" bug. It correctly syncs its internal state with chart clicks.
- **`SandboxDashboard.tsx`**: A combined view to verify all "Pro" features together.

## How to Test the Sandbox (Local Host):

I have created a dedicated **Sandbox Dashboard** so you can verify the fixes without impacting your official V2 page.

### 1. Temporary Swap (Verification):
Edit `frontend/src/App.tsx`:
```diff
-import { Dashboard } from './pages/Dashboard'
+import { SandboxDashboard as Dashboard } from '../sandbox/SandboxDashboard'
```

### 2. What to Verify:
1.  **Click-to-Populate**: Click anywhere on the chart. The `Liquidity Level` in the form should update **instantly**.
2.  **Dotted Lines**: Arm a setup - you should see a persistent dotted horizontal line at your target price.

## Why Sandbox?
I've constructed this in the `sandbox/` folder so you can review the technical "physics" of the panning/zooming logic independently before committing it to your main production UI. 

### Prerequisites:
- `lightweight-charts` (Already installed in V2)
- Tailwind CSS (Already configured in V2)
- Node.js (v18+)
