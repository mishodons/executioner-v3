import { useState } from 'react'
import { PriceChartPro } from './PriceChartPro'
import { SetupCard } from '../components/SetupCard'
import { ArmFormPro } from './ArmFormPro'
import type { Setup } from '../lib/types'
import { ACTIVE_STATES } from '../lib/types'

/**
 * SandboxDashboard — A dedicated "Safe Space" to test the Pro components.
 * It uses PriceChartPro for candlesticks/panning and ArmFormPro for fixed click-to-populate.
 */

interface Props {
  setups: Setup[]
  prices: Record<string, number>
}

export function SandboxDashboard({ setups, prices }: Props) {
  const [selectedSymbol, setSelectedSymbol] = useState('BTC')
  const [armFormPrice, setArmFormPrice] = useState<number | undefined>()

  const activeSetups = setups.filter(s => ACTIVE_STATES.has(s.state))
  const symbolSetups = activeSetups.filter(s => s.symbol === selectedSymbol)
  const currentPrice = prices[selectedSymbol] ?? null

  const symbols = Array.from(new Set(['BTC', ...activeSetups.map(s => s.symbol)]))

  function handleChartClick(price: number) {
    setArmFormPrice(price)
  }

  return (
    <div className="flex h-full gap-0 overflow-hidden bg-[#0d1117]">
      {/* Left: chart (Pro) */}
      <div className="flex-1 flex flex-col min-w-0 border-r border-gray-800">
        <div className="flex gap-1 px-3 pt-2 bg-gray-950 border-b border-gray-800">
          {symbols.map(sym => (
            <button
              key={sym}
              onClick={() => setSelectedSymbol(sym)}
              className={`px-3 py-1.5 text-xs font-bold rounded-t transition-all ${
                selectedSymbol === sym
                  ? 'bg-blue-600/10 text-blue-400 border-t border-x border-blue-900/50'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {sym}
              {prices[sym] != null && (
                <span className="ml-1.5 text-blue-300 opacity-60">{prices[sym].toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              )}
            </button>
          ))}
          <div className="flex-1" />
          <div className="px-3 py-2 text-[10px] uppercase font-black text-yellow-500 tracking-tighter opacity-70 flex items-center">
            Sandbox Environment 
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-[#131722]">
          <PriceChartPro
            symbol={selectedSymbol}
            currentPrice={currentPrice}
            setups={setups} // Pass ALL setups to allow global markers if needed, or filter
            onLevelClick={handleChartClick}
          />
        </div>
      </div>

      {/* Right: setups + form (Pro) */}
      <div className="w-80 flex flex-col bg-gray-950 overflow-y-auto border-l border-gray-800">
        <div className="p-4 space-y-4">
          <ArmFormPro
            key={`${selectedSymbol}-${armFormPrice ?? 'unset'}`}
            initialSymbol={selectedSymbol}
            initialPrice={armFormPrice}
            onArmed={() => setArmFormPrice(undefined)}
          />

          {symbolSetups.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[10px] text-gray-500 uppercase font-black tracking-widest pl-1">Target: {selectedSymbol}</h3>
              {symbolSetups.map(setup => (
                <SetupCard
                  key={setup.id}
                  setup={setup}
                  currentPrice={currentPrice ?? undefined}
                />
              ))}
            </div>
          )}

          {activeSetups.filter(s => s.symbol !== selectedSymbol).length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[10px] text-gray-500 uppercase font-black tracking-widest pl-1">Other Assets</h3>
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
        </div>
      </div>
    </div>
  )
}
