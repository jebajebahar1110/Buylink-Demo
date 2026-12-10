import { useEffect, useState } from 'react'
import { getNotifications, markNotificationRead, NOTIFICATION_PAGE_SIZE } from '../../services/api/notificationsApi.js'

export default function DashboardNotifications({ onLogout }) {
  const [offset, setOffset] = useState(0)
  const [retry, setRetry] = useState(0)
  const requestKey = `${offset}:${retry}`
  const [state, setState] = useState({ key: '', page: null, loadError: '' })
  const [readError, setReadError] = useState('')
  const [marking, setMarking] = useState(false)
  const loading = state.key !== requestKey
  const page = state.page
  const loadError = state.loadError

  useEffect(() => {
    const controller = new AbortController()
    getNotifications(offset, { signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) {
          setState({ key: requestKey, page: result, loadError: '' })
        }
      })
      .catch(err => {
        if (controller.signal.aborted) return
        if (err.status === 401) onLogout?.()
        else setState({ key: requestKey, page: null, loadError: err.message || 'Unable to load notifications.' })
      })
    return () => controller.abort()
  }, [offset, retry, requestKey, onLogout])

  async function markRead(id) {
    setMarking(true)
    setReadError('')
    try {
      const updated = await markNotificationRead(id)
      setState(previous => ({
        ...previous,
        page: previous.page ? {
          ...previous.page,
          items: previous.page.items.map(item => item.id === id ? updated : item),
        } : previous.page,
      }))
    } catch (err) {
      if (err.status === 401) onLogout?.()
      else setReadError(err.message || 'Unable to mark the notification as read.')
    } finally {
      setMarking(false)
    }
  }

  function handleRefresh() {
    setReadError('')
    setOffset(0)
    setRetry(value => value + 1)
  }

  return (
    <section className="management-card" aria-label="Notifications">
      <div className="management-heading">
        <h2>Notifications</h2>
        <button
          type="button"
          className="secondary-button"
          disabled={loading || marking}
          onClick={handleRefresh}
        >
          Refresh notifications
        </button>
      </div>
      {loading && <p role="status">Loading notifications…</p>}
      {loadError && (
        <>
          <p role="alert">{loadError}</p>
          <button type="button" onClick={() => setRetry(value => value + 1)}>Retry notifications</button>
        </>
      )}
      {readError && <p role="alert">{readError}</p>}
      {!loading && !loadError && page && (
        <>
          {page.items.length === 0 && <p>No notifications.</p>}
          {page.items.length > 0 && (
            <ul>
              {page.items.map(item => (
                <li key={item.id}>
                  <strong>{item.title}</strong>
                  <p>{item.message}</p>
                  {item.read ? <span>Read</span> : (
                    <button type="button" disabled={marking} onClick={() => markRead(item.id)}>Mark as read</button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <button type="button" disabled={marking || offset === 0} onClick={() => setOffset(offset - NOTIFICATION_PAGE_SIZE)}>Previous notifications</button>
          <button type="button" disabled={marking || offset + NOTIFICATION_PAGE_SIZE >= page.pagination.total} onClick={() => setOffset(offset + NOTIFICATION_PAGE_SIZE)}>Next notifications</button>
        </>
      )}
    </section>
  )
}
