
import { useCallback, useEffect, useRef, useState } from 'react';
import { listPurchaseOrders, getPurchaseOrder, acknowledgeAndRefreshPurchaseOrder, recordDispatch, getDispatchHistory, dispatchLimit } from '../../services/purchaseOrderService.js';
import { portalStatus } from '../Operations/portalLabels.js';
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/SearchFilter/SearchFilterControls.jsx';
import { searchFilterCopy } from '../../components/SearchFilter/searchFilterCopy.js';
import './PurchaseOrders.css';

// Actual Purchase Orders will come from the backend API.

const translations = {
  en: {
    breadcrumb: 'Supplier Portal / Purchase Orders',
    title: 'Purchase Orders',
    description: 'View and respond to purchase orders issued by the Association.',
    orders: 'Purchase Order List',
    history: 'Purchase Order History',
    details: 'Purchase Order Details',
    response: 'Purchase Order Response',
    search: 'Search purchase orders...',
    allStatuses: 'All Statuses',
    poId: 'PO ID',
    quotationId: 'Quotation ID',
    issuedDate: 'Issued Date',
    deliveryDate: 'Delivery Date',
    status: 'Status',
    totalAmount: 'Total Amount',
    actions: 'Actions',
    view: 'View Details',
    back: 'Back to List',
    products: 'Ordered Products',
    product: 'Product',
    quantity: 'Quantity',
    unit: 'Unit',
    unitPrice: 'Unit Price',
    amount: 'Amount',
    location: 'Delivery Location',
    notes: 'Notes',
    accept: 'Accept PO',
    reject: 'Reject PO',
    confirmAccept: 'Confirm Acceptance',
    confirmReject: 'Confirm Rejection',
    rejectReason: 'Reason for Rejection',
    rejectPlaceholder: 'Enter your reason...',
    cancel: 'Cancel',
    pending: 'Pending',
    accepted: 'Accepted',
    rejected: 'Rejected',
    noOrders: 'No purchase orders found.',
    reasonRequired: 'Please enter a reason for rejection.',
    acceptedMessage: 'Purchase Order accepted successfully.',
    rejectedMessage: 'Purchase Order rejected successfully.',
    responseDate: 'Response Date',
    reason: 'Rejection Reason',
    responseNotice: 'Only pending purchase orders can be accepted or rejected.',
  },
  ta: {
    breadcrumb: 'வழங்குநர் தளம் / கொள்முதல் ஆணைகள்',
    title: 'கொள்முதல் ஆணைகள்',
    description: 'சங்கம் அனுப்பிய கொள்முதல் ஆணைகளைப் பார்த்துப் பதிலளிக்கவும்.',
    orders: 'கொள்முதல் ஆணை பட்டியல்',
    history: 'கொள்முதல் ஆணை வரலாறு',
    details: 'கொள்முதல் ஆணை விவரங்கள்',
    response: 'கொள்முதல் ஆணைக்கான பதில்',
    search: 'கொள்முதல் ஆணைகளைத் தேடுங்கள்...',
    allStatuses: 'அனைத்து நிலைகளும்',
    poId: 'PO எண்',
    quotationId: 'விலைப்புள்ளி எண்',
    issuedDate: 'வழங்கிய தேதி',
    deliveryDate: 'விநியோக தேதி',
    status: 'நிலை',
    totalAmount: 'மொத்த தொகை',
    actions: 'செயல்கள்',
    view: 'விவரங்களைப் பார்க்க',
    back: 'பட்டியலுக்குத் திரும்பு',
    products: 'ஆர்டர் செய்யப்பட்ட பொருட்கள்',
    product: 'பொருள்',
    quantity: 'அளவு',
    unit: 'அலகு',
    unitPrice: 'அலகு விலை',
    amount: 'தொகை',
    location: 'விநியோக இடம்',
    notes: 'குறிப்புகள்',
    accept: 'PO-ஐ ஏற்க',
    reject: 'PO-ஐ நிராகரிக்க',
    confirmAccept: 'ஏற்பதை உறுதிசெய்',
    confirmReject: 'நிராகரிப்பதை உறுதிசெய்',
    rejectReason: 'நிராகரிப்பதற்கான காரணம்',
    rejectPlaceholder: 'காரணத்தை உள்ளிடுங்கள்...',
    cancel: 'ரத்துசெய்',
    pending: 'நிலுவையில்',
    accepted: 'ஏற்கப்பட்டது',
    rejected: 'நிராகரிக்கப்பட்டது',
    noOrders: 'கொள்முதல் ஆணைகள் எதுவும் இல்லை.',
    reasonRequired: 'நிராகரிப்பதற்கான காரணத்தை உள்ளிடவும்.',
    acceptedMessage: 'கொள்முதல் ஆணை வெற்றிகரமாக ஏற்கப்பட்டது.',
    rejectedMessage: 'கொள்முதல் ஆணை நிராகரிக்கப்பட்டது.',
    responseDate: 'பதிலளித்த தேதி',
    reason: 'நிராகரிப்பு காரணம்',
    responseNotice: 'நிலுவையில் உள்ள PO-களை மட்டுமே ஏற்க அல்லது நிராகரிக்க முடியும்.',
  },
  si: {
    breadcrumb: 'සැපයුම්කරු ද්වාරය / මිලදී ගැනීමේ ඇණවුම්',
    title: 'මිලදී ගැනීමේ ඇණවුම්',
    description: 'සංගමයෙන් ලැබුණු ඇණවුම් බලන්න සහ ප්‍රතිචාර දක්වන්න.',
    orders: 'මිලදී ගැනීමේ ඇණවුම් ලැයිස්තුව',
    history: 'මිලදී ගැනීමේ ඇණවුම් ඉතිහාසය',
    details: 'මිලදී ගැනීමේ ඇණවුම් විස්තර',
    response: 'ඇණවුම් ප්‍රතිචාරය',
    search: 'ඇණවුම් සොයන්න...',
    allStatuses: 'සියලු තත්ත්ව',
    poId: 'PO අංකය',
    quotationId: 'මිල ගණන් අංකය',
    issuedDate: 'නිකුත් කළ දිනය',
    deliveryDate: 'බෙදාහැරීමේ දිනය',
    status: 'තත්ත්වය',
    totalAmount: 'මුළු මුදල',
    actions: 'ක්‍රියා',
    view: 'විස්තර බලන්න',
    back: 'ලැයිස්තුවට',
    products: 'ඇණවුම් කළ නිෂ්පාදන',
    product: 'නිෂ්පාදනය',
    quantity: 'ප්‍රමාණය',
    unit: 'ඒකකය',
    unitPrice: 'ඒකක මිල',
    amount: 'මුදල',
    location: 'බෙදාහැරීමේ ස්ථානය',
    notes: 'සටහන්',
    accept: 'PO පිළිගන්න',
    reject: 'PO ප්‍රතික්ෂේප කරන්න',
    confirmAccept: 'පිළිගැනීම තහවුරු කරන්න',
    confirmReject: 'ප්‍රතික්ෂේප කිරීම තහවුරු කරන්න',
    rejectReason: 'ප්‍රතික්ෂේප කිරීමට හේතුව',
    rejectPlaceholder: 'හේතුව ඇතුළත් කරන්න...',
    cancel: 'අවලංගු කරන්න',
    pending: 'පොරොත්තුවෙන්',
    accepted: 'පිළිගෙන ඇත',
    rejected: 'ප්‍රතික්ෂේප කර ඇත',
    noOrders: 'ඇණවුම් හමු නොවීය.',
    reasonRequired: 'ප්‍රතික්ෂේප කිරීමට හේතුව ඇතුළත් කරන්න.',
    acceptedMessage: 'ඇණවුම සාර්ථකව පිළිගන්නා ලදී.',
    rejectedMessage: 'ඇණවුම ප්‍රතික්ෂේප කරන ලදී.',
    responseDate: 'ප්‍රතිචාර දිනය',
    reason: 'ප්‍රතික්ෂේප කිරීමේ හේතුව',
    responseNotice: 'පොරොත්තු ඇණවුම් පමණක් පිළිගැනීමට හෝ ප්‍රතික්ෂේප කිරීමට හැකිය.',
  },
};

