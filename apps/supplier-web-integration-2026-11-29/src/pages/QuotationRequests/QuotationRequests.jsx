
import { useCallback, useEffect, useRef, useState } from 'react';
import { saveQuotationRevision } from '../../services/quotationRevision.js';
import { listRfqs, getRfq, listQuotations, listVersions, isQuotationWindowOpen } from '../../services/rfqService.js';
import { createQuotationDraft, quotationLineTotal, roundQuotationLineAmount, sumRoundedQuotationTotals } from '../../services/quotationDraft.js';
import { createQuotationWriter, saveQuotationDraft, restoreQuotationDraft, buildDraftPayload } from '../../services/quotationWrite.js';
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/SearchFilter/SearchFilterControls.jsx';
import { searchFilterCopy } from '../../components/SearchFilter/searchFilterCopy.js';
import './QuotationRequests.css';

const translations = {
  en: {
    breadcrumb: 'Home / Quotation Requests',
    requestList: 'Quotation Request List',
    requestDetails: 'Quotation Request Details',
    createQuotation: 'Create Quotation',
    reviewQuotation: 'Review Quotation',
    confirmation: 'Quotation Submission Confirmation',
    submittedList: 'Submitted Quotation List',
    quotationDetails: 'Quotation Details',
    requests: 'Requests',
    submitted: 'Submitted Quotations',
    search: 'Search...',
    allStatuses: 'All statuses',
    requestId: 'Request ID',
    requestedBy: 'Requested by',
    items: 'Items',
    requiredDate: 'Required date',
    status: 'Status',
    actions: 'Actions',
    view: 'View',
    new: 'New',
    quoted: 'Quoted',
    closed: 'Closed',
    pending: 'Pending',
    accepted: 'Accepted',
    rejected: 'Rejected',
    deliveryLocation: 'Delivery location',
    notes: 'Notes',
    products: 'Requested Products',
    product: 'Product',
    quantity: 'Quantity',
    requestedQuantity: 'Requested quantity',
    offeredQuantity: 'Offered quantity',
    optionalDays: 'Estimated delivery days (optional)',
    itemRemarks: 'Item remarks (optional)',
    unit: 'Unit',
    unitPrice: 'Unit price (Rs.)',
    validUntil: 'Valid Until',
    remarks: 'Remarks',
    create: 'Create Quotation',
    back: 'Back to List',
    review: 'Review Quotation',
    cancel: 'Cancel',
    submit: 'Submit Quotation',
    backToEdit: 'Back to Edit',
    totalItems: 'Total items',
    totalAmount: 'Total amount',
    submittedOn: 'Submitted on',
    quotationId: 'Quotation ID',
    success: 'Quotation submitted successfully',
    reference: 'Reference',
    viewQuotation: 'View Quotation',
    backToRequests: 'Back to Requests',
    noRequests: 'No quotation requests found.',
    noQuotations: 'No submitted quotations found.',
    selectProduct: 'Select product',
    required: 'Required fields',
    invalid: 'Enter valid prices, positive offered quantities within requested limits, and positive whole delivery days or leave days blank. Complete all required fields.',
    alreadySubmitted: 'A quotation has already been submitted for this request.',
    unavailable: 'This request is closed.',
    association: 'Association',
  },
  ta: {
    breadcrumb: 'முகப்பு / விலைப்புள்ளி கோரிக்கைகள்',
    requestList: 'விலைப்புள்ளி கோரிக்கை பட்டியல்',
    requestDetails: 'விலைப்புள்ளி கோரிக்கை விவரங்கள்',
    createQuotation: 'விலைப்புள்ளி உருவாக்கம்',
    reviewQuotation: 'விலைப்புள்ளி சரிபார்ப்பு',
    confirmation: 'விலைப்புள்ளி சமர்ப்பிப்பு உறுதிப்படுத்தல்',
    submittedList: 'சமர்ப்பித்த விலைப்புள்ளிகள்',
    quotationDetails: 'விலைப்புள்ளி விவரங்கள்',
    requests: 'கோரிக்கைகள்',
    submitted: 'சமர்ப்பித்த விலைப்புள்ளிகள்',
    search: 'தேடுங்கள்...',
    allStatuses: 'அனைத்து நிலைகளும்',
    requestId: 'கோரிக்கை எண்',
    requestedBy: 'கோரிக்கை அனுப்பியவர்',
    items: 'பொருட்கள்',
    requiredDate: 'தேவையான தேதி',
    status: 'நிலை',
    actions: 'செயல்கள்',
    view: 'பார்க்க',
    new: 'புதியது',
    quoted: 'விலைப்புள்ளி வழங்கப்பட்டது',
    closed: 'மூடப்பட்டது',
    pending: 'நிலுவையில்',
    accepted: 'ஏற்றுக்கொள்ளப்பட்டது',
    rejected: 'நிராகரிக்கப்பட்டது',
    deliveryLocation: 'விநியோக இடம்',
    notes: 'குறிப்புகள்',
    products: 'கோரப்பட்ட பொருட்கள்',
    product: 'பொருள்',
    quantity: 'அளவு',
    requestedQuantity: 'கோரப்பட்ட அளவு',
    offeredQuantity: 'வழங்கும் அளவு',
    optionalDays: 'மதிப்பிடப்பட்ட விநியோக நாட்கள் (விருப்பம்)',
    itemRemarks: 'பொருள் குறிப்புகள் (விருப்பம்)',
    unit: 'அலகு',
    unitPrice: 'அலகு விலை (ரூ.)',
    validUntil: 'செல்லுபடியாகும் தேதி',
    remarks: 'கருத்துகள்',
    create: 'விலைப்புள்ளி உருவாக்கு',
    back: 'பட்டியலுக்குத் திரும்பு',
    review: 'விலைப்புள்ளியை சரிபார்',
    cancel: 'ரத்துசெய்',
    submit: 'விலைப்புள்ளியை சமர்ப்பி',
    backToEdit: 'திருத்தத்திற்குத் திரும்பு',
    totalItems: 'மொத்த பொருட்கள்',
    totalAmount: 'மொத்த தொகை',
    submittedOn: 'சமர்ப்பித்த தேதி',
    quotationId: 'விலைப்புள்ளி எண்',
    success: 'விலைப்புள்ளி வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது',
    reference: 'குறிப்பு எண்',
    viewQuotation: 'விலைப்புள்ளியைப் பார்க்க',
    backToRequests: 'கோரிக்கைகளுக்குத் திரும்பு',
    noRequests: 'கோரிக்கைகள் எதுவும் இல்லை.',
    noQuotations: 'சமர்ப்பித்த விலைப்புள்ளிகள் இல்லை.',
    selectProduct: 'பொருளைத் தேர்ந்தெடுக்கவும்',
    required: 'கட்டாய புலங்கள்',
    invalid: 'சரியான விலை, கோரப்பட்ட அளவை மீறாத நேர்மறை அளவு, நேர்மறை முழு எண் விநியோக நாட்கள் அல்லது வெற்றிடம் ஆகியவற்றை உள்ளிடவும். கட்டாய புலங்களை நிரப்பவும்.',
    alreadySubmitted: 'இந்த கோரிக்கைக்கு ஏற்கெனவே விலைப்புள்ளி சமர்ப்பிக்கப்பட்டுள்ளது.',
    unavailable: 'இந்த கோரிக்கை மூடப்பட்டுள்ளது.',
    association: 'சங்கம்',
  },
  si: {
    breadcrumb: 'මුල් පිටුව / මිල ගණන් ඉල්ලීම්',
    requestList: 'මිල ගණන් ඉල්ලීම් ලැයිස්තුව',
    requestDetails: 'මිල ගණන් ඉල්ලීමේ විස්තර',
    createQuotation: 'මිල ගණන් පත්‍රය සාදන්න',
    reviewQuotation: 'මිල ගණන් පත්‍රය සමාලෝචනය',
    confirmation: 'ඉදිරිපත් කිරීම තහවුරු කිරීම',
    submittedList: 'ඉදිරිපත් කළ මිල ගණන්',
    quotationDetails: 'මිල ගණන් විස්තර',
    requests: 'ඉල්ලීම්',
    submitted: 'ඉදිරිපත් කළ මිල ගණන්',
    search: 'සොයන්න...',
    allStatuses: 'සියලු තත්ත්ව',
    requestId: 'ඉල්ලීම් අංකය',
    requestedBy: 'ඉල්ලූයේ',
    items: 'අයිතම',
    requiredDate: 'අවශ්‍ය දිනය',
    status: 'තත්ත්වය',
    actions: 'ක්‍රියා',
    view: 'බලන්න',
    new: 'නව',
    quoted: 'මිල ඉදිරිපත් කර ඇත',
    closed: 'වසා ඇත',
    pending: 'පොරොත්තුවෙන්',
    accepted: 'පිළිගෙන ඇත',
    rejected: 'ප්‍රතික්ෂේප කර ඇත',
    deliveryLocation: 'බෙදාහැරීමේ ස්ථානය',
    notes: 'සටහන්',
    products: 'ඉල්ලූ නිෂ්පාදන',
    product: 'නිෂ්පාදනය',
    quantity: 'ප්‍රමාණය',
    requestedQuantity: 'ඉල්ලූ ප්‍රමාණය',
    offeredQuantity: 'පිරිනමන ප්‍රමාණය',
    optionalDays: 'ඇස්තමේන්තුගත බෙදාහැරීමේ දින (විකල්ප)',
    itemRemarks: 'අයිතම සටහන් (විකල්ප)',
    unit: 'ඒකකය',
    unitPrice: 'ඒකක මිල (රු.)',
    validUntil: 'වලංගු දිනය',
    remarks: 'සටහන්',
    create: 'මිල ගණන් පත්‍රය සාදන්න',
    back: 'ලැයිස්තුවට',
    review: 'මිල ගණන් සමාලෝචනය',
    cancel: 'අවලංගු කරන්න',
    submit: 'මිල ගණන් ඉදිරිපත් කරන්න',
    backToEdit: 'සංස්කරණයට',
    totalItems: 'මුළු අයිතම',
    totalAmount: 'මුළු මුදල',
    submittedOn: 'ඉදිරිපත් කළ දිනය',
    quotationId: 'මිල ගණන් අංකය',
    success: 'මිල ගණන් සාර්ථකව ඉදිරිපත් කරන ලදී',
    reference: 'යොමු අංකය',
    viewQuotation: 'මිල ගණන් බලන්න',
    backToRequests: 'ඉල්ලීම් වෙත',
    noRequests: 'ඉල්ලීම් හමු නොවීය.',
    noQuotations: 'ඉදිරිපත් කළ මිල ගණන් හමු නොවීය.',
    selectProduct: 'නිෂ්පාදනය තෝරන්න',
    required: 'අවශ්‍ය ක්ෂේත්‍ර',
    invalid: 'වලංගු මිල, ඉල්ලූ ප්‍රමාණය නොඉක්මවන ධන ප්‍රමාණය සහ ධන පූර්ණ දින ගණනක් හෝ හිස් අගයක් ඇතුළත් කරන්න. අවශ්‍ය ක්ෂේත්‍ර සම්පූර්ණ කරන්න.',
    alreadySubmitted: 'මෙම ඉල්ලීම සඳහා මිල ගණන් දැනටමත් ඉදිරිපත් කර ඇත.',
    unavailable: 'මෙම ඉල්ලීම වසා ඇත.',
    association: 'සංගමය',
  },
};

