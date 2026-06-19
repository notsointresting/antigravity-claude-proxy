## 2026-06-19 - Array map and join optimization
**Learning:** Replaced Array.map().join() with a simple loop.
**Action:** Avoid allocating arrays and string concatenations just to compare sequences, use simple for loop comparisons.
