import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { resultSubscriptionToken } from '@/services/auth'

export function useLiveResults(
  type: 'poll' | 'election',
  id: string,
  userId: string | undefined,
) {
  const cache = useQueryClient()
  const [connected, setConnected] = useState(false)
  useEffect(() => {
    if (!userId || typeof WebSocket === 'undefined') return
    let socket: WebSocket | undefined
    let timer: number | undefined
    let disposed = false
    let delay = 1000
    const refresh = () =>
      cache.invalidateQueries({ queryKey: [type + '-results', id, userId] })

    const connect = () => {
      if (disposed) return
      const token = resultSubscriptionToken()
      if (!token) return
      const url = new URL('/ws/results', window.location.href)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      const connection = new WebSocket(url)
      socket = connection
      connection.onopen = () => {
        if (!disposed) connection.send(JSON.stringify({ type, id, token }))
      }
      connection.onmessage = ({ data }) => {
        if (disposed || data !== 'refresh') return
        setConnected(true)
        delay = 1000
        void refresh()
      }
      connection.onclose = () => {
        if (disposed) return
        setConnected(false)
        timer = window.setTimeout(() => {
          void refresh().finally(connect)
        }, delay)
        delay = Math.min(delay * 2, 30000)
      }
    }
    connect()
    return () => {
      disposed = true
      window.clearTimeout(timer)
      socket?.close()
    }
  }, [cache, id, type, userId])
  return connected
}
