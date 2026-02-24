import { test, expect } from '@playwright/test';
import { defineConfig } from '@playwright/test';

const BASE_URL = process.env.RESTJSON_BASE_URL;

test('Data rules: one default address per customer', async ({ request }) => {
  const res = await request.get(`${BASE_URL}/addresses`);
  expect(res.ok()).toBeTruthy();

  const addresses = await res.json() as any[];

  const counts = new Map<string, number>();
  for (const a of addresses) {
    if (a?.isDefault === true) {
      counts.set(a.customerId, (counts.get(a.customerId) ?? 0) + 1);
    }
  }

  // Every customer that has any address must have exactly 1 default
  const customerIds = new Set(addresses.map(a => a.customerId));
  for (const customerId of customerIds) {
    const defaultCount = counts.get(customerId) ?? 0;
    expect(defaultCount, `customerId=${customerId} defaultCount`).toBe(1);
  }
});

test('Data rules: delivery timeWindow is valid when present', async ({ request }) => {
  const res = await request.get(`${BASE_URL}/addresses`);
  expect(res.ok()).toBeTruthy();

  const addresses = await res.json() as any[];

  for (const a of addresses) {
    const tw = a?.deliveryPreferences?.timeWindow;
    if (!tw?.start || !tw?.end) continue;

    const start = Date.parse(tw.start);
    const end = Date.parse(tw.end);

    expect(Number.isFinite(start), `Bad start date for ${a.addressId}`).toBeTruthy();
    expect(Number.isFinite(end), `Bad end date for ${a.addressId}`).toBeTruthy();
    expect(start, `start must be < end for ${a.addressId}`).toBeLessThan(end);
  }
});

test('Negative: unknown addressId returns 404', async ({ request }) => {
  const res = await request.get(`${BASE_URL}/addresses/addr_DOES_NOT_EXIST`);
  expect(res.status(), 'Unknown resource should be 404').toBe(404);
});