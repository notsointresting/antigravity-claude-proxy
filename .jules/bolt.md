## 2024-05-19 - Optimize candidate selection on hot path
**Learning:** In hot paths like account strategy selection, using `.map()` followed by `.sort()` to find the optimal or highest-scoring element allocates intermediate arrays and operates in O(N log N) time, creating unnecessary garbage collection pressure and CPU overhead.
**Action:** Replace `.map().sort()` chains with a single-pass `for` loop that tracks the best candidate in O(N) time without allocating new arrays when only the maximum element is needed.
