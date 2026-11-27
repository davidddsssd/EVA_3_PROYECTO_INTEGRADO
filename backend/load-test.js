import http from 'k6/http';
import { check } from 'k6';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500']
  }
};

export function setup() {
  const response = http.post(
    `${baseUrl}/api/v1/auth/login`,
    JSON.stringify({
      email: __ENV.K6_EMAIL || 'operario@kotoduo.cl',
      password: __ENV.K6_PASSWORD || 'Taller2026*'
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(response, { 'login succeeds': (result) => result.status === 200 });
  if (response.status !== 200) {
    throw new Error(`Load-test login failed: HTTP ${response.status}`);
  }
  return { token: response.json('accessToken') };
}

export default function (data) {
  const response = http.get(`${baseUrl}/api/v1/ordenes`, {
    headers: { Authorization: `Bearer ${data.token}` }
  });
  check(response, { 'orders endpoint responds': (result) => result.status === 200 });
}
