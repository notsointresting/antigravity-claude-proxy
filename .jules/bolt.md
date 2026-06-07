## 2026-06-07 - Refactoring HybridStrategy's Candidates Selection

**Learning:** On hot paths, avoiding intermediate array creation and O(N log N) sorting can drastically improve performance (2x-5x on loops with map+filter+sort vs simple single-pass for loops over candidates). In Hybrid Strategy, instead of filtering arrays based on thresholds and fallbacks and then sorting them all to find the highest-scoring candidate, calculating all values and tracking the `bestCandidate` during a single `for` loop provides immense performance benefits.

**Action:** Whenever a `.filter()` or `.map()` operation precedes a `.sort()` and we only need the best or a few specific elements out of the collection, immediately rewrite to use a single-pass `for` loop to track the maximum element, saving massive GC pressure.
