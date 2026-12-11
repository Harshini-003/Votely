import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/primitives'
import { authorized } from '@/services/auth'

export function SavePollButton({ id, userId }: { id: string; userId: string }) {
  const cache = useQueryClient()
  const key = ['saved-poll', userId, id]
  const url = '/users/me/saved-polls/' + id
  const saved = useQuery({
    queryKey: key,
    queryFn: () => authorized<{ saved: boolean }>({ url }),
  })
  const change = useMutation({
    mutationFn: (wasSaved: boolean) =>
      authorized<void>({ url, method: wasSaved ? 'DELETE' : 'PUT' }),
    onSuccess: (_, wasSaved) => {
      cache.setQueryData(key, { saved: !wasSaved })
      void cache.invalidateQueries({ queryKey: ['voter-activities', userId] })
    },
    onError: () => toast.error('Could not update saved polls.'),
  })
  if (!saved.data) return null
  return (
    <Button
      className="quiet"
      aria-pressed={saved.data.saved}
      disabled={change.isPending}
      onClick={() => change.mutate(saved.data.saved)}
    >
      {saved.data.saved ? 'Remove saved poll' : 'Save poll'}
    </Button>
  )
}
