'use strict';
require('dotenv').config();
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const app = require('../src/app');
const db = require('../models');

const ledger = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'buylink-batch5-provision-ledger.json'), 'utf8'));
const { password } = JSON.parse(fs.readFileSync(ledger.credentialsPath, 'utf8'));
const evidence = [];

async function main() {
  assert.equal(process.env.DB_HOST, '127.0.0.1');
  assert.equal(process.env.DB_PORT, '3307');
  assert.equal(process.env.DB_NAME, 'buylink_db');
  const [identity] = await db.sequelize.query('SELECT DATABASE() db, @@port port, CURRENT_USER() account');
  assert.equal(identity[0].db, 'buylink_db');
  assert.equal(Number(identity[0].port), 3307);
  assert.match(identity[0].account, /^buylink_dev@/);

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function call(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json();
    evidence.push({ method, url, status: response.status, success: data.success, total: data.data?.pagination?.total, items: data.data?.items?.map(item => ({ id: item.id, amount: item.payment_amount, status: item.verification_status })) });
    return { status: response.status, data };
  }

  try {
    const auth = {};
    for (const label of ['a', 'b']) {
      const account = ledger.accounts.find(a => a.role === 'FINANCE_OFFICER' && a.email.includes(`_${label}_`));
      const response = await call('POST', '/auth/login', null, { email: account.email, password });
      assert.equal(response.status, 200);
      auth[label] = response.data.data.token;
    }
    const admin = ledger.accounts.find(a => a.role === 'ASSOCIATION_ADMIN' && a.email.includes('_a_'));
    const adminLogin = await call('POST', '/auth/login', null, { email: admin.email, password });
    assert.equal(adminLogin.status, 200);

    const page1 = await call('GET', '/finance/shop-payments?limit=1&offset=0', auth.a);
    assert.equal(page1.status, 200);
    assert.equal(page1.data.data.pagination.total, 2);
    assert.equal(page1.data.data.pagination.limit, 1);
    assert.equal(page1.data.data.items.length, 1);
    assert.equal(String(page1.data.data.items[0].id), '2');
    assert.equal(String(page1.data.data.items[0].payment_amount), '775.25');
    assert.equal(page1.data.data.items[0].verification_status, 'VERIFIED');

    const page2 = await call('GET', '/finance/shop-payments?limit=1&offset=1', auth.a);
    assert.equal(page2.status, 200);
    assert.equal(page2.data.data.pagination.total, 2);
    assert.equal(page2.data.data.items.length, 1);
    assert.equal(String(page2.data.data.items[0].id), '1');
    assert.equal(Number(page2.data.data.items[0].payment_amount), 1234.5);
    assert.equal(page2.data.data.items[0].verification_status, 'PENDING');

    const filtered = await call('GET', '/finance/shop-payments?limit=10&offset=0&verification_status=PENDING', auth.a);
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.data.pagination.total, 1);
    assert.equal(filtered.data.data.items[0].verification_status, 'PENDING');

    const associationB = await call('GET', '/finance/shop-payments?limit=10&offset=0', auth.b);
    assert.equal(associationB.status, 200);
    assert.equal(associationB.data.data.pagination.total, 1);
    assert.equal(String(associationB.data.data.items[0].id), '3');
    const denied = await call('GET', '/finance/shop-payments?limit=10&offset=0', adminLogin.data.data.token);
    assert.equal(denied.status, 403);

    const supplierList = await call('GET', '/finance/supplier-payments?limit=1&offset=0', auth.a);
    assert.equal(supplierList.status, 200);
    assert.equal(supplierList.data.data.pagination.total, 0);
    fs.writeFileSync(path.join(os.tmpdir(), 'buylink-batch5-finance-evidence.json'), JSON.stringify(evidence, null, 2));
    console.log({ result: 'PASS', populatedShopPaymentPages: 3, crossAssociation: 'PASS', unauthorizedRole: 'PASS', supplierPaymentList: 'EMPTY; no commercial invoice chain fixture' });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.sequelize.close());
