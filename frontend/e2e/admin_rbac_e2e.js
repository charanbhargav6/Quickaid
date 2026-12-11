const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

function loadEnvLocal() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function runE2E() {
  loadEnvLocal();

  const baseUrl = process.env.E2E_BASE_URL || 'http://localhost:3000';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey || serviceKey === 'placeholder_for_ci') {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and real SUPABASE_SERVICE_ROLE_KEY are required in .env.local');
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const ts = Date.now();
  const adminEmail = `e2e_admin_${ts}@example.com`;
  const userEmail = `e2e_user_${ts}@example.com`;
  const password = 'TestPassword@123';

  let adminId = null;
  let userId = null;
  let browser = null;

  const results = [];
  async function test(name, fn) {
    const start = Date.now();
    try {
      await fn();
      const ms = Date.now() - start;
      console.log(`  PASS: ${name} (${ms}ms)`);
      results.push({ name, status: 'PASS', ms });
    } catch (err) {
      const ms = Date.now() - start;
      console.error(`  FAIL: ${name} (${ms}ms) -> ${err.message}`);
      results.push({ name, status: 'FAIL', ms, error: err.message });
    }
  }

  try {
    // Provision temporary admin and regular user
    const { data: adminAuth, error: adminErr } = await supabaseAdmin.auth.admin.createUser({
      email: adminEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'E2E Admin' },
    });
    if (adminErr) throw adminErr;
    adminId = adminAuth.user.id;

    const { error: adminProfErr } = await supabaseAdmin.from('profiles').upsert({
      id: adminId,
      email: adminEmail,
      full_name: 'E2E Admin',
      role: 'admin',
      trust_score: 100,
      wallet_balance: 0,
      is_suspended: false,
    });
    if (adminProfErr) throw adminProfErr;

    const { data: userAuth, error: userErr } = await supabaseAdmin.auth.admin.createUser({
      email: userEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'E2E User', role: 'both' },
    });
    if (userErr) throw userErr;
    userId = userAuth.user.id;

    const { error: userProfErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      email: userEmail,
      full_name: 'E2E User',
      role: 'both',
      trust_score: 100,
      wallet_balance: 0,
      is_suspended: false,
    });
    if (userProfErr) throw userProfErr;

    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const launchOptions = fs.existsSync(chromePath)
      ? { executablePath: chromePath, headless: true }
      : { headless: true };

    browser = await chromium.launch(launchOptions);

    // Context 1: Invalid login + Admin RBAC flow
    const adminContext = await browser.newContext();
    const page = await adminContext.newPage();

    await test('Invalid login shows Login Failed modal', async () => {
      await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
      await page.fill('input[type="email"]', 'nonexistent_e2e@example.com');
      await page.fill('input[type="password"]', 'WrongPass123!');
      await page.click('button[type="submit"]');
      await page.waitForSelector('h3:has-text("Login Failed")', { timeout: 10000 });
      await page.click('button:has-text("Ok")');
    });

    await test('Admin login redirects to /admin/dashboard (not /seeker)', async () => {
      await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
      await page.fill('input[type="email"]', adminEmail);
      await page.fill('input[type="password"]', password);
      await page.click('button[type="submit"]');
      await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
      // Wait briefly to ensure no delayed onAuthStateChange redirect overrides to /seeker
      await page.waitForTimeout(1500);
      if (!page.url().includes('/admin/dashboard')) {
        throw new Error(`Expected /admin/dashboard, got ${page.url()}`);
      }
    });

    await test('Logged-in admin visiting /login redirects to /admin/dashboard', async () => {
      await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
      await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    });

    await test('Logged-in admin visiting /register redirects to /admin/dashboard', async () => {
      await page.goto(`${baseUrl}/register`, { waitUntil: 'networkidle' });
      await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    });

    await test('Logged-in admin visiting /seeker is redirected to /admin/dashboard', async () => {
      await page.goto(`${baseUrl}/seeker`, { waitUntil: 'networkidle' });
      await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    });

    await test('Logged-in admin visiting /helper is redirected to /admin/dashboard', async () => {
      await page.goto(`${baseUrl}/helper`, { waitUntil: 'networkidle' });
      await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    });

    await test('Admin /admin/tasks does not expose Post Task or Accept Task', async () => {
      await page.goto(`${baseUrl}/admin/tasks`, { waitUntil: 'networkidle' });
      await page.waitForSelector('h1:has-text("Platform Tasks")', { timeout: 10000 });
      const postTaskCount = await page.locator('button:has-text("Post Task")').count();
      const acceptTaskCount = await page.locator('button:has-text("Accept Task")').count();
      if (postTaskCount > 0 || acceptTaskCount > 0) {
        throw new Error(`Found disallowed admin buttons: Post=${postTaskCount}, Accept=${acceptTaskCount}`);
      }
    });

    await adminContext.close();

    // Context 2: Regular user flow
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();

    await test('Regular user login redirects to /seeker', async () => {
      await userPage.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
      await userPage.fill('input[type="email"]', userEmail);
      await userPage.fill('input[type="password"]', password);
      await userPage.click('button[type="submit"]');
      await userPage.waitForURL('**/seeker', { timeout: 15000 });
    });

    await test('Regular user cannot access /admin/dashboard', async () => {
      await userPage.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'networkidle' });
      await userPage.waitForURL((url) => !url.pathname.startsWith('/admin'), { timeout: 15000 });
    });

    await userContext.close();
  } finally {
    if (browser) await browser.close();
    if (adminId) {
      await supabaseAdmin.from('profiles').delete().eq('id', adminId);
      await supabaseAdmin.auth.admin.deleteUser(adminId);
    }
    if (userId) {
      await supabaseAdmin.from('profiles').delete().eq('id', userId);
      await supabaseAdmin.auth.admin.deleteUser(userId);
    }
  }

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nSummary: ${results.length - failed.length} passed, ${failed.length} failed`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

runE2E().catch((err) => {
  console.error('E2E runner error:', err);
  process.exit(1);
});
