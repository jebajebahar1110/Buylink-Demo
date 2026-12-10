import { useCallback, useEffect, useRef, useState } from 'react';
import { portalGet, invoiceBody, reportCsv, listSupplierNotifications, setSupplierNotificationRead, getSupplierInvoice, submitSupplierInvoice, findSupplierInvoice, getDeliveryProof, uploadDeliveryProof, downloadDeliveryProof } from '../../services/supplierPortal.js';
import { listPurchaseOrders } from '../../services/purchaseOrderService.js';
import { loadSupplierDashboard } from '../../services/supplierDashboard.js';
import { portalLabels, portalStatus } from './portalLabels.js';
import { completionLabels } from './completionLabels.js';
import InvoiceClarifications from './InvoiceClarifications.jsx';
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/SearchFilter/SearchFilterControls.jsx';
import { searchFilterCopy } from '../../components/SearchFilter/searchFilterCopy.js';
import './SupplierOperations.css';

const listFields = {
  deliveries: ['po_number','batch_number','status','dispatched_at'],
  invoices: ['invoice_number','po_number','invoice_status','invoice_date','invoice_total'],
  payments: ['payment_number','payment_status','payment_date','payment_amount']
};
const emptyFilters = { search:'', status:'', from:'', to:'' };
const groupLabels = { rfqs:'rfqs', quotations:'quotations', purchase_orders:'purchase_orders', dispatches:'deliveries', invoices:'invoices', payments:'payments' };
const typeLabels = { RFQ:'rfqs', PO:'purchase_orders', DELIVERY:'deliveries', PAYMENT:'payments' };
const locale = { en:'en-LK',ta:'ta-LK',si:'si-LK' };

function useRequest(loader, onUnauthorized, token) {
  const [result,setResult] = useState(null);
  const [error,setError] = useState(0);
  const [loading,setLoading] = useState(true);
  const [attempt,setAttempt] = useState(0);
  const auth = useRef(onUnauthorized);
  useEffect(() => { auth.current = onUnauthorized; }, [onUnauthorized]);
  useEffect(()=>{
    const request = new AbortController();
    Promise.resolve().then(() => {
      if (request.signal.aborted) return;
      setResult(null); setError(0); setLoading(true);
      return loader(request.signal);
    }).then(value=>{ if(!request.signal.aborted)setResult(value); })
      .catch(failure=>{
        if(request.signal.aborted)return;
        if(failure.status===401)auth.current(token);
        else setError(failure.status||500);
      }).finally(()=>{if(!request.signal.aborted)setLoading(false);});
    return ()=>request.abort();
  },[loader,token,attempt]);
  return {result,error,loading,retry:()=>setAttempt(value=>value+1)};
}

function errorText(status,t) {
  return status===403?t.forbidden:status===503?t.unavailable:status===409?t.conflict:status===400?t.validation:t.error;
}

function State({ request,t,children }) {
  if(request.loading)return <p role="status">{t.loading}</p>;
  if(request.error)return <p role="alert">{errorText(request.error,t)} <button type="button" onClick={request.retry}>{t.retry}</button></p>;
  return request.result==null?null:children(request.result);
}

function Grid({ headers, rows, empty }) {
  if(!rows.length)return <p role="status">{empty}</p>;
  return <div className="supplier-operations-scroll"><table><thead><tr>{headers.map((header,index)=><th scope="col" key={index}>{header}</th>)}</tr></thead>
    <tbody>{rows.map(({key,cells})=><tr key={key}>{cells.map((cell,index)=><td key={index}>{cell??'—'}</td>)}</tr>)}</tbody></table></div>;
}

function DateFilters({ fields, setFields, t, language = 'en', onClearFrom, onClearTo }) {
  const copy = searchFilterCopy[language] || searchFilterCopy.en;
  return <>
    <label>{t.from}
      <ClearableSearchInput
        type="date"
        wrapClassName="sw-date-wrap"
        value={fields.from}
        ariaLabel={t.from}
        clearAriaLabel={`${copy.removeFilter}: ${t.from}`}
        language={language}
        onChange={event=>setFields({...fields,from:event.target.value})}
        onClear={onClearFrom || (() => setFields(prev => ({ ...prev, from: '' })))}
      />
    </label>
    <label>{t.to}
      <ClearableSearchInput
        type="date"
        wrapClassName="sw-date-wrap"
        value={fields.to}
        ariaLabel={t.to}
        clearAriaLabel={`${copy.removeFilter}: ${t.to}`}
        language={language}
        onChange={event=>setFields({...fields,to:event.target.value})}
        onClear={onClearTo || (() => setFields(prev => ({ ...prev, to: '' })))}
      />
    </label>
  </>;
}

