import { useEffect, useId, useRef } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { AlertCircle, Inbox, LoaderCircle, X } from 'lucide-react'
import { Toaster } from 'sonner'
import { useTheme } from '@/hooks/use-theme'

export function Button({
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'>) {
  return <button type={type} className={`button ${className}`} {...props} />
}

export function Input({
  label,
  id,
  className = '',
  ...props
}: ComponentProps<'input'> & { label: string }) {
  const generatedId = useId()
  return (
    <label className="field" htmlFor={id ?? generatedId}>
      {label}
      <input
        id={id ?? generatedId}
        className={`input ${className}`}
        {...props}
      />
    </label>
  )
}

export function Card({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={`card ${className}`} {...props} />
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    if (open && element && !element.open) element.showModal()
    if (!open && element?.open) element.close()
  }, [open])
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="dialog-header">
        <h2 id={titleId}>{title}</h2>
        <Button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={18} />
        </Button>
      </div>
      {children}
    </dialog>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span className="inline-status" role="status">
      <LoaderCircle className="spinner" size={18} aria-hidden />
      {label}
    </span>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />
}

export function ErrorState({
  message,
  retry,
}: {
  message: string
  retry?: () => void
}) {
  return (
    <div className="feedback">
      <p role="alert">
        <AlertCircle size={18} aria-hidden />
        {message}
      </p>
      {retry && <Button onClick={retry}>Try again</Button>}
    </div>
  )
}

export function EmptyState({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="feedback">
      <Inbox size={24} aria-hidden />
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  )
}

export function ToastNotifications() {
  const { theme } = useTheme()
  return <Toaster theme={theme} position="bottom-right" />
}
