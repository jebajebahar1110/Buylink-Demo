import { useEffect, useMemo, useRef, useState } from 'react';
import { productProposalApi } from '../../services/productProposalService.js';
import { searchFilterCopy } from '../../components/SearchFilter/searchFilterCopy.js';

const initial = {
  product_name: '', category_id: '', brand_id: '', unit_id: '',
  size_or_variant: '', packaging_description: '', description: ''
};
const copy = {
  en: {
    title: 'My Product Proposals', create: 'Submit New Product', save: 'Save draft', edit: 'Save changes', submit: 'Submit for review',
    resubmit: 'Resubmit', empty: 'No product proposals yet.', loading: 'Loading proposals…', retry: 'Retry', back: 'Back to proposals',
    saved: 'Proposal saved.', submitted: 'Proposal submitted for review.', error: 'Could not complete the proposal request.',
    conflict: 'The proposal has changed or needs a correction before resubmission.', invalid: 'Check the product details and select active catalogue options.',
    product_name: 'Product name', category_id: 'Category', brand_id: 'Brand (optional)', unit_id: 'Unit',
    size_or_variant: 'Size or variant', packaging_description: 'Packaging', description: 'Description', select: 'Select',
    DRAFT: 'Draft', PENDING_REVIEW: 'Pending review', REJECTED: 'Rejected', APPROVED: 'Approved',
    history: 'Review history', master: 'Master product', revision: 'Revision', previous: 'Previous', next: 'Next'
  },
  ta: {
    title: 'எனது தயாரிப்பு முன்மொழிவுகள்', create: 'புதிய தயாரிப்பைச் சமர்ப்பிக்கவும்', save: 'வரைவைச் சேமி', edit: 'மாற்றங்களைச் சேமி',
    submit: 'மதிப்பாய்வுக்குச் சமர்ப்பி', resubmit: 'மீண்டும் சமர்ப்பி', empty: 'தயாரிப்பு முன்மொழிவுகள் இல்லை.',
    loading: 'முன்மொழிவுகள் ஏற்றப்படுகின்றன…', retry: 'மீண்டும் முயலவும்', back: 'முன்மொழிவுகளுக்குத் திரும்பு', saved: 'முன்மொழிவு சேமிக்கப்பட்டது.',
    submitted: 'மதிப்பாய்வுக்குச் சமர்ப்பிக்கப்பட்டது.', error: 'முன்மொழிவு கோரிக்கையை நிறைவேற்ற முடியவில்லை.',
    conflict: 'முன்மொழிவு மாறியுள்ளது அல்லது மீண்டும் சமர்ப்பிப்பதற்கு முன் திருத்தம் தேவை.', invalid: 'தயாரிப்பு விவரங்களையும் செயலில் உள்ள தேர்வுகளையும் சரிபார்க்கவும்.',
    product_name: 'தயாரிப்பின் பெயர்', category_id: 'வகை', brand_id: 'வணிகச்சின்னம் (விருப்பம்)', unit_id: 'அலகு',
    size_or_variant: 'அளவு அல்லது வகை', packaging_description: 'பொதியிடல்', description: 'விளக்கம்', select: 'தேர்ந்தெடுக்கவும்',
    DRAFT: 'வரைவு', PENDING_REVIEW: 'மதிப்பாய்வு நிலுவையில்', REJECTED: 'நிராகரிக்கப்பட்டது', APPROVED: 'அங்கீகரிக்கப்பட்டது',
    history: 'மதிப்பாய்வு வரலாறு', master: 'முதன்மை தயாரிப்பு', revision: 'பதிப்பு', previous: 'முந்தையது', next: 'அடுத்தது'
  },
  si: {
    title: 'මගේ නිෂ්පාදන යෝජනා', create: 'නව නිෂ්පාදනයක් ඉදිරිපත් කරන්න', save: 'කෙටුම්පත සුරකින්න', edit: 'වෙනස්කම් සුරකින්න',
    submit: 'සමාලෝචනයට ඉදිරිපත් කරන්න', resubmit: 'නැවත ඉදිරිපත් කරන්න', empty: 'නිෂ්පාදන යෝජනා තවම නැත.',
    loading: 'යෝජනා පූරණය වෙමින්…', retry: 'නැවත උත්සාහ කරන්න', back: 'යෝජනා වෙත ආපසු', saved: 'යෝජනාව සුරකින ලදී.',
    submitted: 'සමාලෝචනයට ඉදිරිපත් කරන ලදී.', error: 'යෝජනා ඉල්ලීම සම්පූර්ණ කළ නොහැකි විය.',
    conflict: 'යෝජනාව වෙනස් වී ඇත හෝ නැවත ඉදිරිපත් කිරීමට පෙර නිවැරදි කළ යුතුය.', invalid: 'නිෂ්පාදන විස්තර සහ සක්‍රිය තේරීම් පරීක්ෂා කරන්න.',
    product_name: 'නිෂ්පාදන නම', category_id: 'කාණ්ඩය', brand_id: 'වෙළඳ නාමය (විකල්ප)', unit_id: 'ඒකකය',
    size_or_variant: 'ප්‍රමාණය හෝ ප්‍රභේදය', packaging_description: 'ඇසුරුම', description: 'විස්තරය', select: 'තෝරන්න',
    DRAFT: 'කෙටුම්පත', PENDING_REVIEW: 'සමාලෝචනයට නියමිතයි', REJECTED: 'ප්‍රතික්ෂේපිතයි', APPROVED: 'අනුමතයි',
    history: 'සමාලෝචන ඉතිහාසය', master: 'ප්‍රධාන නිෂ්පාදනය', revision: 'සංස්කරණය', previous: 'පෙර', next: 'ඊළඟ'
  }
};

