- Avg request latency: 6.46s → 2.09s (3.1× faster)
- Throughput: 6.67 → 22.64 req/s (3.4× higher)
- Iterations completed in 30s: 265 → 745 (+181%)
- Failed requests: 0% in both; checks pass rate 100% (745/745)
Resume-ready bullets (all backed by data)
- Optimized a Node/Express microservices backend, cutting p95 API latency by up to 4.9× (list endpoint: 31.6s → 6.4s) and average latency by 3.1× (6.5s → 2.1s) under a 50-VU k6 load test.
- Drove a 3.4× throughput gain (6.7 → 22.6 req/s) via .lean() Mongoose projections and Promise.all query parallelization.
- Sustained 745 requests at 100% success (0 errors) in a 30s soak test over a 2000-problem / 200k-submission dataset.
- Raised overall test coverage to 54% lines / 53.7% functions across 3 microservices with 29 Vitest + Supertest tests (74.2% lines in the core ProblemService).
Caveats to keep in mind
- Still above the 2s p95 SLO on list/search/difficulty/byId, so don't claim "meets SLA" — only the relative speedup is defensible.
- The remaining latency is likely payload size (1.3 GB received in 30s) — adding pagination + indexes would be the next step if you want a stronger claim.
Want me to add pagination/indexes and re-run to push the remaining endpoints under 2s?

Endpoint	Before	After	Improvement
list	31.55s	6.44s	4.9× faster
byId	6.42s	2.03s	3.2× faster
difficulty	10.23s	3.51s	2.9× faster
search	16.77s	6.45s	2.6× faster
submissionsByProblem	0.13s	0.13s	unchanged (1.0×)