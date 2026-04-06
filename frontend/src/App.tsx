import { useState } from 'react'
import { useEngineStream } from './hooks/useEngineStream'
import { StatusBar } from './components/StatusBar'
import { Dashboard } from './pages/Dashboard'
import { History } from './pages/History'

type Page = 'dashboard' | 'history'

export function App() {
  const { setups, prices, heartbeat, connected } = useEngineStream()
  const [page, setPage] = useState<Page>('dashboard')

  return (
    <div className="flex flex-col h-screen bg-gray-950 text-white overflow-hidden">
      {/* Top bar */}
      <div className="flex items-center gap-0 bg-gray-950 border-b border-gray-800 select-none">
        {/* Logo */}
        <div className="px-4 py-3 border-r border-gray-800">
          <span className="text-sm font-bold text-white tracking-widest uppercase">Executioner</span>
        </div>

        {/* Nav */}
        <nav className="flex">
          {(['dashboard', 'history'] as Page[]).map(p => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider transition-colors border-b-2 ${
                page === p
                  ? 'text-white border-blue-500'
                  : 'text-gray-500 hover:text-gray-300 border-transparent'
              }`}
            >
              {p}
            </button>
          ))}
        </nav>
      </div>

      {/* Status bar */}
      <StatusBar connected={connected} heartbeat={heartbeat} />

      {/* Main content */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {page === 'dashboard' && (
          <Dashboard setups={setups} prices={prices} />
        )}
        {page === 'history' && <History />}
      </main>
    </div>
  )
}
