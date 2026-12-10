
import { useState } from 'react';

function ResetPassword({ onBackToLogin }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    setMessage('');

    if (newPassword.length < 8) {
      setMessage('Password must contain at least 8 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }

  
    setMessage(
      'Pending backend support: no password has been changed.'
    );
  }

  return (
    <main className="login-page">
      <section className="login-card">
      <div className="brand">
        <img
          src="/buylink-logo.jpg"
          alt="BuyLink Logo"
          className="login-original-logo"
        />

          <p>Supplier Management Portal</p>
      </div>

        <h2>Reset Password</h2>

        <p className="subtitle">
          Enter and confirm your new password.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="new-password">
            New Password
          </label>

          <input
            id="new-password"
            type="password"
            placeholder="Enter new password"
            value={newPassword}
            onChange={(event) =>
              setNewPassword(event.target.value)
            }
            minLength={8}
            autoComplete="new-password"
            required
          />

          <label htmlFor="confirm-password">
            Confirm Password
          </label>

          <input
            id="confirm-password"
            type="password"
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(event) =>
              setConfirmPassword(event.target.value)
            }
            minLength={8}
            autoComplete="new-password"
            required
          />

          <button type="submit">
            Reset Password
          </button>
        </form>

        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}

        <button
          type="button"
          className="auth-back-button"
          onClick={onBackToLogin}
        >
          Back to Login
        </button>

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

export default ResetPassword;