function PurchaseOrders({ language = 'en', token, organizationId, onUnauthorized, dispatchMode = false, initialOrderId, onInvoice, onRfq, onHistory }) {
  const t = translations[language] || translations.en;
  const labels = {
    en: ['Loading issued orders…', 'Unable to load purchase orders.', 'RFQ', 'Record dispatch', 'Batch', 'Allocation', 'Shop', 'Dispatched quantity', 'Dispatch recorded.', 'Dispatch was not confirmed. Check its status before retrying.', 'Access denied (403).', 'Delivery history, schedules and proof uploads are unavailable.', 'PO acceptance and rejection are unavailable.'],
    ta: ['வழங்கப்பட்ட கொள்முதல் ஆணைகள் ஏற்றப்படுகின்றன…', 'கொள்முதல் ஆணைகளை ஏற்ற முடியவில்லை.', 'RFQ', 'அனுப்புதலை பதிவு செய்', 'தொகுதி', 'ஒதுக்கீடு', 'கடை', 'அனுப்பிய அளவு', 'அனுப்புதல் பதிவு செய்யப்பட்டது.', 'அனுப்புதல் உறுதி செய்யப்படவில்லை. மீண்டும் முயல முன் நிலையைச் சரிபார்க்கவும்.', 'அணுகல் மறுக்கப்பட்டது (403).', 'விநியோக வரலாறு, அட்டவணை மற்றும் சான்று பதிவேற்றம் கிடைக்கவில்லை.', 'ஆணையை ஏற்கவோ நிராகரிக்கவோ முடியாது.'],
    si: ['නිකුත් කළ ඇණවුම් පූරණය වෙමින්…', 'ඇණවුම් පූරණය කළ නොහැක.', 'RFQ', 'යැවීම සටහන් කරන්න', 'කාණ්ඩය', 'වෙන් කිරීම', 'වෙළඳසැල', 'යැවූ ප්‍රමාණය', 'යැවීම සටහන් විය.', 'යැවීම තහවුරු නොවීය. නැවත උත්සාහ කිරීමට පෙර තත්ත්වය පරීක්ෂා කරන්න.', 'ප්‍රවේශය ප්‍රතික්ෂේප විය (403).', 'බෙදාහැරීම් ඉතිහාසය, කාලසටහන් සහ සාක්ෂි උඩුගත කිරීම ලබා ගත නොහැක.', 'ඇණවුම පිළිගැනීම හෝ ප්‍රතික්ෂේප කිරීම ලබා ගත නොහැක.'],
  }[language] || [];
  const [loading, loadError, rfq, dispatch, batch, allocation, shop, quantity, confirmed, uncertain, forbidden, , responseBlocked] = labels;
  const [orders, setOrders] = useState([]);
  const [screen, setScreen] = useState('list');
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [search, setSearch] = useState('');
  const [ackFilter, setAckFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setLoading] = useState(true);
  const [listAttempt, setListAttempt] = useState(0);
  const [receiptNeedsRefresh, setReceiptNeedsRefresh] = useState(false);
  const [batchNumber, setBatch] = useState(1);
  const [quantities, setQuantities] = useState({});
  const [writing, setWriting] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const pending = useRef(null);
  const openedInitial = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    listPurchaseOrders({ token, signal: controller.signal }, organizationId)
      .then(rows => { if (!controller.signal.aborted) setOrders(rows); })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error.status === 401) onUnauthorized(token);
        else setError(error.status === 403 ? 'forbidden' : 'load');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); pending.current?.abort(); };
  }, [token, organizationId, onUnauthorized, listAttempt]);

  const selectedOrder = orders.find(order => order.id === selectedOrderId);
  const orderNumber = selectedOrder?.number;
  useEffect(() => {
    if (!dispatchMode || screen !== 'details' || !selectedOrderId) return;
    const controller = new AbortController();
    getDispatchHistory({ id:selectedOrderId, number:orderNumber }, { token, signal:controller.signal })
      .then(details => {
        if (controller.signal.aborted) return;
        setHistory(details);
        setUnconfirmed(false);
      })
      .catch(failure => {
        if (controller.signal.aborted) return;
        if (failure.status === 401) onUnauthorized(token);
        else setHistoryError(failure.status === 403 ? 'forbidden' : true);
      });
    return () => controller.abort();
  }, [dispatchMode, screen, selectedOrderId, orderNumber, token, onUnauthorized, historyAttempt]);

  function refreshDispatch() {
    setHistory(null);
    setHistoryError(false);
    setQuantities({});
    setHistoryAttempt(attempt => attempt + 1);
  }

  const available = dispatchMode && history && selectedOrder ? selectedOrder.allocations.flatMap(row => {
    const limit = dispatchLimit(row, batchNumber, history);
    return Number(limit) > 0 ? [{ ...row, limit }] : [];
  }) : [];
  const deliveryLabels = {
    en:['Delivery progress','Refresh delivery status','Delivery status could not be loaded.','No dispatchable quantities for this batch.','Remaining for this batch'],
    ta:['விநியோக முன்னேற்றம்','விநியோக நிலையைப் புதுப்பிக்கவும்','விநியோக நிலையை ஏற்ற முடியவில்லை.','இந்தத் தொகுதியில் அனுப்பக்கூடிய அளவு இல்லை.','இந்தத் தொகுதிக்கு எஞ்சிய அளவு'],
    si:['බෙදාහැරීමේ ප්‍රගතිය','බෙදාහැරීමේ තත්ත්වය යාවත්කාලීන කරන්න','බෙදාහැරීමේ තත්ත්වය පූරණය කළ නොහැක.','මෙම කාණ්ඩයට යැවිය හැකි ප්‍රමාණයක් නැත.','මෙම කාණ්ඩයට ඉතිරි ප්‍රමාණය']
  }[language];
  const formatMoney = value => value == null ? '—' : Number(value).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatDate = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('en-GB') : '—';
  const filteredOrders = orders.filter(order => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [order.number, order.id, order.rfqNumber, order.notes]
      .some(value => String(value ?? '').toLowerCase().includes(query));
    const ackState = order.acknowledgement ? 'ACKNOWLEDGED' : 'PENDING';
    const matchesAck = ackFilter === 'All' || ackState === ackFilter;
    return matchesSearch && matchesAck;
  });
  const poPageSize = 10;
  const poTotalPages = Math.max(1, Math.ceil(filteredOrders.length / poPageSize));
  const poCurrentPage = Math.min(page, poTotalPages);
  const paginatedOrders = filteredOrders.slice((poCurrentPage - 1) * poPageSize, poCurrentPage * poPageSize);
  const receiptText = {
    en: ['Acknowledge receipt', 'Receipt acknowledged', 'Acknowledgement confirms receipt only. Dispatch is available after issuance.'],
    ta: ['பெறுதலை உறுதிப்படுத்து', 'பெறுதல் உறுதிப்படுத்தப்பட்டது', 'இது பெறுதலை மட்டும் உறுதிப்படுத்துகிறது. ஆணை வெளியான பின் அனுப்பலாம்.'],
    si: ['ලැබීම තහවුරු කරන්න', 'ලැබීම තහවුරු කර ඇත', 'මෙය ලැබීම පමණක් තහවුරු කරයි. ඇණවුම නිකුත් කළ පසු යැවිය හැක.']
  }[language];
  const orderActions = {
    en: ['Shop-wise quantities', 'No active shop allocations are shown for this order.', 'Refresh order', 'Could not verify the latest acknowledgement state. Refresh the order before trying again.', 'No acknowledgement is currently recorded.'],
    ta: ['கடை வாரியான அளவுகள்', 'இந்த ஆணைக்கு செயலில் உள்ள கடை ஒதுக்கீடுகள் இல்லை.', 'ஆணையைப் புதுப்பி', 'சமீபத்திய பெறுதல் நிலையை உறுதிப்படுத்த முடியவில்லை. மீண்டும் முயலும்முன் ஆணையைப் புதுப்பிக்கவும்.', 'பெறுதல் உறுதிப்படுத்தல் இன்னும் பதிவாகவில்லை.'],
    si: ['වෙළඳසැල් අනුව ප්‍රමාණ', 'මෙම ඇණවුමට සක්‍රිය වෙළඳසැල් වෙන් කිරීම් නොපෙන්වයි.', 'ඇණවුම යාවත්කාලීන කරන්න', 'නවතම ලැබීම් තත්ත්වය තහවුරු කළ නොහැක. නැවත උත්සාහ කිරීමට පෙර ඇණවුම යාවත්කාලීන කරන්න.', 'ලැබීම තහවුරු කිරීමක් තවම සටහන් වී නැත.']
  }[language] || [];

  const openOrder = useCallback(async order => {
    if (pending.current) return;
    const controller = new AbortController(); pending.current = controller;
    setLoading(true); setError('');
    try {
      const detail = await getPurchaseOrder(order.id, { token, signal: controller.signal }, organizationId);
      if (controller.signal.aborted) return;
      const receiptMismatch = !dispatchMode && order.acknowledgement && !detail.acknowledgement;
      const latest = receiptMismatch ? {...detail,acknowledgement:order.acknowledgement} : detail;
      setOrders(rows => rows.some(row => row.id === detail.id) ?
        rows.map(row => row.id === detail.id ? latest : row) : [...rows,latest]);
      setReceiptNeedsRefresh(Boolean(receiptMismatch));
      if (receiptMismatch) setError('receiptRefresh');
      setSelectedOrderId(order.id); setScreen('details'); setQuantities({}); setNotice('');
      setHistory(null); setHistoryError(false); setUnconfirmed(false); setBatch(1);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure.status === 401) onUnauthorized(token);
      else setError(failure.status === 403 ? 'forbidden' : 'load');
    } finally { pending.current = null; if (!controller.signal.aborted) setLoading(false); }
  }, [token, organizationId, onUnauthorized, dispatchMode]);

  useEffect(() => {
    if (!initialOrderId || isLoading || openedInitial.current) return;
    const order=orders.find(row=>row.id===String(initialOrderId))??{id:String(initialOrderId)};
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || openedInitial.current) return;
      openedInitial.current = true;
      openOrder(order);
    });
    return () => { cancelled = true; };
  }, [initialOrderId,isLoading,orders,openOrder]);

  async function acknowledge() {
    if (pending.current || !selectedOrder || selectedOrder.acknowledgement || receiptNeedsRefresh) return;
    const controller = new AbortController(); pending.current = controller;
    setWriting(true); setError(''); setNotice('');
    try {
      const {receipt,order,refreshError}=await acknowledgeAndRefreshPurchaseOrder(selectedOrder.id,
        {token,signal:controller.signal},organizationId);
      if (controller.signal.aborted) return;
      if (refreshError?.status===401) {onUnauthorized(token);return;}
      setOrders(rows => rows.map(row => row.id === selectedOrder.id ?
        {...(order??row),acknowledgement:order?.acknowledgement??receipt} : row));
      if (refreshError || (receipt && !order?.acknowledgement)) {
        setReceiptNeedsRefresh(true);
        setError(refreshError?.status===403 ? 'forbidden' : 'receiptRefresh');
      } else if (!order.acknowledgement) setNotice(orderActions[4]);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure.status === 401) onUnauthorized(token);
      else setError(failure.status === 403 ? 'forbidden' : 'load');
    } finally { pending.current = null; if (!controller.signal.aborted) setWriting(false); }
  }

  async function submitDispatch(event) {
    event.preventDefault();
    if (pending.current || unconfirmed || !history) return;
    const controller = new AbortController(); pending.current = controller;
    setWriting(true); setError(''); setNotice('');
    try {
      await recordDispatch(selectedOrder, batchNumber, quantities, { token, signal: controller.signal }, history);
      if (!controller.signal.aborted) { setNotice(confirmed); refreshDispatch(); }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) onUnauthorized(token);
      else {
        setError(error.status === 403 ? 'forbidden' : error.status === 400 && error.message !== 'Supplier API request failed.' ? error.message : error.status && error.status < 500 ? 'HTTP ' + error.status : 'uncertain');
        if (!error.status || error.status >= 500 || error.status === 409) setUnconfirmed(true);
      }
    } finally { pending.current = null; if (!controller.signal.aborted) setWriting(false); }
  }
  const sf = searchFilterCopy[language] || searchFilterCopy.en;
  const hasSearch = search.trim().length > 0;
  const hasAckFilter = ackFilter !== 'All';
  const clearSearch = () => { setSearch(''); setPage(1); };
  const resetAllPoFilters = () => { setSearch(''); setAckFilter('All'); setPage(1); };
  const handleRefreshList = () => {
    resetAllPoFilters();
    setError('');
    setLoading(true);
    setListAttempt(attempt => attempt + 1);
  };
  const activeFilters = [
    ...(hasSearch ? [{ key: 'search', label: `${search.trim()}`, onRemove: clearSearch }] : []),
    ...(hasAckFilter ? [{ key: 'ack', label: `Acknowledgement: ${ackFilter}`, onRemove: () => { setAckFilter('All'); setPage(1); } }] : []),
  ];
  return (
    <main className="po-page">
      <div className="po-heading">
        <div>
          <p className="po-breadcrumb">{t.breadcrumb}</p>
          <h2>{dispatchMode ? dispatch : screen === 'details' ? t.details : t.orders}</h2>
          <p>{t.description}</p>
        </div>
      </div>

      {!dispatchMode&&<p role="status">{responseBlocked}</p>}
      {isLoading && <p role="status">{loading}</p>}
      {notice && <p role="status">{notice}</p>}
      {error && <p className="po-error" role="alert">{error === 'forbidden' ? forbidden : error === 'load' ? loadError : error === 'uncertain' ? uncertain : error === 'receiptRefresh' ? orderActions[3] : error}</p>}
      {!dispatchMode && screen==='list' && error==='load' && <button type="button" disabled={isLoading}
        onClick={()=>{setError('');setLoading(true);setListAttempt(attempt=>attempt+1);}}>{orderActions[2]}</button>}
      {screen === 'list' && (
        <section className="po-card">
          <div className="po-toolbar">
            <ClearableSearchInput
              placeholder={t.search}
              ariaLabel={t.search}
              value={search}
              language={language}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              onClear={clearSearch}
            />
            <select
              aria-label="Acknowledgement filter"
              value={ackFilter}
              onChange={(event) => { setAckFilter(event.target.value); setPage(1); }}
            >
              <option value="All">{t.allStatuses}</option>
              <option value="PENDING">Pending Acknowledgement</option>
              <option value="ACKNOWLEDGED">Acknowledged</option>
            </select>
            <button
              type="button"
              className="sw-refresh-btn"
              disabled={isLoading}
              onClick={handleRefreshList}
            >
              {sf.refresh}
            </button>
          </div>

          <ActiveFilterChips filters={activeFilters} onResetAll={resetAllPoFilters} language={language} />

          <div className="po-table-wrapper">
            <table className="po-table">
              <thead>
                <tr>
                  <th>{t.poId}</th>
                  <th>{rfq}</th>
                  <th>{t.issuedDate}</th>
                  <th>{t.deliveryDate}</th>
                  <th>{t.totalAmount}</th>
                  <th>{t.status}</th>
                  <th>{t.actions}</th>
                </tr>
              </thead>

              <tbody>
                {paginatedOrders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.number ?? order.id}</td>
                    <td>{order.rfqNumber ?? '—'}</td>
                    <td>{formatDate(order.issuedDate)}</td>
                    <td>{formatDate(order.deliveryDate)}</td>
                    <td>{formatMoney(order.total)}</td>
                    <td>
                      <span
                        className={`po-status ${order.status.toLowerCase()}`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="po-view-button"
                        onClick={() => openOrder(order)}
                      >
                        {t.view}
                      </button>
                    </td>
                  </tr>
                ))}

                {!isLoading && !error && filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={7} className="po-empty">
                      <div>{t.noOrders}</div>
                      {(hasSearch || hasAckFilter) && (
                        <EmptyFilterActions
                          hasSearch={hasSearch}
                          hasFilters={hasAckFilter}
                          onClearSearch={clearSearch}
                          onResetFilters={resetAllPoFilters}
                          language={language}
                        />
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {poTotalPages > 1 && (
            <div className="po-actions" style={{ marginTop: '0.75rem', justifyContent: 'space-between' }}>
              <button
                type="button"
                className="po-outline"
                disabled={poCurrentPage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span>Page {poCurrentPage} of {poTotalPages}</span>
              <button
                type="button"
                className="po-outline"
                disabled={poCurrentPage >= poTotalPages}
                onClick={() => setPage(p => Math.min(poTotalPages, p + 1))}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}

      {screen === 'details' && selectedOrder && (
        <section className="po-card">
          <div className="po-actions">
            <button
              type="button"
              className="po-outline"
              disabled={writing}
              onClick={() => setScreen('list')}
            >
              {t.back}
            </button>
          </div>

          <div className="po-details-grid">
            <p><strong>{t.poId}</strong><br />{selectedOrder.number ?? selectedOrder.id}</p>
            <p><strong>{rfq}</strong><br />{selectedOrder.rfqNumber ?? '—'}</p>
            <p><strong>{t.issuedDate}</strong><br />{formatDate(selectedOrder.issuedDate)}</p>
            <p><strong>{t.deliveryDate}</strong><br />{formatDate(selectedOrder.deliveryDate)}</p>
            <p><strong>{t.status}</strong><br />{selectedOrder.status}</p>
            <p><strong>{t.totalAmount}</strong><br />{formatMoney(selectedOrder.total)}</p>
            <p><strong>{t.notes}</strong><br />{selectedOrder.notes ?? '—'}</p>
          </div>

          <h3 className="po-section-title">{t.products}</h3>

          <div className="po-table-wrapper">
            <table className="po-table">
              <thead>
                <tr>
                  <th>{t.product}</th>
                  <th>{t.quantity}</th>
                  <th>{t.unitPrice}</th>
                  <th>{t.amount}</th>
                </tr>
              </thead>
              <tbody>
                {selectedOrder.products.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.quantity} {item.unit}</td>
                    <td>{formatMoney(item.unitPrice)}</td>
                    <td>
                      {formatMoney(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!dispatchMode && <section>
            <h3 className="po-section-title">{orderActions[0]}</h3>
            {selectedOrder.allocations.length ? <div className="po-table-wrapper"><table className="po-table">
              <thead><tr><th scope="col">{shop}</th><th scope="col">{t.product}</th><th scope="col">{t.quantity}</th></tr></thead>
              <tbody>{selectedOrder.allocations.map(row=><tr key={row.id}>
                <td>{row.shopName ? `${row.shopName}${row.shopCode ? ` (${row.shopCode})` : ''}` : `Shop #${row.shopId}`}</td><td>{row.name}</td><td>{row.quantity} {row.unit}</td>
              </tr>)}</tbody>
            </table></div> : <p>{orderActions[1]}</p>}
            <p>{receiptText[2]}</p>
            {onRfq&&selectedOrder.rfqId&&<button type="button" className="po-primary" onClick={()=>onRfq(selectedOrder.rfqId)}>{rfq} {selectedOrder.rfqNumber}</button>}
            {onHistory&&selectedOrder.number&&<button type="button" className="po-primary" onClick={()=>onHistory(selectedOrder.number,selectedOrder.id)}>
              {({en:'Delivery history',ta:'விநியோக வரலாறு',si:'බෙදාහැරීම් ඉතිහාසය'})[language]}
            </button>}
            {onInvoice&&<button type="button" className="po-primary" onClick={()=>onInvoice(selectedOrder.id)}>
              {({en:'Invoice eligibility',ta:'விலைப்பட்டியல் தகுதி',si:'ඉන්වොයිස් සුදුසුකම'})[language]}
            </button>}
            {selectedOrder.acknowledgement ? <p role="status">{receiptText[1]} · {formatDate(selectedOrder.acknowledgement.responded_at)}</p> :
              <button className="po-primary" type="button" disabled={writing || isLoading || receiptNeedsRefresh} onClick={acknowledge}>{receiptText[0]}</button>}
            <button type="button" disabled={writing || isLoading} onClick={()=>openOrder(selectedOrder)}>{orderActions[2]}</button>
          </section>}
          {dispatchMode && <section>
            <h3>{deliveryLabels[0]}</h3>
            {historyError ? <p role="alert">{historyError==='forbidden' ? forbidden : deliveryLabels[2]}</p> :
              !history ? <p role="status">{loading}</p> :
                <ul>{history.map(({batch: entry,items,receipts})=><li key={entry.id}>
                  {batch} {entry.batch_number} · {portalStatus(entry.status,language)} · {formatDate(entry.dispatched_at)}
                  <ul>{items.map(item=>{
                    const receipt=receipts.find(row=>String(row.delivery_batch_item_id)===String(item.id));
                    return <li key={item.id}>{item.product_name} · {shop} {item.shop_id} · {quantity}: {item.quantity_dispatched}
                      {receipt&&<> · {portalStatus(receipt.receipt_status,language)} ({receipt.quantity_accepted} / {item.quantity_dispatched})</>}
                    </li>;
                  })}</ul>
                </li>)}</ul>}
            <button type="button" disabled={writing || (!history && !historyError)} onClick={()=>{
              setError(''); refreshDispatch();
            }}>{deliveryLabels[1]}</button>
            {onHistory&&selectedOrder.number&&<button type="button" onClick={()=>onHistory(selectedOrder.number)}>{deliveryLabels[0]}</button>}
          </section>}
          {dispatchMode && history && (
            <form onSubmit={submitDispatch} className="po-response-form">
              <label>{batch} <select value={batchNumber} disabled={writing || unconfirmed} onChange={event => {
                setBatch(Number(event.target.value)); setQuantities({});
              }}>
                <option value={1}>1</option><option value={2}>2</option>
              </select></label>
              {!available.length&&<p role="status">{deliveryLabels[3]}</p>}
              {available.map(row => (
                <label key={row.id}>{row.name} · {allocation} {row.id} · {shop} {row.shopId} · {quantity}
                  <span> · {deliveryLabels[4]}: {row.limit}</span>
                  <input type="number" min="0.001" max={row.limit} step="0.001" disabled={writing || unconfirmed}
                    value={quantities[row.id] ?? ''}
                    onChange={event => setQuantities(previous => ({ ...previous, [row.id]: event.target.value }))} />
                </label>
              ))}
              <button type="submit" className="po-primary" disabled={writing || unconfirmed || !available.length}>{dispatch}</button>
            </form>
          )}
        </section>
      )}

    </main>
  );
}

export default PurchaseOrders;
