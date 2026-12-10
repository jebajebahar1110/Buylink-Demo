
import SupplierOperations from './pages/Operations/SupplierOperations';
import DeliveryManagement from './pages/DeliveryManagement/DeliveryManagement';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  supplierLogin,
  SUPPLIER_STATUS,
} from './services/authService.js';
import { clearSupplierToken, logoutSupplierSession, restoreSupplierSession, storeSupplierToken } from './services/supplierSession.js';
import Login from './pages/Auth/Login';
import ForgotPassword from './pages/Auth/ForgotPassword';
import ResetPassword from './pages/Auth/ResetPassword';
import SupplierLayout from './layouts/SupplierLayout';
import SupplierProfile from './pages/SupplierProfile/SupplierProfile';
import ProductManagement from './pages/ProductManagement/ProductManagement';
import PriceManagement from './pages/PriceManagement/PriceManagement';

import AvailabilityManagement from './pages/AvailabilityManagement/AvailabilityManagement';
import QuotationRequests from './pages/QuotationRequests/QuotationRequests';
import PurchaseOrders from './pages/PurchaseOrders/PurchaseOrders';


import './App.css';

const translations = {
  en: {
    forbidden: 'Access denied. Contact the administrator.',
    expired: 'Session expired. Please sign in again.',
    unavailable: 'Unable to sign in. Check the API connection and try again.',
    preview: 'Live data for this view is currently unavailable.',
    payments: 'Payment Status', reports: 'Reports & Analytics',
    title: 'Supplier Login',
    subtitle: 'Welcome to BuyLink Supplier Portal',
    email: 'Email Address',
    password: 'Password',
    login: 'Login',
    error: 'Please enter your email and password.',
    invalid: 'Invalid email address or password.',
    pending: 'Pending Approval',
    pendingMessage:
      'Your supplier account is awaiting approval from the Association Administrator.',
    rejected: 'Registration Rejected',
    rejectedMessage:
      'Your supplier registration has been rejected.',
    inactive: 'Account Inactive',
    inactiveMessage:
      'Your supplier account is inactive. Please contact the Association Administrator.',
    dashboard: 'Supplier Dashboard',
    welcome: 'Welcome to BuyLink Supplier Portal',
    logout: 'Logout',
    loading: 'Signing in...',
    back: 'Back to Login',
  },
  ta: {
    forbidden: 'அணுகல் மறுக்கப்பட்டது. நிர்வாகியை தொடர்புகொள்ளவும்.',
    expired: 'அமர்வு காலாவதியானது. மீண்டும் உள்நுழையவும்.',
    unavailable: 'உள்நுழைய முடியவில்லை. API இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.',
    preview: 'இந்தக் காட்சிக்கான நேரடித் தரவு தற்போது கிடைக்கவில்லை.',
    payments: 'கட்டண நிலை', reports: 'அறிக்கைகள் மற்றும் பகுப்பாய்வு',
    title: 'விநியோகஸ்தர் உள்நுழைவு',
    subtitle: 'BuyLink விநியோகஸ்தர் தளத்திற்கு வரவேற்கிறோம்',
    email: 'மின்னஞ்சல் முகவரி',
    password: 'கடவுச்சொல்',
    login: 'உள்நுழைக',
    error: 'மின்னஞ்சல் மற்றும் கடவுச்சொல்லை உள்ளிடவும்.',
    invalid: 'மின்னஞ்சல் அல்லது கடவுச்சொல் தவறானது.',
    pending: 'ஒப்புதலுக்காக காத்திருக்கிறது',
    pendingMessage:
      'உங்கள் விநியோகஸ்தர் கணக்கு நிர்வாகியின் ஒப்புதலுக்காக காத்திருக்கிறது.',
    rejected: 'பதிவு நிராகரிக்கப்பட்டது',
    rejectedMessage:
      'உங்கள் விநியோகஸ்தர் பதிவு நிராகரிக்கப்பட்டுள்ளது.',
    inactive: 'கணக்கு செயலற்ற நிலையில் உள்ளது',
    inactiveMessage:
      'உங்கள் கணக்கு செயலற்ற நிலையில் உள்ளது. நிர்வாகியை தொடர்புகொள்ளவும்.',
    dashboard: 'விநியோகஸ்தர் டாஷ்போர்டு',
    welcome: 'BuyLink விநியோகஸ்தர் தளத்திற்கு வரவேற்கிறோம்',
    logout: 'வெளியேறு',
    loading: 'உள்நுழைகிறது...',
    back: 'உள்நுழைவுக்கு திரும்பு',
  },
  si: {
    forbidden: 'ප්‍රවේශය ප්‍රතික්ෂේප විය. පරිපාලක අමතන්න.',
    expired: 'සැසිය කල් ඉකුත් වී ඇත. නැවත පිවිසෙන්න.',
    unavailable: 'පිවිසිය නොහැක. API සම්බන්ධතාව පරීක්ෂා කර නැවත උත්සාහ කරන්න.',
    preview: 'මෙම දසුන සඳහා සජීවී දත්ත දැනට ලබාගත නොහැක.',
    payments: 'ගෙවීම් තත්ත්වය', reports: 'වාර්තා සහ විශ්ලේෂණ',
    title: 'සැපයුම්කරු පිවිසුම',
    subtitle: 'BuyLink සැපයුම්කරු ද්වාරයට සාදරයෙන් පිළිගනිමු',
    email: 'විද්‍යුත් තැපැල් ලිපිනය',
    password: 'මුරපදය',
    login: 'පිවිසෙන්න',
    error: 'විද්‍යුත් තැපෑල සහ මුරපදය ඇතුළත් කරන්න.',
    invalid: 'විද්‍යුත් තැපෑල හෝ මුරපදය වැරදියි.',
    pending: 'අනුමැතිය බලාපොරොත්තුවෙන්',
    pendingMessage:
      'ඔබගේ සැපයුම්කරු ගිණුම පරිපාලක අනුමැතිය බලාපොරොත්තුවෙන් පවතී.',
    rejected: 'ලියාපදිංචිය ප්‍රතික්ෂේප විය',
    rejectedMessage:
      'ඔබගේ සැපයුම්කරු ලියාපදිංචිය ප්‍රතික්ෂේප කර ඇත.',
    inactive: 'ගිණුම අක්‍රියයි',
    inactiveMessage:
      'ඔබගේ ගිණුම අක්‍රියයි. පරිපාලක අමතන්න.',
    dashboard: 'සැපයුම්කරු උපකරණ පුවරුව',
    welcome: 'BuyLink සැපයුම්කරු ද්වාරයට සාදරයෙන් පිළිගනිමු',
    logout: 'ඉවත් වන්න',
    loading: 'පිවිසෙමින්...',
    back: 'පිවිසුමට ආපසු',
  },
};

