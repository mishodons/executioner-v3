import type { WSHeartbeat } from '../lib/types'

interface Props {
  connected: boolean
  heartbeat: WSHeartbeat | null
}

export function StatusBar({ connected, heartbeat }: Props) {
  const stale = heartbeat
    ? (Date.now() - new Date(heartbeat.ts).getTime()) > 15_000
    : true

  return (
    <div className="flex items-center gap-4 px-4 py-2 bg-gray-900 border-b border-gray-800 text-xs font-mono">
      {/* WS connection */}
      <div className="flex items-center gap-1.5">
        <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-red-500 animate-pulse'}`} />
        <span className={connected ? 'text-green-400' : 'text-red-400'}>
          {connected ? 'Connected' : 'Reconnecting…'}
        </span>
      </div>

      <span className="text-gray-700">|</span>

      {/* Engine heartbeat */}
      <div className="flex items-center gap-1.5">
        <span className={`w-2 h-2 rounded-full ${stale ? 'bg-yellow-500' : 'bg-green-400'}`} />
        <span className={stale ? 'text-yellow-400' : 'text-gray-400'}>
          Engine {stale ? 'stale' : 'alive'}
        </span>
      </div>

      <span className="text-gray-700">|</span>

      {/* Mode badge */}
      {heartbeat && (
        <span className={`px-2 py-0.5 rounded text-xs font-bold ${
          heartbeat.paper_mode
            ? 'bg-blue-500/20 text-blue-300'
            : 'bg-red-500/20 text-red-300 animate-pulse'
        }`}>
          {heartbeat.paper_mode ? 'PAPER' : '⚡ LIVE'}
        </span>
      )}

      {heartbeat && (
        <>
          <span className="text-gray-700">|</span>
          <span className="text-gray-400">{heartbeat.active_setups} active</span>
        </>
      )}
    </div>
  )
}
