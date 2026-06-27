## 2024-05-30 - Map+Sort vs For Loop Optimization
**Learning:** Using `.map()` chained with `.sort()` to find the maximum element creates intermediate arrays and takes O(N log N) time, causing unnecessary GC pressure on hot paths.
**Action:** Replace map+sort with a single-pass `for` loop (O(N)) to find the optimal element, tracking the best candidate directly.
