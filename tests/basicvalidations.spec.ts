import { test, expect } from '@playwright/test';
import type { APIResponse } from '@playwright/test';
import { attachJson, attachApiResponse } from './utils/reportAttachments';
import * as dotenv from 'dotenv';

// Load env vars for this spec file
dotenv.config();

const BASE_URL = process.env.RESTJSON_BASE_URL;
const TOKEN = process.env.RESTJSON_TOKEN;

if (!BASE_URL) throw new Error('Missing RESTJSON_BASE_URL in .env');
if (!TOKEN) throw new Error('Missing RESTJSON_TOKEN in .env');

const H = {
  Authorization: `Bearer ${TOKEN}`,
  'Content-Type': 'application/json',
};

const url = (path: string) => `${BASE_URL}${path}`;

type Address = any;
type Customer = any;

// Picks a random item from a non-empty array (used in random sampling tests)
const pickRandom = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

// Safe parsing: some APIs might return non-JSON error bodies, so keep a fallback
async function jsonOrText(res: APIResponse): Promise<unknown> {
  try {
    return await res.json(); // APIResponse supports .json() [web:24]
  } catch {
    return await res.text(); // APIResponse supports .text() [web:24]
  }
}

test.describe('Basic API test suite (env-driven baseURL)', () => {
  let customers: Customer[] = [];
  let addresses: Address[] = [];

  test.beforeAll(async ({ request }, testInfo) => {
    // Preload datasets once for reuse in later tests
    const cRes = await request.get(url('/customers'), { headers: H });
    await expect(cRes).toBeOK(); // 2xx [web:38]
    customers = await cRes.json();

    const aRes = await request.get(url('/addresses'), { headers: H });
    await expect(aRes).toBeOK(); // 2xx [web:38]
    addresses = await aRes.json();

    // Attach dataset summary in report (preview only, avoids huge HTML report)
    await attachJson(testInfo, 'dataset-summary', {
      baseUrl: BASE_URL,
      customersCount: customers.length,
      addressesCount: addresses.length,
      customersPreview: customers.slice(0, 3),
      addressesPreview: addresses.slice(0, 3),
    });

    expect(Array.isArray(customers)).toBe(true);
    expect(Array.isArray(addresses)).toBe(true);
    expect(customers.length).toBeGreaterThan(0);
    expect(addresses.length).toBeGreaterThan(0);
  });

  test('GET /customers -> 200 and array returned', async ({ request }, testInfo) => {
    // Validates customers collection endpoint returns success + array payload
    const res = await request.get(url('/customers'), { headers: H });
    expect(res.status()).toBe(200);
    const body = await res.json();

    // Attach small preview for quick inspection in HTML report
    await attachJson(testInfo, 'customers-preview', body.slice(0, 5));

    expect(Array.isArray(body)).toBe(true);
  });

  test('GET /addresses -> 200 and array returned', async ({ request }, testInfo) => {
    // Validates addresses collection endpoint returns success + array payload
    const res = await request.get(url('/addresses'), { headers: H });
    expect(res.status()).toBe(200);
    const body = await res.json();

    // Attach small preview for quick inspection in HTML report
    await attachJson(testInfo, 'addresses-preview', body.slice(0, 5));

    expect(Array.isArray(body)).toBe(true);
  });

  test('GET /customers/1001 -> returns customer info (Postman known-good)', async ({ request }, testInfo) => {
    // Matches your working Postman example: .../customers/1001
    const res = await request.get(url('/customers/1001'), { headers: H });
    await expect(res).toBeOK(); // 2xx [web:38]

    // Attach full single-customer response to report (useful evidence)
    await attachApiResponse(testInfo, 'GET-customer-1001', res);

    const c = await res.json();

    expect(c.id).toBe(1001);
    expect(c.customerId).toBe('cus_1001');
    expect((c.email ?? '').length).toBeGreaterThan(0);
  });

  test('GET /addresses/2005 -> returns address info (Postman known-good)', async ({ request }, testInfo) => {
    // Matches your working Postman example: .../addresses/2005
    const res = await request.get(url('/addresses/2005'), { headers: H });
    await expect(res).toBeOK(); // 2xx [web:38]

    // Attach full single-address response to report (useful evidence)
    await attachApiResponse(testInfo, 'GET-address-2005', res);

    const a = await res.json();

    expect(a.id).toBe(2005);
    expect(a.addressId).toBe('addr_2005');
    expect(a.customerId).toBeTruthy();
  });

  test('Random customer from list -> GET /customers/:id returns same id', async ({ request }, testInfo) => {
    // Picks a random cached customer and verifies the single-resource GET works
    const sample = pickRandom(customers);
    const id = sample.id;
    expect(id, 'Expected numeric id on customer').toBeTruthy();

    // Attach which customer was picked (helps debugging when random test fails)
    await attachJson(testInfo, 'random-customer-picked', { id, samplePreview: sample });

    const res = await request.get(url(`/customers/${id}`), { headers: H });
    await expect(res).toBeOK(); // 2xx [web:38]

    // Attach fetched resource response
    await attachApiResponse(testInfo, `GET-customer-${id}`, res);

    const one = await res.json();

    expect(one.id).toBe(id);
    expect(one.customerId).toBeTruthy();
  });

  test('Random address from list -> GET /addresses/:id returns same id', async ({ request }, testInfo) => {
    // Picks a random cached address and verifies the single-resource GET works
    const sample = pickRandom(addresses);
    const id = sample.id;
    expect(id, 'Expected numeric id on address').toBeTruthy();

    // Attach which address was picked (helps debugging when random test fails)
    await attachJson(testInfo, 'random-address-picked', { id, samplePreview: sample });

    const res = await request.get(url(`/addresses/${id}`), { headers: H });
    await expect(res).toBeOK(); // 2xx [web:38]

    // Attach fetched resource response
    await attachApiResponse(testInfo, `GET-address-${id}`, res);

    const one = await res.json();

    expect(one.id).toBe(id);
    expect(one.addressId).toBeTruthy();
    expect(one.address?.line1).toBeTruthy();
  });

  test('Data rule: each customer has exactly 1 default address', async ({}, testInfo) => {
    // For every customerId present in addresses, ensure exactly one address has isDefault=true
    const defaultCounts = new Map<string, number>();

    for (const a of addresses) {
      if (a?.isDefault === true) {
        const key = String(a.customerId);
        defaultCounts.set(key, (defaultCounts.get(key) ?? 0) + 1);
      }
    }

    // Attach a short summary for evidence in report
    const countsPreview: Record<string, number> = {};
    for (const [k, v] of defaultCounts.entries()) {
      if (Object.keys(countsPreview).length >= 30) break;
      countsPreview[k] = v;
    }
    await attachJson(testInfo, 'default-address-summary', {
      customersInAddresses: new Set(addresses.map(a => String(a.customerId))).size,
      defaultCountsPreview: countsPreview,
      note: 'Expectation: for each customerId, exactly one address has isDefault=true',
    });

    const customerIds = new Set(addresses.map(a => String(a.customerId)));
    for (const customerId of customerIds) {
      const n = defaultCounts.get(customerId) ?? 0;
      expect(n, `customerId=${customerId} defaultCount`).toBe(1);
    }
  });

  test('Data rule: timeWindow is valid when present (start < end)', async ({}, testInfo) => {
    // Validates optional timeWindow fields parse and are ordered correctly
    const invalid: Array<{ id: unknown; start: unknown; end: unknown }> = [];

    for (const a of addresses) {
      const tw = a?.deliveryPreferences?.timeWindow;
      if (!tw?.start || !tw?.end) continue;

      const start = Date.parse(tw.start);
      const end = Date.parse(tw.end);

      // Collect invalid entries (attach only if needed)
      if (!Number.isFinite(start) || !Number.isFinite(end) || !(start < end)) {
        invalid.push({ id: a.id, start: tw.start, end: tw.end });
      }

      expect(Number.isFinite(start), `Bad start date for id=${a.id}`).toBe(true);
      expect(Number.isFinite(end), `Bad end date for id=${a.id}`).toBe(true);
      expect(start, `start must be < end for id=${a.id}`).toBeLessThan(end);
    }

    // Attach invalid samples if any (useful evidence; avoids noise when everything is ok)
    if (invalid.length) {
      await attachJson(testInfo, 'invalid-timeWindows', invalid.slice(0, 50));
    }
  });

  test('Find customers who have dogs (petsPresent=true and petNotes contains "dog")', async ({}, testInfo) => {
    // Finds customers with dog-related addresses using petsPresent + petNotes text match
    const dogCustomerIds = new Set<string>();

    for (const a of addresses) {
      const petsPresent = a?.deliveryPreferences?.petsPresent === true;
      const petNotes = String(a?.deliveryPreferences?.petNotes ?? '').toLowerCase();
      if (petsPresent && petNotes.includes('dog')) {
        dogCustomerIds.add(String(a.customerId));
      }
    }

    // Attach discovered ids (preview) so you can see which customers matched
    await attachJson(testInfo, 'dog-customerIds', {
      count: dogCustomerIds.size,
      idsPreview: Array.from(dogCustomerIds).slice(0, 50),
    });

    expect(dogCustomerIds.size).toBeGreaterThan(0);

    // Sanity check: those customerIds exist in customers array
    const customerIdSet = new Set(customers.map(c => String(c.customerId)));
    for (const cid of dogCustomerIds) {
      expect(customerIdSet.has(cid), `Missing customer record for customerId=${cid}`).toBe(true);
    }
  });

  test('Leave-at-door: at least one address has dropoffType=leave_at_door', async ({}, testInfo) => {
    // Ensures dataset contains leave-at-door addresses
    const leaveAtDoor = addresses.filter(a => a?.deliveryPreferences?.dropoffType === 'leave_at_door');

    // Attach preview so the report shows sample matching addresses
    await attachJson(testInfo, 'leave-at-door-preview', leaveAtDoor.slice(0, 20));

    expect(leaveAtDoor.length).toBeGreaterThan(0);
  });

  test('Negative: GET /customers/:id with missing id returns 404', async ({ request }, testInfo) => {
    // Validates proper 404 for unknown customer resource
    const res = await request.get(url('/customers/99999999'), { headers: H });

    // Attach error response body to report (useful for debugging and evidence)
    await attachApiResponse(testInfo, 'GET-customer-missing', res);

    expect(res.status()).toBe(404);
  });

  test('Negative: GET /addresses/:id with missing id returns 404', async ({ request }, testInfo) => {
    // Validates proper 404 for unknown address resource
    const res = await request.get(url('/addresses/99999999'), { headers: H });

    // Attach error response body to report (useful for debugging and evidence)
    await attachApiResponse(testInfo, 'GET-address-missing', res);

    expect(res.status()).toBe(404);
  });

  test('Contract sanity: customers endpoint returns JSON array with key fields (sample)', async ({ request }, testInfo) => {
    // Lightweight contract-style check: ensure the endpoint returns an array and sample objects have key fields.
    // This is intentionally shallow (not full schema validation) but catches breaking changes early.
    const res = await request.get(url('/customers'), { headers: H });
    await expect(res).toBeOK(); // 2xx [web:38]

    const body = await jsonOrText(res);

    // Attach sample payload for quick debugging
    await attachJson(testInfo, 'contract-customers-sample', {
      sample: Array.isArray(body) ? body.slice(0, 3) : body,
      expectedKeys: ['id', 'customerId'],
    });

    expect(Array.isArray(body)).toBe(true);
    const arr = body as any[];
    for (const c of arr.slice(0, 10)) {
      expect(c.id).toBeTruthy();
      expect(c.customerId).toBeTruthy();
    }
  });
});