function Summary({ mode,token,onUnauthorized,t,language }) {
  const [form,setForm] = useState(emptyFilters);
  const [range,setRange] = useState(emptyFilters);
  const report = mode==='reports';
  const sf = searchFilterCopy[language] || searchFilterCopy.en;
  const load = useCallback(signal=>portalGet(mode,{token,signal},{from:range.from,to:range.to}),[mode,token,range]);
  const request = useRequest(load,onUnauthorized,token);
  function download(groups) {
    const url=URL.createObjectURL(new Blob([reportCsv(groups)],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='buylink-supplier-report.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),0);
  }
  const resetDates = () => {
    setForm(emptyFilters);
    setRange(emptyFilters);
  };
  const clearFrom = () => {
    setForm(prev => ({ ...prev, from: '' }));
    if (range.from) setRange(prev => ({ ...prev, from: '' }));
  };
  const clearTo = () => {
    setForm(prev => ({ ...prev, to: '' }));
    if (range.to) setRange(prev => ({ ...prev, to: '' }));
  };
  const handleRefreshSummary = () => {
    resetDates();
    request.retry();
  };
  const summaryFilters = report ? [
    ...(range.from ? [{
      key: 'from',
      label: `${t.from}: ${range.from}`,
      onRemove: clearFrom,
    }] : []),
    ...(range.to ? [{
      key: 'to',
      label: `${t.to}: ${range.to}`,
      onRemove: clearTo,
    }] : []),
  ] : [];
  return <>
    {report&&<>
      <form className="supplier-operations-controls" onSubmit={event=>{event.preventDefault();setRange({...form});}}>
        <DateFilters fields={form} setFields={setForm} t={t} language={language} onClearFrom={clearFrom} onClearTo={clearTo} />
        <button type="submit">{t.filter}</button>
        <button type="button" className="sw-refresh-btn" onClick={handleRefreshSummary}>{sf.refresh}</button>
      </form>
      <ActiveFilterChips filters={summaryFilters} onResetAll={resetDates} language={language} />
    </>}
    <State request={request} t={t}>{({groups})=><>
      {report&&Object.values(groups).some(group=>group.available&&group.rows.length>0)&&
        <button type="button" onClick={()=>download(groups)}>{t.csv}</button>}
      <div className="supplier-operations-cards">
        {Object.entries(groups).map(([key,group])=><section key={key}>
          <h3>{t[groupLabels[key]]}</h3>
          {group.available?<Grid headers={['invoices','payments'].includes(key)?[t.status,t.count,t.amount]:[t.status,t.count]}
            rows={group.rows.map(row=>({key:row.status,cells:[portalStatus(row.status,language),row.total,...(row.amount==null?[]:[row.amount])]}))} empty={t.empty}/>:<p>{t.unavailable}</p>}
        </section>)}
      </div>
      {report && (range.from || range.to) && Object.values(groups).every(group => !group.available || group.rows.length === 0) && (
        <EmptyFilterActions hasFilters={true} onResetFilters={resetDates} language={language} />
      )}
    </>}</State>
  </>;
}

function recordHeaders(mode,t) {
  if(mode==='deliveries')return [t.po,t.batch,t.status,t.date];
  if(mode==='invoices')return [t.number,t.po,t.status,t.date,t.amount];
  return [t.reference,t.status,t.date,t.amount];
}

function Dashboard({token,organizationId,onUnauthorized,t,language,go,onRefresh}) {
  const load=useCallback(signal=>loadSupplierDashboard({token,signal},organizationId),[token,organizationId]);
  const request=useRequest(load,onUnauthorized,token);
  const time=new Intl.DateTimeFormat(locale[language],{dateStyle:'medium',timeStyle:'short'});
  const deadline=value=>Number.isFinite(Date.parse(value))?time.format(new Date(value)):'—';
  const links=[
    ['rfqs',t.rfqs,'Quotation Requests'],
    ['orders',t.purchase_orders,'Purchase Orders'],
    ['deliveries',t.deliveries,'Delivery Management'],
    ['invoices',t.invoices,'Payment Status'],
    ['notifications',t.notifications,'Notifications']
  ];
  const record=(key,row,page)=>{
    const [id,type,title,status]=({
      rfqs:()=>[row.databaseId,'RFQ',row.id,row.status],
      orders:()=>[row.id,'PO',row.number??row.id,row.status],
      deliveries:()=>[row.id,'DELIVERY',row.delivery_reference??row.po_number,row.status],
      invoices:()=>[row.id,'INVOICE',row.invoice_number,row.invoice_status]
    })[key]();
    return <li key={id}><button type="button" onClick={()=>go(page,id,type)}>{title}</button>
      {' · '}{portalStatus(status,language)}
      {key==='rfqs'&&<> · {deadline(row.responseDeadline)}</>}
      {key==='deliveries'&&<> · {t.batch} {row.batch_number}</>}
    </li>;
  };
  return <>
    <button type="button" disabled={request.loading} onClick={()=>{request.retry();onRefresh();}}>{t.refreshDashboard}</button>
    <State request={request} t={t}>{sections=><div className="supplier-operations-cards">
      {links.map(([key,label,page])=>{
        const section=sections[key];
        const rows=key==='deliveries'?section.value?.batches:section.value;
        const latest=key==='deliveries'?section.value?.latest:null;
        return <section key={key}>
          <h3>{label}</h3>
          <button type="button" onClick={()=>go(page)}>{t.open} · {label}</button>
          {section.status==='rejected'?<p role="alert">{errorText(section.reason?.status,t)}</p>:
            key==='notifications'?<p>{t.unread}: {rows.items.length}{rows.next_page?'+' : ''}</p>:
              rows.length?<ul>{rows.map(row=>record(key,row,page))}</ul>:<p>{t.empty}</p>}
          {latest?.error?<p role="alert">{errorText(latest.error.status,t)}</p>:latest?.items.length>0&&<>
            <h4>{t.dispatchItems} · {t.batch} {rows[0].batch_number}</h4>
            <Grid headers={[t.product,t.shop,t.quantity,t.accepted]} rows={latest.items.map(item=>({
              key:item.id,cells:[item.product_name,item.shop_id,item.quantity_dispatched,
                latest.receipts.find(row=>String(row.delivery_batch_item_id)===String(item.id))?.quantity_accepted]
            }))} empty={t.empty}/>
          </>}
        </section>;
      })}
    </div>}</State>
  </>;
}

function displayValue(key,value,lang) {
  if(key==='status'||key.endsWith('_status'))return portalStatus(value,lang)??'—';
  if(value==null)return '—';
  if(key.endsWith('_at')||key.endsWith('_date')){
    const date=new Date(value);
    if(Number.isFinite(date.getTime()))return date.toLocaleDateString(locale[lang],key==='invoice_date'?{timeZone:'UTC'}:undefined);
  }
  return String(value);
}

function DeliveryProof({id,token,t,language,onUnauthorized}) {
  return <DeliveryProofPanel key={`${id}:${token}`} id={id} token={token} t={t} language={language} onUnauthorized={onUnauthorized} />;
}

function DeliveryProofPanel({id,token,t,language,onUnauthorized}) {
  const [uploaded,setUploaded]=useState(null);
  const [file,setFile]=useState(null);
  const [progress,setProgress]=useState(null);
  const [failure,setFailure]=useState(0);
  const [proofRecheckRequired,setProofRecheckRequired]=useState(false);
  const pending=useRef(null);
  const [downloading,setDownloading]=useState(false);
  const [preview,setPreview]=useState(null);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  useEffect(()=>{
    return ()=>{
      pending.current?.abort();
      pending.current=null;
    };
  },[id,token]);
  const load=useCallback(async signal=>{
    const proof=await getDeliveryProof(id,{token,signal})
      .catch(error=>{if(error.status===404)return false;throw error;});
    if(!signal.aborted)setProofRecheckRequired(false);
    return proof;
  },[id,token]);
  const request=useRequest(load,onUnauthorized,token);
  const report=error=>{if(error.status===401)onUnauthorized(token);else setFailure(error.status||500);};
  async function upload(event) {
    event.preventDefault();
    if(pending.current||!file||proofRecheckRequired||request.loading||request.error)return;
    const controller=new AbortController();
    pending.current=controller;
    setProgress(0);
    setFailure(0);
    try {
      const data=await uploadDeliveryProof(id,file,token,setProgress,controller.signal);
      if(!controller.signal.aborted){setUploaded(data);setFile(null);}
    } catch(error){
      if(controller.signal.aborted)return;
      if(!error.status||error.status<300||error.status===408||error.status===409||error.status>=500) {
        setProofRecheckRequired(true);
      }
      report(error);
    }
    finally{if(pending.current===controller)pending.current=null;if(!controller.signal.aborted)setProgress(null);}
  }
  function cancel() {
    pending.current?.abort();
    pending.current=null;
    if(progress!==null){
      setProofRecheckRequired(true);
      setFile(null);
      request.retry();
    }
    setProgress(null);
    setDownloading(false);
    setFailure(0);
  }
  async function download(proof, view=false) {
    if(pending.current)return;
    const controller=new AbortController();
    pending.current=controller;
    setDownloading(true);
    setFailure(0);
    try {
      const blob=await downloadDeliveryProof(id,token,{signal:controller.signal,proof});
      if(controller.signal.aborted)return;
      const objectUrl=URL.createObjectURL(blob);
      if(view){setPreview(objectUrl);return;}
      const link=document.createElement('a');
      link.href=objectUrl;
      link.download=proof.file_name;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
    } catch(error){if(!controller.signal.aborted)report(error);}
    finally{
      if(pending.current===controller){
        pending.current=null;
        setDownloading(false);
      }
    }
  }
  return <section><h3>{t.proofTitle}</h3>
    {failure!==0&&<p role="alert">{[400,413,415].includes(failure)?t.chooseProof:errorText(failure,t)}{' '}
      <button type="button" onClick={()=>{setFailure(0);setFile(null);setUploaded(null);setPreview(null);request.retry();}}>{t.refreshProof}</button></p>}
    <State request={request} t={t}>{value=>{
      const proof=uploaded||value;
      return proof?<><p>{proof.file_name} · {Math.ceil(Number(proof.file_size_bytes)/1024)} KB · {displayValue('uploaded_at',proof.uploaded_at,language)}</p>
        {uploaded&&<p role="status">{t.proofUploaded}</p>}
        <button type="button" disabled={downloading} onClick={()=>download(proof,true)}>{t.viewProof}</button>
        <button type="button" disabled={downloading} onClick={()=>download(proof)}>{t.downloadProof}</button>
        {downloading&&<p role="status">{t.loading}</p>}
        {preview&&<div><img src={preview} alt={proof.file_name} style={{maxWidth:'100%'}}
          onError={()=>{setPreview(null);setFailure(500);}}/>
          <button type="button" onClick={()=>setPreview(null)}>{t.closeProof}</button></div>}</>:
        <form onSubmit={upload}><label>{t.chooseProof}<input type="file" accept="image/png,image/jpeg" required disabled={progress!==null}
          onChange={event=>setFile(event.target.files[0]??null)}/></label>
          <button type="submit" disabled={!file||progress!==null||proofRecheckRequired}>{t.uploadProof}</button>
          {progress!==null&&<progress aria-label={t.uploading} max={100} value={progress}/>}
        </form>;
    }}</State>
    {(progress!==null||downloading)&&<button type="button" onClick={cancel}>{t.cancelProof}</button>}
  </section>;
}

function RecordDetail({ mode,id,token,onUnauthorized,t,language,go,onReplace }) {
  const load=useCallback(signal=>mode==='invoices' ? getSupplierInvoice(id,{token,signal}) :
    portalGet(mode+'/'+encodeURIComponent(id),{token,signal}),[mode,id,token]);
  const request=useRequest(load,onUnauthorized,token);
  const table=(headers,items,cells)=> <Grid headers={headers} rows={items.map((row,index)=>({key:row.id+'-'+index,cells:cells(row)}))} empty={t.empty}/>;
  return <State request={request} t={t}>{detail=>{
    if(mode==='payments') return <><h3>{detail.payment_number}</h3>{table([t.status,t.date,t.amount,t.paymentMethod,t.publishedAt],[detail],
      row=>[portalStatus(row.payment_status,language),displayValue('payment_date',row.payment_date,language),row.payment_amount,row.payment_method,displayValue('published_at',row.published_at,language)])}
      {detail.invoices?.length>0&&<><h3>{t.invoices}</h3><ul>{detail.invoices.map(row=><li key={row.id}>
        <button type="button" onClick={()=>go('Payment Status',row.id,'INVOICE')}>{row.invoice_number}</button> · {t.allocatedAmount}: {row.allocated_amount??'—'}</li>)}</ul></>}
    </>;
    const header=mode==='deliveries'?detail.batch:detail.invoice;
    return <>
      <h3>{header.invoice_number??header.po_number}</h3>
      <button type="button" onClick={()=>go('Purchase Orders',header.purchase_order_id)}>{t.po} {header.po_number}</button>
      <Grid headers={recordHeaders(mode,t)} rows={[{key:header.id,cells:listFields[mode].map(key=>displayValue(key,header[key],language))}]} empty={t.empty}/>
      {mode==='invoices'?<>
        {header.invoice_status === 'REJECTED' && <p>{detail.version?.rejection_code ? t.rejectionReason + ' — ' + ({INCORRECT_DETAILS:t.incorrect,QUANTITY_MISMATCH:t.quantityMismatch,INVALID_REFERENCE:t.invalidReference,DOCUMENT_REQUIRED:t.documentRequired}[detail.version.rejection_code]??t.rejectionNotesUnavailable) : t.rejectionNotesUnavailable}</p>}
        {detail.version?.supersedes_invoice_id&&<button type="button" onClick={()=>go('Payment Status',detail.version.supersedes_invoice_id,'INVOICE')}>{t.olderInvoice} #{detail.version.supersedes_invoice_id}</button>}
        {detail.version?.replacement_invoice_id&&<button type="button" onClick={()=>go('Payment Status',detail.version.replacement_invoice_id,'INVOICE')}>{t.newerInvoice} #{detail.version.replacement_invoice_id}</button>}
        {detail.version?.can_replace ? <button type="button" onClick={()=>onReplace(header)}>{t.replace}</button> : header.invoice_status==='REJECTED'&&<p>{t.replacementUnavailable}</p>}
        <h3>{t.invoiceItems}</h3>
        {table([t.po,t.invoiceQty,t.unitPrice,t.lineTotal],detail.items,r=>[r.purchase_order_item_id,r.invoiced_quantity,r.unit_price,r.line_total])}
        <InvoiceClarifications key={JSON.stringify([id,token])} invoiceId={id} token={token} onUnauthorized={onUnauthorized} language={language}/>
      </>:<>
        <p>{t.schedule} {header.schedule_number} · {t.deliveryReference} {header.delivery_reference??'—'} · {t.arrival} {displayValue('arrived_at',header.arrived_at,language)}</p>
        <h3>{t.dispatchItems}</h3>
        {table([t.product,t.shop,t.quantity],detail.items,r=>[r.product_name,r.shop_id,r.quantity_dispatched])}
        <h3>{t.receipts}</h3>
        {table([t.reference,t.date,t.status,t.accepted,t.rejected,t.damaged,t.missing],detail.receipts.filter((row,index,rows)=>rows.findIndex(a=>a.id===row.id)===index),
          r=>[r.receipt_number,displayValue('received_at',r.received_at,language),portalStatus(r.receipt_status,language),r.quantity_accepted,r.quantity_rejected,r.quantity_damaged,r.quantity_missing])}
        <h3>{t.discrepancies}</h3>
        {table([t.reference,t.type,t.status],[
          ...detail.receipts.filter(r=>r.discrepancy_id).map(r=>({id:r.discrepancy_id,type:r.discrepancy_type,status:r.discrepancy_status})),
          ...detail.exceptions.map(r=>({id:r.id,type:r.exception_type,status:r.status}))],r=>[r.id,r.type,portalStatus(r.status,language)])}
        <h3>{t.approval}</h3>
        {detail.approvals==null?<p>{t.unavailable}</p>:<Grid headers={[t.reference,t.accepted,t.date]}
          rows={detail.approvals.map(r=>({key:r.receipt_item_id,cells:[r.receipt_item_id,r.approved_quantity,displayValue('approved_at',r.approved_at,language)]}))} empty={t.noApproval}/>}
        <DeliveryProof key={id} id={id} token={token} t={t} language={language} onUnauthorized={onUnauthorized}/>
      </>}
    </>;
  }}</State>;
}

function InvoiceForm({ token,organizationId,onUnauthorized,t,language,onSaved,onView,onBack,poId,predecessor }) {
  const [po,setPo]=useState(poId?String(poId):'');
  const [number,setNumber]=useState('');
  const [date,setDate]=useState('');
  const [quantities,setQuantities]=useState({});
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [review,setReview]=useState(null);
  const [match,setMatch]=useState(null);
  const locked=busy||Boolean(review?.uncertain);
  const write=useRef(null);
  useEffect(()=>()=>write.current?.abort(),[]);
  const list=useCallback(signal=>listPurchaseOrders({token,signal},organizationId),[token,organizationId]);
  const load=useCallback(async signal=>{
    if(!po)return null;
    const lines=await portalGet('purchase-orders/'+encodeURIComponent(po)+'/invoice-eligibility',{token,signal});
    if(!Array.isArray(lines))throw new Error('Invalid invoice eligibility.');
    return {po,lines};
  },[po,token]);
  const orders=useRequest(list,onUnauthorized,token);
  const eligibility=useRequest(load,onUnauthorized,token);
  async function submit(event) {
    event.preventDefault();
    if(write.current||locked||eligibility.loading||eligibility.result?.po!==po)return;
    let body;
    try { body=invoiceBody(number,date,eligibility.result.lines,quantities); }
    catch { setNotice(t.validation);return; }
    const controller=new AbortController();write.current=controller;setBusy(true);setNotice('');setReview(null);setMatch(null);
    try {
      const id=await submitSupplierInvoice(po,predecessor?.id,body,{token,signal:controller.signal});
      if(controller.signal.aborted)return;
      onSaved(id);
    } catch(error) {
      if(controller.signal.aborted)return;
      if(error.status===401)onUnauthorized(token);
      else {
        const uncertain=!error.status||error.status>=500||error.status===408||error.status<300;
        setNotice(uncertain?t.invoiceUnconfirmed:error.status===400?t.validation:errorText(error.status,t));
        if(uncertain||error.status===409)setReview({po,number:body.invoice_number,uncertain});
        if(error.status===409){setQuantities({});eligibility.retry();}
      }
    } finally { write.current=null;if(!controller.signal.aborted)setBusy(false); }
  }
  async function checkInvoice() {
    if(!review||write.current)return;
    const controller=new AbortController();write.current=controller;setBusy(true);setNotice('');setMatch(null);
    try {
      const found=await findSupplierInvoice(review.po,review.number,{token,signal:controller.signal});
      if(!controller.signal.aborted){setMatch(found);if(!found)setNotice(t.invoiceNotFound);}
    } catch(error) {
      if(controller.signal.aborted)return;
      if(error.status===401)onUnauthorized(token);
      else setNotice(errorText(error.status,t));
    } finally {write.current=null;if(!controller.signal.aborted)setBusy(false);}
  }
  return <>
    <button type="button" disabled={busy} onClick={()=>{if(!write.current)onBack();}}>{t.back}</button>
    <h3>{predecessor?t.replace:t.newInvoice}</h3>
    {predecessor&&<p>{t.olderInvoice} — {predecessor.invoice_number}</p>}
    {!predecessor&&<State request={orders} t={t}>{rows=><div><label htmlFor="invoice-order">{t.po}</label>
      <select id="invoice-order" value={po} disabled={locked} onChange={event=>{setPo(event.target.value);setQuantities({});setNotice('');setReview(null);setMatch(null);}}>
        <option value="">{t.selectPo}</option>{rows.map(row=><option key={row.id} value={row.id}>{row.number??row.id}</option>)}
      </select>
    </div>}</State>}
    {notice&&<p role="alert">{notice}</p>}
    {review&&<button type="button" disabled={busy} onClick={checkInvoice}>{t.checkInvoice}</button>}
    {match&&<p role="status">{portalStatus(match.status,language)}{' '}
      <button type="button" onClick={()=>onView(match.id)}>{t.open}</button></p>}
    {po&&<State request={eligibility} t={t}>{({po:loadedPo,lines})=>{
      if(loadedPo!==po)return <p role="status">{t.loading}</p>;
      const eligible=lines.filter(line=>Number(line.remaining_quantity)>0);
      if(!eligible.length)return <p>{t.noEligible}</p>;
      return <form onSubmit={submit}>
        <div className="supplier-operations-controls">
          <label>{t.number}<input required maxLength={100} value={number} disabled={locked} onChange={event=>setNumber(event.target.value)}/></label>
          <label>{t.invoiceDate}<input required type="date" value={date} disabled={locked} onChange={event=>setDate(event.target.value)}/></label>
        </div>
        <Grid headers={[t.product,t.remaining,t.unitPrice,t.invoiceQty]} rows={eligible.map(line=>({key:line.purchase_order_item_id,cells:[
          line.product_name,line.remaining_quantity,line.unit_price,<input aria-label={t.invoiceQty+' '+line.product_name}
            key={line.purchase_order_item_id} inputMode="decimal" value={quantities[line.purchase_order_item_id]??''} disabled={locked}
            onChange={event=>setQuantities({...quantities,[line.purchase_order_item_id]:event.target.value})}/>
        ]}))} empty={t.noEligible}/>
        <button type="submit" disabled={locked}>{busy?t.busy:t.submit}</button>
      </form>;
    }}</State>}
  </>;
}

function Records({ mode,token,organizationId,onUnauthorized,t,language,go,initialId,invoicePo,initialSearch }) {
  const savedList=window.history.state?.supplierRecordLists?.[mode];
  const [filter,setFilter]=useState(()=>savedList?.applied??{...emptyFilters,search:initialSearch??''});
  const [applied,setApplied]=useState(filter);
  const [cursors,setCursors]=useState(()=>savedList?.cursors??[null]);
  const [detail,setDetail]=useState(initialId??null);
  const [create,setCreate]=useState(Boolean(invoicePo));
  const [saved,setSaved]=useState(false);
  const [replacement,setReplacement]=useState(null);
  const load=useCallback(signal=>portalGet(mode,{token,signal},{...applied,before:cursors.at(-1)}),[mode,token,applied,cursors]);
  const request=useRequest(load,onUnauthorized,token);
  function showList(nextFilters,nextCursors) {
    setApplied(nextFilters);
    setCursors(nextCursors);
    const state=window.history.state;
    if(state?.supplierRoute)window.history.replaceState({...state,supplierRecordLists:{
      ...state.supplierRecordLists,[mode]:{applied:nextFilters,cursors:nextCursors}
    }},'');
  }
  if(create||replacement)return <InvoiceForm token={token} organizationId={organizationId} onUnauthorized={onUnauthorized} t={t} language={language}
      onBack={()=>{setCreate(false);setReplacement(null);}}
      onView={id=>{setCreate(false);setReplacement(null);setDetail(id);setSaved(false);request.retry();}}
      poId={replacement?.purchase_order_id??invoicePo} predecessor={replacement} onSaved={id=>{setCreate(false);setReplacement(null);setDetail(id);setSaved(true);request.retry();}}/>;
  if(detail!=null)return <>
    <button type="button" onClick={()=>{setDetail(null);setSaved(false);}}>{t.back}</button>
    {saved&&<p role="status">{t.saved}</p>}
    <RecordDetail mode={mode} id={detail} token={token} onUnauthorized={onUnauthorized} t={t} language={language} go={go} onReplace={setReplacement}/>
  </>;
  const sf = searchFilterCopy[language] || searchFilterCopy.en;
  function clearRecordSearch() {
    setFilter(prev => ({ ...prev, search: '' }));
    if (applied.search) {
      showList({ ...applied, search: '' }, [null]);
    }
  }
  function clearRecordStatus() {
    setFilter(prev => ({ ...prev, status: '' }));
    if (applied.status) {
      showList({ ...applied, status: '' }, [null]);
    }
  }
  function clearRecordFrom() {
    setFilter(prev => ({ ...prev, from: '' }));
    if (applied.from) {
      showList({ ...applied, from: '' }, [null]);
    }
  }
  function clearRecordTo() {
    setFilter(prev => ({ ...prev, to: '' }));
    if (applied.to) {
      showList({ ...applied, to: '' }, [null]);
    }
  }
  function resetAllRecordFilters() {
    setFilter(emptyFilters);
    showList(emptyFilters, [null]);
  }
  function refreshRecords() {
    resetAllRecordFilters();
    request.retry();
  }
  const hasRecordSearch = Boolean(applied.search || filter.search.trim());
  const hasOtherRecordFilters = Boolean(applied.status || applied.from || applied.to);
  const recordActiveFilters = [
    ...(applied.search ? [{
      key: 'search',
      label: `${applied.search}`,
      onRemove: clearRecordSearch,
    }] : []),
    ...(applied.status ? [{
      key: 'status',
      label: `${t.statusCode}: ${applied.status}`,
      onRemove: clearRecordStatus,
    }] : []),
    ...(applied.from ? [{
      key: 'from',
      label: `${t.from}: ${applied.from}`,
      onRemove: clearRecordFrom,
    }] : []),
    ...(applied.to ? [{
      key: 'to',
      label: `${t.to}: ${applied.to}`,
      onRemove: clearRecordTo,
    }] : []),
  ];
  return <>
    {mode==='invoices'&&<button type="button" onClick={()=>setCreate(true)}>{t.newInvoice}</button>}
    <form className="supplier-operations-controls" onSubmit={event=>{
      event.preventDefault();showList({...filter,search:filter.search.trim(),status:filter.status.trim().toUpperCase()},[null]);
    }}>
      <ClearableSearchInput
        value={filter.search}
        maxLength={100}
        placeholder={t.search}
        ariaLabel={t.search}
        language={language}
        onChange={e=>setFilter({...filter,search:e.target.value})}
        onClear={clearRecordSearch}
      />
      <label>{t.statusCode}
        <ClearableSearchInput
          type="text"
          maxLength={30}
          value={filter.status}
          ariaLabel={t.statusCode}
          clearAriaLabel={`${sf.removeFilter}: ${t.statusCode}`}
          language={language}
          onChange={e=>setFilter({...filter,status:e.target.value})}
          onClear={clearRecordStatus}
        />
      </label>
      <DateFilters fields={filter} setFields={setFilter} t={t} language={language} onClearFrom={clearRecordFrom} onClearTo={clearRecordTo} />
      <button type="submit">{t.filter}</button>
      <button type="button" className="sw-refresh-btn" onClick={refreshRecords}>{sf.refresh}</button>
    </form>
    <ActiveFilterChips filters={recordActiveFilters} onResetAll={resetAllRecordFilters} language={language} />
    <State request={request} t={t}>{({items,next_cursor})=><>
      <Grid headers={[...recordHeaders(mode,t),t.actions]} rows={items.map(row=>({key:row.id,cells:[
        ...listFields[mode].map(key=>displayValue(key,row[key],language)),<button type="button" key="open"
          onClick={()=>setDetail(row.id)}>{t.open}</button>
      ]}))} empty={t.empty}/>
      {items.length === 0 && (hasRecordSearch || hasOtherRecordFilters) && (
        <EmptyFilterActions
          hasSearch={hasRecordSearch}
          hasFilters={hasOtherRecordFilters}
          onClearSearch={clearRecordSearch}
          onResetFilters={resetAllRecordFilters}
          language={language}
        />
      )}
      <div className="supplier-operations-controls">
        {cursors.length>1&&<button type="button" onClick={()=>showList(applied,cursors.slice(0,-1))}>{t.previous}</button>}
        {next_cursor&&<button type="button" onClick={()=>showList(applied,[...cursors,next_cursor])}>{t.next}</button>}
      </div>
    </>}</State>
  </>;
}

function Notifications({ token,onUnauthorized,t,language,go }) {
  const [page,setPage]=useState(1);
  const [unread,setUnread]=useState('');
  const [notice,setNotice]=useState(null);
  const [busy,setBusy]=useState(false);
  const [refreshRequired,setRefreshRequired]=useState(false);
  const pending=useRef(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const load=useCallback(async signal=>{
    const result=await listSupplierNotifications({token,signal},{page,unread});
    if(!signal.aborted)setRefreshRequired(false);
    return result;
  },[page,unread,token]);
  const request=useRequest(load,onUnauthorized,token);
  const dateTime=new Intl.DateTimeFormat(locale[language],{dateStyle:'medium',timeStyle:'short'});
  const timestamp=value=>value && Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) : '—';
  const locked=busy||request.loading||refreshRequired;
  function refresh() {
    if(pending.current)return;
    setRefreshRequired(true);
    if(refreshRequired) {
      if(unread && page>1)setPage(1);
      else request.retry();
      return;
    }
    if(unread || page>1) {
      setUnread('');
      setPage(1);
    } else {
      request.retry();
    }
  }
  async function toggle(row) {
    if(pending.current||locked)return;
    const controller=new AbortController();pending.current=controller;setBusy(true);setNotice(null);
    try {
      await setSupplierNotificationRead(row,!row.read_at,{token,signal:controller.signal});
      if(!controller.signal.aborted){
        setNotice({text:t.updated});
        setRefreshRequired(true);
        if(unread && page>1)setPage(1);
        else request.retry();
      }
    } catch(error) {
      if(controller.signal.aborted)return;
      if(error.status===401)onUnauthorized(token);
      else {
        const uncertain=!error.status||error.status<300||error.status===408||error.status>=500;
        if(uncertain||error.status===404||error.status===409)setRefreshRequired(true);
        setNotice({error:true,text:uncertain?t.notificationUnconfirmed:errorText(error.status,t)});
      }
    } finally {pending.current=null;if(!controller.signal.aborted)setBusy(false);}
  }
  const link=(row)=>{
    const pages={RFQ:'Quotation Requests',PO:'Purchase Orders',DELIVERY:'Delivery Management',PAYMENT:'Payment Status'};
    go(pages[row.event_type],row.entity_id,row.event_type);
  };
  return <>
    <label>{t.status}<select value={unread} disabled={locked} onChange={event=>{
      setRefreshRequired(true);setNotice(null);setUnread(event.target.value);setPage(1);
    }}>
      <option value="">{t.all}</option><option value="true">{t.unread}</option><option value="false">{t.read}</option>
    </select></label>
    <button type="button" disabled={busy||request.loading} onClick={()=>{setNotice(null);refresh();}}>{t.refreshNotifications}</button>
    <ActiveFilterChips
      filters={unread ? [{
        key: 'unread',
        label: `${t.status}: ${unread === 'true' ? t.unread : t.read}`,
        onRemove: () => {
          setRefreshRequired(true);
          setNotice(null);
          setUnread('');
          setPage(1);
        },
      }] : []}
      language={language}
      disabled={locked}
    />
    {notice&&<p role={notice.error?'alert':'status'}>{notice.text}</p>}
    {page>1&&<button type="button" disabled={busy||request.loading} onClick={()=>{setRefreshRequired(true);setPage(page-1);}}>{t.previous}</button>}
    <State request={request} t={t}>{({items,next_page})=><>
      <Grid headers={[t.type,t.reference,t.date,t.status,t.actions]} rows={items.map(row=>({key:row.event_type+row.entity_id,cells:[
        t[typeLabels[row.event_type]],row.reference,timestamp(row.event_at),row.read_at?t.read:t.unread,
        <div className="supplier-operations-controls"><button type="button" onClick={()=>link(row)}>{t.open}</button>
          <button type="button" disabled={locked} onClick={()=>toggle(row)}>{row.read_at?t.markUnread:t.markRead}</button></div>
      ]}))} empty={t.empty}/>
      {items.length === 0 && unread && (
        <EmptyFilterActions
          hasFilters={true}
          onResetFilters={() => {
            setRefreshRequired(true);
            setNotice(null);
            setUnread('');
            setPage(1);
          }}
          language={language}
          disabled={locked}
        />
      )}
      <div className="supplier-operations-controls">
        {next_page&&next_page<=9999&&<button type="button" disabled={locked} onClick={()=>{setRefreshRequired(true);setPage(next_page);}}>{t.next}</button>}
      </div>
    </>}</State>
  </>;
}

export default function SupplierOperations({ mode,title,language='en',token,onUnauthorized,organizationId,go,initialId,initialType,dispatch }) {
  const t={...portalLabels(language),...(completionLabels[language]??completionLabels.en)};
  const [tab,setTab]=useState(mode==='finance'?(initialType==='PAYMENT'?'payments':'invoices'):mode);
  const [dashboardRefresh,setDashboardRefresh]=useState(0);
  const summary=mode==='dashboard'||mode==='reports';
  return <section className="po-page supplier-operations">
    <h2>{title||t[mode]}</h2>
    {mode==='deliveries'&&<button type="button" onClick={dispatch}>{t.dispatch}</button>}
    {mode==='finance'&&<nav className="supplier-operations-controls" aria-label={t.eligibility}>
      {['invoices','payments'].map(value=><button key={value} type="button" aria-pressed={tab===value}
        onClick={()=>setTab(value)}>{t[value]}</button>)}
    </nav>}
    {summary?<>{mode==='dashboard'&&<Dashboard key={token} token={token} organizationId={organizationId}
      onUnauthorized={onUnauthorized} t={t} language={language} go={go} onRefresh={()=>setDashboardRefresh(value=>value+1)}/>}
      <Summary key={dashboardRefresh} mode={mode} token={token} onUnauthorized={onUnauthorized} t={t} language={language}/></>:mode==='notifications'?
      <Notifications key={token} token={token} onUnauthorized={onUnauthorized} t={t} language={language} go={go}/>:
      <Records key={tab} mode={tab} token={token} organizationId={organizationId} onUnauthorized={onUnauthorized} t={t}
        language={language} go={go} initialId={mode==='finance' ? ((tab==='payments'&&initialType==='PAYMENT')||(tab==='invoices'&&initialType==='INVOICE')?initialId:null) : initialType==='PO_REFERENCE'?null:initialId}
        initialSearch={initialType==='PO_REFERENCE'?initialId:null}
        invoicePo={mode==='finance'&&tab==='invoices'&&initialType==='INVOICE_FORM'?initialId:null}/>}
  </section>;
}