export default function ProductProposals({ token, language, onUnauthorized }) {
  const t = copy[language] || copy.en;
  const api = useMemo(() => productProposalApi(token), [token]);
  const [data, setData] = useState(null);
  const [lookups, setLookups] = useState(null);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [selection, setSelection] = useState(null);
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewRequired, setReviewRequired] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.list(page), api.lookups()]).then(([list, options]) => {
      if (!active) return;
      setData(list);
      setLookups(options);
      setLoadError(false);
    }).catch(error => {
      if (!active) return;
      if (error.status === 401) onUnauthorized(token);
      setLoadError(true);
    });
    return () => { active = false; };
  }, [api, page, refresh, onUnauthorized, token]);

  function report(error) {
    if (error.status === 401) onUnauthorized(token);
    const useBackendMessage = [400, 409, 422].includes(error.status);
    setError({
      message: useBackendMessage ? error.backendMessage : '',
      fallback: error.status === 404 ? 'invalid' : 'error'
    });
  }

  function loadRecord(row) {
    setRecord(row);
    setForm(Object.fromEntries(Object.keys(initial).map(key => [key, row[key] ?? ''])));
  }

  async function open(id) {
    setReviewRequired(false);
    setError('');
    setNotice('');
    setSelection(id);
    setRecord(null);
    if (id === 'new') {
      setForm(initial);
      return;
    }
    setBusy(true);
    try {
      loadRecord(await api.detail(id));
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (saving.current || reviewRequired) return;
    saving.current = true;
    const submit = event.nativeEvent.submitter?.value === 'submit';
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const draft = await api.save(selection === 'new' ? null : selection, { ...form, brand_id: form.brand_id || null });
      setSelection(draft.id);
      loadRecord({ ...record, ...draft });
      setRefresh(value => value + 1);
      if (submit) await api.submit(draft.id);
      loadRecord(await api.detail(draft.id));
      setNotice(submit ? 'submitted' : 'saved');
    } catch (error) {
      if ((!error.status || error.status < 300 || error.status === 408 || error.status === 409 || error.status >= 500)) {
        setReviewRequired(true);
      }
      report(error);
    } finally {
      saving.current = false;
      setRefresh(value => value + 1);
      setBusy(false);
    }
  }

  const editable = selection === 'new' || ['DRAFT', 'REJECTED'].includes(record?.status);
  const lookupFields = {
    category_id: ['categories', 'category_name'],
    brand_id: ['brands', 'brand_name'],
    unit_id: ['units', 'unit_name']
  };
  const sf = searchFilterCopy[language] || searchFilterCopy.en;
  return (
    <section className="product-list-section">
      <h2>{t.title}</h2>
      <div className="product-toolbar">
        <button type="button" disabled={busy || reviewRequired || !lookups || !data || loadError} onClick={() => open('new')}>{t.create}</button>
        {selection === null && (
          <button
            type="button"
            className="sw-refresh-btn"
            disabled={busy || reviewRequired}
            onClick={() => {
              setPage(1);
              setRefresh(value => value + 1);
            }}
          >
            {sf.refresh}
          </button>
        )}
      </div>
      {loadError && <p role="alert">{t.error} <button type="button" onClick={() => setRefresh(value => value + 1)}>{t.retry}</button></p>}
      {!data && !loadError && <p role="status">{t.loading}</p>}
      {notice && <p role="status">{t[notice]}</p>}
      {error && <p role="alert">{error.message || t[error.fallback]}</p>}
      {selection === null && data && (
        <>
          {!data.items.length && <p>{t.empty}</p>}
          <ul>{data.items.map(row => <li key={row.id}><button type="button" disabled={busy}
            onClick={() => open(row.id)}>{row.product_name} · {t[row.status]}</button></li>)}</ul>
          <button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>{t.previous}</button>
          <button type="button" disabled={page >= data.totalPages} onClick={() => setPage(value => value + 1)}>{t.next}</button>
        </>
      )}
      {selection !== null && (
        <>
          <p><button type="button" disabled={busy} onClick={() => {
            if(reviewRequired){setData(null);setPage(1);setRefresh(value=>value+1);setReviewRequired(false);}
            setSelection(null);setError('');
          }}>{t.back}</button></p>
          {busy && <p role="status">{t.loading}</p>}
          {record && <h3>{record.product_name} · {t[record.status]}</h3>}
          {record?.masterProduct && <p>{t.master}: {record.masterProduct.product_code} · {record.masterProduct.product_name}</p>}
          {editable && lookups && (
            <form onSubmit={save}>
              <fieldset disabled={busy || reviewRequired}>
                {Object.entries(form).map(([key, value]) => {
                  const lookup = lookupFields[key];
                  const change = event => setForm({ ...form, [key]: event.target.value });
                  return <p key={key}><label>{t[key]}{' '}{lookup ? (
                    <select value={value} onChange={change} required={key !== 'brand_id'}>
                      <option value="">{t.select}</option>
                      {value !== '' && !lookups[lookup[0]].some(item => String(item.id) === String(value)) &&
                        <option value={value} disabled>{value}</option>}
                      {lookups[lookup[0]].map(item => <option key={item.id} value={item.id}>{item[lookup[1]]}</option>)}
                    </select>
                  ) : key === 'description' ? <textarea value={value} onChange={change} maxLength={65535} /> :
                    <input value={value} onChange={change} required={key === 'product_name'}
                      maxLength={{ product_name: 180, size_or_variant: 100, packaging_description: 150 }[key]} />}</label></p>;
                })}
                <button type="submit" value="save">{record?.status === 'REJECTED' ? t.edit : t.save}</button>{' '}
                <button type="submit" value="submit">{record?.status === 'REJECTED' ? t.resubmit : t.submit}</button>
              </fieldset>
            </form>
          )}
          {record && !editable && <dl>
            {Object.keys(initial).map(key => <div key={key}><dt>{t[key]}</dt><dd>{
              ({ category_id: record.category?.category_name, brand_id: record.brand?.brand_name, unit_id: record.unit?.unit_name })[key] ?? record[key] ?? '—'
            }</dd></div>)}
          </dl>}
          {!!record?.history?.length && <><h4>{t.history}</h4><ul>{record.history.map(review =>
            <li key={review.revision}>{t.revision} {review.revision} · {t[review.decision || 'PENDING_REVIEW']} ·{' '}
              {new Date(review.reviewed_at || review.submitted_at).toLocaleString(language)}
              {review.rejection_reason && <p>{review.rejection_reason}</p>}</li>)}</ul></>}
        </>
      )}
    </section>
  );
}
