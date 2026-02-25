import type { APIResponse, TestInfo } from '@playwright/test';

function safeJsonStringify(x: unknown) {
  try { return JSON.stringify(x, null, 2); }
  catch { return JSON.stringify({ note: 'Could not stringify', type: typeof x }, null, 2); }
}

export async function attachJson(testInfo: TestInfo, name: string, data: unknown) {
  await testInfo.attach(name, {
    body: safeJsonStringify(data),
    contentType: 'application/json',
  }); // Attachments are supported through testInfo.attach() 
}

export async function attachApiResponse(testInfo: TestInfo, name: string, res: APIResponse) {
  let body: unknown;
  try { body = await res.json(); }   // APIResponse supports reading JSON/text 
  catch { body = await res.text(); } // APIResponse supports reading JSON/text 

  await attachJson(testInfo, name, {
    status: res.status(),
    ok: res.ok(),
    headers: res.headers(),
    body,
  });
}