## 2025-02-12 - ReorderAssistantContent Memory Allocations
**Learning:** Checking array order changes via `.map().join(',')` stringification causes unnecessary allocations and garbage collection pressure on hot paths like request formatting.
**Action:** When comparing sequences or checking if the order of elements in arrays has changed, use a simple `O(n)` loop to compare elements sequentially to prevent unnecessary string and array allocations.
