import { useEffect, useState, useRef } from 'react';
import { joinCatalogue, listProducts, listCategories, listAvailability, listOwnedCatalogue, saveAvailability } from './catalogueService.js';

export function useCatalogue(token, onUnauthorized, includeAvailability = true, { search = '', category_id = '', status = 'ACTIVE', availability_state = '', ownedOnly = false } = {}) {
  const [categories, setCategories] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const active = useRef(null);
  const writing = useRef(false);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; }, [onUnauthorized]);
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError('');
    });
    const options = { token, signal: controller.signal };
    const timer = setTimeout(() => (ownedOnly ? listOwnedCatalogue(options).then(products => [products]) :
      Promise.all([listProducts(options, { search, category_id, status, availability_state }),
      includeAvailability ? listAvailability(options) : Promise.resolve([]), listCategories(options)])
    )
      .then(([products, availability, categoryRows]) => {
        if (controller.signal.aborted) return;
        setRows(ownedOnly ? products : joinCatalogue(products, availability));
        setCategories(ownedOnly ? [...new Map(products.filter(row => row.categoryId != null)
          .map(row => [String(row.categoryId), {id:row.categoryId, category_name:row.category}])).values()] : categoryRows);
      }).catch(err => {
        if (controller.signal.aborted) return;
        setRows([]);
        if (err.status === 401) unauthorized.current(token);
        else setError(err.status === 403 ? 'forbidden' : 'loadError');
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); }), 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [token, includeAvailability, revision, search, category_id, status, availability_state, ownedOnly]);
  async function save(product, changes) {
    if (writing.current || loading || error || !active.current || active.current.signal.aborted) return false;
    const controller = active.current;
    writing.current = true;
    setSaving(true);
    try {
      const data = await saveAvailability(product, changes, { token, signal: controller.signal });
      if (controller.signal.aborted) return false;
      setRows(previous => previous.map(row => row.databaseId === product.databaseId ? {
        ...row, availability: data, price: data.indicative_unit_price, currency: data.currency_code, updatedAt: data.updated_at,
      } : row));
      if (availability_state && availability_state !== 'All') setRevision(value => value + 1);
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;
      if (err.status === 401) unauthorized.current(token);
      else setError(err.status === 409 ? 'conflict' : err.status === 403 ? 'forbidden' : 'saveError');
      return false;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }
  return { rows, categories, loading, saving, error, save, reload: () => { if (!writing.current) { setLoading(true); setRevision(value => value + 1); } } };
}
