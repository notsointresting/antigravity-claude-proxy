## 2026-06-15 - Array operations on hot paths
**Learning:** Performance degrades noticeably when chaining multiple array methods (`.map().filter()`) on data processed continuously, due to O(N) array allocation operations adding substantial GC pressure.
**Action:** When filtering or transforming datasets inside hot loops (like in account selection logic `src/account-manager/strategies/hybrid-strategy.js`), use a single-pass `for` loop to accumulate matching elements manually, eliminating intermediate array creations.
