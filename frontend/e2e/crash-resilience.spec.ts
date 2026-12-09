import { expect, test, type Page } from '@playwright/test';

/**
 * Regression guard for the app-wide render crash.
 *
 * The original failure: `crypto.randomUUID()` was called during render (idempotency
 * keys + toast ids). On a non-secure (plain HTTP) deployment `crypto.randomUUID` is
 * undefined, so the call threw and the single AppErrorBoundary replaced the whole
 * app — "This screen could not be displayed" — and no button worked. Sandboxed
 * preview iframes additionally throw SecurityError on localStorage access.
 *
 * This spec reproduces BOTH conditions and mocks the API so it needs no backend.
 */

const PERMS = [
  'stations.read', 'stations.write', 'products.read', 'products.write', 'prices.write',
  'tanks.read', 'tanks.write', 'dispensers.read', 'dispensers.write', 'employees.read', 'employees.write',
  'devices.read', 'devices.write', 'readings.read', 'readings.manual', 'shifts.read', 'shifts.open',
  'shifts.close', 'shifts.approve', 'sales.read', 'sales.write', 'stock.read', 'stock.write',
  'deliveries.read', 'deliveries.write', 'customers.read', 'customers.write', 'suppliers.read',
  'suppliers.write', 'payments.read', 'payments.write', 'expenses.read', 'expenses.write',
  'reconciliation.read', 'reconciliation.write', 'reports.read', 'density.read', 'density.write',
  'dayclose.manage', 'compliance.read', 'compliance.write', 'lubricants.read', 'lubricants.write',
  'attendance.read', 'attendance.write', 'audit.read', 'settings.read', 'settings.write', 'billing.read',
];

const stations = [
  { id: 'stn_ban', name: 'Demo Baner', code: 'DEMO-BAN', status: 'ACTIVE' },
  { id: 'stn_hin', name: 'Demo Hinjewadi', code: 'DEMO-HIN', status: 'ACTIVE' },
];

const me = {
  user: { id: 'usr_owner', name: 'Demo Owner', email: 'owner@demo.test', roleKey: 'OWNER', roleName: 'Owner', tenantId: 'tnt_demo', tenantName: 'Demo Fuels' },
  tenant: { id: 'tnt_demo', name: 'Demo Fuels', slug: 'demo', status: 'ACTIVE', isDemo: 1 },
  subscription: { status: 'ACTIVE', planName: 'Pro', planCode: 'PRO', trialEndsAt: null, endsAt: null, maxStations: 5, maxUsers: 20 },
  stations, permissions: PERMS, roleScope: 'ALL_STATIONS', isSuperAdmin: false, demoMode: true,
};

const meta = (n: number) => ({ page: 1, pageSize: 200, total: n, totalPages: 1 });
const product = (i: number) => ({ id: `prod_${i}`, code: `P${i}`, name: i === 1 ? 'Petrol' : 'Diesel', category: i === 1 ? 'PETROL' : 'DIESEL', unit: 'L', color: '#067647', isActive: 1, createdAt: '2026-01-01T00:00:00Z' });
const party = (i: number, kind: string) => ({ id: `${kind}_${i}`, name: `${kind === 'cust' ? 'Customer' : 'Supplier'} ${i}`, phone: '9000000000', email: `${kind}${i}@demo.test`, gstin: '', address: 'Pune', creditLimit: '100000', creditDays: 15, status: 'ACTIVE', isActive: 1, balance: '0', outstanding: '0', createdAt: '2026-01-01T00:00:00Z' });

async function mockApi(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace('/api/v1', '');
    const json = (data: unknown, m?: unknown) => route.fulfill({ json: m ? { data, meta: m } : { data } });
    if (req.method() === 'DELETE') return json({ deleted: true });
    if (['POST', 'PATCH', 'PUT'].includes(req.method())) return json({ id: 'new_1' });
    if (p === '/auth/me') return json(me);
    if (p.startsWith('/catalog/stations')) return json(stations);
    if (p.startsWith('/catalog/products')) return json([product(1), product(2)], meta(2));
    if (p.startsWith('/catalog/prices')) return json([]);
    if (p.startsWith('/catalog/customers')) return json([party(1, 'cust'), party(2, 'cust')], meta(2));
    if (p.startsWith('/catalog/suppliers')) return json([party(1, 'supp'), party(2, 'supp')], meta(2));
    if (p.startsWith('/shifts/alerts')) return json({ alerts: [], unclosed: [] });
    return json([], meta(0));
  });
}

test.beforeEach(async ({ page }) => {
  // Non-secure context: crypto.randomUUID is unavailable.
  await page.addInitScript(() => {
    try { Object.defineProperty(window.crypto, 'randomUUID', { value: undefined, configurable: true }); } catch { /* noop */ }
    const block = () => { throw new DOMException('Storage is disabled in this context', 'SecurityError'); };
    try { Object.defineProperty(window, 'localStorage', { get: block, configurable: true }); } catch { /* noop */ }
    try { Object.defineProperty(window, 'sessionStorage', { get: block, configurable: true }); } catch { /* noop */ }
  });
  await mockApi(page);
});