function QuotationRequests({ language = 'en', token, organizationId, onUnauthorized, initialRfqId }) {
  const t = translations[language] || translations.en;

  const [requests, setRequests] = useState([]);
  const openedInitial = useRef(false);
  const [quotations, setQuotations] = useState([]);
  const [activeTab, setActiveTab] = useState('requests');
  const [screen, setScreen] = useState('list');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedQuotation, setSelectedQuotation] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  const [draft, setDraft] = useState(() => createQuotationDraft());
  const [reviewItems, setReviewItems] = useState([]);
  const [writing, setWriting] = useState(false);
  const [notice, setNotice] = useState('');
  const [revisionOf, setRevisionOf] = useState(null);
  const [revisionReason, setRevisionReason] = useState('');
  const [draftVersion, setDraftVersion] = useState(1);
  const revisionAttempted = useRef(false);
  const revisionLabels = {
    en: ['Revise quotation', 'Revision reason', 'Reload the quotation list before retrying a revision.'],
    ta: ['விலைப்புள்ளியைத் திருத்து', 'திருத்தத்திற்கான காரணம்', 'மீண்டும் முயல முன் விலைப்புள்ளிப் பட்டியலை மீண்டும் ஏற்றவும்.'],
    si: ['මිල ගණන් සංශෝධනය කරන්න', 'සංශෝධන හේතුව', 'නැවත උත්සාහ කිරීමට පෙර මිල ගණන් ලැයිස්තුව පූරණය කරන්න.'],
  }[language];
  const [writer] = useState(createQuotationWriter);
  const [writeState, setWriteState] = useState({ attempted: false, saved: false });
  function resetWriter() {
    writer.reset();
    setWriteState({ attempted: false, saved: false });
  }
  const writeController = useRef(null);
  useEffect(() => () => writeController.current?.abort(), []);

  const [loading, setLoading] = useState(true);
  const [quotationIndexReady, setQuotationIndexReady] = useState(false);
  const [versions, setVersions] = useState([]);
  const [revision, setRevision] = useState(0);
  const active = useRef(null);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; }, [onUnauthorized]);
  const messages = {
    en: { loading:'Loading…', retry:'Reload', forbidden:'Access denied (403).', failed:'Unable to load Supplier API data.', blocked:'Revision remains unavailable.', deadline:'Quotation deadline', invitation:'Invitation status', version:'Version', history:'Quotation versions', allQuotes:'Quotations', days:'Estimated delivery days', responseDeadline:'Response deadline', invited:'Invited on', invitationNotes:'Invitation remarks' },
    ta: { loading:'ஏற்றப்படுகிறது…', retry:'மீண்டும் ஏற்று', forbidden:'அணுகல் மறுக்கப்பட்டது (403).', failed:'API தரவைப் பெற முடியவில்லை.', blocked:'திருத்தம் இன்னும் கிடைக்கவில்லை.', deadline:'விலைப்புள்ளி காலக்கெடு', invitation:'அழைப்பு நிலை', version:'பதிப்பு', history:'விலைப்புள்ளி பதிப்புகள்', allQuotes:'விலைப்புள்ளிகள்', days:'விநியோக நாட்கள்', responseDeadline:'பதில் காலக்கெடு', invited:'அழைத்த தேதி', invitationNotes:'அழைப்பு குறிப்புகள்' },
    si: { loading:'පූරණය වෙමින්…', retry:'නැවත පූරණය', forbidden:'ප්‍රවේශය ප්‍රතික්ෂේප විය (403).', failed:'API දත්ත ලබාගත නොහැක.', blocked:'සංශෝධනය තවමත් ලබා ගත නොහැක.', deadline:'මිල ගණන් අවසන් දිනය', invitation:'ආරාධනා තත්ත්වය', version:'අනුවාදය', history:'මිල ගණන් අනුවාද', allQuotes:'මිල ගණන්', days:'බෙදාහැරීමේ දින', responseDeadline:'පිළිතුරු අවසන් දිනය', invited:'ආරාධනා දිනය', invitationNotes:'ආරාධනා සටහන්' }
  }[language] || {};
  const writeText = ({
    en: {save:'Save Draft', resume:'Resume Draft', saved:'Draft saved', saving:'Saving or submitting…', failed:'Quotation operation failed. The entered values are retained. Retry or reload to check the server status.', submitFailed:'Submission not confirmed. The saved draft ID is retained; retry checks server status before submitting again.', invalidDraft:'The existing draft cannot be safely edited in this form.', retrySubmit:'Check status / retry submission'},
    ta: {save:'வரைவை சேமி', resume:'வரைவை தொடர்க', saved:'வரைவு சேமிக்கப்பட்டது', saving:'சேமிக்கப்படுகிறது அல்லது சமர்ப்பிக்கப்படுகிறது…', failed:'செயல்பாடு தோல்வியடைந்தது. உள்ளிட்ட தகவல்கள் பாதுகாக்கப்பட்டுள்ளன. மீண்டும் முயலவும் அல்லது ஏற்றவும்.', submitFailed:'சமர்ப்பிப்பு உறுதியாகவில்லை. சேமித்த வரைவு எண் உள்ளது; மீண்டும் முயலும்போது நிலை சரிபார்க்கப்படும்.', invalidDraft:'இந்த வரைவை பாதுகாப்பாகத் திருத்த முடியவில்லை.', retrySubmit:'நிலையை சரிபார் / மீண்டும் சமர்ப்பி'},
    si: {save:'කෙටුම්පත සුරකින්න', resume:'කෙටුම්පත දිගටම', saved:'කෙටුම්පත සුරකින ලදී', saving:'සුරකිමින් හෝ ඉදිරිපත් කරමින්…', failed:'ක්‍රියාව අසාර්ථකයි. ඇතුළත් කළ දත්ත රඳවා ඇත. නැවත උත්සාහ කරන්න හෝ පූරණය කරන්න.', submitFailed:'ඉදිරිපත් කිරීම තහවුරු වී නැත. සුරැකි අංකය රඳවා ඇත; නැවත උත්සාහයට පෙර තත්ත්වය පරීක්ෂා කරයි.', invalidDraft:'මෙම කෙටුම්පත ආරක්ෂිතව සංස්කරණය කළ නොහැක.', retrySubmit:'තත්ත්වය පරීක්ෂා කරන්න / නැවත උත්සාහ කරන්න'},
  }[language] || {});
  const report = useCallback(err => {
    if (err.status === 401) unauthorized.current(token);
    else setError(err.status === 403 ? 'forbidden' : 'failed');
  }, [token]);
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    const options = { token, signal:controller.signal };
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true); setError(''); setRequests([]); setQuotations([]); setQuotationIndexReady(false);
      return listRfqs(options, organizationId);
    }).then(async rows => {
      if (controller.signal.aborted) return;
      const quotes = await listQuotations(options, rows, organizationId);
      if (!controller.signal.aborted) { setRequests(rows); setQuotations(quotes); setQuotationIndexReady(true); }
    }).catch(err => { if (!controller.signal.aborted) report(err); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { active.current?.abort(); controller.abort(); };
  }, [token, organizationId, revision, report]);
  const readDetail = useCallback(async (action, success) => {
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setLoading(true); setError('');
    try {
      const result = await action({ token, signal:controller.signal });
      if (!controller.signal.aborted) success(result);
    } catch(err) { if (!controller.signal.aborted) report(err); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [token, report]);
  const amount = (value, currency) => `${currency} ${Number(value).toLocaleString('en-LK', {minimumFractionDigits:2, maximumFractionDigits:2})}`;
  const quoteTotal = quote => Object.entries(quote.totals).map(([currency,value])=>amount(value,currency)).join(' / ') || '—';

  const money = (value) =>
    `Rs. ${Number(value).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('en-GB');
  };

  const statusText = (status) => {
    const key = status.toLowerCase();
    const lifecycle = {
      en: { closed: 'Closed', superseded: 'Superseded' },
      ta: { closed: 'மூடப்பட்டது', superseded: 'மாற்றப்பட்டது' },
      si: { closed: 'වසා ඇත', superseded: 'ප්‍රතිස්ථාපනය කර ඇත' }
    };
    return lifecycle[language]?.[key] || t[key] || status;
  };

  const formatDeadline = value => {
    if (!value || !Number.isFinite(Date.parse(value))) return '—';
    return new Intl.DateTimeFormat({en:'en-LK',ta:'ta-LK',si:'si-LK'}[language], {
      dateStyle:'medium', timeStyle:'long'
    }).format(new Date(value));
  };

  const total = selectedRequest
    ? sumRoundedQuotationTotals(
        selectedRequest.products.map((item) => ({
          offered_quantity: draft.offeredQuantities[item.id],
          unit_price: draft.prices[item.id]
        }))
      )
    : 0;

  const draftQuote = invitationId => quotations.find(q => q.invitationId === invitationId && q.status === 'DRAFT');
  const requestHasQuotation = invitationId => quotations.some(q => q.invitationId === invitationId);
  const canPrepare = invitationId => quotationIndexReady &&
    (!requestHasQuotation(invitationId) || draftQuote(invitationId)?.status === 'DRAFT');

  const openRequest = request => readDetail(options => getRfq(request.databaseId, options, organizationId), row => { setSelectedRequest(row); setScreen('details'); });
  const openQuotation = quote => readDetail(options => listVersions(quote, options, requests), rows => { setVersions(rows); setSelectedQuotation(quote); setScreen('quotationDetails'); });

  const startQuotation = () => {
    if (!selectedRequest) return;

    if (!isQuotationWindowOpen(selectedRequest)) {
      setError(t.unavailable);
      return;
    }

    if (!canPrepare(selectedRequest.invitationId)) {
      setError(t.alreadySubmitted);
      return;
    }

    try {
      const existing = draftQuote(selectedRequest.invitationId);
      setDraft(existing ? restoreQuotationDraft(selectedRequest, existing) : createQuotationDraft(selectedRequest.products));
      resetWriter();
      setRevisionOf(null); setRevisionReason(''); setDraftVersion(Number(existing?.revision ?? 1));
      revisionAttempted.current = false;
    } catch { setError(writeText.invalidDraft); return; }
    setNotice('');
    setReviewItems([]);
    setError('');
    setScreen('create');
  };

  function startRevision() {
    const original = selectedQuotation;
    const request = requests.find(r => r.invitationId === original.invitationId);
    if (!request) return;
    readDetail(options => getRfq(request.databaseId, options, organizationId), row => {
      if (!isQuotationWindowOpen(row)) { setError(t.unavailable); return; }
      try { setDraft(restoreQuotationDraft(row, original, 'SUBMITTED')); }
      catch { setError(writeText.invalidDraft); return; }
      resetWriter(); revisionAttempted.current = false;
      setSelectedRequest(row); setRevisionOf(original); setRevisionReason('');
      setDraftVersion(2); setNotice(''); setReviewItems([]); setScreen('create');
    });
  }

  useEffect(()=>{
    if (!initialRfqId || loading || openedInitial.current) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || openedInitial.current) return;
      openedInitial.current = true;
      readDetail(options=>getRfq(initialRfqId,options,organizationId), result=>{
        setRequests(rows=>rows.some(row=>row.databaseId===result.databaseId)?rows:[...rows,result]);
        setSelectedRequest(result);setScreen('details');
      });
    });
    return () => { cancelled = true; };
  },[initialRfqId,loading,requests,organizationId,readDetail]);

  const reviewQuotation = (event) => {
    event.preventDefault();
    if (!isQuotationWindowOpen(selectedRequest)) { setError(t.unavailable); return; }

    try {
      if (revisionOf && !revisionReason.trim()) throw new Error(revisionLabels[1]);
      const items = buildDraftPayload(selectedRequest, draft).items;
      setReviewItems(items);
    } catch {
      setError(t.invalid);
      return;
    }

    setError('');
    setScreen('review');
  };

  const mergeQuote = quote => setQuotations(previous => [...previous.filter(q => q.databaseId !== quote.databaseId), quote]);
  async function writeQuotation(submit) {
    if (writer.busy || writeController.current || !selectedRequest) return;
    const controller = new AbortController();
    writeController.current = controller;
    setWriting(true); setError(''); setNotice('');
    try {
      const saveDraft = async (request, draftToSave, options) => {
        if (!revisionOf) return saveQuotationDraft(request, draftToSave, options, draftVersion, draftQuote(request.invitationId)?.version);
        if (revisionAttempted.current) throw new Error(revisionLabels[2]);
        revisionAttempted.current = true;
        try { return await saveQuotationRevision(request, draftToSave, revisionOf, revisionReason, options); }
        catch (error) {
          if (error.status === 400) revisionAttempted.current = false;
          throw error;
        }
      };
      const beforeWrite = async () => {
        if (!isQuotationWindowOpen(selectedRequest)) throw new Error(t.unavailable);
        const current = await getRfq(selectedRequest.databaseId,{token,signal:controller.signal},organizationId);
        if (controller.signal.aborted || !isQuotationWindowOpen(current) || current.invitationId !== selectedRequest.invitationId) {
          throw new Error(t.unavailable);
        }
      };
      const quote = await writer.run({request:selectedRequest, draft, options:{token,signal:controller.signal}, organizationId, submit, saveDraft,beforeWrite,
        onSaved: saved => { if (!controller.signal.aborted) { mergeQuote(saved); setRevisionOf(null); setDraft(previous => ({...previous, validUntil: saved.validUntil ? String(saved.validUntil).slice(0,10) : ''})); setNotice(`${writeText.saved}: ${saved.id}`); } }});
      if (controller.signal.aborted) return;
      mergeQuote(quote);
      if (submit) {
        goToList('submitted', true);
        setNotice(`${t.success}: ${quote.id}`);
        setRevision(v => v + 1);
      } else setNotice(`${writeText.saved}: ${quote.id}`);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.status === 401) unauthorized.current(token);
      else {
        const reason = err.status === 403 ? `${messages.forbidden} ` : err.status ? `HTTP ${err.status}. ` : '';
        setError(err.message===t.unavailable ? t.unavailable : reason + (writer.attempted ? writeText.submitFailed : writer.reloadRequired || (revisionOf && revisionAttempted.current) ? revisionLabels[2] : writeText.failed));
      }
    } finally {
      if (writeController.current === controller) writeController.current = null;
      if (!controller.signal.aborted) {
        setWriteState({ attempted: writer.attempted, saved: !!writer.saved, reloadRequired:writer.reloadRequired });
        setWriting(false);
      }
    }
  }

  const goToList = (tab = 'requests', completed = false) => {
    if (writer.busy && !completed) return;
    if (!completed && screen === 'review') setRevision(v => v + 1);
    if (!completed) resetWriter();
    setNotice('');
    active.current?.abort();
    setLoading(false);
    setActiveTab(tab);
    setScreen('list');
    setSelectedRequest(null);
    setSelectedQuotation(null); setVersions([]);
    setError('');
    setSearch('');
    setStatusFilter('All');
    setPage(1);
  };

  const sf = searchFilterCopy[language] || searchFilterCopy.en;
  const normalizedQuery = search.trim().toLowerCase();
  const hasSearch = normalizedQuery.length > 0;
  const hasStatusFilter = statusFilter !== 'All';

  const filteredRequests = requests.filter((request) => {
    const matchesSearch =
      !normalizedQuery ||
      `${request.id} ${request.requestedBy} ${request.items}`
        .toLowerCase()
        .includes(normalizedQuery);

    return (
      matchesSearch &&
      (statusFilter === 'All' || request.status === statusFilter)
    );
  });

  const filteredQuotations = quotations.filter((quote) => {
    const matchesSearch =
      !normalizedQuery ||
      `${quote.id} ${quote.requestId}`
        .toLowerCase()
        .includes(normalizedQuery);

    return (
      matchesSearch &&
      (statusFilter === 'All' || quote.status === statusFilter)
    );
  });

  function clearSearch() {
    setSearch('');
    setPage(1);
  }

  function resetAllFilters() {
    setSearch('');
    setStatusFilter('All');
    setPage(1);
  }

  function handleRefreshList() {
    resetAllFilters();
    setRevision(v => v + 1);
  }

  const pageSize = 10;
  const currentList = activeTab === 'requests' ? filteredRequests : filteredQuotations;
  const totalPages = Math.max(1, Math.ceil(currentList.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedRequests = filteredRequests.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const paginatedQuotations = filteredQuotations.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const activeFilters = [
    ...(hasSearch
      ? [{ key: 'search', label: `${search.trim()}`, onRemove: clearSearch }]
      : []),
    ...(hasStatusFilter
      ? [{ key: 'status', label: `${t.status}: ${statusText(statusFilter)}`, onRemove: () => setStatusFilter('All') }]
      : []),
  ];

  return (
    <main className="quotation-page">
      <div className="quotation-heading">
        <div>
          <p className="quotation-breadcrumb">{t.breadcrumb}</p>
          <h2>
            {screen === 'details'
              ? t.requestDetails
              : screen === 'create'
              ? t.createQuotation
              : screen === 'review'
              ? t.reviewQuotation
              : screen === 'confirmation'
              ? t.confirmation
              : screen === 'quotationDetails'
              ? t.quotationDetails
              : activeTab === 'submitted'
              ? messages.allQuotes
              : t.requestList}
          </h2>
        </div>
      </div>

      <div className="quotation-tabs">
        <button
          type="button"
          className={activeTab === 'requests' ? 'active' : ''}
          disabled={loading || writing} onClick={() => goToList('requests')}
        >
          {t.requests}
        </button>
        <button
          type="button"
          className={activeTab === 'submitted' ? 'active' : ''}
          disabled={loading || writing} onClick={() => goToList('submitted')}
        >
          {messages.allQuotes}
        </button>
      </div>

      {error && (
        <p className="quotation-error" role="alert">
          {messages[error] || error}
        </p>
      )}

      {notice && <p role="status">{notice}</p>}
      {writing && <p role="status">{writeText.saving}</p>}
      {loading && <p role="status">{messages.loading}</p>}
      {!loading && error && error !== 'forbidden' && (
        <div className="quotation-actions">
          <button type="button" className="quotation-outline" onClick={() => setRevision(v => v + 1)}>{messages.retry}</button>
          {screen !== 'list' && (
            <button type="button" className="quotation-outline" onClick={() => goToList(activeTab)}>{t.back}</button>
          )}
        </div>
      )}
      {!loading && error === 'forbidden' && screen !== 'list' && (
        <div className="quotation-actions">
          <button type="button" className="quotation-outline" onClick={() => goToList(activeTab)}>{t.back}</button>
        </div>
      )}
      {screen === 'list' && !loading && !error && (
        <section className="quotation-card">
          <div className="quotation-toolbar">
            <ClearableSearchInput
              placeholder={t.search}
              ariaLabel={t.search}
              value={search}
              language={language}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              onClear={clearSearch}
            />

            <select
              value={statusFilter}
              aria-label={t.status}
              onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}
            >
              <option value="All">{t.allStatuses}</option>
              {(activeTab === 'requests'
                ? [...new Set(requests.map(row => row.status))]
                : [...new Set(quotations.map(row => row.status))]
              ).map((status) => (
                <option key={status} value={status}>
                  {statusText(status)}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="sw-refresh-btn"
              disabled={loading || writing}
              onClick={handleRefreshList}
            >
              {sf.refresh}
            </button>
          </div>

          <ActiveFilterChips filters={activeFilters} onResetAll={resetAllFilters} language={language} />

          <div className="quotation-table-wrapper">
            <table className="quotation-table">
              <thead>
                {activeTab === 'requests' ? (
                  <tr>
                    <th>{t.requestId}</th>
                    <th>{t.requestedBy}</th>
                    <th>{t.items}</th>
                    <th>{messages.deadline}</th>
                    <th>{t.status}</th>
                    <th>{t.actions}</th>
                  </tr>
                ) : (
                  <tr>
                    <th>{t.quotationId}</th>
                    <th>{t.requestId}</th>
                    <th>{t.totalAmount}</th>
                    <th>{t.submittedOn}</th>
                    <th>{t.status}</th>
                    <th>{t.actions}</th>
                  </tr>
                )}
              </thead>

              <tbody>
                {activeTab === 'requests' ? (
                  paginatedRequests.length ? (
                    paginatedRequests.map((request) => (
                      <tr key={request.invitationId}>
                        <td>{request.id}</td>
                        <td>{request.requestedBy}</td>
                        <td>{request.items}</td>
                        <td>{formatDate(request.deadline)}</td>
                        <td>
                          <span className={`quotation-status ${request.status.toLowerCase()}`}>
                            {statusText(request.status)}
                          </span>
                        </td>
                        <td>
                          <button
                            className="quotation-link"
                            type="button"
                            onClick={() => openRequest(request)}
                          >
                            {t.view}
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="quotation-empty">
                        <div>{t.noRequests}</div>
                        {(hasSearch || hasStatusFilter) && (
                          <EmptyFilterActions
                            hasSearch={hasSearch}
                            hasFilters={hasStatusFilter}
                            onClearSearch={clearSearch}
                            onResetFilters={resetAllFilters}
                            language={language}
                          />
                        )}
                      </td>
                    </tr>
                  )
                ) : paginatedQuotations.length ? (
                  paginatedQuotations.map((quote) => (
                    <tr key={quote.databaseId}>
                      <td>{quote.id}</td>
                      <td>{quote.requestId}</td>
                      <td>{quoteTotal(quote)}</td>
                      <td>{formatDate(quote.submittedAt)}</td>
                      <td>
                        <span className={`quotation-status ${quote.status.toLowerCase()}`}>
                          {statusText(quote.status)}
                        </span>
                      </td>
                      <td>
                        <button
                          className="quotation-link"
                          type="button"
                          onClick={() => openQuotation(quote)}
                        >
                          {t.view}
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="quotation-empty">
                      <div>{language === "ta" ? "விலைப்புள்ளிகள் இல்லை." : language === "si" ? "මිල ගණන් නැත." : "No quotations found."}</div>
                      {(hasSearch || hasStatusFilter) && (
                        <EmptyFilterActions
                          hasSearch={hasSearch}
                          hasFilters={hasStatusFilter}
                          onClearSearch={clearSearch}
                          onResetFilters={resetAllFilters}
                          language={language}
                        />
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="quotation-actions" style={{ marginTop: '0.75rem', justifyContent: 'space-between' }}>
              <button
                type="button"
                className="quotation-outline"
                disabled={currentPage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span>Page {currentPage} of {totalPages}</span>
              <button
                type="button"
                className="quotation-outline"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}

      {screen === 'details' && selectedRequest && (
        <section className="quotation-card">
          {!quotationIndexReady&&<p role="alert">{messages.failed}</p>}
          <div className="quotation-actions">
            {isQuotationWindowOpen(selectedRequest) &&
              canPrepare(selectedRequest.invitationId) && (
                <button
                  type="button"
                  className="quotation-primary"
                  onClick={startQuotation}
                >
                  {draftQuote(selectedRequest.invitationId)?.status === 'DRAFT' ? writeText.resume : t.create}
                </button>
              )}
            <button
              type="button"
              className="quotation-outline"
              onClick={() => goToList('requests')}
            >
              {t.back}
            </button>
          </div>

          <div className="quotation-details-grid">
            <p><strong>{t.requestId}</strong><br />{selectedRequest.id}</p>
            <p><strong>{t.requestedBy}</strong><br />{selectedRequest.requestedBy}</p>
            <p>
              <strong>{t.status}</strong><br />
              {statusText(selectedRequest.status)}
            </p>
            <p><strong>{messages.deadline}</strong><br />{formatDate(selectedRequest.deadline)}</p>
            <p><strong>{messages.invitation}</strong><br />{selectedRequest.invitationStatus}</p>
            <p><strong>{messages.responseDeadline}</strong><br />{formatDeadline(selectedRequest.responseDeadline)}</p>
            <p><strong>{messages.invited}</strong><br />{formatDate(selectedRequest.invitedAt)}</p>
            <p><strong>{messages.invitationNotes}</strong><br />{selectedRequest.invitationRemarks || 'None'}</p>
            <p><strong>{t.notes}</strong><br />{selectedRequest.notes || 'None'}</p>
          </div>

          <h3 className="quotation-section-title">{t.products}</h3>
          <div className="quotation-table-wrapper">
            <table className="quotation-table">
              <thead>
                <tr>
                  <th>{t.product}</th>
                  <th>{t.quantity}</th>
                  <th>{t.unit}</th>
                </tr>
              </thead>
              <tbody>
                {selectedRequest.products.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.quantity}</td>
                    <td>{item.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {screen === 'create' && selectedRequest && (
        <section className="quotation-card">
          <form onSubmit={reviewQuotation} className="quotation-form">
            {revisionOf && <label>{revisionLabels[1]}<input value={revisionReason} required
              onChange={event => setRevisionReason(event.target.value)} /></label>}
            <div className="quotation-form-grid">
              <label>
                {t.requestId}
                <input value={selectedRequest.id} readOnly />
              </label>
              <label>
                {messages.deadline}
                <input value={formatDate(selectedRequest.deadline)} readOnly />
              </label>
            </div>

            <h3 className="quotation-section-title">{t.products}</h3>

            <div className="quotation-table-wrapper">
              <table className="quotation-table">
                <thead>
                  <tr>
                    <th>{t.product}</th>
                    <th>{t.requestedQuantity}</th>
                    <th>{t.offeredQuantity}</th>
                    <th>{t.unitPrice}</th>
                    <th>{t.totalAmount}</th>
                    <th>{t.optionalDays}</th>
                    <th>{t.itemRemarks}</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRequest.products.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{item.quantity} {item.unit}</td>
                      <td>
                        <input
                          type="number"
                          aria-label={`${t.offeredQuantity}: ${item.name}`}
                          min="0"
                          max={item.quantity}
                          step="any"
                          required
                          value={draft.offeredQuantities[item.id] ?? ''}
                          onChange={(event) => setDraft(previous => ({
                            ...previous,
                            offeredQuantities: { ...previous.offeredQuantities, [item.id]: event.target.value },
                          }))}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={draft.prices[item.id] ?? ''}
                          onChange={(event) =>
                            setDraft((previous) => ({
                              ...previous,
                              prices: {
                                ...previous.prices,
                                [item.id]: event.target.value,
                              },
                            }))
                          }
                        />
                      </td>
                      <td>
                        {money(quotationLineTotal(draft, item.id))}
                      </td>
                      <td>
                        <input
                          type="number"
                          aria-label={`${t.optionalDays}: ${item.name}`}
                          min="1"
                          step="1"
                          value={draft.deliveryDays[item.id] ?? ''}
                          onChange={(event) => setDraft(previous => ({
                            ...previous,
                            deliveryDays: { ...previous.deliveryDays, [item.id]: event.target.value },
                          }))}
                        />
                      </td>
                      <td>
                        <textarea
                          aria-label={`${t.itemRemarks}: ${item.name}`}
                          rows="2"
                          value={draft.itemRemarks[item.id] ?? ''}
                          onChange={(event) => setDraft(previous => ({
                            ...previous,
                            itemRemarks: { ...previous.itemRemarks, [item.id]: event.target.value },
                          }))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="quotation-total">
              {t.totalAmount}: {money(total)}
            </p>

            <div className="quotation-form-grid">
              <label>
                {t.validUntil}
                <input
                  type="date"
                  value={draft.validUntil}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      validUntil: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <div className="quotation-actions quotation-actions-left">
              <button type="submit" className="quotation-primary">
                {t.review}
              </button>
              <button
                type="button"
                className="quotation-outline"
                onClick={() => setScreen('details')}
              >
                {t.cancel}
              </button>
            </div>
          </form>
        </section>
      )}

      {screen === 'review' && selectedRequest && (
        <section className="quotation-card">
          <div className="quotation-actions">
            <button
              type="button"
              className="quotation-primary"
              disabled={writing || writeState.attempted || writeState.saved || writeState.reloadRequired}
              onClick={() => writeQuotation(false)}
            >
              {writeText.save}
            </button>
            <button type="button" className="quotation-primary" disabled={writing || writeState.reloadRequired}
              onClick={() => writeQuotation(true)}>
              {writeState.attempted ? writeText.retrySubmit : t.submit}
            </button>
            <button
              type="button"
              className="quotation-outline"
              disabled={writing || writeState.attempted || writeState.reloadRequired}
              onClick={() => { resetWriter(); setNotice(''); setError(''); setScreen('create'); }}
            >
              {t.backToEdit}
            </button>
            {writeState.reloadRequired&&<button type="button" onClick={()=>goToList('requests')}>{messages.retry}</button>}
          </div>

          <div className="quotation-details-grid">
            <p><strong>{t.requestId}</strong><br />{selectedRequest.id}</p>
            <p><strong>{t.totalItems}</strong><br />{selectedRequest.products.length}</p>
            <p><strong>{t.totalAmount}</strong><br />{money(total)}</p>
            <p><strong>{t.validUntil}</strong><br />{formatDate(draft.validUntil)}</p>
          </div>

          <h3 className="quotation-section-title">{t.products}</h3>
          <div className="quotation-table-wrapper">
            <table className="quotation-table">
              <thead>
                <tr>
                  <th>{t.product}</th>
                  <th>{t.requestedQuantity}</th>
                  <th>{t.offeredQuantity}</th>
                  <th>{t.unitPrice}</th>
                  <th>{t.totalAmount}</th>
                  <th>{messages.days}</th>
                  <th>{t.remarks}</th>
                </tr>
              </thead>
              <tbody>
                {reviewItems.map(line => {
                  const item = selectedRequest.products.find(product => product.id === line.rfq_item_id);
                  return (
                    <tr key={line.rfq_item_id}>
                      <td>{item.name}</td>
                      <td>{item.quantity} {item.unit}</td>
                      <td>{line.offered_quantity} {item.unit}</td>
                      <td>{money(line.unit_price)}</td>
                      <td>{money(roundQuotationLineAmount(line.offered_quantity, line.unit_price))}</td>
                      <td>{line.estimated_delivery_days ?? '—'}</td>
                      <td>{line.remarks || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {screen === 'quotationDetails' && selectedQuotation && (
        <section className="quotation-card">
          <div className="quotation-actions">
            <button
              type="button"
              className="quotation-outline"
              onClick={() => goToList('submitted')}
            >
              {t.back}
            </button>
            {selectedQuotation.current && selectedQuotation.status === 'SUBMITTED' && Number(selectedQuotation.revision) === 1 && !draftQuote(selectedQuotation.invitationId) &&
              versions.length === 1 && requests.some(r => r.invitationId === selectedQuotation.invitationId && isQuotationWindowOpen(r)) &&
              <button type="button" className="quotation-primary" disabled={loading} onClick={startRevision}>{revisionLabels[0]}</button>}
          </div>

          <div className="quotation-details-grid">
            <p><strong>{t.quotationId}</strong><br />{selectedQuotation.id}</p>
            <p><strong>{t.requestId}</strong><br />{selectedQuotation.requestId}</p>
            <p><strong>{t.status}</strong><br />{statusText(selectedQuotation.status)}</p>
            <p><strong>{t.totalAmount}</strong><br />{quoteTotal(selectedQuotation)}</p>
            <p><strong>{t.submittedOn}</strong><br />{formatDate(selectedQuotation.submittedAt)}</p>
            <p><strong>{t.validUntil}</strong><br />{formatDate(selectedQuotation.validUntil)}</p>
            <p><strong>{messages.version}</strong><br />{selectedQuotation.revision ?? "—"}</p>
            {selectedQuotation.revisionReason && (
              <p><strong>{revisionLabels[1]}</strong><br />{selectedQuotation.revisionReason}</p>
            )}
            <p>
              <strong>Selection Outcome</strong><br />
              {selectedQuotation.status === 'ACCEPTED'
                ? 'Selected by Association'
                : selectedQuotation.status === 'REJECTED'
                ? 'Not Selected'
                : selectedQuotation.status === 'SUPERSEDED'
                ? 'Superseded by Revision'
                : selectedQuotation.status === 'SUBMITTED'
                ? 'Under Association Evaluation'
                : statusText(selectedQuotation.status)}
            </p>
          </div>

          <h3 className="quotation-section-title">{messages.history}</h3>
          <div className="quotation-actions">
            {versions.map(version => <button className="quotation-outline" type="button" key={version.databaseId} onClick={() => setSelectedQuotation(version)}>{messages.version} {version.revision ?? '—'} · {statusText(version.status)}</button>)}
          </div>
          <h3 className="quotation-section-title">{t.products}</h3>
          <div className="quotation-table-wrapper">
            <table className="quotation-table">
              <thead>
                <tr>
                  <th>{t.product}</th>
                  <th>{t.quantity}</th>
                  <th>{t.unitPrice}</th>
                  <th>{t.totalAmount}</th><th>{messages.days}</th><th>{t.remarks}</th>
                </tr>
              </thead>
              <tbody>
                {selectedQuotation.products.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.quantity} {item.unit}</td>
                    <td>{amount(item.unitPrice,item.currency)}</td>
                    <td>{amount(item.quantity * item.unitPrice,item.currency)}</td><td>{item.deliveryDays ?? "—"}</td><td>{item.remarks ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

    </main>
  );
}

export default QuotationRequests;
