import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { useDialogA11y } from '../../hooks/useDialogA11y'
import { useAuthForm } from './useAuthForm'
import AuthTabs from './AuthTabs'
import AuthOAuthButtons from './AuthOAuthButtons'
import AuthPasswordForm from './AuthPasswordForm'
import AuthOtpForm from './AuthOtpForm'
import AuthActions from './AuthActions'
import AuthMessages from './AuthMessages'
import '../../styles/components/auth-modal.css'

export default function AuthModal() {
  const {
    closeAuthModal,
    tab,
    selectTab,
    displayName,
    setDisplayName,
    email,
    setEmail,
    password,
    setPassword,
    otp,
    setOtpDigits,
    otpSent,
    busy,
    error,
    notice,
    handlePasswordSubmit,
    handleSendOtp,
    handleVerifyOtp,
    handleOAuth,
    handleReset,
    backToPassword,
  } = useAuthForm()

  const dialogRef = useRef<HTMLDivElement | null>(null)
  useDialogA11y({
    active: true,
    onClose: closeAuthModal,
    containerRef: dialogRef,
    priority: 30,
    layerId: 'auth-modal',
    closeOnEscape: false,
  })

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      data-nl-agent-ignore="true"
      className="auth-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Account Window"
      onMouseDown={closeAuthModal}
    >
      <div className="auth-modal" dir="ltr" onMouseDown={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="auth-close"
          aria-label="Close"
          onClick={closeAuthModal}
        >
          ×
        </button>

        <h2 className="auth-title">{tab === 'signin' ? 'Login' : 'Create Account'}</h2>

        <AuthTabs tab={tab} onSelect={selectTab} />

        <AuthOAuthButtons busy={busy} onOAuth={handleOAuth} />

        <div className="auth-divider">
          <span>Or</span>
        </div>

        {!otpSent ? (
          <AuthPasswordForm
            tab={tab}
            displayName={displayName}
            email={email}
            password={password}
            busy={busy}
            onDisplayName={setDisplayName}
            onEmail={setEmail}
            onPassword={setPassword}
            onSubmit={handlePasswordSubmit}
          />
        ) : (
          <AuthOtpForm
            otp={otp}
            busy={busy}
            onOtp={setOtpDigits}
            onSubmit={handleVerifyOtp}
          />
        )}

        <AuthActions
          tab={tab}
          otpSent={otpSent}
          busy={busy}
          onSendOtp={handleSendOtp}
          onBack={backToPassword}
          onReset={handleReset}
        />

        <AuthMessages error={error} notice={notice} />
      </div>
    </div>,
    document.body,
  )
}
