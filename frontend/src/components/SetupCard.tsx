import { useState } from 'react'
import type { Setup } from '../lib/types'
import { stateColor, fmt, fmtTs, ACTIVE_STATES, TERMINAL_STATES } from '../lib/types'

interface Props {
  setup: Setup
  currentPrice?: number
}

export function SetupCard({ setup, currentPrice }: Props) {
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  const isActive = ACTIVE_STATES.has(setup.state)
  const isTerminal = TERMINAL_STATES.has(setup.state)
  const canCancel = isActive && !isTerminal

  async function handleCancel() {
    if (!canCancel || cancelling) return
    setCancelError(null)
    setCancelling(true)
    try {
      // DELETE returns only when exchange confirms — button stays disabled until then
      const res = await fetch(`/api/setups/${setup.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.detail ?? `HTTP ${res.status}`)
      }
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Cancel failed')
      setCancelling(false)
    }
    // Success: state update arrives via WebSocket — no need to do anything here
  }

  // Unrealized R if open
  let unrealizedR: string | null = null
  if (
    currentPrice != null &&
    setup.entry_price_actual != null &&
    setup.stop_price != null
  ) {
    const R = Math.abs(setup.entry_price_actual - setup.stop_price)
    if (R > 0) {
      const direction = setup.side === 'long' ? 1 : -1
      const ur = (direction * (currentPrice - setup.entry_price_actual)) / R
      unrealizedR = `${ur >= 0 ? '+' : ''}${ur.toFixed(2)}R`
    }
  }

  return (
    <div className={`border rounded-lg p-3 space-y-2 text-xs font-mono transition-all ${
      isTerminal ? 'border-gray-800 opacity-60' : 'border-gray-700 bg-gray-900'
    }`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm text-white">{setup.symbol}</span>
          <span className={`uppercase font-bold text-xs ${setup.side === 'long' ? 'text-green-400' : 'text-red-400'}`}>
            {setup.side}
          </span>
        </div>
        <span className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${stateColor(setup.state)}`}>
          {setup.state.replace(/_/g, ' ')}
        </span>
      </div>

      {/* Key prices */}
      <div className="grid grid-cols-3 gap-2 text-gray-400">
        <div>
          <span className="block text-gray-600">Level</span>
          <span className="text-white">{fmt(setup.liquidity_level, 4)}</span>
        </div>
        {setup.entry_price_actual != null ? (
          <div>
            <span className="block text-gray-600">Entry</span>
            <span className="text-white">{fmt(setup.entry_price_actual, 4)}</span>
          </div>
        ) : (
          <div>
            <span className="block text-gray-600">Risk</span>
            <span className="text-white">${fmt(setup.dollar_risk, 0)}</span>
          </div>
        )}
        {setup.stop_price != null ? (
          <div>
            <span className="block text-gray-600">Stop</span>
            <span className="text-red-400">{fmt(setup.stop_price, 4)}</span>
          </div>
        ) : (
          <div>
            <span className="block text-gray-600">Wick</span>
            <span className="text-yellow-400">{fmt(setup.wick_extreme, 4)}</span>
          </div>
        )}
      </div>

      {/* TP levels */}
      {setup.tp1_price != null && (
        <div className="flex gap-2 text-gray-500">
          <span className={setup.tp1_hit ? 'text-emerald-400 line-through' : 'text-gray-400'}>
            TP1 {fmt(setup.tp1_price, 4)}
          </span>
          <span className={setup.tp2_hit ? 'text-emerald-400 line-through' : 'text-gray-400'}>
            TP2 {fmt(setup.tp2_price, 4)}
          </span>
          <span className={setup.tp3_hit ? 'text-emerald-400 line-through' : 'text-gray-400'}>
            TP3 {fmt(setup.tp3_price, 4)}
          </span>
        </div>
      )}

      {/* Live R or realized PnL */}
      {unrealizedR && (
        <div className={`text-sm font-bold ${unrealizedR.startsWith('+') ? 'text-green-400' : 'text-red-400'}`}>
          {unrealizedR} unrealized
        </div>
      )}
      {setup.realized_pnl != null && (
        <div className={`text-sm font-bold ${setup.realized_pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
          {setup.realized_pnl >= 0 ? '+' : ''}${fmt(setup.realized_pnl, 2)} realized
          {setup.r_multiple != null && ` (${setup.r_multiple.toFixed(2)}R)`}
        </div>
      )}

      {/* Timestamps */}
      <div className="text-gray-600 space-x-3">
        {setup.armed_at && <span>Armed {fmtTs(setup.armed_at)}</span>}
        {setup.triggered_at && <span>Triggered {fmtTs(setup.triggered_at)}</span>}
        {setup.filled_at && <span>Filled {fmtTs(setup.filled_at)}</span>}
        {setup.closed_at && <span>Closed {fmtTs(setup.closed_at)}</span>}
      </div>

      {/* Error */}
      {setup.error_message && (
        <div className="text-red-400 bg-red-400/10 rounded px-2 py-1">
          {setup.error_message}
        </div>
      )}

      {/* Cancel */}
      {canCancel && (
        <div className="pt-1">
          {cancelError && (
            <p className="text-red-400 text-xs mb-1">{cancelError}</p>
          )}
          <button
            onClick={handleCancel}
            disabled={cancelling}
            className="w-full py-1.5 rounded border border-red-500/40 text-red-400 hover:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold uppercase transition-colors"
          >
            {cancelling ? 'Cancelling orders…' : 'Kill Switch'}
          </button>
        </div>
      )}
    </div>
  )
}
