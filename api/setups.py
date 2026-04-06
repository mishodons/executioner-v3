from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

import core.database as db
from core.config import settings
from core.models import Setup, TradeSide
from engine.engine_runner import arm_setup, cancel_setup

logger = logging.getLogger(__name__)

router = APIRouter()


# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------

class ArmSetupRequest(BaseModel):
    symbol: str
    side: str  # "long" | "short"
    liquidity_level: float
    dollar_risk: float = Field(gt=0, le=10_000)

    def validate_side(self) -> None:
        try:
            TradeSide(self.side.lower())
        except ValueError:
            raise ValueError(f"side must be 'long' or 'short', got {self.side!r}")


class SetupResponse(BaseModel):
    setup: dict  # serialised Setup


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.get("/setups/active")
async def get_active_setups() -> list[dict]:
    """Return all currently active setups."""
    setups = db.load_active_setups()
    return [s.model_dump(mode="json") for s in setups]


@router.get("/setups/history")
async def get_history(limit: int = 100, offset: int = 0) -> list[dict]:
    """Return all setups (history), newest first."""
    setups = db.load_all_setups(limit=limit, offset=offset)
    return [s.model_dump(mode="json") for s in setups]


@router.get("/setups/{setup_id}")
async def get_setup(setup_id: str) -> dict:
    setup = db.load_setup(setup_id)
    if setup is None:
        raise HTTPException(status_code=404, detail=f"Setup {setup_id} not found")
    return setup.model_dump(mode="json")


@router.post("/setups", status_code=201)
async def create_setup(body: ArmSetupRequest, request: Request) -> dict:
    """
    Arm a new liquidity setup. Returns 201 with the armed setup.
    Raises 409 if max_open_setups is reached.
    """
    try:
        body.validate_side()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    engine = request.app.state.engine
    try:
        armed = await arm_setup(engine, {
            "symbol": body.symbol,
            "side": body.side.lower(),
            "liquidity_level": body.liquidity_level,
            "dollar_risk": body.dollar_risk,
        })
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except Exception as exc:
        logger.exception("Error arming setup")
        raise HTTPException(status_code=500, detail=str(exc))

    return armed.model_dump(mode="json")


@router.delete("/setups/{setup_id}")
async def cancel_setup_endpoint(setup_id: str, request: Request) -> dict:
    """
    Cancel a setup — cancels all exchange orders and marks CANCELLED.
    Returns 200 only when the exchange confirms cancellation (or 10s timeout fires).
    The cancel button in the UI should stay disabled until this responds.
    """
    engine = request.app.state.engine
    try:
        cancelled = await cancel_setup(engine, setup_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        logger.exception("Error cancelling setup %s", setup_id)
        raise HTTPException(status_code=500, detail=str(exc))

    return cancelled.model_dump(mode="json")


@router.get("/status")
async def engine_status(request: Request) -> dict:
    """Engine health + config snapshot."""
    heartbeat = db.read_heartbeat()
    engine = request.app.state.engine
    return {
        "running": engine.running,
        "paper_mode": settings.paper_mode,
        "testnet": settings.hl_testnet,
        "last_heartbeat": heartbeat.isoformat() if heartbeat else None,
        "active_setups": len(db.load_active_setups()),
    }
