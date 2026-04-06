from __future__ import annotations

import asyncio
import logging
from datetime import datetime
from typing import Awaitable, Callable, Optional

import core.database as db
from core.models import AuditEvent, PriceUpdate
from core.config import settings

logger = logging.getLogger(__name__)

# Type alias for the optional status callback
OnFeedStatus = Callable[[bool, str], None]  # (connected: bool, message: str) -> None


class FeedManager:
    """
    Manages the real-time WebSocket price feed.

    Reconnects with exponential backoff on disconnection.
    Detects feed timeouts and forces reconnect.
    Notifies the engine of connect/disconnect events via on_status_change so the
    frontend can display a warning when the feed is blind.
    """

    def __init__(self) -> None:
        self._last_prices: dict[str, float] = {}
        self._last_message_time: Optional[datetime] = None
        self._connected: bool = False

    def get_last_price(self, symbol: str) -> Optional[float]:
        return self._last_prices.get(symbol)

    async def run(
        self,
        symbols: list[str],
        on_price: Callable[[PriceUpdate], Awaitable[None]],
        client,  # HyperliquidClient — avoids circular import
        on_status_change: Optional[OnFeedStatus] = None,
    ) -> None:
        """
        Subscribe to price feed. Reconnects forever on failure.

        on_status_change(connected, message) is called on every connect/disconnect
        so the engine can push a WSEngineStatus event to all frontend clients.
        """
        delay = settings.feed_reconnect_delay_seconds
        max_delay = 60.0

        while True:
            try:
                self._last_message_time = datetime.utcnow()

                feed_task = asyncio.create_task(
                    self._run_feed(symbols, on_price, client, on_status_change)
                )
                watchdog_task = asyncio.create_task(
                    self._watchdog(feed_task, on_status_change)
                )

                done, pending = await asyncio.wait(
                    [feed_task, watchdog_task],
                    return_when=asyncio.FIRST_COMPLETED,
                )

                for t in pending:
                    t.cancel()

                for t in done:
                    if not t.cancelled() and t.exception():
                        raise t.exception()  # type: ignore[misc]

                msg = f"Feed ended; reconnecting in {delay:.0f}s"
                logger.warning(msg)
                self._set_disconnected(on_status_change, msg)
                delay = min(delay * 2, max_delay)

            except asyncio.CancelledError:
                logger.info("FeedManager cancelled")
                self._set_disconnected(on_status_change, "Feed cancelled")
                return
            except Exception as exc:
                msg = f"Feed error: {exc} — reconnecting in {delay:.0f}s"
                logger.error(msg)
                self._set_disconnected(on_status_change, str(exc))
                db.append_audit_event(AuditEvent(
                    event_type="system",
                    payload={"action": "feed_disconnect", "reason": str(exc)},
                    source="feed_manager",
                ))
                await asyncio.sleep(delay)
                delay = min(delay * 2, max_delay)
            else:
                delay = settings.feed_reconnect_delay_seconds

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _set_disconnected(
        self,
        on_status_change: Optional[OnFeedStatus],
        message: str,
    ) -> None:
        if self._connected:
            self._connected = False
            if on_status_change:
                on_status_change(False, f"Feed disconnected: {message}")

    def _set_connected(
        self,
        on_status_change: Optional[OnFeedStatus],
        symbols: list[str],
    ) -> None:
        if not self._connected:
            self._connected = True
            if on_status_change:
                on_status_change(True, f"Feed connected for {symbols}")

    async def _run_feed(
        self,
        symbols: list[str],
        on_price: Callable[[PriceUpdate], Awaitable[None]],
        client,
        on_status_change: Optional[OnFeedStatus],
    ) -> None:
        async def wrapped_callback(update: PriceUpdate) -> None:
            self._last_prices[update.symbol] = update.price
            self._last_message_time = update.timestamp
            # Notify connected on first tick after reconnect
            self._set_connected(on_status_change, symbols)
            await on_price(update)

        await client.subscribe_price_feed(symbols, wrapped_callback)

    async def _watchdog(
        self,
        feed_task: asyncio.Task,
        on_status_change: Optional[OnFeedStatus],
    ) -> None:
        """Cancel the feed task if no message received within timeout."""
        while not feed_task.done():
            await asyncio.sleep(5)
            if self._last_message_time is None:
                continue
            elapsed = (datetime.utcnow() - self._last_message_time).total_seconds()
            if elapsed > settings.feed_timeout_seconds:
                msg = f"Feed timeout ({elapsed:.0f}s since last message) — forcing reconnect"
                logger.warning(msg)
                self._set_disconnected(on_status_change, msg)
                db.append_audit_event(AuditEvent(
                    event_type="system",
                    payload={"action": "feed_timeout", "elapsed_seconds": elapsed},
                    source="feed_manager",
                ))
                feed_task.cancel()
                return
