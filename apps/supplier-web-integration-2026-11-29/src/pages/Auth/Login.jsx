
function Login({
  email,
  password,
  language,
  translations,
  message,
  loading,
  onEmailChange,
  onPasswordChange,
  onLanguageChange,
  onLogin,
  onForgotPassword,
}) {
  return (
    <main className="login-page">
      <section className="login-card">

        {/* Language Selector */}
        <div className="language-bar">
          <select
            aria-label="Select language"
            value={language}
            onChange={(event) =>
              onLanguageChange(event.target.value)
            }
          >
            <option value="en">🌐 English</option>
            <option value="ta">தமிழ்</option>
            <option value="si">සිංහල</option>
          </select>
        </div>

        {/* Original BuyLink Logo */}
        <div className="brand">
          <img
            src="/buylink-logo.jpg"
            alt="BuyLink Logo"
            className="login-original-logo"
          />

          <p>Supplier Management Portal</p>
        </div>

        {/* Login Heading */}
        <h2>{translations.title}</h2>

        <p className="subtitle">
          {translations.subtitle}
        </p>

        {/* Login Form */}
        <form onSubmit={onLogin}>

          <label htmlFor="email">
            {translations.email}
          </label>

          <input
            id="email"
            type="email"
            placeholder="supplier@example.com"
            value={email}
            onChange={(event) =>
              onEmailChange(event.target.value)
            }
            required
          />

          <label htmlFor="password">
            {translations.password}
          </label>

          <input
            id="password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(event) =>
              onPasswordChange(event.target.value)
            }
            required
          />

          {/* Forgot Password */}
          <div className="forgot-password-row">
            <button
              type="button"
              className="forgot-password-link"
              onClick={onForgotPassword}
            >
              Forgot Password?
            </button>
          </div>

          {/* Login Button */}
          <button
            type="submit"
            disabled={loading}
          >
            {loading
              ? translations.loading
              : translations.login}
          </button>

        </form>

        {/* Error Message */}
        {message && (
          <p
            className="form-message"
            role="alert"
          >
            {message}
          </p>
        )}

        {/* Footer */}
        <p className="footer-text">
  © 2026 BuyLink. All rights reserved.
</p>

<img
  src="/login-bottom.jpeg"
  alt=""
  className="login-bottom-image"
  aria-hidden="true"
/>

      </section>
    </main>
  );
}

export default Login;
