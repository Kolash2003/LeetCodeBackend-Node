// k6 run k6/load.js   (env: PROBLEMS, SUBMISSIONS, VUS, DURATION)
import http from "k6/http";
import { check } from "k6";

const P = __ENV.PROBLEMS || "http://localhost:3000/api/v1";
const S = __ENV.SUBMISSIONS || "http://localhost:3001/api/v1";
const endpoints = ["list", "byId", "difficulty", "search", "submissionsByProblem"];

export const options = {
    vus: Number(__ENV.VUS || 50),
    duration: __ENV.DURATION || "30s",
    // one threshold per endpoint so the summary prints each one's latency separately
    thresholds: Object.fromEntries([
        ["http_req_failed", ["rate<0.01"]],
        ...endpoints.map((e) => [`http_req_duration{endpoint:${e}}`, ["p(95)<2000"]]),
    ]),
    summaryTrendStats: ["avg", "med", "p(95)", "p(99)", "max"],
};

export function setup() {
    const ids = http.get(`${P}/problems`).json("data").map((p) => p.id);
    if (!ids.length) throw new Error("no problems: run `mongosh k6/seed.js` first");
    return { ids };
}

const get = (url, endpoint) => check(http.get(url, { tags: { endpoint } }), { [`${endpoint} 200`]: (r) => r.status === 200 });

export default function ({ ids }) {
    const id = ids[Math.floor(Math.random() * ids.length)];
    switch (__ITER % 5) {
        case 0: return get(`${P}/problems`, "list");
        case 1: return get(`${P}/problems/${id}`, "byId");
        case 2: return get(`${P}/problems/difficulty/medium`, "difficulty");
        case 3: return get(`${P}/problems/search/graph`, "search");
        case 4: return get(`${S}/submissions/problem/${id}`, "submissionsByProblem");
    }
}
