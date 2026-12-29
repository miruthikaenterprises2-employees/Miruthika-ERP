/**
 * End-to-end API smoke test for Miruthika Enterprises ERP.
 *
 * Runs the real Express server against an isolated temporary PostgreSQL SCHEMA on your
 * Supabase project and a free localhost port, exercising every module, validation,
 * delete guards, uploads, CSV export, backup/restore, SPA serving and restart persistence.
 *
 * Safe to run at any time: never touches your real "public" schema or port 5000.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const SERVER_ENTRY = path.join(PROJECT_ROOT, 'server', 'src', 'index.js');
const { Client } = require('../node_modules/pg');
const { getPgConfig } = require('../src/config');

// Minimal valid 1x1 red PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0ioAAAAASUVORK5CYII=',
  'base64'
);

let passed = 0;
function ok(label) {
  passed += 1;
  console.log(`  \x1b[32m✔\x1b[0m ${label}`);
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(baseUrl, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return true;
    } catch (_) {
      // not ready yet
    }
    await sleep(250);
  }
  throw new Error(`Server did not become ready within ${timeoutMs}ms at ${baseUrl}`);
}

function startServerProcess(port, tempDir, schema, logs) {
  const child = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: PROJECT_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      PGSCHEMA: schema,
      MIRUTHIKA_DATA_DIR: tempDir,
      MIRUTHIKA_DB_PATH: path.join(tempDir, 'unused.db'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  return child;
}

async function stopServerProcess(child) {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const exitPromise = once(child, 'exit');
  child.kill();
  const timeout = sleep(5000).then(() => {
    if (child.exitCode === null && !child.signalCode) {
      try {
        child.kill('SIGKILL');
      } catch (_) {
        // ignore
      }
    }
  });
  await Promise.race([exitPromise, timeout]);
  await sleep(200);
}

async function api(baseUrl, method, urlPath, body, { formData = false, raw = false } = {}) {
  const opts = { method, headers: {} };
  if (formData) {
    opts.body = body;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, opts);
  if (raw) return res;
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {
    // non-JSON
  }
  return { status: res.status, headers: res.headers, data: json, text };
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'miruthika-smoke-'));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const schema = `miruthika_smoke_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const logs = [];
  let child = null;

  // Create isolated schema on Supabase (never touches public), then release the admin connection immediately
  const pgCfg = getPgConfig();
  const { schema: _ignored, ...adminCfg } = pgCfg;
  {
    const creator = new Client(adminCfg);
    await creator.connect();
    try {
      await creator.query(`CREATE SCHEMA "${schema}"`);
    } finally {
      await creator.end();
    }
  }
  console.log(`Created isolated Supabase schema: ${schema}`);

  console.log('============================================================');
  console.log('  Miruthika Enterprises ERP — Automated API Smoke Test');
  console.log(`  Supabase Schema: ${schema} (isolated, dropped afterwards)`);
  console.log(`  Temp Dir:        ${tempDir}`);
  console.log(`  Port:            ${port}`);
  console.log('============================================================\n');

  try {
    // ------------------------------------------------------------
    child = startServerProcess(port, tempDir, schema, logs);
    await waitForServer(baseUrl);

    // 1. Health, SPA & seed
    console.log('▶ Health, SPA serving & seeded data');
    const health = await api(baseUrl, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.equal(health.data.database, 'Supabase PostgreSQL');
    assert.equal(health.data.offline, false);
    ok('GET /api/health returns ok (Supabase PostgreSQL connected)');

    const home = await fetch(`${baseUrl}/`);
    const html = await home.text();
    assert.equal(home.status, 200);
    assert.ok(html.includes('id="root"'), 'SPA index.html should contain root div');
    const deepLink = await fetch(`${baseUrl}/advertisements`);
    assert.ok((await deepLink.text()).includes('id="root"'), 'SPA deep link fallback works');
    const jsMatch = html.match(/src="([^"]+\.js)"/);
    if (jsMatch) {
      const asset = await fetch(`${baseUrl}${jsMatch[1]}`);
      assert.equal(asset.status, 200, 'Built JS asset is served');
    }
    ok('Production frontend bundle and SPA route fallback served on port');

    const cats = (await api(baseUrl, 'GET', '/api/categories')).data;
    assert.equal(cats.length, 10);
    const expectedCats = [
      'Digital Marketing',
      'Product Photography',
      'Product Videography',
      'Camera Shooting',
      'Video Editing',
      'Reels Creation',
      'Social Media Content Creation',
      'Promotional Video',
      'Advertisement Design',
      'Other Services',
    ];
    for (const name of expectedCats) assert.ok(cats.some((c) => c.name === name), `Missing seeded category: ${name}`);
    ok('10 exact service categories seeded');

    const services = (await api(baseUrl, 'GET', '/api/services')).data;
    assert.ok(services.length >= 13);
    assert.ok(services.some((s) => s.pricing_type === 'custom_quote'));
    assert.ok(services.some((s) => s.pricing_type === 'starting_from'));
    assert.ok(services.some((s) => s.pricing_type === 'fixed'));
    assert.ok(services[0].image_url, 'Seeded service has image_url');
    const seedImg = await api(baseUrl, 'GET', services[0].image_url, undefined, { raw: true });
    assert.equal(seedImg.status, 200);
    ok('Services seeded with Fixed / Starting From / Custom Quote pricing and images');

    const dash1 = (await api(baseUrl, 'GET', '/api/dashboard')).data;
    assert.equal(dash1.totalServices, services.length);
    assert.equal(dash1.totalCategories, 10);
    assert.ok(dash1.totalEnquiries >= 8);
    assert.ok(Array.isArray(dash1.recentEnquiries) && dash1.recentEnquiries.length > 0);
    assert.ok(Array.isArray(dash1.categoryBreakdown) && dash1.categoryBreakdown.length === 10);
    assert.ok(dash1.totals && typeof dash1.totals.revenueReceived === 'number');
    ok('Dashboard metrics, recent enquiries, pipeline, follow-ups due and breakdown');

    // 2. Categories CRUD & guards
    console.log('\n▶ Service Categories CRUD & delete guard');
    const catDup = await api(baseUrl, 'POST', '/api/categories', { name: 'digital marketing' });
    assert.equal(catDup.status, 409);
    const catCreate = await api(baseUrl, 'POST', '/api/categories', { name: 'Event Photography', description: 'Birthday & wedding event coverage' });
    assert.equal(catCreate.status, 201);
    const newCatId = catCreate.data.id;
    const catUpd = await api(baseUrl, 'PUT', `/api/categories/${newCatId}`, { name: 'Event Photography Pro', description: 'Updated' });
    assert.equal(catUpd.status, 200);
    assert.equal(catUpd.data.name, 'Event Photography Pro');
    const guardedCatId = cats.find((c) => Number(c.service_count) > 0).id;
    const guardDelCat = await api(baseUrl, 'DELETE', `/api/categories/${guardedCatId}`);
    assert.equal(guardDelCat.status, 409);
    ok('Category validation, duplicate 409, update, delete guard 409');

    // 3. Services CRUD, multipart image, filters, delete guards
    console.log('\n▶ Services CRUD, image upload, filters & guards');
    const fdSvc = new FormData();
    fdSvc.append('name', 'Smoke Test Product Shoot');
    fdSvc.append('category_id', String(newCatId));
    fdSvc.append('description', 'Test description');
    fdSvc.append('pricing_type', 'fixed');
    fdSvc.append('price', '4999');
    fdSvc.append('moq', '5');
    fdSvc.append('features', 'High res photos\nBackground cleanup');
    fdSvc.append('notes', 'Test notes');
    fdSvc.append('status', 'active');
    fdSvc.append('image', new Blob([TINY_PNG], { type: 'image/png' }), 'test.png');
    const svcCreate = await api(baseUrl, 'POST', '/api/services', fdSvc, { formData: true });
    assert.equal(svcCreate.status, 201, JSON.stringify(svcCreate.data));
    const svcId = svcCreate.data.id;
    assert.ok(svcCreate.data.image_url);

    const svcImgRes = await api(baseUrl, 'GET', svcCreate.data.image_url, undefined, { raw: true });
    assert.equal(svcImgRes.status, 200);
    assert.equal(svcImgRes.headers.get('content-type'), 'image/png');
    const imgBuf = Buffer.from(await svcImgRes.arrayBuffer());
    assert.ok(imgBuf.equals(TINY_PNG));
    ok('Multipart service creation stores image in Supabase BYTEA and serves it back byte-for-byte');

    const badPrice = await api(baseUrl, 'POST', '/api/services', { name: 'No price', category_id: cats[0].id, pricing_type: 'fixed', price: '' });
    assert.equal(badPrice.status, 400);
    const badMoq = await api(baseUrl, 'POST', '/api/services', { name: 'Bad MOQ', category_id: cats[0].id, pricing_type: 'fixed', price: 10, moq: 0 });
    assert.equal(badMoq.status, 400);
    ok('Service validation: missing price and invalid MOQ rejected (400)');

    const svcFilter = await api(baseUrl, 'GET', `/api/services?search=Smoke+Test&categoryId=${newCatId}&pricingType=fixed&status=active`);
    assert.equal(svcFilter.data.length, 1);
    const stInactive = await api(baseUrl, 'PATCH', `/api/services/${svcId}/status`, { status: 'inactive' });
    assert.equal(stInactive.data.status, 'inactive');
    await api(baseUrl, 'PATCH', `/api/services/${svcId}/status`, { status: 'active' });
    ok('Service search & category/pricing/status filters and inline status toggle');

    const catsAfterSvc = (await api(baseUrl, 'GET', '/api/categories')).data;
    const ourCatAfter = catsAfterSvc.find((c) => c.id === newCatId);
    assert.equal(Number(ourCatAfter.service_count), 1);
    assert.equal((await api(baseUrl, 'DELETE', `/api/categories/${newCatId}`)).status, 409);
    ok('Category delete blocked while it contains the new service');

    // 4. Advertisements
    console.log('\n▶ Advertisements multi-service CRUD');
    const noSvcAd = await api(baseUrl, 'POST', '/api/advertisements', { title: 'Empty Ad', serviceIds: [] });
    assert.equal(noSvcAd.status, 400);
    const adCreate = await api(baseUrl, 'POST', '/api/advertisements', {
      title: 'Smoke Mega Offer Package',
      offer_details: 'Combo package for festival sales',
      discount_info: '15% OFF Combo',
      validity_date: '2027-12-31',
      terms_conditions: 'Advance required',
      serviceIds: [svcId, services[1].id, services[2].id],
    });
    assert.equal(adCreate.status, 201);
    const adId = adCreate.data.id;
    assert.equal(adCreate.data.service_count, 3);
    assert.equal(adCreate.data.services.length, 3);
    assert.ok(adCreate.data.services[0].price !== undefined);

    const adSearch = await api(baseUrl, 'GET', `/api/advertisements?search=${encodeURIComponent('Smoke Mega')}`);
    assert.equal(adSearch.data.length, 1);
    const adUpd = await api(baseUrl, 'PUT', `/api/advertisements/${adId}`, {
      title: 'Smoke Mega Offer Package Updated',
      serviceIds: [svcId, services[2].id],
    });
    assert.equal(adUpd.status, 200);
    assert.equal(adUpd.data.service_count, 2);
    assert.ok(adUpd.data.discount_info === '15% OFF Combo', 'Partial update preserves other fields');

    // Service used in an ad cannot be deleted
    const guardDelSvc = await api(baseUrl, 'DELETE', `/api/services/${svcId}`);
    assert.equal(guardDelSvc.status, 409);
    ok('Multi-service ad CRUD, search and service-in-ad delete guard (409)');

    // 5. Enquiries & follow-ups & CSV
    console.log('\n▶ Customer Enquiries, follow-up notes, status & CSV export');
    const badPhone = await api(baseUrl, 'POST', '/api/enquiries', { customer_name: 'Bad Phone', phone: '123', status: 'New' });
    assert.equal(badPhone.status, 400);
    const enqCreate = await api(baseUrl, 'POST', '/api/enquiries', {
      customer_name: 'Smoke Test Buyer',
      business_name: 'Smoke Traders',
      phone: '9876500011',
      whatsapp: '9876500011',
      service_id: svcId,
      location: 'Chennai',
      budget: 45000,
      requirements: 'Need smoke test deliverables',
      enquiry_date: '2026-12-28',
      status: 'New',
      next_follow_up_date: '2026-12-30',
    });
    assert.equal(enqCreate.status, 201);
    const enqId = enqCreate.data.id;
    assert.equal(enqCreate.data.service_name, 'Smoke Test Product Shoot');
    assert.equal(enqCreate.data.budget, 45000);

    const enqDetail = (await api(baseUrl, 'GET', `/api/enquiries/${enqId}`)).data;
    assert.ok(Array.isArray(enqDetail.followups) && enqDetail.followups.length >= 1);

    const fuAdd = await api(baseUrl, 'POST', `/api/enquiries/${enqId}/followups`, {
      note: 'Spoke to customer on WhatsApp, interested in combo.',
      status: 'Follow-up',
      next_follow_up_date: '2026-12-31',
    });
    assert.equal(fuAdd.status, 201);
    assert.equal(fuAdd.data.enquiry.status, 'Follow-up');
    const fuId = fuAdd.data.followups[0].id;
    assert.ok(fuAdd.data.followups.some((f) => f.note.includes('Spoke to customer')));

    const statusPatch = await api(baseUrl, 'PATCH', `/api/enquiries/${enqId}/status`, { status: 'Contacted' });
    assert.equal(statusPatch.data.status, 'Contacted');
    const badStatus = await api(baseUrl, 'PATCH', `/api/enquiries/${enqId}/status`, { status: 'Bogus' });
    assert.equal(badStatus.status, 400);

    const csvRes = await api(baseUrl, 'GET', `/api/enquiries/export/csv?status=Contacted&search=Smoke`, undefined, { raw: true });
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get('content-type') || '').includes('text/csv'));
    const csvBuf = Buffer.from(await csvRes.arrayBuffer());
    assert.deepEqual(Array.from(csvBuf.subarray(0, 3)), [0xef, 0xbb, 0xbf], 'CSV has UTF-8 BOM');
    const csvText = csvBuf.toString('utf8');
    assert.ok(csvText.includes('Customer Name') && csvText.includes('Smoke Test Buyer'));
    ok('Enquiry validation, follow-up history, status updates, filters & Excel-ready CSV export');

    // 6. Customers
    console.log('\n▶ Customers directory & history');
    const custList = (await api(baseUrl, 'GET', '/api/customers?search=9876500011')).data;
    assert.equal(custList.length, 1, 'Customer auto-created from enquiry');
    const custId = custList[0].id;
    assert.ok(Number(custList[0].enquiry_count) >= 1);

    const custDup = await api(baseUrl, 'POST', '/api/customers', { name: 'Duplicate', phone: '9876500011' });
    assert.equal(custDup.status, 409);

    const hist = (await api(baseUrl, 'GET', `/api/customers/${custId}/history`)).data;
    assert.equal(hist.customer.id, custId);
    assert.ok(Array.isArray(hist.enquiries) && hist.enquiries.length >= 1);
    assert.ok(Array.isArray(hist.quotations) && Array.isArray(hist.jobs));
    ok('Customer auto-upsert, duplicate guard, and complete enquiry/quote/job history');

    // 7. Quotations
    console.log('\n▶ Quotations math, status workflow & convert-to-job');
    const qBadDisc = await api(baseUrl, 'POST', '/api/quotations', {
      customer_name: 'Smoke Test Buyer',
      phone: '9876500011',
      discount_amount: 999999,
      items: [{ service_name: 'Item A', quantity: 1, unit_price: 1000 }],
    });
    assert.equal(qBadDisc.status, 400);

    const qCreate = await api(baseUrl, 'POST', '/api/quotations', {
      customer_name: 'Smoke Test Buyer',
      business_name: 'Smoke Traders',
      phone: '9876500011',
      location: 'Chennai',
      enquiry_id: enqId,
      discount_amount: 2000,
      tax_percent: 18,
      status: 'Sent',
      items: [
        { service_id: svcId, service_name: '', quantity: 2, unit_price: 5000 },
        { service_name: 'Custom Design Work', quantity: 1, unit_price: 3000 },
      ],
    });
    assert.equal(qCreate.status, 201, JSON.stringify(qCreate.data));
    const quote = qCreate.data;
    assert.match(quote.quote_number, /^ME-\d{4}-\d{4}$/);
    assert.equal(quote.subtotal, 13000);
    assert.equal(quote.tax_amount, Math.round((13000 - 2000) * 0.18 * 100) / 100); // 1980
    assert.equal(quote.total, 11000 + 1980); // 12980
    assert.equal(quote.items.length, 2);
    assert.equal(quote.items[0].service_name, 'Smoke Test Product Shoot');
    assert.equal(quote.items[1].service_name, 'Custom Design Work');

    const enqAfterSent = (await api(baseUrl, 'GET', `/api/enquiries/${enqId}`)).data;
    assert.equal(enqAfterSent.status, 'Contacted', 'Sending quote updates linked New enquiry to Contacted');

    const qAcc = await api(baseUrl, 'PATCH', `/api/quotations/${quote.id}/status`, { status: 'Accepted' });
    assert.equal(qAcc.status, 200);
    const enqAfterAcc = (await api(baseUrl, 'GET', `/api/enquiries/${enqId}`)).data;
    assert.equal(enqAfterAcc.status, 'Converted', 'Accepting quote marks linked enquiry Converted');

    const conv1 = await api(baseUrl, 'POST', `/api/quotations/${quote.id}/convert-job`);
    assert.equal(conv1.status, 201);
    assert.equal(conv1.data.already_exists, false);
    assert.match(conv1.data.job.job_number, /^ME-JOB-\d{4}-\d{4}$/);
    assert.equal(conv1.data.job.total_amount, 12980);
    const jobId = conv1.data.job.id;

    const conv2 = await api(baseUrl, 'POST', `/api/quotations/${quote.id}/convert-job`);
    assert.equal(conv2.status, 200);
    assert.equal(conv2.data.already_exists, true);
    assert.equal(conv2.data.job.id, jobId);
    ok('Quotation totals (GST/discount), status->enquiry sync and idempotent convert-to-job');

    // 8. Jobs & payment tracking
    console.log('\n▶ Jobs & payment tracking');
    const overPay = await api(baseUrl, 'PATCH', `/api/jobs/${jobId}`, { paid_amount: 50000 });
    assert.equal(overPay.status, 400);

    const partPay = await api(baseUrl, 'PATCH', `/api/jobs/${jobId}`, { paid_amount: 8000, status: 'In Progress' });
    assert.equal(partPay.status, 200);
    assert.equal(partPay.data.balance_amount, 4980);
    assert.equal(partPay.data.payment_status, 'Partially Paid');

    const fullPay = await api(baseUrl, 'PATCH', `/api/jobs/${jobId}`, { paid_amount: 12980 });
    assert.equal(fullPay.data.payment_status, 'Paid');
    assert.equal(fullPay.data.balance_amount, 0);

    const jobCreate = await api(baseUrl, 'POST', '/api/jobs', {
      customer_name: 'Direct Client',
      phone: '9888800011',
      title: 'Standalone Reel Shoot',
      total_amount: 15000,
      paid_amount: 5000,
      status: 'Pending',
    });
    assert.equal(jobCreate.status, 201);
    assert.equal(jobCreate.data.payment_status, 'Partially Paid');
    ok('Payment balance calculation, overpayment rejection (400), partial/full states and direct job creation');

    // 9. Settings & Logo
    console.log('\n▶ Company Settings & Logo');
    const setUpd = await api(baseUrl, 'PUT', '/api/settings', {
      company_name: 'Miruthika Enterprises (Smoke)',
      contact_number: '99407 51620',
      invoice_prefix: 'ME',
      address: 'Coimbatore, Tamil Nadu',
      gst_number: '33AAAAA0000A1Z5',
      default_terms: 'Test default terms',
    });
    assert.equal(setUpd.status, 200);
    assert.equal(setUpd.data.company_name, 'Miruthika Enterprises (Smoke)');
    assert.equal(setUpd.data.logo_url, null);

    const fdLogo = new FormData();
    fdLogo.append('logo', new Blob([TINY_PNG], { type: 'image/png' }), 'logo.png');
    const logoUp = await api(baseUrl, 'POST', '/api/settings/logo', fdLogo, { formData: true });
    assert.equal(logoUp.status, 200);
    assert.ok(logoUp.data.logo_url);
    const logoGet = await api(baseUrl, 'GET', logoUp.data.logo_url, undefined, { raw: true });
    assert.equal(logoGet.status, 200);
    assert.ok(Buffer.from(await logoGet.arrayBuffer()).equals(TINY_PNG));

    const rmLogo = await api(baseUrl, 'PUT', '/api/settings', { remove_logo: true });
    assert.equal(rmLogo.data.logo_url, null);
    // Re-upload logo so it is part of the backup snapshot test
    const fdLogo2 = new FormData();
    fdLogo2.append('logo', new Blob([TINY_PNG], { type: 'image/png' }), 'logo.png');
    await api(baseUrl, 'POST', '/api/settings/logo', fdLogo2, { formData: true });
    ok('Settings validation/update, logo upload to Supabase BYTEA, logo serving & removal');

    // 10. Backup & Restore
    console.log('\n▶ Backup & Restore (download, local snapshot, file restore, validation)');
    const dlRes = await api(baseUrl, 'GET', '/api/backup/download', undefined, { raw: true });
    assert.equal(dlRes.status, 200);
    assert.match(dlRes.headers.get('content-disposition') || '', /\.json/);
    const dbBuffer = Buffer.from(await dlRes.arrayBuffer());
    const backupJson = JSON.parse(dbBuffer.toString('utf8'));
    assert.equal(backupJson.format, 'miruthika-erp-backup');
    assert.ok(backupJson.tables && backupJson.tables.categories.length >= 10);
    ok('Downloaded .json file is a valid self-contained ERP backup');

    const localBk = await api(baseUrl, 'POST', '/api/backup/local');
    assert.equal(localBk.status, 201);
    assert.ok(localBk.data.backup.name.endsWith('.json'));
    const bkList = (await api(baseUrl, 'GET', '/api/backup/list')).data;
    assert.ok(bkList.some((b) => b.name === localBk.data.backup.name));

    // Mutate live data after backup
    await api(baseUrl, 'DELETE', `/api/categories/${newCatId}`).then((r) => {
      assert.ok([200, 409].includes(r.status));
    });
    await api(baseUrl, 'PUT', '/api/settings', { company_name: 'MUTATED NAME AFTER BACKUP' });
    const tempCat = (await api(baseUrl, 'POST', '/api/categories', { name: 'Post Backup Category' })).data;
    assert.equal(
      (await api(baseUrl, 'GET', '/api/settings')).data.company_name,
      'MUTATED NAME AFTER BACKUP'
    );

    // Reject bogus non-JSON / legacy .db restore files without touching data
    for (const badPayload of [
      Buffer.from('SQLite format 3\u0000NOT A JSON BACKUP FILE................'),
      Buffer.from('{"hello":"world"}'),
    ]) {
      const badFd = new FormData();
      badFd.append('backup', new Blob([badPayload], { type: 'application/octet-stream' }), 'fake.db');
      const badRestore = await api(baseUrl, 'POST', '/api/backup/restore', badFd, { formData: true });
      assert.equal(badRestore.status, 400);
    }
    assert.equal((await api(baseUrl, 'GET', '/api/settings')).data.company_name, 'MUTATED NAME AFTER BACKUP');
    ok('Invalid / non-backup files rejected (400) and live data stays intact');

    // Restore from uploaded file
    const restoreFd = new FormData();
    restoreFd.append('backup', new Blob([dbBuffer], { type: 'application/json' }), 'backup.json');
    const restRes = await api(baseUrl, 'POST', '/api/backup/restore', restoreFd, { formData: true });
    assert.equal(restRes.status, 200, JSON.stringify(restRes.data));
    assert.equal(restRes.data.success, true);
    assert.equal((await api(baseUrl, 'GET', '/api/settings')).data.company_name, 'Miruthika Enterprises (Smoke)');
    const catsAfterRestore = (await api(baseUrl, 'GET', '/api/categories')).data;
    assert.ok(!catsAfterRestore.some((c) => c.id === tempCat.id), 'Category created after backup is gone after restore');

    // Images stored in Postgres BYTEA preserved in backup
    const svcImgAfter = await api(baseUrl, 'GET', `/api/services/${svcId}/image`, undefined, { raw: true });
    assert.equal(svcImgAfter.status, 200);
    assert.ok(Buffer.from(await svcImgAfter.arrayBuffer()).equals(TINY_PNG));

    // Restore local snapshot
    const restLocal = await api(baseUrl, 'POST', '/api/backup/restore-local', { name: localBk.data.backup.name });
    assert.equal(restLocal.status, 200);

    // Verify sequences were reset correctly after restore (no duplicate PK collision)
    const postRestoreCat = await api(baseUrl, 'POST', '/api/categories', { name: 'Sequence Check Category' });
    assert.equal(postRestoreCat.status, 201, JSON.stringify(postRestoreCat.data));
    assert.ok(!catsAfterRestore.some((c) => c.id === postRestoreCat.data.id), 'New row after restore gets fresh ID');
    await api(baseUrl, 'DELETE', `/api/categories/${postRestoreCat.data.id}`);
    ok('Full restore from uploaded .json and local snapshot restores data, BYTEA images and sequences');

    // Clean ad reference and verify delete now succeeds
    await api(baseUrl, 'PUT', `/api/advertisements/${adId}`, { title: 'Smoke Mega Offer Package Updated', serviceIds: [services[2].id] });
    assert.equal((await api(baseUrl, 'DELETE', `/api/services/${svcId}`)).status, 200);
    assert.equal((await api(baseUrl, 'DELETE', `/api/categories/${newCatId}`)).status, 200);
    ok('Deleting unlinked service and empty category succeeds (no reseed on next boot)');

    // 11. Restart persistence
    console.log('\n▶ Restart persistence & no re-seeding after deletion');
    const qNumbersBefore = (await api(baseUrl, 'GET', '/api/quotations')).data.map((q) => q.quote_number);
    const enqCountBefore = (await api(baseUrl, 'GET', '/api/enquiries')).data.length;
    await stopServerProcess(child);
    child = startServerProcess(port, tempDir, schema, logs);
    await waitForServer(baseUrl);

    assert.equal((await api(baseUrl, 'GET', '/api/services')).data.some((s) => s.id === svcId), false, 'Deleted service stays deleted after restart');
    assert.equal((await api(baseUrl, 'GET', '/api/categories')).data.some((c) => c.name === 'Event Photography Pro'), false, 'Deleted category stays deleted');
    assert.deepEqual((await api(baseUrl, 'GET', '/api/quotations')).data.map((q) => q.quote_number), qNumbersBefore);
    assert.equal((await api(baseUrl, 'GET', '/api/enquiries')).data.length, enqCountBefore);
    assert.equal((await api(baseUrl, 'GET', '/api/jobs')).data.find((j) => j.id === jobId).payment_status, 'Paid');
    ok('All records persist across server restart and deleted seed items are not re-created');

    // 12. Export & Delete All Data (clear-all endpoint)
    console.log('\n▶ Export & Delete All Data (clear-all) & no re-seed after clear');
    const badClear = await api(baseUrl, 'POST', '/api/backup/clear-all', { confirm_text: 'yes' });
    assert.equal(badClear.status, 400);
    const noTextClear = await api(baseUrl, 'POST', '/api/backup/clear-all', {});
    assert.equal(noTextClear.status, 400);
    assert.ok((await api(baseUrl, 'GET', '/api/services')).data.length > 0, 'Services untouched on wrong confirmation');
    ok('Clear-all rejects missing or incorrect DELETE ALL confirmation (400) without deleting data');

    const catsBeforeClear = (await api(baseUrl, 'GET', '/api/categories')).data;
    const settingsBeforeClear = (await api(baseUrl, 'GET', '/api/settings')).data;
    const clear1 = await api(baseUrl, 'POST', '/api/backup/clear-all', { confirm_text: 'DELETE ALL' });
    assert.equal(clear1.status, 200, JSON.stringify(clear1.data));
    assert.equal(clear1.data.success, true);
    assert.ok(/^pre-clear-all-.+\.json$/.test(clear1.data.safety_backup), 'Safety backup filename returned');
    assert.ok(fs.existsSync(path.join(tempDir, 'backups', clear1.data.safety_backup)), 'Safety backup file physically saved on server');

    for (const endpoint of ['/api/services', '/api/advertisements', '/api/enquiries', '/api/customers', '/api/quotations', '/api/jobs']) {
      assert.equal((await api(baseUrl, 'GET', endpoint)).data.length, 0, `${endpoint} must be empty after clear-all`);
    }
    assert.equal((await api(baseUrl, 'GET', '/api/categories')).data.length, catsBeforeClear.length, 'Categories kept by default');
    assert.equal((await api(baseUrl, 'GET', '/api/settings')).data.company_name, settingsBeforeClear.company_name, 'Company profile kept by default');
    assert.equal((await api(baseUrl, 'GET', '/api/dashboard')).data.totalServices, 0);
    ok('Default clear-all empties all business tables while keeping categories, logo/profile and saving a safety backup');

    // Fresh IDs start at 1 and app is immediately usable for new data
    const maxKeptCatId = Math.max(...catsBeforeClear.map((c) => c.id));
    const freshCat = await api(baseUrl, 'POST', '/api/categories', { name: 'Fresh Start Category' });
    assert.equal(freshCat.status, 201, JSON.stringify(freshCat.data));
    assert.ok(freshCat.data.id > maxKeptCatId, 'New category gets fresh non-colliding ID after kept categories');
    const freshFd = new FormData();
    freshFd.append('name', 'Fresh Service One');
    freshFd.append('category_id', String(freshCat.data.id));
    freshFd.append('pricing_type', 'fixed');
    freshFd.append('price', '750');
    freshFd.append('moq', '1');
    const freshSvc = await api(baseUrl, 'POST', '/api/services', freshFd, { formData: true });
    assert.equal(freshSvc.status, 201, JSON.stringify(freshSvc.data));
    assert.equal(freshSvc.data.id, 1, 'Cleared service ID restarts at 1');
    ok('New data can be entered immediately after clearing with cleared tables starting at ID 1');

    // Full wipe option: also clear categories and reset company settings
    const clear2 = await api(baseUrl, 'POST', '/api/backup/clear-all', {
      confirm_text: 'DELETE ALL',
      keep_settings: false,
      keep_categories: false,
    });
    assert.equal(clear2.status, 200);
    assert.equal((await api(baseUrl, 'GET', '/api/categories')).data.length, 0, 'Categories removed when keep_categories=false');
    assert.equal((await api(baseUrl, 'GET', '/api/services')).data.length, 0);
    assert.equal((await api(baseUrl, 'GET', '/api/settings')).data.company_name, 'Miruthika Enterprises');

    // Restart server -> sample data must NEVER come back
    await stopServerProcess(child);
    child = startServerProcess(port, tempDir, schema, logs);
    await waitForServer(baseUrl);
    assert.equal((await api(baseUrl, 'GET', '/api/categories')).data.length, 0, 'No categories re-seeded after clear-all + restart');
    assert.equal((await api(baseUrl, 'GET', '/api/services')).data.length, 0, 'No services re-seeded after clear-all + restart');
    assert.equal((await api(baseUrl, 'GET', '/api/enquiries')).data.length, 0, 'No enquiries re-seeded after clear-all + restart');
    const postWipeCat = await api(baseUrl, 'POST', '/api/categories', { name: 'After Full Wipe Category' });
    assert.equal(postWipeCat.status, 201);
    assert.equal(postWipeCat.data.id, 1, 'Category ID resets to 1 when categories are also cleared');

    // Safety net: pre-clear-all backup can be restored through the normal restore-local API
    const undoClear = await api(baseUrl, 'POST', '/api/backup/restore-local', { name: clear2.data.safety_backup });
    assert.equal(undoClear.status, 200, JSON.stringify(undoClear.data));
    assert.ok((await api(baseUrl, 'GET', '/api/categories')).data.some((c) => c.name === 'Fresh Start Category'), 'Safety backup restores data before clear');
    ok('Full wipe removes categories/settings too, never re-seeds after restart, and safety backup restores data');

    console.log(`\n\x1b[32m✓ ALL ${passed} SMOKE TEST GROUPS PASSED\x1b[0m`);
  } catch (err) {
    console.error('\n\x1b[31m✗ SMOKE TEST FAILED:\x1b[0m', err);
    console.error('\n--- Server output (last lines) ---\n', logs.join('').split('\n').slice(-50).join('\n'));
    process.exitCode = 1;
  } finally {
    await stopServerProcess(child);
    try {
      const dropper = new Client(adminCfg);
      await dropper.connect();
      try {
        await dropper.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        console.log(`Dropped temporary test schema ${schema}`);
      } finally {
        await dropper.end();
      }
    } catch (e) {
      console.warn('Could not drop temporary test schema:', e.message);
    }
    // Retry cleanup on Windows file locks
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
        break;
      } catch (_) {
        await sleep(300);
      }
    }
  }
}

main();
