import { useEffect, useState } from 'react'
import { authorized } from '@/services/auth'
import { useAuth } from '@/hooks/use-auth'

export function ElectionImage({ url, alt }: { url: string; alt: string }) {
  const { user } = useAuth()
  const [source, setSource] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''
    const load = user
      ? authorized<Blob>({
          url,
          responseType: 'blob',
          signal: controller.signal,
        })
      : fetch('/api/v1' + url, { signal: controller.signal }).then((r) => {
          if (!r.ok) throw new Error('Unavailable image')
          return r.blob()
        })
    void load
      .then((blob) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setSource(objectUrl)
      })
      .catch(() => undefined)
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, user])
  return source ? (
    <img className="election-image" src={source} alt={alt} />
  ) : null
}

export function uploadElectionImage(url: string, file: File) {
  const body = new FormData()
  body.append('file', file)
  return authorized({ url, method: 'POST', data: body })
}
