## 2026-06-24 - [Avoid Array.map() for identity comparisons and fast-paths]
**Learning:** `reorderAssistantContent` and `cleanCacheControl` heavily processed message arrays via `.map()`, creating huge amounts of garbage collection overhead when no structural modifications were needed.
**Action:** When comparing structural changes or conditionally cloning on hot paths, implement an `O(N)` `for` loop *first* to check if a change is needed. If no change is required, return the original reference, avoiding map execution entirely.
