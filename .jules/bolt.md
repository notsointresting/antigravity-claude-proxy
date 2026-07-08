## 2026-07-08 - [O(N log N) Sorting Overhead on Top-N Searches]
**Learning:** Using `.map()` followed by `.sort()` to select the "best" candidate in `HybridStrategy` creates unnecessary memory allocations and incurs O(N log N) complexity, which degrades performance on the hot path (account selection).
**Action:** Replace `Array.prototype.sort()` and intermediate map/filter chains with a single-pass O(N) `for` loop to track the highest-scoring element and evaluate constraints simultaneously, reducing CPU overhead and garbage collection pressure.
