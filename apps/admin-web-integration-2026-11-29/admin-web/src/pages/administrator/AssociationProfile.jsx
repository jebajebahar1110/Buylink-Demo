
import { useState } from 'react'

function AssociationProfile({
  association = null,
  onSave,
  canManage = false,
}) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const fields = [
    ['name', 'Association Name'],
    ['registrationNumber', 'Registration Number'],
    ['address', 'Address'],
    ['email', 'Email Address'],
    ['phone', 'Contact Number'],
  ]

  function startEditing() {
    setForm(association || {})
    setError('')
    setEditing(true)
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')

    if (!canManage) {
      setError('You do not have permission to edit.')
      return
    }

    if (!form.name?.trim()) {
      setError('Association name is required.')
      return
    }

    if (!onSave) {
      setError(
        'Backend service is not connected. No changes have been saved.'
      )
      return
    }

    setSaving(true)

    try {
      await onSave(form)
      setEditing(false)
    } catch (error) {
      setError(error.message || 'Unable to save changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="management-page">
      <div className="management-heading">
        <div>
          <h1>Association Profile</h1>
          <p>View and manage association information.</p>
        </div>

        {canManage && !editing && (
          <button
            className="primary-button"
            onClick={startEditing}
          >
            Edit Profile
          </button>
        )}
      </div>

      <section className="management-card">

        <div className="panel-heading">
          <div>
            <h2>Association Information</h2>
            <p>Registered association details</p>
          </div>
        </div>

        {!association && !editing && (
          <p className="readonly-notice">
            Association information is not available.
          </p>
        )}

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        {editing ? (
          <form
            className="management-form"
            onSubmit={handleSave}
          >
            {fields.map(([key, label]) => (
              <div className="form-group" key={key}>
                <label htmlFor={key}>{label}</label>

                <input
                  id={key}
                  type={key === 'email' ? 'email' : 'text'}
                  value={form[key] ?? ''}
                  required={key === 'name'}
                  disabled={saving}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      [key]: event.target.value,
                    }))
                  }
                />
              </div>
            ))}

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={saving}
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="association-details">
            {fields.map(([key, label]) => (
              <div className="detail-row" key={key}>
                <span>{label}</span>
                <strong>
                  {association?.[key] || 'Not available'}
                </strong>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export default AssociationProfile
