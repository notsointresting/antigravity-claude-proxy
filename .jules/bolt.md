## 2026-06-20 - O(N) max-element selection on hot path
**Learning:** Found an O(N log N) `map().sort()` operation in `HybridStrategy.selectAccount`, which executes frequently. Since we only need the maximum element, converting this to a single O(N) loop without intermediate array allocation is significantly faster and creates less garbage collection overhead.
**Action:** Replace map+sort with single pass loop when finding the max/min item.
