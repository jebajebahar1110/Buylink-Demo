import { useState } from 'react'

function WorkflowForm({
  title,
  description,
  buttonLabel,
  fields = [],
  onSubmit,
  validate,
}) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function openForm() {
    setValues({})
    setError('')
    setOpen(true)
  }

  function updateField(key, value) {
    setValues(previous => ({
      ...previous,
      [key]: value,
    }))
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    for (const field of fields) {
      const value = String(values[field.key] ?? '').trim()

      if (field.required && !value) {
        setError(`${field.label} is required.`)
        return
      }

      if (field.type === 'select' && value) {
        const valid = (field.options || []).some(
          option => String(option.value) === value
        )

        if (!valid) {
          setError(`Select a valid ${field.label.toLowerCase()}.`)
          return
        }
      }

      if (field.type === 'number' && value) {
        const number = Number(value)

        if (
          !Number.isFinite(number) ||
          (field.min != null && number < field.min) ||
          (field.max != null && number > field.max)
        ) {
          setError(`Enter a valid ${field.label.toLowerCase()}.`)
          return
        }
      }
    }

    const validationError = validate?.(values)

    if (validationError) {
      setError(validationError)
      return
    }

    if (!onSubmit) {
      setError(
        'Backend connection is unavailable. No changes have been saved.'
      )
      return
    }

    if (!window.confirm(`Confirm ${title.toLowerCase()}?`)) {
      return
    }

    setSaving(true)

    try {
      await onSubmit(values)
      setValues({})
      setOpen(false)
    } catch (error) {
      setError(error.message || 'Unable to complete operation.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="management-card workflow-card">

      <div className="workflow-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>

        {!open && (
          <button
            className="primary-button"
            type="button"
            onClick={openForm}
          >
            {buttonLabel || title}
          </button>
        )}
      </div>

      {open && (
        <form
          className="management-form workflow-form" aria-busy={saving}
          onSubmit={handleSubmit}
        >
          <div className="workflow-grid">

            {fields.map(field => (
              <div
                className="form-group workflow-input-group"
                key={field.key}
              >
                <label>
                  {field.label}
                  {field.required ? ' *' : ''}

                  {field.type === 'select' ? (
                    <select
                      value={values[field.key] ?? ''}
                      required={field.required}
                      disabled={saving}
                      onChange={event =>
                        updateField(field.key, event.target.value)
                      }
                    >
                      <option value="">
                        Select {field.label}
                      </option>

                      {(field.options || []).map(option => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      rows={4}
                      value={values[field.key] ?? ''}
                      required={field.required}
                      disabled={saving}
                      onChange={event =>
                        updateField(field.key, event.target.value)
                      }
                    />
                  ) : (
                    <input
                      type={field.type || 'text'}
                      value={values[field.key] ?? ''}
                      required={field.required}
                      disabled={saving}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      onChange={event =>
                        updateField(field.key, event.target.value)
                      }
                    />
                  )}
                </label>

                {field.type === 'select' &&
                  !(field.options || []).length && (
                    <small className="workflow-muted">
                      Required records are unavailable.
                    </small>
                  )}
              </div>
            ))}

          </div>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-actions">
            <button
              className="secondary-button"
              type="button"
              disabled={saving}
              onClick={() => {
                setOpen(false)
                setValues({})
                setError('')
              }}
            >
              Cancel
            </button>

            <button
              className="primary-button"
              type="submit"
              disabled={saving}
            >
              {saving ? 'Processing...' : 'Confirm'}
            </button>
          </div>
        </form>
      )}

    </section>
  )
}

export default WorkflowForm
