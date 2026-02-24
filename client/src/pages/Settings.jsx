import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import {
  updateProfile, changePassword, deleteAccount,
  setup2FA, verify2FASetup, disable2FA,
  getSessions, revokeSession, revokeAllSessions,
  updateNotificationPreferences,
} from '../services/users'
import { createPortalSession } from '../services/payments'

const inputClass = 'w-full bg-[rgba(7,9,14,0.5)] border border-edge rounded-[6px] px-3.5 py-2.5 text-ink placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1)]'
const btnPrimary = 'font-display font-semibold text-[12px] tracking-[1px] uppercase text-white bg-signal hover:bg-signal-hover disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] px-5 py-2 transition-colors cursor-pointer'
const btnSecondary = 'font-display font-semibold text-[12px] tracking-[1px] uppercase text-ink-2 bg-raised hover:bg-surface rounded-[6px] px-5 py-2 transition-colors cursor-pointer'
const btnDanger = 'font-display font-semibold text-[12px] tracking-[1px] uppercase text-scam border border-scam/30 hover:bg-scam/10 disabled:opacity-50 disabled:cursor-not-allowed rounded-[6px] px-5 py-2 transition-colors cursor-pointer'

function MessageBanner({ message }) {
  if (!message) return null
  return (
    <div
      className={`text-sm rounded-[6px] p-3 ${
        message.type === 'success'
          ? 'bg-safe/10 border border-safe/20 text-safe'
          : 'bg-scam/10 border border-scam/20 text-scam'
      }`}
    >
      {message.text}
    </div>
  )
}

