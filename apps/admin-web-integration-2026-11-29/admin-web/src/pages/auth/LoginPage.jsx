
import { useState } from 'react'
import { Link } from 'react-router-dom'
import '../../App.css'

function LoginPage({ onAuthenticate }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (!email.trim() || !password) {
      setError('Please enter your email and password.')
      return
    }

    if (!onAuthenticate) {
      setError(
        'Authentication service is not available yet.'
      )
      return
    }

    setLoading(true)

    try {
      await onAuthenticate({
        email: email.trim(),
        password,
      })
    } catch (error) {
      setError(
        error.message || 'Unable to sign in.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-container">

      <div className="login-brand">
  <img
    src="/buylink-logo.png"
    alt="BuyLink"
    className="buylink-official-logo"
  />

  <p>Cooperative Retail Purchasing Platform</p>

  <h2 className="brand-tagline">
    Smarter Cooperative Purchasing
  </h2>

  <p className="brand-description">
    Connecting retailers, suppliers and associations
    through one intelligent platform.
  </p>

  <img
    src="/buylink-footer.png"
    alt=""
    className="brand-illustration"
  />
</div>

        <div className="login-content">

          <h2>Welcome Back</h2>

          <p className="login-description">
            Sign in to access your association workspace.
          </p>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <form
            className="login-form"
            aria-busy={loading}
            onSubmit={handleSubmit}
          >

            <div className="form-group">
              <label htmlFor="email">Email Address</label>

              <input
                id="email"
                type="email"
                value={email}
                autoComplete="username"
                placeholder="Enter your email address"
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>

              <div className="password-field">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={showPassword}
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div className="login-options">
              <Link to="/forgot-password">
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>

          </form>

          <p className="login-footer">
            Secure access for authorised association members.
          </p>

        </div>
      </section>

      <footer className="page-footer">
  &copy; 2026 BuyLink. All rights reserved.
</footer>
    </main>
  )
}

export default LoginPage
