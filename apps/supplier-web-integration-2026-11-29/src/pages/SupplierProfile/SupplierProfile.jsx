import { useEffect, useRef, useState } from 'react';
import { prepareProfilePatch, readSupplierProfile, confirmSupplierProfileUpdate } from '../../services/profileService.js';
import './SupplierProfile.css';

const en = {
  breadcrumb: 'Supplier Portal / Supplier Profile', title: 'Supplier Profile', account: 'Account details',
  company: 'Company details', accountName: 'Account Name', personalPhone: 'Personal Phone',
  loginEmail: 'Login email', companyName: 'Company Name', supplierId: 'Supplier ID',
  supplierCode: 'Supplier code', registrationNumber: 'Business Registration No.',
  companyEmail: 'Company email', companyPhone: 'Company phone', address: 'Business Address',
  status: 'Organization status', empty: 'Not provided', edit: 'Edit Profile',
  save: 'Save Changes', cancel: 'Cancel', retry: 'Retry', loading: 'Loading profile...',
  saving: 'Saving profile...', success: 'Profile saved.', unchanged: 'No changes to save.',
  readError: 'Unable to load your profile.', saveError: 'The saved state could not be verified. Reload your profile before editing again.',
  notConfirmed: 'Your changes are not reflected in the latest profile. Review them before saving again.',
  forbidden: 'Access denied.', invalidName: 'Enter an account name of 1 to 150 characters.',
  invalidPhone: 'Enter a personal phone of at most 20 characters.',
  rejected: 'The server rejected the profile changes. Check your entries.'
};

const translations = {
  en,
  ta: { ...en, breadcrumb: 'வழங்குநர் தளம் / சுயவிவரம்', title: 'வழங்குநர் சுயவிவரம்',
    account: 'கணக்கு விவரங்கள்', company: 'நிறுவன விவரங்கள்', accountName: 'கணக்குப் பெயர்',
    personalPhone: 'தனிப்பட்ட தொலைபேசி', loginEmail: 'உள்நுழைவு மின்னஞ்சல்', companyName: 'நிறுவனத்தின் பெயர்',
    supplierId: 'வழங்குநர் அடையாள எண்', registrationNumber: 'வணிகப் பதிவு எண்',
    companyEmail: 'நிறுவன மின்னஞ்சல்', companyPhone: 'நிறுவன தொலைபேசி', address: 'வணிக முகவரி',
    edit: 'சுயவிவரத்தைத் திருத்து', save: 'மாற்றங்களைச் சேமி', cancel: 'ரத்துசெய்' },
  si: { ...en, breadcrumb: 'සැපයුම්කරු ද්වාරය / පැතිකඩ', title: 'සැපයුම්කරු පැතිකඩ',
    account: 'ගිණුම් විස්තර', company: 'සමාගම් විස්තර', accountName: 'ගිණුමේ නම',
    personalPhone: 'පෞද්ගලික දුරකථනය', loginEmail: 'පිවිසුම් විද්‍යුත් තැපෑල', companyName: 'සමාගමේ නම',
    supplierId: 'සැපයුම්කරු හැඳුනුම් අංකය', registrationNumber: 'ව්‍යාපාර ලියාපදිංචි අංකය',
    companyEmail: 'සමාගම් විද්‍යුත් තැපෑල', companyPhone: 'සමාගම් දුරකථනය', address: 'ව්‍යාපාරික ලිපිනය',
    edit: 'පැතිකඩ සංස්කරණය කරන්න', save: 'වෙනස්කම් සුරකින්න', cancel: 'අවලංගු කරන්න' }
};

function rebaseDraft(body,user) {
  return {
    full_name:body.full_name??user.full_name,
    phone:(Object.hasOwn(body,'phone')?body.phone:user.phone)??''
  };
}