test('app boots without the global error boundary when crypto.randomUUID and storage are unavailable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const path of ['/products', '/stations', '/customers', '/suppliers', '/shifts', '/deliveries']) {
    await page.goto(path);
    await expect(page.getByText('This screen could not be displayed')).toHaveCount(0);
    // The navigation shell must survive so the user can always move between screens.
    await expect(page.locator('nav, aside').first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('owner sees delete controls that open a confirmation, and export controls that download', async ({ page }) => {
  await page.goto('/products');
  const deleteButtons = page.locator('button[aria-label^="Delete"]');
  await expect(deleteButtons.first()).toBeVisible();
  await deleteButtons.first().click();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export CSV/ }).first().click(),
  ]);
  expect(download.suggestedFilename()).toBe('petroflow-products.csv');
});

for (const [permission, destination, label] of [
  ['customers.read', '/customers', 'Sales & credit'],
  ['suppliers.read', '/suppliers', 'Finance'],
  ['products.read', '/products', 'Settings'],
] as const) {
  test(`child-only ${permission} gets a usable home, sidebar and command destination`, async ({ page }) => {
    await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: {
      ...me, user: { ...me.user, roleKey: 'STAFF', roleName: 'Staff' }, permissions: [permission],
    } } }));
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`${destination}$`));
    const primary = page.getByRole('navigation', { name: 'Primary', exact: true });
    await expect(primary.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', destination);
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();
    await palette.getByRole('button', { name: new RegExp(label) }).first().click();
    await expect(page).toHaveURL(new RegExp(`${destination}$`));
    await expect(page.getByText('This screen could not be displayed', { exact: true })).toHaveCount(0);
    await page.setViewportSize({width:390,height:844});
    await expect(page.getByRole('navigation', {name:'Quick navigation'}).getByRole('link',{name:label,exact:true})).toHaveAttribute('href',destination);
  });
}

test('unconnected specialist modules never display fabricated business records or actions', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: {
    ...me, permissions: [...PERMS, 'loyalty.read', 'vehicle-history.read', 'pump-tablet.read'],
  } } }));
  for (const path of ['/loyalty', '/pump-tablet']) {
    await page.goto(path);
    await expect(page.getByText('This module is not connected', { exact: true })).toBeVisible();
    await expect(page.getByText('Not available for live operations', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /redeem|dispense|start shift/i })).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Available live workflows' }).getByRole('link').first()).toBeVisible();
  }
});


test('vehicle history uses source slips, station-scoped API and excludes receipts', async ({ page }) => {
  let ledgerUrl = '';
  await page.route('**/api/v1/finance/customer-ledger?**', route => {
    ledgerUrl = route.request().url();
    return route.fulfill({ json: { data: { entries: [
      {id:'slip1',type:'CREDIT_SALE',status:'POSTED',vehicleNumber:'MH27AB1234',occurredAt:'2026-10-01T20:00:00Z',amount:'100.10',quantityLitres:'1.001',slipNumber:'VEH-SLIP-1'},
      {id:'slip2',type:'CREDIT_SALE',status:'POSTED',vehicleNumber:'MH27AB1234',occurredAt:'2026-10-02T02:00:00Z',amount:'200.20',quantityLitres:null,slipNumber:'VEH-SLIP-2'},
      {id:'receipt',type:'PAYMENT',status:'POSTED',vehicleNumber:'MH27AB1234',occurredAt:'2026-10-02T02:00:00Z',amount:'9999'},
    ] } } });
  });
  await page.goto('/vehicle-history');
  await page.getByRole('combobox', {name:'Customer',exact:true}).selectOption('cust_1');
  await expect(page.getByText('VEH-SLIP-1',{exact:true})).toBeVisible();
  expect(new URL(ledgerUrl).searchParams.get('stationId')).toBe('stn_ban');
  expect(new URL(ledgerUrl).searchParams.get('customerId')).toBe('cust_1');
  await expect(page.getByRole('table').first()).toContainText('300.30');
  await expect(page.getByRole('table').first()).toContainText('Quantity absent on 1 slip(s)');
  await expect(page.getByText('9999',{exact:true})).toHaveCount(0);
  await page.getByLabel('From date (IST)',{exact:true}).fill('2026-10-02');
  await page.getByLabel('To date (IST)',{exact:true}).fill('2026-10-02');
  await expect(page.getByText('VEH-SLIP-1',{exact:true})).toBeVisible();
  await page.getByLabel('Vehicle number',{exact:true}).fill('NOTFOUND');
  await expect(page.getByText('No matching recorded credit sales',{exact:true})).toBeVisible();
  await page.getByLabel('From date (IST)',{exact:true}).fill('2026-10-03');
  await expect(page.getByRole('alert')).toHaveText('From date cannot be after To date.');
});

test('legacy vehicle-only permission does not request protected customer data', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', request => { if (/catalog\/customers|finance\/customer-ledger/.test(request.url())) calls.push(request.url()); });
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: {
    ...me, user: {...me.user,roleKey:'STAFF'}, permissions: ['vehicle-history.read'],
  } } }));
  await page.goto('/');
  await expect(page).toHaveURL(/\/vehicle-history$/);
  await expect(page.getByText('Customer ledger access required',{exact:true})).toBeVisible();
  expect(calls).toEqual([]);
});
