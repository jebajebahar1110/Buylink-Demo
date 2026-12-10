import { useState } from 'react'
import { roles } from '../../utils/access'

function ProfilePage({
  user,
  onRequestChange,
  onChangePassword,
  preview = false,
}) {
  const [editing, setEditing] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)

  const [name, setName] = useState(user?.name || '')
  const [email, setEmail] = useState(user?.email || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [reason, setReason] = useState('')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  function openProfileForm() {
    setName(user?.name || '')
    setEmail(user?.email || '')
    setPhone(user?.phone || '')
    setReason('')
    setError('')
    setMessage('')
    setPasswordOpen(false)
    setEditing(true)
  }

  async function requestChange(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!name.trim() || !email.trim() || !reason.trim()) {
      setError('Complete all required fields.')
      return
    }

    if (preview || !onRequestChange) {
      setError(
        'Backend connection is unavailable. No profile request has been submitted.'
      )
      return
    }

    setSaving(true)

    try {
      await onRequestChange({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        reason: reason.trim(),
      })

      setMessage('Profile change request submitted.')
      setEditing(false)
    } catch (error) {
      setError(error.message || 'Unable to submit request.')
    } finally {
      setSaving(false)
    }
  }

  function openPasswordForm() {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setError('')
    setMessage('')
    setEditing(false)
    setPasswordOpen(true)
  }

  async function changePassword(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!currentPassword || !newPassword) {
      setError('Complete all required password fields.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.')
      return
    }

    if (currentPassword === newPassword) {
      setError('New password must differ from the current password.')
      return
    }

    if (preview || !onChangePassword) {
      setError(
        'Backend connection is unavailable. Password has not been changed.'
      )
      return
    }

    setSaving(true)

    try {
      await onChangePassword({
        currentPassword,
        newPassword,
      })

      setMessage('Password changed successfully.')
      setPasswordOpen(false)
    } catch (error) {
      setError(error.message || 'Unable to change password.')
    } finally {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSaving(false)
    }
  }

  return (
    <div className="management-page">

      <div className="management-heading">
        <div>
          <h1>My Profile</h1>
          <p>Review your account information and security settings.</p>
        </div>
      </div>

      {message && (
        <div className="profile-success" role="status">
          {message}
        </div>
      )}

      <section className="management-card">

        <div className="profile-header">
          <div className="profile-avatar">
            {(user?.name || 'User')
              .charAt(0)
              .toUpperCase()}
          </div>

          <div>
            <h2>{user?.name || 'Account Holder'}</h2>
            <p>{roles[user?.role] || 'Role unavailable'}</p>
          </div>
        </div>

        <div className="operation-detail-grid">
          {[
            ['Full Name', user?.name],
            ['Email Address', user?.email],
            ['Contact Number', user?.phone],
            ['Assigned Role', roles[user?.role]],
            ['Account Status', user?.status],
          ].map(([label, value]) => (
            <div className="operation-detail" key={label}>
              <span>{label}</span>
              <strong>{value || 'Not available'}</strong>
            </div>
          ))}
        </div>

        <div className="readonly-notice">
          Profile information and assigned permissions
          are controlled by the association.
          Profile changes may require approval.
        </div>

        <div className="profile-actions">
          <button
            className="primary-button"
            onClick={openProfileForm}
          >
            Request Profile Change
          </button>

          <button
            className="secondary-button"
            onClick={openPasswordForm}
          >
            Change Password
          </button>
        </div>

      </section>

      {(editing || passwordOpen) && (
        <div className="modal-overlay">

          <section
            className="management-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-modal-title"
          >

            <div className="modal-heading">
              <h2 id="profile-modal-title">
                {editing
                  ? 'Request Profile Change'
                  : 'Change Password'}
              </h2>

              <button
                className="secondary-button"
                disabled={saving}
                onClick={() => {
                  setEditing(false)
                  setPasswordOpen(false)
                  setCurrentPassword('')
                  setNewPassword('')
                  setConfirmPassword('')
                  setError('')
                }}
              >
                Close
              </button>
            </div>

            <form
              className="management-form"
              onSubmit={editing ? requestChange : changePassword}
            >

              {editing ? (
                <>
                  <div className="form-group">
                    <label htmlFor="profile-name">Full Name</label>
                    <input
                      id="profile-name"
                      value={name}
                      required
                      disabled={saving}
                      onChange={event => setName(event.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="profile-email">Email Address</label>
                    <input
                      id="profile-email"
                      type="email"
                      required
                      disabled={saving}
                      value={email}
                      onChange={event => setEmail(event.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="profile-phone">Contact Number</label>
                    <input
                      id="profile-phone"
                      type="tel"
                      disabled={saving}
                      value={phone}
                      onChange={event => setPhone(event.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="profile-reason">
                      Reason for Change
                    </label>
                    <textarea
                      id="profile-reason"
                      rows={4}
                      required
                      disabled={saving}
                      value={reason}
                      onChange={event => setReason(event.target.value)}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="form-group">
                    <label htmlFor="current-password">
                      Current Password
                    </label>
                    <input
                      id="current-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      disabled={saving}
                      value={currentPassword}
                      onChange={event =>
                        setCurrentPassword(event.target.value)
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="new-password">
                      New Password
                    </label>
                    <input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      disabled={saving}
                      value={newPassword}
                      onChange={event =>
                        setNewPassword(event.target.value)
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="confirm-password">
                      Confirm New Password
                    </label>
                    <input
                      id="confirm-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      disabled={saving}
                      value={confirmPassword}
                      onChange={event =>
                        setConfirmPassword(event.target.value)
                      }
                    />
                  </div>
                </>
              )}

              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}

              <button
                className="primary-button"
                type="submit"
                disabled={saving}
              >
                {saving
                  ? 'Submitting...'
                  : editing
                    ? 'Submit Request'
                    : 'Change Password'}
              </button>

            </form>

          </section>
        </div>
      )}

    </div>
  )
}

export default ProfilePage
