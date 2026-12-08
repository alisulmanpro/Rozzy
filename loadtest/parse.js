// Task 18: the same test for k6 (https://k6.io):  k6 run -e BASE=http://localhost:8000 loadtest/parse.js
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [{ duration: '10s', target: 20 }, { duration: '30s', target: 20 }, { duration: '5s', target: 0 }],
  thresholds: { http_req_duration: ['p(95)<500'], http_req_failed: ['rate<0.01'] },
};
const sentences = ['do kilo ata 40 rupee', '2 kilo ata 3 kilo cheeni', '50 rupee ki ilachi', 'ek dozen kela 120 rupay dozen'];

export default function () {
  const text = `${1 + Math.floor(Math.random() * 99)} kilo ${sentences[Math.floor(Math.random() * sentences.length)]}`;
  const res = http.post(`${__ENV.BASE || 'http://localhost:8000'}/v1/parse`, JSON.stringify({ text }), { headers: { 'Content-Type': 'application/json' } });
  check(res, { 'status 200': (r) => r.status === 200 });
}
