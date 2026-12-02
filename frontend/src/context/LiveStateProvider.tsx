import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { LiveState, Settings } from '../types'

interface LiveContextValue {
  liveState: LiveState | null
  settings: Settings | null
  connected: boolean
}

const LiveContext = createContext<LiveContextValue>({
  liveState: null,
  settings: null,
  connected: false,
})

const WS_URL = import.meta.env.VITE_WS_URL
const RECONNECT_DELAY_MS = 2000

export function LiveStateProvider({ children }: { children: ReactNode }) {
  const [liveState, setLiveState] = useState<LiveState | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [connected, setConnected] = useState(false)
  const socketRef = useRef<WebSocket | null>(null)
  const queryClient = useQueryClient()

  useEffect(() => {
    let cancelled = false
    let reconnectTimer: ReturnType<typeof setTimeout>

    function connect() {
      if (cancelled) return
      const ws = new WebSocket(WS_URL)
      socketRef.current = ws

      ws.onopen = () => {
        setConnected(true)
        // Catch up on anything edited while we were disconnected.
        queryClient.invalidateQueries()
      }
      ws.onclose = () => {
        setConnected(false)
        if (!cancelled) reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS)
      }
      ws.onerror = () => ws.close()
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data)
        if (message.type === 'live_state') setLiveState(message.payload)
        if (message.type === 'settings') {
          setSettings(message.payload)
          queryClient.invalidateQueries({ queryKey: ['settings'] })
        }
        // Something was edited (possibly in another window): refresh lists.
        if (message.type === 'content_changed') queryClient.invalidateQueries()
      }
    }

    connect()
    // Keep idle connections alive through proxies/sleepy network stacks.
    const ping = setInterval(() => {
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: 'ping' }))
      }
    }, 25000)
    return () => {
      clearInterval(ping)
      cancelled = true
      clearTimeout(reconnectTimer)
      socketRef.current?.close()
    }
  }, [queryClient])

  return (
    <LiveContext.Provider value={{ liveState, settings, connected }}>
      {children}
    </LiveContext.Provider>
  )
}

export function useLiveState() {
  return useContext(LiveContext)
}
