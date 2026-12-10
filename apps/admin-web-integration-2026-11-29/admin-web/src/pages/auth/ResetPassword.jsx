
import { useState } from 'react'
import { Link } from 'react-router-dom'

function ResetPassword({ onResetPassword }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    if (!onResetPassword) {
      setError(
        'Password reset service is not available yet.'
      )
      return
    }

    setLoading(true)

    try {
      await onResetPassword(password)
      setPassword('')
      setConfirmPassword('')
      setSuccess(true)
    } catch (error) {
      setError(error.message || 'Password reset failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-container">

        <div className="login-brand">
          <div className="brand-logo">B</div>
          <h1>BuyLink</h1>
          <p>Account Recovery</p>
        </div>

        <div className="login-content">

          <h2>
            {success
              ? 'Password Reset Successful'
              : 'Reset Password'}
          </h2>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          {success ? (
            <div className="form-success" role="status">
              Your password has been updated.
              Please sign in again.
            </div>
          ) : (
            <form
              className="login-form"
              onSubmit={handleSubmit}
            >
              <div className="form-group">
                <label htmlFor="new-password">
                  New Password
                </label>

                <input
                  type="password"
                  id="new-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="confirm-password">
                  Confirm Password
                </label>

                <input
                  type="password"
                  id="confirm-password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  required
                />
              </div>

              <button
                className="login-button"
                type="submit"
                disabled={loading}
              >
                {loading ? 'Saving...' : 'Reset Password'}
              </button>
            </form>
          )}

          <Link className="auth-back-link" to="/login">
            Back to Sign In
          </Link>

        </div>
      </section>
    </main>
  )
}

export default ResetPassword
