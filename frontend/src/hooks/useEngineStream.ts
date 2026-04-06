import { useEffect, useReducer, useRef, useCallback } from 'react'
import type { Setup, WSEvent, WSHeartbeat } from '../lib/types'
import { ACTIVE_STATES } from '../lib/types'

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface EngineStreamState {
  setups: Setup[]
  prices: Record<string, number>
  heartbeat: WSHeartbeat | null
  connected: boolean
}

type Action =
  | { type: 'CONNECTED' }
  | { type: 'DISCONNECTED' }
  | { type: 'PRICE_TICK'; symbol: string; price: number }
  | { type: 'SETUP_UPDATED'; setup: Setup }
  | { type: 'HEARTBEAT'; hb: WSHeartbeat }
  | { type: 'INIT_SETUPS'; setups: Setup[] }

function reducer(state: EngineStreamState, action: Action): EngineStreamState {
  switch (action.type) {
    case 'CONNECTED':
      return { ...state, connected: true }
    case 'DISCONNECTED':
      return { ...state, connected: false }
    case 'PRICE_TICK':
      return {
        ...state,
        prices: { ...state.prices, [action.symbol]: action.price },
      }
    case 'SETUP_UPDATED': {
      const idx = state.setups.findIndex(s => s.id === action.setup.id)
      if (idx === -1) {
        // New setup — prepend if active
        if (ACTIVE_STATES.has(action.setup.state)) {
          return { ...state, setups: [action.setup, ...state.setups] }
        }
        return state
      }
      const updated = [...state.setups]
      updated[idx] = action.setup
      return { ...state, setups: updated }
    }
    case 'HEARTBEAT':
      return { ...state, heartbeat: action.hb }
    case 'INIT_SETUPS':
      return { ...state, setups: action.setups }
    default:
      return state
  }
}

const initial: EngineStreamState = {
  setups: [],
  prices: {},
  heartbeat: null,
  connected: false,
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

export function useEngineStream() {
  const [state, dispatch] = useReducer(reducer, initial)
  const wsRef = useRef<WebSocket | null>(null)
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const connect = useCallback(() => {
    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => {
      dispatch({ type: 'CONNECTED' })
      // Fetch current active setups on (re)connect to sync initial state
      fetch('/api/setups/active')
        .then(r => r.json())
        .then((setups: Setup[]) => dispatch({ type: 'INIT_SETUPS', setups }))
        .catch(console.error)
    }

    ws.onmessage = (e: MessageEvent) => {
      try {
        const event = JSON.parse(e.data) as WSEvent
        switch (event.type) {
          case 'price_tick':
            dispatch({ type: 'PRICE_TICK', symbol: event.symbol, price: event.price })
            break
          case 'setup_updated':
            dispatch({ type: 'SETUP_UPDATED', setup: event.setup })
            break
          case 'heartbeat':
            dispatch({ type: 'HEARTBEAT', hb: event })
            break
        }
      } catch {
        // ignore malformed messages
      }
    }

    ws.onclose = () => {
      dispatch({ type: 'DISCONNECTED' })
      // Reconnect after 3s
      retryTimeoutRef.current = setTimeout(connect, 3000)
    }

    ws.onerror = () => {
      ws.close()
    }
  }, [])

  useEffect(() => {
    connect()
    return () => {
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current)
      wsRef.current?.close()
    }
  }, [connect])

  return state
}
