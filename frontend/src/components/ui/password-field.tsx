import { useId, useState } from 'react'
import type { ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from './primitives'

export function validateNewPassword(value: string) {
  return (
    (Array.from(value).length >= 12 &&
      new TextEncoder().encode(value).length <= 72 &&
      !value.includes('\u0000')) ||
    'Use at least 12 characters and at most 72 UTF-8 bytes.'
  )
}

export function PasswordField({
  label,
  error,
  ...props
}: ComponentProps<'input'> & { label: string; error?: string }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          {...props}
          id={id}
          className="input"
          type={visible ? 'text' : 'password'}
          aria-invalid={!!error}
          aria-describedby={error ? id + '-error' : undefined}
        />
        <Button
          className="icon-button password-toggle"
          aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </Button>
      </div>
      {error && (
        <p id={id + '-error'} className="field-error">
          {error}
        </p>
      )}
    </div>
  )
}

export function PasswordStrength({ value }: { value: string }) {
  const score = !value
    ? 0
    : validateNewPassword(value) !== true
      ? 1
      : Array.from(value).length >= 16
        ? 3
        : 2
  return (
    <div className="password-strength">
      <span>Password strength</span>
      <meter min={0} max={3} value={score} aria-label="Password strength" />
      <span>
        {
          [
            'Use a long, unique passphrase.',
            'Keep adding characters.',
            'Meets the length requirement.',
            'Long passphrase',
          ][score]
        }
      </span>
    </div>
  )
}
