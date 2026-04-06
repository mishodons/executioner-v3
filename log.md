# Change Log — Trading Executioner

---

## [2026-04-05] — v2 Initial Setup & Repairs
- Created `.env` from `.env.example` (PAPER_MODE=true, DATABASE_PATH=trading_executioner.db)
- Fixed `TypeError` in `api/ws.py`: removed unused `request: Request` arg from WS endpoint signature
- Added missing `r_multiple: number | null` to `src/lib/types.ts` Setup interface
- Fixed `Time` vs `UTCTimestamp` comparison in `PriceChart.tsx`
- Removed unused `useState` import in `useEngineStream.ts`
- Ran `pip install -r requirements.txt` and `npm install`
- Built frontend (`npm run build`), verified live on port 8001

## [2026-04-06] — v2 Advanced Charting ("Pro" features)
- 2D free-panning: custom mouse-drag handler, overrides auto-scaling
- Y-axis scroll zoom: independent vertical zoom on price axis
- Click-to-populate liquidity level: key-remount strategy in `Dashboard.tsx`
- Liquidity level visualization: armed setups rendered as thick dotted horizontal lines with right-axis labels
- Sandbox tested before merging into production; final `npm run build` verified clean

---

## [2026-04-06] — v3 Hardening (VPS Production Audit)

**Source:** Copied from `executioner_v2/`. All changes below are v3-only.

### Critical Fixes

**1. CORS broken on VPS** (`core/config.py`, `main.py`)
- Default `cors_origins` changed from `["http://localhost:5173"]` → `["*"]`
- Frontend is served by FastAPI itself (same origin), so CORS only matters during local dev
- `allow_credentials` in CORS middleware auto-set to `False` when origins is `["*"]` (browser spec requirement)

**2. DATABASE_PATH relative to CWD** (`core/database.py`)
- Added `_resolve_db_path()`: if path is relative, anchors it to `main.py`'s directory
- Prevents opening a wrong/empty DB when systemd `WorkingDirectory` differs from project root
- Absolute path example added to `.env.example` (`/var/lib/executioner/trading_executioner.db`)

**3. No retry on order placement** (`engine/order_manager.py`)
- Added `_retry_api_call(call_fn, label, max_attempts=3, base_delay=1.0)` — exponential backoff (1s → 2s)
- Applied to: `place_market_order`, `place_stop_market_order`, `place_limit_order` (all TPs), emergency close (5 attempts, 0.5s base)
- `RiskValidationError` is never retried (deterministic)

**4. Cancel timeout silent failure** (`engine/order_manager.py`)
- `cancel_all_orders` now tracks confirmed-cancelled vs still-pending order IDs separately
- On `asyncio.TimeoutError`: logs CRITICAL with exact list of order IDs that **may still be live on exchange**
- Audit event written with `possibly_live` list for post-incident review

**5. TP3 hit without TP1/TP2** (`engine/order_manager.py`)
- `handle_tp_fill` now checks `setup.tp1_hit` / `setup.tp2_hit` before finalizing TP3
- If missing: logs WARNING + writes audit event `tp_sequence_warning` — does not crash, but flags the PnL as potentially wrong

### High Severity Fixes

**6. Graceful shutdown** (`engine/engine_runner.py`)
- `stop_engine_tasks` now:
  1. Waits up to 8s for in-flight `entry_*`, `tp*_*`, `stop_*` asyncio tasks to complete
  2. After timeout, cancels remaining tasks and logs their names
  3. CRITICAL-logs all setups in FILLED/STOP_PLACED/OPEN/TP_HIT states with their order IDs and entry prices
  4. Writes `shutdown_with_open_positions` audit event
  5. Only then cancels background tasks and closes DB

**7. Feed errors not surfaced to frontend** (`engine/feed_manager.py`, `engine/engine_runner.py`)
- `FeedManager.run()` now accepts `on_status_change(connected: bool, message: str)` callback
- Called on: first tick after reconnect (→ connected=True), every disconnect/timeout (→ connected=False)
- Engine wires this to `notify_subscribers(WSEngineStatus)` — frontend receives real-time feed status
- `_set_connected` / `_set_disconnected` are edge-triggered (no spam on every tick)

**8. Paper engine double-fill on reconnect** (`engine/paper_engine.py`)
- `on_price_tick(symbol, price, timestamp=None)` — added optional `timestamp` param
- Deduplication: skips tick if `timestamp <= last_tick_ts[symbol]`
- Engine passes `update.timestamp` to paper engine on every tick
- Prevents duplicate fills when WebSocket replays ticks on reconnect

**9. No rate limiting on exchange API** (`hyperliquid/client.py`)
- Added `_RateLimiter` class: asyncio.Lock-based token bucket, 5 calls/sec
- All live REST calls (`get_current_price`, `place_market_order`, `place_limit_order`, `place_stop_market_order`, `cancel_order`) call `await self._rate_limiter.acquire()` before firing
- Paper mode calls are in-process — no limiter applied

### Medium Severity Fixes

**10. price_snapshots table grows unbounded** (`core/database.py`, `engine/engine_runner.py`)
- Added `prune_price_snapshots(days=7)` — deletes rows older than 7 days
- Called from `_heartbeat_writer` once per hour (every 720 heartbeat ticks × 5s)
- Logs count of deleted rows at INFO level

### VPS Deployment Guide
- Full systemd unit file template added to `.env.example`
- Nginx TLS reverse proxy config added to `.env.example`
- DB absolute path example added
- Build steps documented

### Files Changed in v3
| File | Changes |
|------|---------|
| `core/config.py` | CORS default → `["*"]` |
| `main.py` | `allow_credentials` conditional; version → 3.0.0 |
| `core/database.py` | Absolute DB path resolution; `prune_price_snapshots()` |
| `engine/order_manager.py` | `_retry_api_call()`; cancel timeout logging; TP3 validation |
| `engine/engine_runner.py` | Graceful shutdown; feed status callback wiring; hourly pruning |
| `engine/feed_manager.py` | `on_status_change` callback; connect/disconnect edge detection |
| `engine/paper_engine.py` | Timestamp deduplication in `on_price_tick` |
| `hyperliquid/client.py` | `_RateLimiter`; rate limit applied to all live REST calls |
| `.env.example` | VPS deployment guide, systemd unit, Nginx config |

### What Was NOT Changed (intentional)
- `threading.Lock` in `database.py` — in single-threaded asyncio, contention is impossible; lock is held only for the duration of a fast SQLite write. Replacing with `asyncio.Lock` would require making all DB functions async and transitioning the entire state_machine call chain — a large refactor with no practical benefit at this scale.
- No structured logging — `logging.basicConfig` with stdout is correct for systemd (journald captures it). Adding a logging framework is deferred.
- No external alerting (Discord/Telegram) — deferred.
