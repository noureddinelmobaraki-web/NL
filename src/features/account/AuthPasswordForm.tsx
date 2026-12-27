import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import type { AuthTab } from './useAuthForm'

type Props = {
  tab: AuthTab
  displayName?: string
  email: string
  password: string
  busy: boolean
  onDisplayName?: (value: string) => void
  onEmail: (value: string) => void
  onPassword: (value: string) => void
  onSubmit: (e: FormEvent) => void
}

export default function AuthPasswordForm({
  tab,
  displayName = '',
  email,
  password,
  busy,
  onDisplayName,
  onEmail,
  onPassword,
  onSubmit,
}: Props) {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      {tab === 'signup' && (
        <input
          type="text"
          autoComplete="name"
          minLength={2}
          maxLength={48}
          placeholder="الاسم الظاهر (Display Name)"
          aria-label="الاسم الظاهر (Display Name)"
          value={displayName}
          onChange={(e) => onDisplayName?.(e.target.value)}
          disabled={busy}
        />
      )}
      <input
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="Email"
        aria-label="Email"
        value={email}
        onChange={(e) => onEmail(e.target.value)}
        disabled={busy}
      />
      <div className="auth-field">
        <input
          type={showPassword ? 'text' : 'password'}
          autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
          placeholder="Password"
          aria-label="Password"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
          disabled={busy}
        />
        <button
          type="button"
          className="auth-eye"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          aria-pressed={showPassword}
          onClick={() => setShowPassword((v) => !v)}
        >
          {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </div>
      <button type="submit" className="auth-primary" disabled={busy}>
        {busy && <Loader2 className="auth-spin" size={16} aria-hidden="true" />}
        {tab === 'signin' ? 'Login' : 'Create Account'}
      </button>
    </form>
  )
}
