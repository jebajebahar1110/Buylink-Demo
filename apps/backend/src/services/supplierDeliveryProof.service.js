'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const db = require('../../models');
const { sql } = require('./supplierOperations.service');
const { fail, recordId } = require('./financeValues');

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const PNG = Buffer.from('89504e470d0a1a0a','hex');
const JPEG = Buffer.from('ffd8ff','hex');
const mediaTypes = new Map([['image/png','.png'],['image/jpeg','.jpg']]);

function proofInput(body, contentType, encodedName) {
  if (!Buffer.isBuffer(body) || !body.length) fail('Proof file is required.');
  if (body.length > MAX_PROOF_BYTES) fail('Proof exceeds the upload limit.',413);
  const png = body.length >= 45 && body.subarray(0,8).equals(PNG) &&
    body.readUInt32BE(8) === 13 && body.toString('ascii',12,16)==='IHDR' &&
    body.readUInt32BE(body.length-12) === 0 && body.toString('ascii',body.length-8,body.length-4)==='IEND';
  const jpeg = body.length >= 12 && body.subarray(0,3).equals(JPEG) && body.readUInt16BE(body.length-2)===0xffd9;
  const type = png ? 'image/png' : jpeg ? 'image/jpeg' : null;
  if (!type || type !== contentType) fail('Only PNG or JPEG images matching their declared type are supported.',415);
  const extension = mediaTypes.get(type);
  let name;
  try { name = decodeURIComponent(encodedName || 'proof'); } catch { fail('Invalid proof file name.'); }
  name = name.split(/[\\/]/).at(-1).replace(/\.[^.]*$/,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,90) || 'proof';
  return { name:name+extension, type, extension, hash:crypto.createHash('sha256').update(body).digest('hex') };
}

function storage(name) {
  if (!/^[0-9a-f-]{36}\.(png|jpg)$/.test(name)) fail('Proof file unavailable.',404);
  // Only local development uses the per-user default. Deployments must supply a private mounted storage directory.
  const root = process.env.SUPPLIER_PROOF_DIRECTORY ||
    (process.env.NODE_ENV === 'development' && path.join(process.env.LOCALAPPDATA || os.homedir(),'BuyLink','supplier-proofs'));
  if (!root || !path.isAbsolute(root)) fail('Proof storage is unavailable.',503);
  return { root, file:path.join(root,name) };
}

async function isPrivateStorageRoot(root) {
  const dir=await fs.lstat(root);
  return dir.isDirectory() && !dir.isSymbolicLink() &&
    (process.platform==='win32' || (dir.mode & 0o077)===0);
}

const joins = ' FROM delivery_batches b JOIN delivery_schedules s ON s.id=b.delivery_schedule_id' +
  ' JOIN purchase_orders po ON po.id=s.purchase_order_id AND po.supplier_organization_id=s.supplier_organization_id';
const supplierScope = " WHERE b.id=:id AND po.status='ISSUED' AND po.supplier_organization_id=:org";
const payload = row => ({ file_name:row.original_file_name,mime_type:row.mime_type,
  file_size_bytes:row.file_size_bytes,uploaded_at:row.uploaded_at });

function queryScope(req, association) {
  const id=recordId(req.params.id);
  if (!association) return { joins, where:supplierScope,q:{id,org:recordId(req.supplierUser.supplier_organization_id)} };
  return { joins:joins+' JOIN rfqs r ON r.id=po.rfq_id JOIN purchasing_cycles c ON c.id=r.purchasing_cycle_id JOIN areas a ON a.id=c.area_id',
    where:" WHERE b.id=:id AND po.status='ISSUED' AND a.association_id=:association",
    q:{id,association:recordId(req.accessScope.associationId)} };
}

async function lookup({ joins,where,q }, transaction) {
  const [row] = await sql('SELECT m.original_file_name,m.stored_file_name,m.mime_type,m.file_size_bytes,m.uploaded_at,m.checksum' +
    joins+' JOIN supplier_delivery_proofs p ON p.delivery_batch_id=b.id' +
    " JOIN file_metadata m ON m.id=p.file_metadata_id AND m.storage_provider='SUPPLIER_PROOF' AND m.upload_status='ACTIVE'"+where,q,transaction);
  return row;
}

