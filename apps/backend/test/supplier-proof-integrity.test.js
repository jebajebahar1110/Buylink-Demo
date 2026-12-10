'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const db = require('../models');
const proof = require('../src/services/supplierDeliveryProof.service');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jttkAAAAASUVORK5CYII=', 'base64');

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'buylink-proof-test-'));
  const previous = process.env.SUPPLIER_PROOF_DIRECTORY;
  process.env.SUPPLIER_PROOF_DIRECTORY = root;
  t.after(async () => {
    if (previous === undefined) delete process.env.SUPPLIER_PROOF_DIRECTORY;
    else process.env.SUPPLIER_PROOF_DIRECTORY = previous;
    for (const name of await fs.readdir(root)) await fs.unlink(path.join(root, name));
    await fs.rmdir(root);
  });
  const state = { row: null, pending: null, authorized: true, failure: null };
  const req = {
    params: { id: '11' }, supplierUser: { id: '1', supplier_organization_id: '2' }, body: png,
    get: name => name === 'Content-Type' ? 'image/png' : '../proof.png'
  };
  t.mock.method(db.sequelize, 'transaction', async cb => {
    const data = await cb({});
    if (state.pending) {
      state.row = state.pending;
      state.pending = null;
    }
    if (state.failure === 'ack') throw new Error('fixture commit acknowledgement failure');
    return data;
  });
  t.mock.method(db.sequelize, 'query', async (sql, { replacements }) => {
    assert.equal(replacements.id, '11');
    if (sql.startsWith('SELECT')) {
      assert.match(sql, /po.supplier_organization_id=:org/);
      if (!state.authorized || replacements.org !== '2') return [];
      return sql.startsWith('SELECT b.id') ? [{ id: '11' }] : state.row ? [state.row] : [];
    }
    assert.match(sql, /INSERT INTO supplier_delivery_proofs/);
    if (state.failure === 'link') throw new Error('fixture link failure');
    return [];
  });
  const create = t.mock.method(db.FileMetadata, 'create', async values => {
    state.pending = { id: '8', ...values, uploaded_at: 'fixture' };
    return state.pending;
  });
  t.mock.method(db.AuditLogs, 'create', async () => {});
  return { root, req, state, create };
}

test('retry only reports an identical proof when scoped stored bytes match', async t => {
  const { root, req, state, create } = await fixture(t);
  const saved = await proof.uploadProof(req);
  const file = path.join(root, state.row.stored_file_name);
  assert.equal(saved.file_name, 'proof.png');
  assert.deepEqual(await proof.uploadProof(req), saved);
  await fs.writeFile(file, Buffer.alloc(png.length));
  await assert.rejects(proof.uploadProof(req), { statusCode: 503 });
  await fs.unlink(file);
  await assert.rejects(proof.uploadProof(req), { statusCode: 503 });
  assert.equal(create.mock.callCount(), 1);
  assert.deepEqual(await fs.readdir(root), []);
});

test('pre-commit link failure removes only the newly staged proof', async t => {
  const { root, req, state } = await fixture(t);
  await fs.writeFile(path.join(root, 'unrelated-fixture'), 'retain');
  state.failure = 'link';
  await assert.rejects(proof.uploadProof(req), /fixture link failure/);
  assert.equal(state.row, null);
  assert.deepEqual(await fs.readdir(root), ['unrelated-fixture']);
});

test('uncertain commit preserves bytes for same-content retry and denies other suppliers', async t => {
  const { root, req, state, create } = await fixture(t);
  state.failure = 'ack';
  await assert.rejects(proof.uploadProof(req), /fixture commit acknowledgement failure/);
  assert.deepEqual(await fs.readdir(root), [state.row.stored_file_name]);
  state.failure = null;
  const foreign = { ...req, supplierUser: { id: '3', supplier_organization_id: '4' } };
  await assert.rejects(proof.uploadProof(foreign), { statusCode: 404 });
  await assert.rejects(proof.downloadProof(foreign, {}), { statusCode: 404 });
  assert.equal((await proof.uploadProof(req)).file_name, 'proof.png');
  assert.equal(create.mock.callCount(), 1);
});