function SupplierProfilePanel({ language = 'en', token, onUnauthorized, onSaved }) {
  const t = translations[language] || en;
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [refreshRequired, setRefreshRequired] = useState(false);
  const saveRequest = useRef(null);
  const pendingReview = useRef(null);
  const unauthorized = useRef(onUnauthorized);
  const publishProfile = useRef(onSaved);
  useEffect(() => { unauthorized.current = onUnauthorized; }, [onUnauthorized]);
  useEffect(() => { publishProfile.current = onSaved; }, [onSaved]);

  useEffect(() => {
    const request = new AbortController();
    readSupplierProfile({ token, signal: request.signal }).then(result => {
      if (request.signal.aborted) return;
      const review=pendingReview.current;
      if (review && (String(review.userId)!==String(result.user.id) ||
          String(review.organizationId)!==String(result.organization.id))) {
        setLoadError('readError');
        return;
      }
      setProfile(result);
      if (review) {
        pendingReview.current=null;
        const confirmed=Object.entries(review.body).every(([field,value])=>result.user[field]===value);
        setDraft(confirmed?null:rebaseDraft(review.body,result.user));
        publishProfile.current(token,result.user);
        setNotice(confirmed?{status:'success'}:{error:'notConfirmed'});
      }
    }).catch(error => {
      if (request.signal.aborted) return;
      if (error.status === 401) unauthorized.current(token);
      else setLoadError(error.status === 403 ? 'forbidden' : 'readError');
    });
    return () => {
      request.abort();
      saveRequest.current?.abort();
    };
  }, [token, attempt]);

  async function save(event) {
    event.preventDefault();
    if (saveRequest.current || refreshRequired) return;
    const { body, error } = prepareProfilePatch(draft, profile.user);
    if (error) { setNotice({ error }); return; }
    if (!Object.keys(body).length) { setDraft(null); setNotice({ status: 'unchanged' }); return; }

    const request = new AbortController();
    saveRequest.current = request;
    setSaving(true);
    setNotice(null);
    try {
      const {profile:result,confirmed}=await confirmSupplierProfileUpdate(body,profile,{token,signal:request.signal});
      if (request.signal.aborted) return;
      setProfile(result);
      onSaved(token, result.user);
      if(confirmed){
        setDraft(null);
        setNotice({ status: 'success' });
      } else {
        setDraft(rebaseDraft(body,result.user));
        setNotice({ error:'notConfirmed' });
      }
    } catch (error) {
      if (request.signal.aborted) return;
      if (error.status === 401) unauthorized.current(token);
      else {
        if(error.refreshRequired===true)pendingReview.current={
          body,userId:profile.user.id,organizationId:profile.organization.id
        };
        setRefreshRequired(error.refreshRequired===true || error.status===403);
        setNotice({ error: error.status === 403 ? 'forbidden' : error.status === 400 ? 'rejected' : 'saveError' });
      }
    } finally {
      if (saveRequest.current === request) {
        saveRequest.current = null;
        if (!request.signal.aborted) setSaving(false);
      }
    }
  }

  const value = (label, text) => <div className="profile-field">
    <dt>{label}</dt><dd className="profile-field-value">{text || t.empty}</dd>
  </div>;
  const org = profile?.organization;
  const user = profile?.user;

  return (
    <div className="supplier-profile-page">
      <header className="profile-page-heading">
        <div><p className="profile-breadcrumb">{t.breadcrumb}</p><h2>{t.title}</h2></div>
      </header>
      {loadError ? <div role="alert">
        <p>{t[loadError]}</p>
        <button className="profile-cancel-button" type="button" onClick={() => {
          setLoadError(''); setAttempt(current => current + 1);
        }}>{t.retry}</button>
      </div> : !profile && <p role="status">{t.loading}</p>}
      {profile && <>
        <section className="profile-card" aria-labelledby="supplier-account-details">
          <div className="profile-card-header">
            <h3 id="supplier-account-details">{t.account}</h3>
            {!draft && !refreshRequired && <button className="profile-primary-button" type="button" onClick={() => {
              setNotice(null); setDraft({ full_name: user.full_name, phone: user.phone ?? '' });
            }}>{t.edit}</button>}
          </div>
          {notice && <p role={notice.error ? 'alert' : 'status'}>{t[notice.error || notice.status]}</p>}
          {refreshRequired&&<button type="button" onClick={()=>{
            setProfile(null);setDraft(null);setNotice(null);setLoadError('');setRefreshRequired(false);
            setAttempt(current=>current+1);
          }}>{t.retry}</button>}
          {draft ? <form onSubmit={save} aria-busy={saving}>
            <div className="profile-fields-grid">
              <label className="profile-field">{t.accountName}
                <input name="full_name" value={draft.full_name} disabled={saving || refreshRequired} autoComplete="name"
                  onChange={event => setDraft({ ...draft, full_name: event.target.value })} />
              </label>
              <label className="profile-field">{t.personalPhone}
                <input name="phone" type="tel" value={draft.phone} disabled={saving || refreshRequired} autoComplete="tel"
                  onChange={event => setDraft({ ...draft, phone: event.target.value })} />
              </label>
            </div>
            <div className="profile-form-actions">
              <button className="profile-cancel-button" type="button" disabled={saving} onClick={() => {
                setDraft(null); setNotice(null);
              }}>{t.cancel}</button>
              <button className="profile-primary-button" type="submit" disabled={saving || refreshRequired}>{saving ? t.saving : t.save}</button>
            </div>
          </form> : <dl className="profile-fields-grid">
            {value(t.accountName, user.full_name)}{value(t.personalPhone, user.phone)}{value(t.loginEmail, user.email)}
          </dl>}
        </section>
        <section className="profile-card" aria-labelledby="supplier-company-details">
          <div className="profile-card-header"><h3 id="supplier-company-details">{t.company}</h3></div>
          <dl className="profile-fields-grid">
            {value(t.companyName, org.organization_name)}
            {value(t.supplierCode, org.supplier_code)}{value(t.registrationNumber, org.registration_number)}
            {value(t.companyEmail, org.email)}{value(t.companyPhone, org.phone)}
            {value(t.address, org.address)}{value(t.status, org.status)}
          </dl>
        </section>
      </>}
    </div>
  );
}

export default function SupplierProfile(props) {
  return <SupplierProfilePanel key={props.token} {...props} />;
}
