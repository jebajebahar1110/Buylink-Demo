
import { useState } from 'react';

function ForgotPassword({ onBackToLogin, onPreviewReset }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  function handleSubmit(event) {
    event.preventDefault();

    if (!email.trim()) {
      setMessage('Please enter your email address.');
      return;
    }

    setMessage(
      'Pending backend support: no reset email has been sent.'
    );
  }

  return (
    <main className="login-page">
      <section className="login-card">

        {/* BuyLink Branding */}
        <div className="brand">
       <img
          src="/buylink-logo.jpg"
          alt="BuyLink Logo"
          className="login-original-logo"
       />

      <p>Supplier Management Portal</p>
    </div>
        {/* Page Heading */}
        <h2>Forgot Password?</h2>

        <p className="subtitle">
          Enter your registered email address to request
          a password reset link.
        </p>

        {/* Forgot Password Form */}
        <form onSubmit={handleSubmit}>
          <label htmlFor="forgot-email">
            Email Address
          </label>

          <input
            id="forgot-email"
            type="email"
            placeholder="supplier@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setMessage('');
            }}
            required
          />

          <button type="submit">
            Send Reset Link
          </button>
        </form>

        {/* Feedback Message */}
        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}

        {/* Development Preview Button */}
        <button
          type="button"
          className="auth-back-button"
          onClick={onPreviewReset}
        >
          Preview Reset Password
        </button>

        {/* Back to Login Button */}
        <button
          type="button"
          className="auth-back-button"
          onClick={onBackToLogin}
        >
          Back to Login
        </button>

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

export default ForgotPassword;