export default function Settings() {
  useEffect(() => { document.title = 'Settings — Skeptik' }, [])
  const { user, logout, setUser } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState(user?.email || '')
  const [isUpdating, setIsUpdating] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [message, setMessage] = useState(null)
  const [billingLoading, setBillingLoading] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState(null)

  const [twoFAStep, setTwoFAStep] = useState(null)
  const [qrCode, setQrCode] = useState(null)
  const [totpCode, setTotpCode] = useState('')
  const [twoFAMessage, setTwoFAMessage] = useState(null)
  const [twoFALoading, setTwoFALoading] = useState(false)

  const [sessions, setSessions] = useState(null)
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [sessionMessage, setSessionMessage] = useState(null)

  const [notifLoading, setNotifLoading] = useState(false)

  const handleUpdateEmail = async (e) => {
    e.preventDefault()
    if (email === user?.email) return
    setMessage(null)
    setIsUpdating(true)
    try {
      const updated = await updateProfile({ email })
      setUser(updated)
      setMessage({ type: 'success', text: 'Email updated successfully.' })
    } catch (err) {
      if (err.status === 409) {
        setMessage({ type: 'error', text: 'Email already in use.' })
      } else {
        setMessage({ type: 'error', text: err.message || 'Failed to update email.' })
      }
    } finally {
      setIsUpdating(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setPasswordMessage(null)

    if (currentPassword === newPassword) {
      setPasswordMessage({ type: 'error', text: 'New password must be different from current password.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match.' })
      return
    }
    if (newPassword.length < 8) {
      setPasswordMessage({ type: 'error', text: 'Password must be at least 8 characters.' })
      return
    }
    if (!/\d/.test(newPassword)) {
      setPasswordMessage({ type: 'error', text: 'Password must contain at least one number.' })
      return
    }
    if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword)) {
      setPasswordMessage({ type: 'error', text: 'Password must contain at least one special character.' })
      return
    }

    setIsChangingPassword(true)
    try {
      await changePassword(currentPassword, newPassword)
      setPasswordMessage({ type: 'success', text: 'Password changed successfully.' })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setPasswordMessage({ type: 'error', text: err.message || 'Failed to change password.' })
    } finally {
      setIsChangingPassword(false)
    }
  }

  const handleDeleteAccount = async () => {
    setIsDeleting(true)
    try {
      await deleteAccount()
      await logout()
      navigate('/')
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to delete account.' })
      setIsDeleting(false)
    }
  }

  const handleManageBilling = async () => {
    setBillingLoading(true)
    try {
      const { url } = await createPortalSession()
      try {
        const parsed = new URL(url)
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          window.location.href = url
          return
        }
      } catch { /* invalid URL */ }
      setMessage({ type: 'error', text: 'Invalid redirect URL received.' })
      setBillingLoading(false)
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to open billing portal.' })
      setBillingLoading(false)
    }
  }

  const handleSetup2FA = async () => {
    setTwoFALoading(true)
    setTwoFAMessage(null)
    try {
      const data = await setup2FA()
      setQrCode(data.qrCodeDataUrl)
      setTwoFAStep('verify')
    } catch (err) {
      setTwoFAMessage({ type: 'error', text: err.message })
    } finally {
      setTwoFALoading(false)
    }
  }

  const handleVerify2FA = async (e) => {
    e.preventDefault()
    setTwoFALoading(true)
    setTwoFAMessage(null)
    try {
      await verify2FASetup(totpCode)
      setUser({ ...user, twoFactorEnabled: true })
      setTwoFAStep(null)
      setQrCode(null)
      setTotpCode('')
      setTwoFAMessage({ type: 'success', text: '2FA enabled successfully!' })
    } catch (err) {
      setTwoFAMessage({ type: 'error', text: err.message || 'Invalid code' })
    } finally {
      setTwoFALoading(false)
    }
  }

  const handleDisable2FA = async (e) => {
    e.preventDefault()
    setTwoFALoading(true)
    setTwoFAMessage(null)
    try {
      await disable2FA(totpCode)
      setUser({ ...user, twoFactorEnabled: false })
      setTwoFAStep(null)
      setTotpCode('')
      setTwoFAMessage({ type: 'success', text: '2FA disabled.' })
    } catch (err) {
      setTwoFAMessage({ type: 'error', text: err.message || 'Invalid code' })
    } finally {
      setTwoFALoading(false)
    }
  }

  const loadSessions = async () => {
    setSessionsLoading(true)
    try {
      const data = await getSessions()
      setSessions(data)
    } catch { /* ignore */ }
    setSessionsLoading(false)
  }

  const handleRevokeSession = async (id) => {
    try {
      await revokeSession(id)
      setSessions((prev) => prev.filter((s) => s.id !== id))
      setSessionMessage({ type: 'success', text: 'Session revoked.' })
    } catch (err) {
      setSessionMessage({ type: 'error', text: err.message })
    }
  }

  const handleRevokeAll = async () => {
    try {
      await revokeAllSessions()
      setSessions((prev) => prev.filter((s) => s.isCurrent))
      setSessionMessage({ type: 'success', text: 'All other sessions revoked.' })
    } catch (err) {
      setSessionMessage({ type: 'error', text: err.message })
    }
  }

  const handleToggleNotifications = async () => {
    setNotifLoading(true)
    try {
      const updated = await updateNotificationPreferences(!user?.emailNotifications)
      setUser(updated)
    } catch { /* ignore */ }
    setNotifLoading(false)
  }

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null

  return (
    <div className="max-w-[620px] mx-auto px-6 py-8">
      <h1 className="font-display text-xl font-bold text-ink mb-6">Settings</h1>

      <div className="space-y-5">
        {/* Profile Section */}
        <div className="glass p-5">
          <div className="relative z-10">
            <h2 className="font-display text-sm font-semibold text-ink mb-3">Profile</h2>
            <p className="text-[12px] text-ink-3 mb-4">
              Current email: <span className="text-ink-2">{user?.email}</span>
              {user?.authProvider === 'GOOGLE' && (
                <span className="ml-2 text-[10px] bg-raised text-ink-3 px-2 py-0.5 rounded-[3px]">Google</span>
              )}
            </p>

            <form onSubmit={handleUpdateEmail} className="space-y-3">
              <div>
                <label htmlFor="email" className="block text-[12px] font-medium text-ink-2 mb-1">New Email</label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  placeholder="you@example.com"
                />
              </div>
              <MessageBanner message={message} />
              <button
                type="submit"
                disabled={isUpdating || email === user?.email}
                className={btnPrimary}
              >
                {isUpdating ? 'Updating...' : 'Update Email'}
              </button>
            </form>
          </div>
        </div>

        {/* Change Password */}
        {user?.authProvider !== 'GOOGLE' && (
          <div className="glass p-5">
            <div className="relative z-10">
              <h2 className="font-display text-sm font-semibold text-ink mb-3">Change Password</h2>

              <form onSubmit={handleChangePassword} className="space-y-3">
                <div>
                  <label htmlFor="currentPassword" className="block text-[12px] font-medium text-ink-2 mb-1">Current Password</label>
                  <input
                    id="currentPassword"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className={inputClass}
                    placeholder="Enter current password"
                  />
                </div>
                <div>
                  <label htmlFor="newPassword" className="block text-[12px] font-medium text-ink-2 mb-1">New Password</label>
                  <input
                    id="newPassword"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputClass}
                    placeholder="Enter new password"
                  />
                </div>
                <div>
                  <label htmlFor="confirmPassword" className="block text-[12px] font-medium text-ink-2 mb-1">Confirm New Password</label>
                  <input
                    id="confirmPassword"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={inputClass}
                    placeholder="Confirm new password"
                  />
                </div>
                <MessageBanner message={passwordMessage} />
                <button
                  type="submit"
                  disabled={isChangingPassword || !currentPassword || !newPassword || !confirmPassword}
                  className={btnPrimary}
                >
                  {isChangingPassword ? 'Changing...' : 'Change Password'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Two-Factor Authentication */}
        {user?.authProvider !== 'GOOGLE' && (
          <div className="glass p-5">
            <div className="relative z-10">
              <h2 className="font-display text-sm font-semibold text-ink mb-3">Two-Factor Authentication</h2>

              <MessageBanner message={twoFAMessage} />

              {!twoFAStep && !user?.twoFactorEnabled && (
                <div>
                  <p className="text-[12px] text-ink-3 mb-4">
                    Add an extra layer of security with a TOTP authenticator app.
                  </p>
                  <button
                    onClick={handleSetup2FA}
                    disabled={twoFALoading}
                    className={btnPrimary}
                  >
                    {twoFALoading ? 'Setting up...' : 'Enable 2FA'}
                  </button>
                </div>
              )}

              {twoFAStep === 'verify' && qrCode && (
                <div className="space-y-4">
                  <p className="text-[12px] text-ink-3">
                    Scan this QR code with your authenticator app, then enter the 6-digit code.
                  </p>
                  <div className="flex justify-center">
                    <img src={qrCode} alt="2FA QR Code" className="rounded-[6px]" width={200} height={200} />
                  </div>
                  <form onSubmit={handleVerify2FA} className="space-y-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                      className={`${inputClass} text-center text-2xl tracking-[0.5em] font-mono`}
                      placeholder="000000"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={twoFALoading || totpCode.length !== 6}
                        className={btnPrimary + ' flex-1'}
                      >
                        {twoFALoading ? 'Verifying...' : 'Verify & Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setTwoFAStep(null); setQrCode(null); setTotpCode('') }}
                        className={btnSecondary}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {!twoFAStep && user?.twoFactorEnabled && (
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <span className="w-2 h-2 rounded-full bg-safe" />
                    <span className="text-[12px] text-safe">2FA is enabled</span>
                  </div>
                  <button
                    onClick={() => setTwoFAStep('disable')}
                    className={btnDanger}
                  >
                    Disable 2FA
                  </button>
                </div>
              )}

              {twoFAStep === 'disable' && (
                <form onSubmit={handleDisable2FA} className="space-y-3">
                  <p className="text-[12px] text-ink-3">Enter your current TOTP code to disable 2FA.</p>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    className={`${inputClass} text-center text-2xl tracking-[0.5em] font-mono`}
                    placeholder="000000"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={twoFALoading || totpCode.length !== 6}
                      className={btnDanger + ' flex-1'}
                    >
                      {twoFALoading ? 'Disabling...' : 'Disable 2FA'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setTwoFAStep(null); setTotpCode('') }}
                      className={btnSecondary}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Active Sessions */}
        <div className="glass p-5">
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold text-ink">Active Sessions</h2>
              {!sessions && (
                <button
                  onClick={loadSessions}
                  disabled={sessionsLoading}
                  className="text-[12px] text-signal hover:text-signal-hover transition-colors"
                >
                  {sessionsLoading ? 'Loading...' : 'View Sessions'}
                </button>
              )}
            </div>

            <MessageBanner message={sessionMessage} />

            {sessions && (
              <div className="space-y-2 mt-3">
                {sessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between bg-[rgba(7,9,14,0.4)] rounded-[6px] p-3"
                  >
                    <div>
                      <p className="text-[12px] text-ink-2">
                        {session.isCurrent && (
                          <span className="text-[10px] bg-safe/15 text-safe px-2 py-0.5 rounded-[3px] mr-2">
                            Current
                          </span>
                        )}
                        Created {new Date(session.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </p>
                    </div>
                    {!session.isCurrent && (
                      <button
                        onClick={() => handleRevokeSession(session.id)}
                        className="text-[11px] text-scam hover:text-scam/80 transition-colors"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
                {sessions.length > 1 && (
                  <button
                    onClick={handleRevokeAll}
                    className="text-[12px] text-scam hover:text-scam/80 transition-colors"
                  >
                    Logout all other devices
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="glass p-5">
          <div className="relative z-10">
            <h2 className="font-display text-sm font-semibold text-ink mb-3">Notifications</h2>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[12px] text-ink-2">Email notifications</p>
                <p className="text-[11px] text-ink-3 mt-0.5">Receive alerts for scam verdicts and subscription changes</p>
              </div>
              <button
                onClick={handleToggleNotifications}
                disabled={notifLoading}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  user?.emailNotifications ? 'bg-signal' : 'bg-raised'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    user?.emailNotifications ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Account Info Section */}
        <div className="glass p-5">
          <div className="relative z-10">
            <h2 className="font-display text-sm font-semibold text-ink mb-3">Account</h2>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <span className="text-[12px] text-ink-3">Tier:</span>
                {user?.tier?.toUpperCase() === 'PRO' ? (
                  <span className="text-[10px] font-semibold bg-signal/15 text-signal px-2.5 py-0.5 rounded-[3px]">
                    Pro
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold bg-raised text-ink-2 border border-edge-light px-2.5 py-0.5 rounded-[3px]">
                    Free
                  </span>
                )}
              </div>
              {memberSince && (
                <p className="text-[12px] text-ink-3">
                  Member since: <span className="text-ink-2">{memberSince}</span>
                </p>
              )}
              {user?.tier?.toUpperCase() === 'PRO' ? (
                <button
                  onClick={handleManageBilling}
                  disabled={billingLoading}
                  className={btnSecondary + ' mt-2'}
                >
                  {billingLoading ? 'Loading...' : 'Manage Subscription'}
                </button>
              ) : (
                <Link
                  to="/pricing"
                  className="inline-block mt-2 text-[12px] text-signal hover:text-signal-hover transition-colors"
                >
                  Upgrade to Pro for unlimited scans &rarr;
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="glass p-5" style={{ borderColor: 'rgba(239,68,68,0.2)' }}>
          <div className="relative z-10">
            <h2 className="font-display text-sm font-semibold text-scam mb-2">Danger Zone</h2>
            <p className="text-[12px] text-ink-3 mb-4">
              Permanently delete your account and all associated data.
            </p>

            {!showDeleteConfirm ? (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className={btnDanger}
              >
                Delete Account
              </button>
            ) : (
              <div className="bg-scam/5 border border-scam/15 rounded-[6px] p-4 space-y-3">
                <p className="text-[12px] text-scam/80">
                  Are you sure? This will permanently delete your account, all scan history, and
                  cancel any active subscriptions. This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={handleDeleteAccount}
                    disabled={isDeleting}
                    className="font-display font-semibold text-[12px] tracking-[1px] uppercase text-white bg-scam hover:bg-scam/80 disabled:opacity-50 disabled:cursor-not-allowed rounded-[6px] px-5 py-2 transition-colors cursor-pointer"
                  >
                    {isDeleting ? 'Deleting...' : 'Yes, Delete My Account'}
                  </button>
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    disabled={isDeleting}
                    className={btnSecondary}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
