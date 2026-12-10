import { useEffect, useRef, useState } from 'react';
import { listAvailabilityHistory } from '../../services/catalogueService.js';

export default function AvailabilityHistory({ productId, token, onUnauthorized, labels, formatDate }) {
  const [before, setBefore] = useState(null);
  const [trail, setTrail] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; }, [onUnauthorized]);

  useEffect(() => {
    const controller = new AbortController();
    listAvailabilityHistory(productId, { token, signal: controller.signal }, before).then(data => {
      if (!controller.signal.aborted) setResult(data);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure.status === 401) unauthorized.current(token);
      else setError(failure.status === 403 ? 'forbidden' : 'historyError');
    });
    return () => controller.abort();
  }, [productId, token, before, retry]);

  const changePage = cursor => {
    setResult(null);
    setError('');
    setBefore(cursor);
  };
  const display = value => value == null ? '—' : value;
  const availability = value => value == null ? '—' : value ? labels.available : labels.unavailable;
  const previous = trail.length > 0 && <button type="button" onClick={() => {
    changePage(trail.at(-1)); setTrail(value => value.slice(0, -1));
  }}>{labels.previous}</button>;
  if (error) return <><p role="alert">{labels[error]} <button type="button" onClick={() => {
    setError(''); setRetry(value => value + 1);
  }}>{labels.reload}</button></p>{previous}</>;
  if (!result) return <p role="status">{labels.historyLoading}</p>;
  return <>
    {result.items.length === 0 && <p>{labels.noHistory}</p>}
    <ul>
      {result.items.map(entry => <li key={entry.id}>
        <strong>{formatDate(entry.changed_at)}</strong>
        <div>{labels.availability}: {availability(entry.previous_available)} → {availability(entry.new_available)}</div>
        <div>{labels.moq}: {display(entry.previous_moq)} → {display(entry.new_moq)}</div>
        <div>{labels.priceLabel}: {display(entry.previous_unit_price)} → {display(entry.new_unit_price)}</div>
        {entry.changed_by_supplier_user_id != null && <div>{labels.actor}: {entry.changed_by_supplier_user_id}</div>}
        {entry.change_reason && <div>{entry.change_reason}</div>}
      </li>)}
    </ul>
    {previous}
    {result.next_cursor && <button type="button" onClick={() => {
      setTrail(value => [...value, before]); changePage(result.next_cursor);
    }}>{labels.next}</button>}
  </>;
}
