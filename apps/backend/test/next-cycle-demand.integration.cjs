'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');

test('next-cycle demand through official request and consolidation', {
  skip: process.env.BUYLINK_NEXT_CYCLE_TEST !== '1'
}, async t => {
  assert.equal(process.env.DB_HOST, '127.0.0.1');
  assert.equal(process.env.DB_PORT, '55239');
  assert.equal(process.env.DB_NAME, 'buylink_next_cycle_test');
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  const db = require('../models');
  const { isOpen } = require('../src/services/nextCycleDemand.service');
  t.after(() => db.sequelize.close());

  const [[identity]] = await db.sequelize.query('SELECT @@port AS port, DATABASE() AS name');
  assert.equal(Number(identity.port), 55239);
  assert.equal(identity.name, 'buylink_next_cycle_test');
  const migration = require('../migrations/20261203130000-create-next-cycle-demand');
  const query = db.sequelize.getQueryInterface();
  if (!await query.tableExists('next_cycle_demands')) await migration.up(query, db.Sequelize);
  const suffix = randomUUID().slice(0, 8);
  const association = await db.Associations.create({ association_code: suffix, association_name: 'Synthetic Association' });
  const area = await db.Areas.create({ association_id: association.id, area_code: suffix, area_name: 'Synthetic Area' });
  const password = randomBytes(16).toString('hex');
  const password_hash = await require('bcryptjs').hash(password, 4);
  const [ownerRole] = await db.Roles.findOrCreate({
    where: { role_code: 'SHOP_OWNER' }, defaults: { role_name: 'Shop Owner' }
  });
  const [officerRole] = await db.Roles.findOrCreate({
    where: { role_code: 'PURCHASING_OFFICER' }, defaults: { role_name: 'Purchasing Officer' }
  });
  for (const [role, codes] of [
    [ownerRole, ['shop.requests.create', 'shop.requests.read', 'shop.requests.update', 'shop.profile.read']],
    [officerRole, ['consolidation.manage', 'purchase_requests.view', 'purchase_requests.review', 'areas.view', 'rfq.manage']]
  ]) {
    for (const code of codes) {
      const [permission] = await db.Permissions.findOrCreate({
        where: { permission_code: code }, defaults: { permission_name: code, module_name: 'purchasing' }
      });
      await db.RolePermissions.findOrCreate({ where: { role_id: role.id, permission_id: permission.id } });
    }
  }
  async function makeActor(name, role, shop) {
    const user = await db.Users.create({
      association_id: association.id, full_name: name, email: `${name}.${suffix}@example.invalid`, password_hash
    });
    await db.UserRoles.create({ user_id: user.id, role_id: role.id });
    if (shop) await db.ShopUserAssignments.create({
      user_id: user.id, shop_id: shop.id, assignment_type: 'SHOP_OWNER', is_primary: true
    });
    return user;
  }
  const firstShop = await db.Shops.create({ area_id: area.id, shop_code: `A-${suffix}`, shop_name: 'Synthetic Shop A' });
  const secondShop = await db.Shops.create({ area_id: area.id, shop_code: `B-${suffix}`, shop_name: 'Synthetic Shop B' });
  const owner = await makeActor('owner-a', ownerRole, firstShop);
  const other = await makeActor('owner-b', ownerRole, secondShop);
  const officer = await makeActor('officer', officerRole);
  const category = await db.ProductCategories.create({ category_code: suffix, category_name: `Synthetic Category ${suffix}` });
  const unit = await db.ProductUnits.create({ unit_code: suffix, unit_name: 'Synthetic Unit', abbreviation: suffix });
  const product = await db.Products.create({
    category_id: category.id, unit_id: unit.id, product_code: suffix, product_name: `Synthetic Rice ${suffix}`
  });

  const app = require('../src/app');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function api(token, method, path, body, status = 200) {
    const response = await fetch(origin + '/api/v1' + path, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const json = await response.json();
    assert.equal(response.status, status, `${method} ${path}: ${json.message || 'unexpected response'}`);
    return json.data;
  }
  const login = async user => (await api(null, 'POST', '/auth/login', { email: user.email, password })).token;
  const [shopToken, otherToken, officerToken] = await Promise.all([owner, other, officer].map(login));
  const verifyUi = process.env.BUYLINK_NEXT_CYCLE_UI === '1';
  async function mobileUi(phase) {
    const root = resolve(__dirname, '../../shop-owner-mobile-latest/mobile-app');
    try {
      const env = { ...process.env, BUYLINK_NEXT_CYCLE_API: origin,
        BUYLINK_NEXT_CYCLE_UI_PHASE: phase, BUYLINK_NEXT_CYCLE_SHOP_SESSION: shopToken,
        BUYLINK_NEXT_CYCLE_PRODUCT: product.product_name };
      delete env.NODE_TEST_CONTEXT;
      const { stdout } = await promisify(execFile)(process.execPath,
        ['--preserve-symlinks', '--test', '--test-name-pattern=isolated rendered mobile demand workflow', 'tests/purchasing-cycles-refresh.test.mjs'],
        { cwd: root, env });
      assert.match(stdout, /✔ isolated rendered mobile demand workflow/);
    } catch (error) {
      assert.fail(error.stdout || `Mobile UI phase ${phase} failed`);
    }
  }
  const demandPath = '/purchasing/next-cycle-demands';
  const cycles = '/purchasing/cycles';
  const notifications = '/notifications';
  const mine = demandPath + '/mine';
  const items = quantity => [{ product_id: product.id, requested_quantity: quantity }];
  const draft = { area_id: area.id, cycle_code: suffix, cycle_name: 'Synthetic Cycle', status: 'DRAFT',
    request_open_at: new Date(Date.now() - 60000).toISOString(),
    request_close_at: new Date(Date.now() + 600000).toISOString() };

  await t.test('date boundaries and OFFICIAL rejection before opening', async () => {
    const window = { ...draft, status: 'OPEN' };
    const start = +new Date(draft.request_open_at);
    const end = +new Date(draft.request_close_at);
    assert.equal(isOpen(window, start - 1), false);
    assert.equal(isOpen(window, start), true);
    assert.equal(isOpen(window, end), true);
    assert.equal(isOpen(window, end + 1), false);
    assert.equal(isOpen({ ...window, status: 'CONSOLIDATED' }, start), false);
  });
  const cycle = await api(officerToken, 'POST', cycles, draft, 201);
  const cyclePath = cycles + '/' + cycle.id;
  const requests = cyclePath + '/requests';
  const shopBody = { shop_id: firstShop.id };
  await api(shopToken, 'POST', requests, shopBody, 400);
  await api(shopToken, 'POST', demandPath, { items: items(0) }, 400);
  const results = await Promise.all([1, 2].map(() => fetch(origin + '/api/v1' + demandPath, {
    method: 'POST', headers: { Authorization: `Bearer ${otherToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items(5.25) })
  })));
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
  await Promise.all(results.map(result => result.json()));
  if (verifyUi) {
    await t.test('mobile product selection and next-cycle request screens', () => mobileUi('demand'));
  } else {
    await api(shopToken, 'POST', demandPath, { items: items(3) }, 201);
  }
  await api(shopToken, 'GET', demandPath, undefined, 403);
  const privateRows = await api(shopToken, 'GET', mine);
  assert.deepEqual(privateRows.map(row => [String(row.shop_id), row.status]), [[String(firstShop.id), 'PENDING']]);
  const officerRows = await api(officerToken, 'GET', demandPath);
  assert.deepEqual(officerRows.map(row => row.items[0].requested_quantity).sort((a, b) => a - b), [3, 5.25]);
  const notice = async (token, title) => assert.ok(
    (await api(token, 'GET', notifications)).items.some(row => row.title === title), title
  );
  await notice(officerToken, 'New next-cycle demand');

  let officerPage;
  let webOrigin;
  if (verifyUi) {
    await t.test('Admin Web reviews multi-shop demand and opens the cycle', async () => {
      const root = resolve(__dirname, '../../admin-web-integration-2026-11-29/admin-web');
      const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')));
      const { chromium } = require(join(root, 'node_modules/playwright'));
      const vite = await createServer({
        root, configLoader: 'runner', cacheDir: join(tmpdir(), 'buylink-next-cycle-vite'),
        server: { host: '127.0.0.1', port: 0, proxy: { '/api/v1': origin } },
        define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api/v1') }
      });
      await vite.listen();
      t.after(() => vite.close());
      const browser = await chromium.launch({ channel: 'chrome', headless: true, chromiumSandbox: true });
      t.after(() => browser.close());
      officerPage = await browser.newPage();
      officerPage.setDefaultTimeout(12000);
      await officerPage.addInitScript(token => sessionStorage.setItem('buylink_admin_token', token), officerToken);
      webOrigin = `http://127.0.0.1:${vite.httpServer.address().port}`;
      await officerPage.goto(webOrigin + '/cycles');
      await officerPage.getByRole('heading', { name: 'Next-cycle demand' }).waitFor();
      await officerPage.getByText(`Synthetic Area · ${product.product_name} · 8.25`, { exact: true }).waitFor();
      await officerPage.getByRole('row').filter({ hasText: 'Synthetic Shop A' }).getByText('Pending').waitFor();
      await officerPage.getByRole('row').filter({ hasText: 'Synthetic Shop B' }).getByText('Pending').waitFor();
      await officerPage.locator('#live-cycle').selectOption(String(cycle.id));
      await officerPage.getByRole('button', { name: 'Change Cycle Status' }).click();
      await officerPage.getByLabel('New Status').selectOption('OPEN');
      const response = officerPage.waitForResponse(result => result.url().endsWith(cyclePath + '/status') &&
        result.request().method() === 'PATCH');
      officerPage.once('dialog', dialog => dialog.accept());
      await officerPage.getByRole('button', { name: 'Confirm', exact: true }).click();
      assert.equal((await response).status(), 200);
      await officerPage.getByRole('row').filter({ hasText: 'Synthetic Shop A' }).getByText(/Cycle opened/).waitFor();
    });
  } else {
    await api(officerToken, 'PATCH', cyclePath + '/status', { status: 'OPEN' });
  }
  await notice(shopToken, 'Purchasing cycle available');
  await notice(otherToken, 'Purchasing cycle available');
  assert.equal((await api(shopToken, 'GET', mine))[0].status, 'CYCLE_OPENED');
  assert.deepEqual(await api(officerToken, 'GET', requests), []);
  await api(otherToken, 'POST', demandPath, { items: items(6) }, 409);
  await api(officerToken, 'POST', cycles, { ...draft, cycle_code: `overlap-${suffix}`, status: 'OPEN' }, 409);
  await api(otherToken, 'POST', requests, shopBody, 403);

  if (verifyUi) await t.test('mobile prepares and officially submits the saved demand', () => mobileUi('official'));
  const request = verifyUi ? (await api(shopToken, 'GET', requests))[0]
    : await api(shopToken, 'POST', requests, shopBody, 201);
  await api(shopToken, 'POST', requests, shopBody, 409);
  const requestPath = '/purchasing/requests/' + request.id;
  await api(otherToken, 'GET', requestPath, undefined, 403);
  const updated = verifyUi ? await api(shopToken, 'GET', requestPath)
    : await api(shopToken, 'PUT', requestPath + '/items', { items: items(3) });
  if (!verifyUi) await api(shopToken, 'POST', requestPath + '/submit', {});
  await notice(shopToken, 'Purchase request submitted');
  await notice(officerToken, 'Purchase request submitted');
  assert.equal((await api(shopToken, 'GET', mine))[0].status, 'SUBMITTED');
  if (verifyUi) {
    await t.test('Admin Web shows the official request', async () => {
      await officerPage.goto(webOrigin + '/requests');
      await officerPage.locator('#live-cycle').selectOption(String(cycle.id));
      await officerPage.getByRole('row').filter({ hasText: 'Synthetic Shop A' }).getByText('SUBMITTED').waitFor();
    });
  }
  await api(officerToken, 'POST', requestPath + '/review', {
    items: updated.items.map(item => ({ item_id: item.id, approved_quantity: 3 }))
  });
  await notice(shopToken, 'Purchase request reviewed');
  await api(officerToken, 'PATCH', cyclePath + '/status', { status: 'CLOSED' });
  await api(otherToken, 'POST', requests, { shop_id: secondShop.id }, 400);
  let result;
  if (verifyUi) {
    await t.test('Admin Web consolidates the reviewed demand', async () => {
      await officerPage.goto(webOrigin + '/consolidation');
      await officerPage.locator('#live-cycle').selectOption(String(cycle.id));
      await officerPage.getByRole('button', { name: 'Run Consolidation' }).click();
      const response = officerPage.waitForResponse(row => row.url().endsWith(cyclePath + '/consolidate') &&
        row.request().method() === 'POST');
      officerPage.once('dialog', dialog => dialog.accept());
      await officerPage.getByRole('button', { name: 'Confirm', exact: true }).click();
      const completed = await response;
      assert.equal(completed.status(), 201);
      result = (await completed.json()).data;
      await officerPage.getByRole('heading', { name: /Consolidation Run #/ }).waitFor();
    });
  } else {
    result = await api(officerToken, 'POST', cyclePath + '/consolidate', {}, 201);
  }
  assert.equal(result.products[0].eligible_quantity, 3);
  await api(otherToken, 'POST', requests, { shop_id: secondShop.id }, 400);

  const supplier = await db.SupplierOrganizations.create({
    supplier_code: suffix, organization_name: 'Synthetic Supplier', status: 'APPROVED',
    email: `supplier.${suffix}@example.invalid`, phone: '+12025550123'
  });
  const rfq = await api(officerToken, 'POST', '/rfqs', {
    purchasing_cycle_id: cycle.id, consolidation_run_id: result.run.id,
    title: 'Synthetic RFQ', quotation_deadline: new Date(Date.now() + 3600000).toISOString(),
    supplier_organization_ids: [Number(supplier.id)]
  }, 201);
  assert.equal(String(rfq.consolidation_run_id), String(result.run.id));
  assert.equal(rfq.status, 'DRAFT');

  const future = await api(officerToken, 'POST', cycles, { ...draft,
    cycle_code: `future-${suffix}`, status: 'OPEN',
    request_open_at: new Date(Date.now() + 300000).toISOString()
  }, 201);
  const futureDraft = await db.PurchaseRequests.create({
    purchasing_cycle_id: future.id, shop_id: secondShop.id, submitted_by: other.id, status: 'DRAFT'
  });
  await api(otherToken, 'POST', `/purchasing/requests/${futureDraft.id}/submit`, {}, 400);
  await api(otherToken, 'POST', demandPath, { items: items(2) }, 201);
  assert.equal((await api(otherToken, 'GET', mine))[0].status, 'SCHEDULED');
});
