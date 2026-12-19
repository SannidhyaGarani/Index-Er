import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * IndexHMS Mixed Load Test — 500 Concurrent Users
 * Usage:
 *   BASE_URL=https://staging.indexhms.in ID_TOKEN=<jwt> k6 run scripts/loadtest/k6_mixed_500vu.js
 *
 * Targets:
 *   - Reads  p(95) < 800 ms
 *   - Writes p(95) < 1500 ms
 *   - Error rate < 1%
 */
export const options = {
  stages: [
    { duration: '1m', target: 100 },
    { duration: '3m', target: 500 },
    { duration: '2m', target: 500 },
    { duration: '1m', target: 0 }
  ],
  thresholds: {
    'http_req_duration{kind:read}': ['p(95)<800'],
    'http_req_duration{kind:write}': ['p(95)<1500'],
    http_req_failed: ['rate<0.01']
  }
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8080';
const ID_TOKEN = __ENV.ID_TOKEN || '';

export default function () {
  const headers = {
    'Content-Type': 'application/json',
    ...(ID_TOKEN ? { Authorization: `Bearer ${ID_TOKEN}` } : {})
  };

  // 1. Health / Read traffic (70% weight)
  const healthRes = http.get(`${BASE_URL}/api/rpc?health=1`, { tags: { kind: 'read' } });
  check(healthRes, { 'health 200': (r) => r.status === 200 });

  if (ID_TOKEN) {
    // 2. Mixed read RPC (CDS safety check — stateless read)
    const readRes = http.post(
      `${BASE_URL}/api/rpc`,
      JSON.stringify({
        fn: 'checkOrderSafety',
        data: { allergies: ['Penicillin'], activeDrugNames: ['Warfarin 5 mg'], activeOrderNames: [], newDrugs: [{ name: 'Paracetamol 500 mg' }] }
      }),
      { headers, tags: { kind: 'read' } }
    );
    check(readRes, { 'read rpc 200': (r) => r.status === 200 });

    // 3. Mixed write RPC with idempotency key (20% of VUs)
    if (__ITER % 5 === 0) {
      const writeHeaders = { ...headers, 'X-Idempotency-Key': `k6-${__VU}-${__ITER}` };
      const writeRes = http.post(
        `${BASE_URL}/api/rpc`,
        JSON.stringify({
          fn: 'foLogEnquiryOrCall',
          data: { kind: 'call_log', callerName: 'K6 Load', mobile: '9826000001', topic: 'Load test check', status: 'open' }
        }),
        { headers: writeHeaders, tags: { kind: 'write' } }
      );
      check(writeRes, { 'write rpc 200': (r) => r.status === 200 });
    }
  }

  sleep(1);
}
