## 2026-06-04 - Optimize Account Selection in HybridStrategy
**Learning:** The `HybridStrategy` account manager contained O(n log n) `.sort()` and multiple intermediate array allocations (via `.map().filter()`) on the hot path for selecting the best account for a request.
**Action:** Replaced these with single-pass `for` loops and hoisted invariants like `Date.now()` to eliminate unnecessary object allocations and reduce GC pressure.
