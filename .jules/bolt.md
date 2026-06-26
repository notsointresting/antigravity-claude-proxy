## 2024-06-26 - [Account Selection Optimization]
**Learning:** Chaining `.map().filter()` and using `.sort()` when we only need to find the single best element in an array can be a significant performance bottleneck, especially on hot paths like request routing (`HybridStrategy.selectAccount`). Creating intermediate arrays causes memory pressure, and `.sort()` is O(N log N).
**Action:** Replace these patterns with single-pass `for` loops (O(N)) that track the best candidate and avoid intermediate allocations.
