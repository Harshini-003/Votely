import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/primitives'

export function ShareVotingLink({
  path,
  privateVote = false,
}: {
  path: string
  privateVote?: boolean
}) {
  const [qr, setQr] = useState('')
  const link = new URL(path, window.location.origin).href

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Link copied')
    } catch {
      toast.error('Could not copy the link. Select it and copy it manually.')
    }
  }
  async function showQr() {
    if (qr) return setQr('')
    try {
      const { default: QRCode } = await import('qrcode')
      setQr(await QRCode.toDataURL(link, { width: 240, margin: 2 }))
    } catch {
      toast.error('Could not generate a QR code.')
    }
  }

  if (privateVote) return null

  return (
    <div className="wizard-fields">
      <label className="field">
        Share link
        <input
          className="input"
          value={link}
          readOnly
          onFocus={(event) => event.target.select()}
        />
      </label>
      <div className="action-row">
        <Button className="quiet" onClick={() => void copy()}>
          Copy link
        </Button>
        <Button
          className="quiet"
          aria-expanded={!!qr}
          onClick={() => void showQr()}
        >
          {qr ? 'Hide QR code' : 'Show QR code'}
        </Button>
      </div>
      {qr && (
        <img
          src={qr}
          alt="QR code for the share link"
          width={240}
          height={240}
        />
      )}
    </div>
  )
}
