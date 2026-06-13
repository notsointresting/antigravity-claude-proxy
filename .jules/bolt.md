## 2026-06-13 - Optimize HybridStrategy Account Selection

**Learning:** Replacing intermediate array allocations created by `.map().filter()` chains with single-pass `for` loops, and replacing O(n log n) sorting with a direct tracking loop for max/min values on hot paths provides significant speedups and reduces GC pressure in JavaScript.

**Action:** Before optimizing `.map().filter()` chaining or `.sort()` on hot paths, create a microbenchmark using `console.time` and a test array size equivalent to the expected workload to verify the optimization potential. Ensure that optimizations maintain exact functionality. For testing logic involving float equality comparisons, be aware that minor rounding changes during refactoring (such as `Date.now()` shifts) might break strict equality `===`, so use approximate equality comparisons if necessary.
