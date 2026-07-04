## 2024-05-24 - Optimize Array Comparisons on Hot Paths
**Learning:** Using `array.map().join(',')` to compare order changes in arrays is very slow (allocates an array and a string) and causes unnecessary garbage collection pressure on hot paths like `reorderAssistantContent`.
**Action:** Always replace `.map().join()` with a simple `O(n)` `for` loop that checks the condition element-by-element and breaks early when a difference is found.