async function uploadProof(req) {
  const scope = queryScope(req,false);
  const input = proofInput(req.body,req.get('Content-Type'),req.get('X-Proof-Filename'));
  const key=crypto.randomUUID()+input.extension;
  const location=storage(key);
  let created=false, prepared=false;
  try {
    return await db.sequelize.transaction(async transaction => {
      const [batch]=await sql('SELECT b.id'+joins+supplierScope+" AND b.dispatched_at IS NOT NULL FOR UPDATE",scope.q,transaction);
      if (!batch) fail('Delivery not found.',404);
      const existing=await lookup(scope,transaction);
      if (existing) {
        if (existing.checksum===input.hash) {
          try { await readProofBytes(existing); }
          catch (error) {
            if (error.statusCode===404) fail('Stored proof is unavailable. Contact support before retrying.',503);
            throw error;
          }
          return payload(existing);
        }
        fail('This delivery already has a proof file.',409);
      }
      try {
        await fs.mkdir(location.root,{recursive:true,mode:0o700});
        if (!await isPrivateStorageRoot(location.root)) fail('Proof storage is unavailable.',503);
        const handle=await fs.open(location.file,'wx',0o600);
        created=true;
        try { await handle.writeFile(req.body); await handle.sync(); } finally { await handle.close(); }
      } catch { fail('Proof storage is unavailable.',503); }
      const record=await db.FileMetadata.create({original_file_name:input.name,stored_file_name:key,
        storage_path:key,storage_provider:'SUPPLIER_PROOF',mime_type:input.type,file_extension:input.extension.slice(1),
        file_size_bytes:req.body.length,checksum:input.hash}, {transaction});
      const replacements={...scope.q,file:recordId(record.id),user:recordId(req.supplierUser.id)};
      await db.sequelize.query('INSERT INTO supplier_delivery_proofs (delivery_batch_id,file_metadata_id,supplier_user_id) VALUES (:id,:file,:user)',{replacements,transaction});
      await db.AuditLogs.create({action:'SUPPLIER_DELIVERY_PROOF_UPLOADED',entity_type:'delivery_batch',
        entity_id:scope.q.id,new_values:JSON.stringify({file_id:replacements.file,supplier_user_id:replacements.user})},{transaction});
      prepared=true;
      return payload(record);
    });
  } catch (error) {
    if (created && !prepared) await fs.unlink(location.file).catch(() => {});
    // A commit acknowledgement failure can leave an orphan. Never remove a file a committed row may reference.
    throw error;
  }
}

async function proofMetadata(req) {
  const result=await lookup(queryScope(req,false));
  if (!result) fail('Proof file unavailable.',404);
  return payload(result);
}

async function readProofBytes(row) {
  if (!row || !mediaTypes.has(row.mime_type) || !/^[A-Za-z0-9_-]+\.(png|jpg)$/.test(row.original_file_name)) fail('Proof file unavailable.',404);
  const { root,file }=storage(row.stored_file_name);
  try {
    if (!await isPrivateStorageRoot(root)) fail('Proof file unavailable.',404);
    const info=await fs.lstat(file);
    if (!info.isFile()||info.isSymbolicLink()||info.size!==Number(row.file_size_bytes)||info.size>MAX_PROOF_BYTES) fail('Proof file unavailable.',404);
    const data=await fs.readFile(file);
    if (crypto.createHash('sha256').update(data).digest('hex')!==row.checksum) fail('Proof file unavailable.',404);
    return data;
  } catch (error) {
    if (error.code==='ENOENT') fail('Proof file unavailable.',404);
    throw error;
  }
}

async function downloadProof(req,res,association=false) {
  const row=await lookup(queryScope(req,association));
  const data=await readProofBytes(row);
  return res.set('Cache-Control','private, no-store').attachment(row.original_file_name).type(row.mime_type).send(data);
}

module.exports={MAX_PROOF_BYTES,mediaTypes,proofInput,uploadProof,proofMetadata,downloadProof};
