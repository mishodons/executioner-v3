import { useState, FormEvent, useEffect } from 'react'
import type { TradeSide } from '../lib/types'

/**
 * ArmFormPro — Fixes the click-to-populate bug in the baseline V2 form.
 * It uses a useEffect to sync internal state whenever the 'initialPrice' prop changes.
 */

interface Props {
  initialSymbol?: string
  initialPrice?: number
  onArmed?: () => void
}

export function ArmFormPro({ initialSymbol = 'BTC', initialPrice, onArmed }: Props) {
  const [symbol, setSymbol] = useState(initialSymbol.toUpperCase())
  const [side, setSide] = useState<TradeSide>('short')
  const [level, setLevel] = useState(initialPrice?.toString() ?? '')
  const [risk, setRisk] = useState('100')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // CRITICAL FIX: Sync internal 'level' state when 'initialPrice' prop changes from parent (e.g. chart click)
  useEffect(() => {
    if (initialPrice !== undefined) {
      // console.log(`[ArmFormPro] Syncing level from prop: ${initialPrice}`)
      setLevel(initialPrice.toString())
    }
  }, [initialPrice])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/setups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: symbol.trim().toUpperCase(),
          side,
          liquidity_level: parseFloat(level),
          dollar_risk: parseFloat(risk),
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.detail ?? `HTTP ${res.status}`)
      }
      onArmed?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-gray-900 border border-gray-700 rounded-lg p-4 space-y-3 shadow-xl">
      <h3 className="text-sm font-bold text-blue-400 uppercase tracking-widest">Arm Setup (Pro)</h3>

      <div className="grid grid-cols-2 gap-3">
        {/* Symbol */}
        <div>
          <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">Symbol</label>
          <input
            type="text"
            value={symbol}
            onChange={e => setSymbol(e.target.value.toUpperCase())}
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-colors"
            placeholder="BTC"
            required
          />
        </div>

        {/* Side */}
        <div>
          <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">Side</label>
          <div className="flex rounded overflow-hidden border border-gray-700">
            <button
              type="button"
              onClick={() => setSide('long')}
              className={`flex-1 py-1.5 text-xs font-bold transition-all ${
                side === 'long'
                  ? 'bg-green-500/20 text-green-400 border-r border-gray-700'
                  : 'bg-gray-800 text-gray-500 border-r border-gray-700 hover:text-gray-300'
              }`}
            >
              LONG
            </button>
            <button
              type="button"
              onClick={() => setSide('short')}
              className={`flex-1 py-1.5 text-xs font-bold transition-all ${
                side === 'short'
                  ? 'bg-red-500/20 text-red-400'
                  : 'bg-gray-800 text-gray-500 hover:text-gray-300'
              }`}
            >
              SHORT
            </button>
          </div>
        </div>

        {/* Liquidity level */}
        <div>
          <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">Liquidity Level</label>
          <input
            type="number"
            value={level}
            onChange={e => setLevel(e.target.value)}
            step="any"
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-colors"
            placeholder="65000"
            required
          />
        </div>

        {/* Dollar risk */}
        <div>
          <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">Dollar Risk ($)</label>
          <input
            type="number"
            value={risk}
            onChange={e => setRisk(e.target.value)}
            step="1"
            min="1"
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-colors"
            placeholder="100"
            required
          />
        </div>
      </div>

      {error && (
        <p className="text-[11px] text-red-200 bg-red-900/40 border border-red-500/50 rounded px-2 py-1">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full py-2.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold text-white uppercase tracking-wider transition-all shadow-lg active:scale-[0.98]"
      >
        {loading ? 'Arming…' : 'ARM SETUP'}
      </button>
    </form>
  )
}
