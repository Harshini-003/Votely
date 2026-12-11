import { useQuery } from '@tanstack/react-query'
import { CircleCheck, CircleX } from 'lucide-react'
import { Button, Spinner } from '@/components/ui/primitives'
import { getHealth } from '@/services/api'

export function ConnectionStatus() {
  const health = useQuery({
    queryKey: ['backend-health'],
    queryFn: ({ signal }) => getHealth(signal),
    retry: false,
    refetchInterval: 15000,
    networkMode: 'always',
  })
  return (
    <div className="connection">
      {health.isFetching ? (
        <Spinner label="Checking backend" />
      ) : (
        <span role="status" className="inline-status">
          {health.isSuccess ? (
            <CircleCheck className="success-icon" size={18} aria-hidden />
          ) : (
            <CircleX size={18} aria-hidden />
          )}
          {health.isSuccess ? 'Backend connected' : 'Backend unavailable'}
        </span>
      )}
      <Button
        className="quiet"
        disabled={health.isFetching}
        onClick={() => void health.refetch()}
      >
        Check again
      </Button>
    </div>
  )
}
