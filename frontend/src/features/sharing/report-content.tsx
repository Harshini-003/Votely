import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Modal } from '@/components/ui/primitives'
import { authorized } from '@/services/auth'

export function ReportContent({
  id,
  type,
}: {
  id: string
  type: 'poll' | 'election'
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  async function send() {
    setBusy(true)
    try {
      await authorized<void>({
        url: '/users/me/content-reports',
        method: 'POST',
        data: { id, type, reason },
      })
      setOpen(false)
      setReason('')
      toast.success('Report submitted')
    } catch {
      toast.error('Could not submit the report.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button className="quiet" onClick={() => setOpen(true)}>
        Report content
      </Button>
      <Modal title="Report content" open={open} onClose={() => setOpen(false)}>
        <form
          className="wizard-fields"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <label className="field">
            Reason for reporting
            <textarea
              className="input"
              maxLength={500}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <Button type="submit" disabled={busy || !reason.trim()}>
            Submit report
          </Button>
        </form>
      </Modal>
    </>
  )
}
