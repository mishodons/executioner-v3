import { useEffect, useState } from 'react'
import type { Setup } from '../lib/types'
import { stateColor, fmt, fmtTs, TERMINAL_STATES } from '../lib/types'

export function History() {
  const [setups, setSetups] = useState<Setup[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/setups/history?limit=100')
      .then(r => r.json())
      .then((data: Setup[]) => setSetups(data))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const closed = setups.filter(s => TERMINAL_STATES.has(s.state))
  const winners = closed.filter(s => (s.realized_pnl ?? 0) > 0)
  const losers = closed.filter(s => (s.realized_pnl ?? 0) < 0)
  const totalPnl = closed.reduce((acc, s) => acc + (s.realized_pnl ?? 0), 0)
  const winRate = closed.length > 0 ? (winners.length / closed.length) * 100 : null

  if (loading) {
    return <div className="p-4 text-gray-500 text-sm">Loading history…</div>
  }

  return (
    <div className="p-4 space-y-4 overflow-y-auto h-full">
      {/* Summary stats */}
      {closed.length > 0 && (
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: 'Closed', value: closed.length.toString() },
            { label: 'Win Rate', value: winRate != null ? `${winRate.toFixed(0)}%` : '—' },
            {
              label: 'Total PnL',
              value: `${totalPnl >= 0 ? '+' : ''}$${fmt(totalPnl, 2)}`,
              color: totalPnl >= 0 ? 'text-green-400' : 'text-red-400',
            },
            { label: 'W/L', value: `${winners.length}/${losers.length}` },
          ].map(stat => (
            <div key={stat.label} className="bg-gray-900 border border-gray-800 rounded p-3">
              <div className="text-xs text-gray-500">{stat.label}</div>
              <div className={`text-lg font-bold font-mono ${stat.color ?? 'text-white'}`}>{stat.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs font-mono border-collapse">
          <thead>
            <tr className="text-gray-500 border-b border-gray-800">
              {['Symbol', 'Side', 'State', 'Level', 'Entry', 'Stop', 'PnL', 'Armed', 'Closed'].map(h => (
                <th key={h} className="text-left py-2 pr-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-900">
            {setups.map(setup => (
              <tr key={setup.id} className="hover:bg-gray-900/50 transition-colors">
                <td className="py-2 pr-3 text-white font-semibold">{setup.symbol}</td>
                <td className={`py-2 pr-3 uppercase font-bold ${setup.side === 'long' ? 'text-green-400' : 'text-red-400'}`}>
                  {setup.side}
                </td>
                <td className="py-2 pr-3">
                  <span className={`px-1.5 py-0.5 rounded text-xs uppercase ${stateColor(setup.state)}`}>
                    {setup.state.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="py-2 pr-3 text-gray-300">{fmt(setup.liquidity_level, 4)}</td>
                <td className="py-2 pr-3 text-gray-300">{fmt(setup.entry_price_actual, 4)}</td>
                <td className="py-2 pr-3 text-red-400">{fmt(setup.stop_price, 4)}</td>
                <td className={`py-2 pr-3 font-semibold ${
                  setup.realized_pnl == null ? 'text-gray-600'
                  : setup.realized_pnl >= 0 ? 'text-green-400' : 'text-red-400'
                }`}>
                  {setup.realized_pnl != null
                    ? `${setup.realized_pnl >= 0 ? '+' : ''}$${fmt(setup.realized_pnl, 2)}`
                    : '—'}
                </td>
                <td className="py-2 pr-3 text-gray-500">{fmtTs(setup.armed_at)}</td>
                <td className="py-2 pr-3 text-gray-500">{fmtTs(setup.closed_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {setups.length === 0 && (
          <p className="text-center text-gray-600 py-8 text-sm">No trades yet.</p>
        )}
      </div>
    </div>
  )
}
