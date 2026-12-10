import { getApiBaseUrl } from '../config/apiConfig.js';
import { ApiError, apiRequest } from './apiClient.js';

export function portalGet(path, options, filters = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value != null && value !== '') query.set(key, value);
  }
  return apiRequest('/supplier/' + path + (query.size ? '?' + query : ''), options);
}

export function portalWrite(path, method, body, options) {
  return apiRequest('/supplier/' + path, { ...options, method, body });
}

const notificationTypes = new Set(['RFQ','PO','DELIVERY','PAYMENT']);

function notificationKey(row) {
  if (!notificationTypes.has(row?.event_type) || !/^[1-9]\d*$/.test(String(row.entity_id)) ||
      (typeof row.entity_id === 'number' && !Number.isSafeInteger(row.entity_id))) {
    throw new ApiError('Invalid notification reference.');
  }
  return row.event_type + '/' + row.entity_id;
}

function readState(row) {
  if (row.read_at === null) return false;
  if (typeof row.read_at === 'string' && Number.isFinite(Date.parse(row.read_at))) return true;
  throw new ApiError('Invalid notification read state.');
}

export async function listSupplierNotifications(options, {page,unread}) {
  const data = await portalGet('notifications',options,{page,unread});
  if (!Array.isArray(data?.items) || (data.next_page !== null && data.next_page !== page+1)) {
    throw new ApiError('Invalid notification page.');
  }
  const keys = new Set();
  for (const row of data.items) {
    const key = notificationKey(row);
    const read = readState(row);
    if (keys.has(key) || (unread === 'true' && read) || (unread === 'false' && !read)) {
      throw new ApiError('Unexpected notification on this page.');
    }
    keys.add(key);
  }
  return data;
}

export async function setSupplierNotificationRead(row, read, options) {
  const key = notificationKey(row);
  if (typeof read !== 'boolean') throw new ApiError('Invalid notification read state.');
  const result = await portalWrite('notifications/'+key,'PATCH',{read},options);
  if (notificationKey(result) !== key || readState(result) !== read) {
    throw new ApiError('Notification update was not confirmed.');
  }
  return result;
}

function invoiceId(value) {
  if (!/^[1-9]\d*$/.test(String(value)) || (typeof value === 'number' && !Number.isSafeInteger(value))) {
    throw new ApiError('Invalid invoice identifier.');
  }
  return String(value);
}

export async function getSupplierInvoice(id, options) {
  const key = invoiceId(id);
  const detail = await portalGet('invoices/' + key, options);
  if (invoiceId(detail?.invoice?.id) !== key || !Array.isArray(detail.items)) {
    throw new ApiError('Invalid invoice details.');
  }
  return detail;
}

export async function submitSupplierInvoice(po, predecessor, body, options) {
  const orderId = invoiceId(po);
  const endpoint = predecessor == null ? 'purchase-orders/' + orderId + '/invoices' :
    'invoices/' + invoiceId(predecessor) + '/replacement';
  const {invoice} = await portalWrite(endpoint,'POST',body,options) ?? {};
  if (invoiceId(invoice?.purchase_order_id) !== orderId || invoice.invoice_number !== body.invoice_number ||
      invoice.invoice_status !== 'SUBMITTED' ||
      (predecessor != null && invoiceId(invoice.supersedes_invoice_id) !== invoiceId(predecessor))) {
    throw new ApiError('Invoice submission was not confirmed.');
  }
  return invoiceId(invoice.id);
}

export async function findSupplierInvoice(po, number, options) {
  const orderId = invoiceId(po);
  const cursors = new Set();
  let before;
  do {
    const page = await portalGet('invoices', options, {search:number,before,limit:50});
    if (!Array.isArray(page?.items)) throw new ApiError('Invalid invoice list.');
    const match = page.items.find(row => row.invoice_number === number && invoiceId(row.purchase_order_id) === orderId);
    if (match) return { id:invoiceId(match.id), status:match.invoice_status };
    before = page.next_cursor == null ? null : invoiceId(page.next_cursor);
    if (before && cursors.has(before)) throw new ApiError('Invalid invoice cursor.');
    cursors.add(before);
  } while (before);
  return null;
}


const proofTypes = ['image/png','image/jpeg'];
const proofLimit = 5 * 1024 * 1024;

function proofMetadata(data) {
  const size = Number(data?.file_size_bytes);
  if (typeof data?.file_name !== 'string' || !data.file_name.trim() ||
      !proofTypes.includes(data.mime_type) || !Number.isSafeInteger(size) || size < 1 || size > proofLimit) {
    throw new ApiError('Invalid proof metadata.');
  }
  return data;
}

export async function getDeliveryProof(id, options) {
  return proofMetadata(await portalGet('deliveries/' + encodeURIComponent(id) + '/proof', options));
}

