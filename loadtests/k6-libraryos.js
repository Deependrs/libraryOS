import http from "k6/http";
import { check, sleep } from "k6";

// Load test targeting progressive capacity stages (100 -> 1,000 -> 10,000 orgs pattern)
export const options = {
  stages: [
    { duration: "30s", target: 25 },
    { duration: "1m", target: 100 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";

export default function () {
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, { "health status 200": (r) => r.status === 200 });

  const docs = http.get(`${BASE_URL}/api/openapi.json`);
  check(docs, { "openapi 200": (r) => r.status === 200 });

  sleep(1);
}
