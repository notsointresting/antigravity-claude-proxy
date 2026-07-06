## 2024-05-18 - Avoid map().sort() on hot paths
**Learning:** Finding the maximum or best element in a collection on a hot path using `.map().sort()` creates unnecessary intermediate array allocations and causes `O(N log N)` time complexity when `O(N)` is sufficient.
**Action:** Replace `.map().sort()` with a single-pass `for` loop that tracks the best candidate, using a strict inequality (`>`) to maintain stable sort behavior in case of ties.
