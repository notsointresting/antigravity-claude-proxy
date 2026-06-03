## 2026-06-03 - O(n) Extremum Finding on Hot Paths
**Learning:** Using `Array.prototype.map()` followed by `Array.prototype.sort()` to find the best/highest-scored item on hot paths allocates intermediate arrays and operates at O(n log n) complexity, which adds unnecessary memory allocation, garbage collection pressure, and computational overhead.
**Action:** Replace map/sort combos with single-pass `for` loops (O(n)) that manually track the maximum/minimum value to avoid intermediate array allocation and sorting overhead.