const navigationKey = 'buylink_supplier_navigation';
const dashboardRoute = {page:'Dashboard',target:null,dispatch:false};

function restoreRoute() {
  const state = window.history.state?.supplierRoute;
  const key = sessionStorage.getItem(navigationKey);
  return key && state?.key === key ? state.route : dashboardRoute;
}

function writeRoute(route, replace = false) {
  let key = sessionStorage.getItem(navigationKey);
  if (!key) {
    key = crypto.randomUUID();
    sessionStorage.setItem(navigationKey,key);
  }
  const method = replace ? 'replaceState' : 'pushState';
  const state={...window.history.state,supplierRoute:{key,route}};
  if(!replace)delete state.supplierRecordLists;
  window.history[method](state,'');
}

function clearRoute() {
  sessionStorage.removeItem(navigationKey);
  const state = {...window.history.state};
  delete state.supplierRoute;
  delete state.supplierRecordLists;
  window.history.replaceState(state,'');
}

function App() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [language, setLanguage] = useState('en');
  const [message, setMessage] = useState('');
  const [session, setSession] = useState(null);
  const [initialization, setInitialization] = useState('loading');
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [sessionError, setSessionError] = useState(0);
  const authRequest = useRef(null);
  const supplier = session?.supplier ?? null;
  const [loading, setLoading] = useState(false);
  const [authPage, setAuthPage] = useState('login');
  const [activePage, setActivePage] = useState('Dashboard');
  const [target, setTarget] = useState(null);
  const OperationsPage = activePage === 'Delivery Management' ? DeliveryManagement : SupplierOperations;
  const [dispatchMode, setDispatchMode] = useState(false);
  const applyRoute = useCallback(route=>{
    setActivePage(route.page);
    setTarget(route.target);
    setDispatchMode(route.dispatch);
  },[]);
  function navigate(page, id, type, purchaseOrderId) {
    if (!page) return;
    const route={page,target:id==null?null:{id,type,purchaseOrderId},dispatch:false};
    if(activePage===page && !dispatchMode && JSON.stringify(target)===JSON.stringify(route.target))return;
    writeRoute(route);
    applyRoute(route);
  }
  function changeDispatch(dispatch) {
    const route={page:activePage,target,dispatch};
    writeRoute(route);
    applyRoute(route);
  }

  const t = translations[language];

  useEffect(() => {
    const request = new AbortController();
    restoreSupplierSession(sessionStorage, { signal: request.signal }).then(result => {
      if (request.signal.aborted || result.state === 'obsolete') return;
      if (result.session) {
        const route=restoreRoute();
        writeRoute(route,true);
        applyRoute(route);
      } else if (result.state!=='retry') clearRoute();
      setSession(result.session ?? null);
      setSessionError(result.status ?? 0);
      setInitialization(result.state === 'retry' ? 'retry' : 'done');
    });
    return () => request.abort();
  }, [restoreAttempt, applyRoute]);

  const authenticated=Boolean(session);
  useEffect(()=>{
    if(!authenticated)return;
    const restore=()=>applyRoute(restoreRoute());
    window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[authenticated,applyRoute]);

  useEffect(() => () => authRequest.current?.abort(), []);

  useEffect(() => {
    if (!session) return;
    let timer;
    function checkExpiry() {
      const remaining = session.expiresAt - Date.now();
      if (remaining <= 0) {
        if (!clearSupplierToken(sessionStorage, session.token)) return;
        setSession(null);
        setAuthPage('login');
        setActivePage('Dashboard');
        setTarget(null);
        setDispatchMode(false);
        clearRoute();
        setPassword('');
        setMessage(translations[language].expired);
      } else {
        timer = setTimeout(checkExpiry, Math.min(remaining, 2147483647));
      }
    }
    checkExpiry();
    return () => clearTimeout(timer);
  }, [session, language]);

  const handleUnauthorized = useCallback(expectedToken => {
    if (!expectedToken || !clearSupplierToken(sessionStorage, expectedToken)) return;
    setSession(null);
    setAuthPage('login');
    setActivePage('Dashboard');
    setTarget(null);
    setDispatchMode(false);
    clearRoute();
    setPassword('');
    setMessage(translations[language].expired);
  }, [language]);

  async function handleLogin(event) {
    event.preventDefault();
    setMessage('');
    setSessionError(0);
    if (authRequest.current) return;

    if (!email.trim() || !password) {
      setMessage(t.error);
      return;
    }

    const request = new AbortController();
    authRequest.current = request;
    setLoading(true);

    try {
      const result = await supplierLogin(email, password, { signal: request.signal });
      if (request.signal.aborted) return;
      storeSupplierToken(sessionStorage, result.token);
      clearRoute();
      writeRoute(dashboardRoute,true);
      applyRoute(dashboardRoute);
      setSession(result);
      setPassword('');
    } catch (error) {
      if (request.signal.aborted) return;
      setMessage(error.status === 401 ? t.invalid : error.status === 403 ? t.forbidden : t.unavailable);
      setPassword('');
    } finally {
      if (authRequest.current === request) { authRequest.current = null; setLoading(false); }
    }
  }

  async function handleLogout() {
    authRequest.current?.abort();
    authRequest.current = null;
    setLoading(false);
    let revocationFailed = false;
    try {
      const result = await logoutSupplierSession(sessionStorage);
      revocationFailed = Boolean(!result.serverRevoked && result.error);
    } finally {
      setSessionError(0);
      setSession(null);
      setAuthPage('login');
      setActivePage('Dashboard');
      setEmail('');
      setPassword('');
      setMessage(revocationFailed ? 'Signed out locally; server session revocation could not be confirmed.' : '');
      setTarget(null);
      setDispatchMode(false);
      clearRoute();
    }
  }

  function handleBackToLogin() {
    handleLogout();
  }

  
  
if (initialization !== 'done') {
  return <main className="login-page"><section className="login-card" aria-busy={initialization === 'loading'}>
    {initialization === 'loading' ? <p role="status">{t.loading}</p> : <>
      <p role="alert">{t.unavailable}</p>
      <button type="button" onClick={() => { setInitialization('loading'); setRestoreAttempt(value => value + 1); }}>
        {({ en: 'Retry', ta: 'மீண்டும் முயலவும்', si: 'නැවත උත්සාහ කරන්න' })[language]}
      </button>
    </>}
  </section></main>;
}

if ([SUPPLIER_STATUS.APPROVED, SUPPLIER_STATUS.ACTIVE].includes(supplier?.status)) {
  return (
    <SupplierLayout
      supplier={supplier}
      activePage={activePage}
      onNavigate={navigate}
      onLogout={handleLogout}
      language={language}
      onLanguageChange={setLanguage}
    >
      {['Dashboard','Payment Status','Reports & Analytics','Notifications','Delivery Management'].includes(activePage) &&
        !dispatchMode && <OperationsPage key={[activePage,target?.type,target?.id].join('-')} mode={{
          Dashboard:'dashboard','Payment Status':'finance','Reports & Analytics':'reports',
          Notifications:'notifications','Delivery Management':'deliveries'
        }[activePage]} title={{Dashboard:t.dashboard,'Payment Status':t.payments,'Reports & Analytics':t.reports}[activePage]}
          language={language} token={session.token} organizationId={supplier.id}
          onUnauthorized={handleUnauthorized} go={navigate} initialId={target?.id}
          initialType={target?.type} dispatch={()=>changeDispatch(true)}/>}

      {activePage === 'Supplier Profile' && (
          <SupplierProfile language={language} token={session.token} onUnauthorized={handleUnauthorized}
            onSaved={(token, user) => setSession(current => current?.token === token
              ? { ...current, supplier: { ...current.supplier, full_name: user.full_name } } : current)} />
      )}

      {activePage === 'Product Management' && (
         <ProductManagement language={language} token={session.token} onUnauthorized={handleUnauthorized}
           openAvailability={code=>navigate('Availability Management',code,'PRODUCT_CODE')} />
      
      )}

      {activePage === 'Price Management' && (
         <PriceManagement language={language} token={session.token} onUnauthorized={handleUnauthorized} />
      )}


      {activePage === 'Availability Management' && (
         <AvailabilityManagement key={target?.type==='PRODUCT_CODE'?target.id:'availability'}
           initialSearch={target?.type==='PRODUCT_CODE'?target.id:''}
           language={language} token={session.token} onUnauthorized={handleUnauthorized} />
      )}

      {activePage === 'Quotation Requests' && (
         <QuotationRequests key={'rfq-'+(target?.id??'')} initialRfqId={target?.id} language={language} token={session.token} organizationId={session.supplier.id} onUnauthorized={handleUnauthorized} />
      )}

      {activePage === 'Purchase Orders' && (
         <PurchaseOrders key={'orders-'+(target?.id??'')} initialOrderId={target?.id} onInvoice={id=>navigate('Payment Status',id,'INVOICE_FORM')} onRfq={id=>navigate('Quotation Requests',id,'RFQ')} onHistory={(number,id)=>navigate('Delivery Management',number,'PO_REFERENCE',id)} language={language} token={session.token} organizationId={supplier.id} onUnauthorized={handleUnauthorized} />
      )}

      {activePage === 'Delivery Management' && dispatchMode && <>
         <button type="button" onClick={()=>changeDispatch(false)}>{({en:'Delivery history',ta:'விநியோக வரலாறு',si:'බෙදාහැරීම් ඉතිහාසය'})[language]}</button>
         <PurchaseOrders key="dispatch" dispatchMode initialOrderId={target?.purchaseOrderId}
           language={language} token={session.token} organizationId={supplier.id} onUnauthorized={handleUnauthorized} />
      </>}

    </SupplierLayout>
  );
}



  // Pending, Rejected and Inactive screens
  if (supplier) {
    let statusTitle;
    let statusMessage;

    if (supplier.status === SUPPLIER_STATUS.PENDING) {
      statusTitle = t.pending;
      statusMessage = t.pendingMessage;
    } else if (supplier.status === SUPPLIER_STATUS.REJECTED) {
      statusTitle = t.rejected;
      statusMessage = t.rejectedMessage;
    } else if (supplier.status === SUPPLIER_STATUS.INACTIVE) {
      statusTitle = t.inactive;
      statusMessage = t.inactiveMessage;
    } else {
      statusTitle = 'Access Denied';
      statusMessage = 'This account cannot access the portal.';
    }

    return (
      <main className="login-page">
        <section className="login-card">
          <div className="brand">
            <div className="brand-icon">B</div>
            <h1>BuyLink</h1>
          </div>

          <h2>{statusTitle}</h2>
          <p className="subtitle">{statusMessage}</p>

          <p className="supplier-info">
            <strong>{supplier.name}</strong>
          </p>

          <p className="supplier-info">
            Supplier ID: {supplier.id}
          </p>

          {supplier.status === SUPPLIER_STATUS.REJECTED &&
            supplier.rejectionReason && (
              <p className="status-reason">
                {supplier.rejectionReason}
              </p>
            )}

          <button
            className="status-action"
            type="button"
            onClick={handleBackToLogin}
          >
            {t.back}
          </button>
        </section>
      </main>
    );
  }



  // Reset Password - Development Preview Only
  if (authPage === 'reset-password' && !supplier) {
    return (
      <ResetPassword
        onBackToLogin={() => {
          setAuthPage('login');
          setMessage('');
        }}
      />
    );
  }




  // Forgot Password Page
  if (authPage === 'forgot-password' && !supplier) {
    return (
      <ForgotPassword
        onBackToLogin={() => {
          setAuthPage('login');
          setMessage('');
        }}
        onPreviewReset={() => {
          setAuthPage('reset-password');
          setMessage('');
        }}
      />
    );
  }


  
  // Supplier Login Page
  return (
    <Login
      email={email}
      password={password}
      language={language}
      translations={t}
      message={message || (sessionError === 403 ? t.forbidden : sessionError === 401 ? t.expired : '')}
      loading={loading}
      onEmailChange={setEmail}
      onPasswordChange={setPassword}
      onLanguageChange={(selectedLanguage) => {
        setLanguage(selectedLanguage);
        setMessage('');
      }}
      onLogin={handleLogin}
      onForgotPassword={() => {
        setMessage(({ en: 'Contact your administrator for account recovery.', ta: 'கணக்கை மீட்க நிர்வாகியை அணுகவும்.', si: 'ගිණුම යථා තත්ත්වයට පත් කිරීමට පරිපාලක අමතන්න.' })[language]);
      }}
    />
  );

}

export default App;
