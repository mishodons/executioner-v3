import { useState } from 'react'
import { PriceChart } from '../components/PriceChart'
import { SetupCard } from '../components/SetupCard'
import { ArmForm } from '../components/ArmForm'
import type { Setup } from '../lib/types'
import { ACTIVE_STATES } from '../lib/types'

interface Props {
  setups: Setup[]
  prices: Record<string, number>
}

export function Dashboard({ setups, prices }: Props) {
  const [selectedSymbol, setSelectedSymbol] = useState('BTC')
  const [armFormPrice, setArmFormPrice] = useState<number | undefined>()

  const activeSetups = setups.filter(s => ACTIVE_STATES.has(s.state))
  const symbolSetups = activeSetups.filter(s => s.symbol === selectedSymbol)
  const currentPrice = prices[selectedSymbol] ?? null

  // Unique symbols from active setups
  const symbols = Array.from(new Set(['BTC', ...activeSetups.map(s => s.symbol)]))

  function handleChartClick(price: number) {
    setArmFormPrice(price)
  }

  return (
    <div className="flex h-full gap-0 overflow-hidden">
      {/* Left: chart (65%) */}
      <div className="flex-1 flex flex-col min-w-0 border-r border-gray-800">
        {/* Symbol tabs */}
        <div className="flex gap-1 px-3 pt-2 bg-gray-950 border-b border-gray-800">
          {symbols.map(sym => (
            <button
              key={sym}
              onClick={() => setSelectedSymbol(sym)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-t transition-colors ${
                selectedSymbol === sym
                  ? 'bg-gray-800 text-white border-t border-x border-gray-700'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {sym}
              {prices[sym] != null && (
                <span className="ml-1.5 text-blue-400">{prices[sym].toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              )}
            </button>
          ))}
        </div>

        {/* Chart */}
        <div className="flex-1 min-h-0">
          <PriceChart
            symbol={selectedSymbol}
            currentPrice={currentPrice}
            setups={symbolSetups}
            onLevelClick={handleChartClick}
          />
        </div>
      </div>

      {/* Right: setups + form (35%) */}
      <div className="w-80 flex flex-col bg-gray-950 overflow-y-auto">
        <div className="p-3 space-y-3">
          {/* Arm form */}
          <ArmForm
            key={`${selectedSymbol}-${armFormPrice ?? 'unset'}`}
            initialSymbol={selectedSymbol}
            initialPrice={armFormPrice}
            onArmed={() => setArmFormPrice(undefined)}
          />

          {/* Active setups for this symbol */}
          {symbolSetups.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs text-gray-500 uppercase tracking-wider">{selectedSymbol} Setups</h3>
              {symbolSetups.map(setup => (
                <SetupCard
                  key={setup.id}
                  setup={setup}
                  currentPrice={currentPrice ?? undefined}
                />
              ))}
            </div>
          )}

          {/* Other active setups */}
          {activeSetups.filter(s => s.symbol !== selectedSymbol).length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs text-gray-500 uppercase tracking-wider">Other Active</h3>
              {activeSetups
                .filter(s => s.symbol !== selectedSymbol)
                .map(setup => (
                  <SetupCard
                    key={setup.id}
                    setup={setup}
                    currentPrice={prices[setup.symbol]}
                  />
                ))}
            </div>
          )}

          {activeSetups.length === 0 && (
            <p className="text-xs text-gray-600 text-center py-4">No active setups. Arm one above.</p>
          )}
        </div>
      </div>
    </div>
  )
}
