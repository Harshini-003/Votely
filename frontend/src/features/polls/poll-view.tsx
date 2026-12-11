import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { readImage, types } from './poll-api'
import type { Choice, PollType } from './poll-api'

export function PollImage({ id, imageKey }: { id: string; imageKey: string }) {
  const [source, setSource] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let url = ''
    void readImage(id, imageKey, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(blob)
        setSource(url)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, imageKey])
  return source ? (
    <img className="poll-option-image" alt="" src={source} />
  ) : (
    <span>{failed ? 'Image unavailable' : 'Loading image…'}</span>
  )
}

export function Choices({
  id,
  type,
  options,
  max = 1,
  selected: controlled,
  onSelect,
  disabled = false,
}: {
  id?: string
  type: PollType
  options: Choice[]
  max?: number
  selected?: number[]
  onSelect?: (indices: number[]) => void
  disabled?: boolean
}) {
  const [localSelection, setLocalSelection] = useState<number[]>([])
  const selected = controlled ?? localSelection
  const setSelected = onSelect ?? setLocalSelection
  const displayed =
    controlled !== undefined
      ? options
      : type === 'STAR'
        ? Array.from({ length: 5 }, (_, i) => ({
            label: i + 1 + ' stars',
            imageKey: null,
          }))
        : type === 'YES_NO'
          ? [
              { label: 'Yes', imageKey: null },
              { label: 'No', imageKey: null },
            ]
          : options
  return (
    <fieldset
      disabled={disabled}
      className={type === 'STAR' ? 'poll-stars' : 'poll-choices'}
    >
      <legend className="sr-only">{types[type]} options</legend>
      {displayed.map((option, index) => {
        const checked = selected.includes(index)
        return (
          <button
            type="button"
            key={index}
            aria-pressed={checked}
            className="poll-select"
            onClick={() => {
              if (type === 'MULTIPLE')
                setSelected(
                  checked
                    ? selected.filter((i) => i !== index)
                    : selected.length < max
                      ? [...selected, index]
                      : selected,
                )
              else setSelected([index])
            }}
          >
            {type === 'STAR' ? (
              <>
                <Star
                  fill={index <= (selected[0] ?? -1) ? 'currentColor' : 'none'}
                  aria-hidden
                />
                <span className="sr-only">{option.label}</span>
              </>
            ) : (
              <>
                {id && option.imageKey && (
                  <PollImage
                    key={option.imageKey}
                    id={id}
                    imageKey={option.imageKey}
                  />
                )}
                <span>{option.label || 'Untitled option'}</span>
              </>
            )}
          </button>
        )
      })}
    </fieldset>
  )
}

export function Schedule({ date }: { date: string | null }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!date) return
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [date])
  if (!date) return <span>No closing date</span>
  const end = new Date(date)
  const minutes = Math.ceil((end.getTime() - now) / 60000)
  return (
    <time dateTime={date}>
      {end.toLocaleString()} ·{' '}
      {minutes <= 0
        ? 'Ended'
        : minutes >= 1440
          ? Math.ceil(minutes / 1440) + 'd left'
          : minutes >= 60
            ? Math.ceil(minutes / 60) + 'h left'
            : minutes + 'm left'}
    </time>
  )
}
