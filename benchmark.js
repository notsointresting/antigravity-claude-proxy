const iterations = 100000;
const candidates = Array.from({ length: 50 }, (_, i) => ({ account: { email: `user${i}@test.com` }, index: i }));

function calculateScore(account) {
    return Math.random() * 100;
}

console.time("map + sort");
for (let i = 0; i < iterations; i++) {
    const scored = candidates.map(({ account, index }) => ({
        account,
        index,
        score: calculateScore(account)
    }));
    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];
}
console.timeEnd("map + sort");

console.time("single pass loop");
for (let i = 0; i < iterations; i++) {
    let best = {
        account: candidates[0].account,
        index: candidates[0].index,
        score: calculateScore(candidates[0].account)
    };
    for (let j = 1; j < candidates.length; j++) {
        const candidate = candidates[j];
        const score = calculateScore(candidate.account);
        if (score > best.score) {
            best = {
                account: candidate.account,
                index: candidate.index,
                score: score
            };
        }
    }
}
console.timeEnd("single pass loop");
