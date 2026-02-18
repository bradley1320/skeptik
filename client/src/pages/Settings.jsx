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

export default function Settings() {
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

  // 2FA state
  const [twoFAStep, setTwoFAStep] = useState(null) // null | 'setup' | 'verify' | 'disable'
  const [qrCode, setQrCode] = useState(null)
  const [totpCode, setTotpCode] = useState('')
  const [twoFAMessage, setTwoFAMessage] = useState(null)
  const [twoFALoading, setTwoFALoading] = useState(false)

  // Session state
  const [sessions, setSessions] = useState(null)
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [sessionMessage, setSessionMessage] = useState(null)

  // Notifications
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

    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) {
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

  // 2FA handlers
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

  // Session handlers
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

  // Notifications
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
    <div className="max-w-2xl mx-auto px-4 py-8 text-white">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      <div className="space-y-6">
        {/* Profile Section */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
          <h2 className="text-lg font-semibold mb-4">Profile</h2>
          <p className="text-sm text-slate-400 mb-4">
            Current email: <span className="text-slate-200">{user?.email}</span>
            {user?.authProvider === 'GOOGLE' && (
              <span className="ml-2 text-xs bg-slate-700 text-slate-300 px-2 py-0.5 rounded">Google</span>
            )}
          </p>

          <form onSubmit={handleUpdateEmail} className="space-y-3">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-1">
                New Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                placeholder="you@example.com"
              />
            </div>

            {message && (
              <div
                className={`text-sm rounded-lg p-3 ${
                  message.type === 'success'
                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                    : 'bg-red-500/10 border border-red-500/30 text-red-400'
                }`}
              >
                {message.text}
              </div>
            )}

            <button
              type="submit"
              disabled={isUpdating || email === user?.email}
              className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
            >
              {isUpdating ? 'Updating...' : 'Update Email'}
            </button>
          </form>
        </div>

        {/* Change Password — hidden for Google OAuth users */}
        {user?.authProvider !== 'GOOGLE' && (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
            <h2 className="text-lg font-semibold mb-4">Change Password</h2>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label htmlFor="currentPassword" className="block text-sm font-medium text-slate-300 mb-1">
                  Current Password
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  placeholder="Enter current password"
                />
              </div>

              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-slate-300 mb-1">
                  New Password
                </label>
                <input
                  id="newPassword"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  placeholder="Enter new password"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-300 mb-1">
                  Confirm New Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  placeholder="Confirm new password"
                />
              </div>

              {passwordMessage && (
                <div
                  className={`text-sm rounded-lg p-3 ${
                    passwordMessage.type === 'success'
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                      : 'bg-red-500/10 border border-red-500/30 text-red-400'
                  }`}
                >
                  {passwordMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isChangingPassword || !currentPassword || !newPassword || !confirmPassword}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
              >
                {isChangingPassword ? 'Changing...' : 'Change Password'}
              </button>
            </form>
          </div>
        )}

        {/* Two-Factor Authentication — hidden for Google users */}
        {user?.authProvider !== 'GOOGLE' && (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
            <h2 className="text-lg font-semibold mb-4">Two-Factor Authentication</h2>

            {twoFAMessage && (
              <div
                className={`mb-4 text-sm rounded-lg p-3 ${
                  twoFAMessage.type === 'success'
                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                    : 'bg-red-500/10 border border-red-500/30 text-red-400'
                }`}
              >
                {twoFAMessage.text}
              </div>
            )}

            {!twoFAStep && !user?.twoFactorEnabled && (
              <div>
                <p className="text-sm text-slate-400 mb-4">
                  Add an extra layer of security with a TOTP authenticator app.
                </p>
                <button
                  onClick={handleSetup2FA}
                  disabled={twoFALoading}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
                >
                  {twoFALoading ? 'Setting up...' : 'Enable 2FA'}
                </button>
              </div>
            )}

            {twoFAStep === 'verify' && qrCode && (
              <div className="space-y-4">
                <p className="text-sm text-slate-400">
                  Scan this QR code with your authenticator app, then enter the 6-digit code.
                </p>
                <div className="flex justify-center">
                  <img src={qrCode} alt="2FA QR Code" className="rounded-lg" width={200} height={200} />
                </div>
                <form onSubmit={handleVerify2FA} className="space-y-3">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white text-center text-xl tracking-[0.3em] font-mono placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    placeholder="000000"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={twoFALoading || totpCode.length !== 6}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
                    >
                      {twoFALoading ? 'Verifying...' : 'Verify & Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setTwoFAStep(null); setQrCode(null); setTotpCode('') }}
                      className="bg-slate-700 hover:bg-slate-600 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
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
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-sm text-emerald-400">2FA is enabled</span>
                </div>
                {twoFAStep !== 'disable' && (
                  <button
                    onClick={() => setTwoFAStep('disable')}
                    className="border border-red-500/50 text-red-400 hover:bg-red-500/10 font-medium px-5 py-2 rounded-lg text-sm transition-colors"
                  >
                    Disable 2FA
                  </button>
                )}
              </div>
            )}

            {twoFAStep === 'disable' && (
              <form onSubmit={handleDisable2FA} className="space-y-3">
                <p className="text-sm text-slate-400">Enter your current TOTP code to disable 2FA.</p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white text-center text-xl tracking-[0.3em] font-mono placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="000000"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={twoFALoading || totpCode.length !== 6}
                    className="flex-1 bg-red-600 hover:bg-red-500 disabled:bg-red-600/50 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
                  >
                    {twoFALoading ? 'Disabling...' : 'Disable 2FA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTwoFAStep(null); setTotpCode('') }}
                    className="bg-slate-700 hover:bg-slate-600 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Active Sessions */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Active Sessions</h2>
            {!sessions && (
              <button
                onClick={loadSessions}
                disabled={sessionsLoading}
                className="text-sm text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                {sessionsLoading ? 'Loading...' : 'View Sessions'}
              </button>
            )}
          </div>

          {sessionMessage && (
            <div
              className={`mb-4 text-sm rounded-lg p-3 ${
                sessionMessage.type === 'success'
                  ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                  : 'bg-red-500/10 border border-red-500/30 text-red-400'
              }`}
            >
              {sessionMessage.text}
            </div>
          )}

          {sessions && (
            <div className="space-y-3">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between bg-slate-700/50 rounded-lg p-3"
                >
                  <div>
                    <p className="text-sm text-slate-200">
                      {session.isCurrent && (
                        <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded mr-2">
                          Current
                        </span>
                      )}
                      Created {new Date(session.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </p>
                  </div>
                  {!session.isCurrent && (
                    <button
                      onClick={() => handleRevokeSession(session.id)}
                      className="text-xs text-red-400 hover:text-red-300 transition-colors"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
              {sessions.length > 1 && (
                <button
                  onClick={handleRevokeAll}
                  className="text-sm text-red-400 hover:text-red-300 transition-colors"
                >
                  Logout all other devices
                </button>
              )}
            </div>
          )}
        </div>

        {/* Notification Preferences */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
          <h2 className="text-lg font-semibold mb-4">Notifications</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-300">Email notifications</p>
              <p className="text-xs text-slate-500 mt-0.5">Receive alerts for scam verdicts and subscription changes</p>
            </div>
            <button
              onClick={handleToggleNotifications}
              disabled={notifLoading}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                user?.emailNotifications ? 'bg-emerald-600' : 'bg-slate-600'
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

        {/* Account Info Section */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
          <h2 className="text-lg font-semibold mb-4">Account</h2>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-400">Tier:</span>
              {user?.tier?.toUpperCase() === 'PRO' ? (
                <span className="text-xs font-semibold bg-emerald-500/20 text-emerald-400 px-2.5 py-0.5 rounded-full">
                  Pro
                </span>
              ) : (
                <span className="text-xs font-semibold bg-slate-600/50 text-slate-300 px-2.5 py-0.5 rounded-full">
                  Free
                </span>
              )}
            </div>
            {memberSince && (
              <p className="text-sm text-slate-400">
                Member since: <span className="text-slate-200">{memberSince}</span>
              </p>
            )}
            {user?.tier?.toUpperCase() === 'PRO' ? (
              <button
                onClick={handleManageBilling}
                disabled={billingLoading}
                className="mt-3 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-700/50 disabled:cursor-not-allowed text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
              >
                {billingLoading ? 'Loading...' : 'Manage Subscription'}
              </button>
            ) : (
              <Link
                to="/pricing"
                className="inline-block mt-3 text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                Upgrade to Pro for unlimited scans &rarr;
              </Link>
            )}
          </div>
        </div>

        {/* Danger Zone */}
        <div className="bg-slate-800 border border-red-500/30 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-red-400 mb-2">Danger Zone</h2>
          <p className="text-sm text-slate-400 mb-4">
            Permanently delete your account and all associated data.
          </p>

          {!showDeleteConfirm ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="border border-red-500/50 text-red-400 hover:bg-red-500/10 font-medium px-5 py-2 rounded-lg text-sm transition-colors"
            >
              Delete Account
            </button>
          ) : (
            <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-4 space-y-3">
              <p className="text-sm text-red-300">
                Are you sure? This will permanently delete your account, all scan history, and
                cancel any active subscriptions. This cannot be undone.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={handleDeleteAccount}
                  disabled={isDeleting}
                  className="bg-red-600 hover:bg-red-500 disabled:bg-red-600/50 disabled:cursor-not-allowed text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
                >
                  {isDeleting ? 'Deleting...' : 'Yes, Delete My Account'}
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting}
                  className="bg-slate-700 hover:bg-slate-600 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