export async function downloadDeliveryProof(id, token, { signal, baseUrl, proof } = {}) {
  const response = await fetch(getApiBaseUrl(baseUrl) + '/supplier/deliveries/' + encodeURIComponent(id) + '/proof/download', {
    headers: { Authorization: 'Bearer ' + token }, credentials: 'omit', signal,
  });
  if (!response.ok) {
    throw new ApiError('Proof download failed.', response.status);
  }
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const blob = await response.blob();
  const header = new Uint8Array(await blob.slice(0,8).arrayBuffer());
  const signature = type==='image/png' ? [137,80,78,71,13,10,26,10] : [255,216,255];
  if (!proofTypes.includes(type) || blob.size > proofLimit ||
      !signature.every((byte,index)=>header[index]===byte) ||
      (proof && (type!==proof.mime_type || blob.size!==Number(proof.file_size_bytes)))) {
    throw new ApiError('Invalid proof download.');
  }
  return blob;
}

export function uploadDeliveryProof(id, file, token, onProgress, signal, { baseUrl } = {}) {
  if (!file || !proofTypes.includes(file.type) || !file.size || file.size > proofLimit) {
    return Promise.reject(new ApiError('Invalid proof file.', 400));
  }
  return new Promise((resolve,reject) => {
    const request = new XMLHttpRequest();
    request.open('POST',getApiBaseUrl(baseUrl)+'/supplier/deliveries/'+encodeURIComponent(id)+'/proof');
    request.setRequestHeader('Authorization','Bearer '+token);
    request.setRequestHeader('Content-Type',file.type);
    request.setRequestHeader('X-Proof-Filename',encodeURIComponent(file.name));
    request.responseType='json';
    request.timeout=30000;
    const abort=()=>request.abort();
    if(signal?.aborted){reject(new ApiError('Upload cancelled.'));return;}
    signal?.addEventListener('abort',abort,{once:true});
    request.upload.onprogress=event=>{
      if(!signal?.aborted && event.lengthComputable && event.total>0)onProgress?.(Math.round(event.loaded*100/event.total));
    };
    request.onload=()=>{
      if(request.status>=200&&request.status<300&&request.response?.success===true){
        try { resolve(proofMetadata(request.response.data)); }
        catch(error) { reject(error); }
      } else reject(new ApiError('Proof upload was not confirmed.',request.status));
    };
    request.onerror=request.ontimeout=request.onabort=()=>reject(new ApiError('Proof upload was not confirmed.'));
    request.onloadend=()=>signal?.removeEventListener('abort',abort);
    request.send(file);
  });
}

function fixed(value, scale, digits) {
  const text = String(value ?? '').trim();
  const match = new RegExp('^(\\d{1,'+digits+'})(?:\\.(\\d{1,'+scale+'}))?$').exec(text);
  if (!match) throw new Error('Invalid decimal.');
  return BigInt(match[1] + (match[2] || '').padEnd(scale,'0'));
}

function render(value, scale) {
  const digits = String(value).padStart(scale+1,'0');
  return digits.slice(0,-scale) + '.' + digits.slice(-scale);
}

export function invoiceBody(number, date, lines, quantities) {
  const invoice_number = number.trim();
  if (!invoice_number || invoice_number.length > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) throw new Error('Invalid invoice header.');
  let subtotal = 0n;
  const items = lines.flatMap(line => {
    const id = String(line.purchase_order_item_id);
    const raw = quantities[id]?.trim();
    if (!raw) return [];
    const qty = fixed(raw,3,9);
    if (!qty || qty > fixed(line.remaining_quantity,3,9)) throw new Error('Invalid invoice quantity.');
    const unit = fixed(line.unit_price,2,13);
    const total = (qty*unit+500n)/1000n;
    subtotal += total;
    if (subtotal > 999999999999999n) throw new Error('Invoice exceeds the supported amount.');
    return [{ purchase_order_item_id:id, invoiced_quantity:render(qty,3), unit_price:render(unit,2), line_total:render(total,2) }];
  });
  if (!items.length) throw new Error('At least one line is required.');
  return { invoice_number, invoice_date:date, invoice_subtotal:render(subtotal,2), invoice_total:render(subtotal,2), items };
}

export function reportCsv(groups) {
  const quote = value => '"' + String(value ?? '').replace(/"/g,'""').replace(/^[=+\-@]/,"'$&") + '"';
  return [['group','status','count','amount_lkr'], ...Object.entries(groups).flatMap(([key,group]) =>
    group.available ? group.rows.map(row => [key,row.status,row.total,row.amount]) : [])].map(row=>row.map(quote).join(',')).join('\r\n');
}

export async function listInvoiceClarifications(id, options) {
  const invoice = invoiceId(id);
  const rows = await portalGet('invoices/' + invoice + '/clarifications', options);
  if (!Array.isArray(rows) || rows.some(row => invoiceId(row.id) !== String(row.id) ||
    String(row.invoice_id) !== invoice || !Array.isArray(row.lines) || !Array.isArray(row.actions))) {
    throw new ApiError('Invalid clarification list.');
  }
  return rows;
}

export function acknowledgeInvoiceClarification(invoice, clarification, options) {
  return portalWrite('invoices/' + invoiceId(invoice) + '/clarifications/' + invoiceId(clarification) +
    '/acknowledge', 'POST', {}, options);
}

export function respondToInvoiceClarification(invoice, clarification, body, key, options) {
  return portalWrite('invoices/' + invoiceId(invoice) + '/clarifications/' + invoiceId(clarification) +
    '/responses', 'POST', body, { ...options, idempotencyKey: key });
}

