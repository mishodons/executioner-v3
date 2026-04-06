from __future__ import annotations

import asyncio
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Request

from engine.engine_runner import EngineState

logger = logging.getLogger(__name__)

router = APIRouter()


@router.websocket("/ws")
async def ws_endpoint(websocket: WebSocket) -> None:
    """
    Single WebSocket endpoint — streams all engine events to the React frontend.

    Event types:
      - price_tick     {"type": "price_tick", "symbol": "BTC", "price": 65000.0, "timestamp": "..."}
      - setup_updated  {"type": "setup_updated", "setup": {...}}
      - heartbeat      {"type": "heartbeat", "ts": "...", "paper_mode": true, "active_setups": 2}
      - engine_status  {"type": "engine_status", "running": true, "message": "..."}

    The client subscribes to all event types on this single connection.
    A per-client asyncio.Queue (maxsize=1000) decouples the engine from slow clients.
    If the queue overflows, the client is silently dropped.
    """
    await websocket.accept()
    engine: EngineState = websocket.app.state.engine

    q: asyncio.Queue = asyncio.Queue(maxsize=1000)
    engine.ws_queues.append(q)
    logger.info("WebSocket client connected (total=%d)", len(engine.ws_queues))

    try:
        while True:
            event = await q.get()
            await websocket.send_text(json.dumps(event))
    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except Exception as exc:
        logger.warning("WebSocket error: %s", exc)
    finally:
        try:
            engine.ws_queues.remove(q)
        except ValueError:
            pass
        logger.info("WebSocket client removed (total=%d)", len(engine.ws_queues))
