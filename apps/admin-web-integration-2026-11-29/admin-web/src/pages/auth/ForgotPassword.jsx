
import { useState } from 'react'
import { Link } from 'react-router-dom'

function ForgotPassword({ onRequestReset }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess(false)

    if (!onRequestReset) {
      setError(
        'Password reset service is not available yet.'
      )
      return
    }

    setLoading(true)

    try {
      await onRequestReset(email.trim())
      setSuccess(true)
    } catch {
      setError('Unable to process the request right now.')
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
          <h2>Forgot Password?</h2>

          <p className="login-description">
            Enter your registered email address.
          </p>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          {success ? (
            <div className="form-success" role="status">
              If an eligible account exists, password
              recovery instructions will be provided.
            </div>
          ) : (
            <form
              className="login-form"
              onSubmit={handleSubmit}
            >
              <div className="form-group">
                <label htmlFor="recovery-email">
                  Email Address
                </label>

                <input
                  id="recovery-email"
                  type="email"
                  value={email}
                  placeholder="Enter registered email"
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  required
                />
              </div>

              <button
                type="submit"
                className="login-button"
                disabled={loading}
              >
                {loading
                  ? 'Processing...'
                  : 'Reset Password'}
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

export default ForgotPassword
