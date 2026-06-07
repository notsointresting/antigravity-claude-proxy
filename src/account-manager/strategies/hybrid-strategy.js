/**
 * Hybrid Strategy
 *
 * Smart selection based on health score, token bucket, quota, and LRU freshness.
 * Combines multiple signals for optimal account distribution.
 *
 * Scoring formula:
 *   score = (Health × 2) + ((Tokens / MaxTokens × 100) × 5) + (Quota × 3) + (LRU × 0.1)
 *
 * Filters accounts that are:
 * - Not rate-limited
 * - Not invalid or disabled
 * - Health score >= minUsable
 * - Has tokens available
 * - Quota not critically low (< 5%)
 */

import { BaseStrategy } from './base-strategy.js';
import { HealthTracker, TokenBucketTracker, QuotaTracker } from './trackers/index.js';
import { logger } from '../../utils/logger.js';
import { config } from '../../config.js';

// Default weights for scoring
const DEFAULT_WEIGHTS = {
    health: 2,
    tokens: 5,
    quota: 3,
    lru: 0.1
};

export class HybridStrategy extends BaseStrategy {
    #healthTracker;
    #tokenBucketTracker;
    #quotaTracker;
    #weights;

    /**
     * Create a new HybridStrategy
     * @param {Object} config - Strategy configuration
     * @param {Object} [config.healthScore] - Health tracker configuration
     * @param {Object} [config.tokenBucket] - Token bucket configuration
     * @param {Object} [config.quota] - Quota tracker configuration
     * @param {Object} [config.weights] - Scoring weights
     */
    constructor(config = {}) {
        super(config);
        this.#healthTracker = new HealthTracker(config.healthScore || {});
        this.#tokenBucketTracker = new TokenBucketTracker(config.tokenBucket || {});
        this.#quotaTracker = new QuotaTracker(config.quota || {});
        this.#weights = { ...DEFAULT_WEIGHTS, ...config.weights };
    }

    /**
     * Select an account based on combined health, tokens, and LRU score
     *
     * @param {Array} accounts - Array of account objects
     * @param {string} modelId - The model ID for the request
     * @param {Object} options - Additional options
     * @returns {SelectionResult} The selected account and index
     */
    selectAccount(accounts, modelId, options = {}) {
        const { onSave } = options;

        if (accounts.length === 0) {
            return { account: null, index: 0, waitMs: 0 };
        }

        // Get the best candidate and fallback level in a single pass to avoid map/filter/sort overhead
        const { bestCandidate, fallbackLevel } = this.#getBestCandidate(accounts, modelId);

        if (!bestCandidate) {
            // Diagnose why no candidates are available and compute wait time
            const { reason, waitMs } = this.#diagnoseNoCandidates(accounts, modelId);
            logger.warn(`[HybridStrategy] No candidates available: ${reason}`);
            return { account: null, index: 0, waitMs };
        }

        bestCandidate.account.lastUsed = Date.now();

        // Consume a token from the bucket (unless in lastResort mode where we bypassed token check)
        if (fallbackLevel !== 'lastResort') {
            this.#tokenBucketTracker.consume(bestCandidate.account.email);
        }

        if (onSave) onSave();

        // Calculate throttle wait time based on fallback level
        // This prevents overwhelming the API when all accounts are stressed
        let waitMs = 0;
        if (fallbackLevel === 'lastResort') {
            // All accounts exhausted - add significant delay to allow rate limits to clear
            waitMs = 500;
        } else if (fallbackLevel === 'emergency') {
            // All accounts unhealthy - add moderate delay
            waitMs = 250;
        }

        const position = bestCandidate.index + 1;
        const total = accounts.length;
        const fallbackInfo = fallbackLevel !== 'normal' ? `, fallback: ${fallbackLevel}` : '';
        logger.info(`[HybridStrategy] Using account: ${bestCandidate.account.email} (${position}/${total}, score: ${bestCandidate.score.toFixed(1)}${fallbackInfo})`);

        return { account: bestCandidate.account, index: bestCandidate.index, waitMs };
    }

    /**
     * Called after a successful request
     */
    onSuccess(account, modelId) {
        if (account && account.email) {
            this.#healthTracker.recordSuccess(account.email);
        }
    }

    /**
     * Called when a request is rate-limited
     */
    onRateLimit(account, modelId) {
        if (account && account.email) {
            this.#healthTracker.recordRateLimit(account.email);
        }
    }

    /**
     * Called when a request fails
     */
    onFailure(account, modelId) {
        if (account && account.email) {
            this.#healthTracker.recordFailure(account.email);
            // Refund the token since the request didn't complete
            this.#tokenBucketTracker.refund(account.email);
        }
    }

    /**
     * Evaluates accounts and returns the highest scoring candidate and its fallback level in a single pass.
     * @private
     * @returns {{bestCandidate: Object|null, fallbackLevel: string}} Best candidate and fallback level used
     *   fallbackLevel: 'normal' | 'quota' | 'emergency' | 'lastResort'
     */
    #getBestCandidate(accounts, modelId) {
        let bestNormal = null, bestQuota = null, bestEmergency = null, bestLastResort = null;
        let maxNormalScore = -Infinity, maxQuotaScore = -Infinity, maxEmergencyScore = -Infinity, maxLastResortScore = -Infinity;

        // Perform a single pass over accounts to avoid intermediate array allocations and sorting
        for (let index = 0; index < accounts.length; index++) {
            const account = accounts[index];

            // Basic usability check (applies to all tiers)
            if (!this.isAccountUsable(account, modelId)) {
                continue;
            }

            const score = this.#calculateScore(account, modelId);
            const candidate = { account, index, score };

            // Check if tokens are available (required for all tiers except lastResort)
            const hasTokens = this.#tokenBucketTracker.hasTokens(account.email);

            if (!hasTokens) {
                // Only qualifies for lastResort
                if (score > maxLastResortScore) {
                    maxLastResortScore = score;
                    bestLastResort = candidate;
                }
                continue;
            }

            // Check health (required for normal and quota tiers)
            const isHealthy = this.#healthTracker.isUsable(account.email);

            if (!isHealthy) {
                // Qualifies for emergency (and lastResort, but emergency is preferred)
                if (score > maxEmergencyScore) {
                    maxEmergencyScore = score;
                    bestEmergency = candidate;
                }
                if (score > maxLastResortScore) {
                    maxLastResortScore = score;
                    bestLastResort = candidate;
                }
                continue;
            }

            // Check quota (required for normal tier only)
            const effectiveThreshold = account.modelQuotaThresholds?.[modelId]
                ?? account.quotaThreshold
                ?? (config.globalQuotaThreshold || undefined);

            const isQuotaCritical = this.#quotaTracker.isQuotaCritical(account, modelId, effectiveThreshold);

            if (isQuotaCritical) {
                logger.debug(`[HybridStrategy] Excluding ${account.email}: quota critically low for ${modelId} (threshold: ${effectiveThreshold ?? 'default'})`);
                // Qualifies for quota fallback (and emergency/lastResort)
                if (score > maxQuotaScore) {
                    maxQuotaScore = score;
                    bestQuota = candidate;
                }
                if (score > maxEmergencyScore) {
                    maxEmergencyScore = score;
                    bestEmergency = candidate;
                }
                if (score > maxLastResortScore) {
                    maxLastResortScore = score;
                    bestLastResort = candidate;
                }
                continue;
            }

            // Qualifies for normal tier (and all other fallbacks)
            if (score > maxNormalScore) {
                maxNormalScore = score;
                bestNormal = candidate;
            }
            if (score > maxQuotaScore) {
                maxQuotaScore = score;
                bestQuota = candidate;
            }
            if (score > maxEmergencyScore) {
                maxEmergencyScore = score;
                bestEmergency = candidate;
            }
            if (score > maxLastResortScore) {
                maxLastResortScore = score;
                bestLastResort = candidate;
            }
        }

        // Return the best available candidate according to tier priority
        if (bestNormal) return { bestCandidate: bestNormal, fallbackLevel: 'normal' };

        if (bestQuota) {
            logger.warn('[HybridStrategy] All accounts have critical quota, using fallback');
            return { bestCandidate: bestQuota, fallbackLevel: 'quota' };
        }

        if (bestEmergency) {
            logger.warn('[HybridStrategy] EMERGENCY: All accounts unhealthy, using least bad account');
            return { bestCandidate: bestEmergency, fallbackLevel: 'emergency' };
        }

        if (bestLastResort) {
            logger.warn('[HybridStrategy] LAST RESORT: All accounts exhausted, using any usable account');
            return { bestCandidate: bestLastResort, fallbackLevel: 'lastResort' };
        }

        return { bestCandidate: null, fallbackLevel: 'normal' };
    }

    /**
     * Calculate the combined score for an account
     * @private
     */
    #calculateScore(account, modelId) {
        const email = account.email;

        // Health component (0-100 scaled by weight)
        const health = this.#healthTracker.getScore(email);
        const healthComponent = health * this.#weights.health;

        // Token component (0-100 scaled by weight)
        const tokens = this.#tokenBucketTracker.getTokens(email);
        const maxTokens = this.#tokenBucketTracker.getMaxTokens();
        const tokenRatio = tokens / maxTokens;
        const tokenComponent = (tokenRatio * 100) * this.#weights.tokens;

        // Quota component (0-100 scaled by weight)
        const quotaScore = this.#quotaTracker.getScore(account, modelId);
        const quotaComponent = quotaScore * this.#weights.quota;

        // LRU component (older = higher score)
        // Use time since last use in seconds, capped at 1 hour (matches opencode-antigravity-auth)
        const lastUsed = account.lastUsed || 0;
        const timeSinceLastUse = Math.min(Date.now() - lastUsed, 3600000); // Cap at 1 hour
        const lruSeconds = timeSinceLastUse / 1000;
        const lruComponent = lruSeconds * this.#weights.lru; // 0-3600 * 0.1 = 0-360 max

        return healthComponent + tokenComponent + quotaComponent + lruComponent;
    }

    /**
     * Get the health tracker (for testing/debugging)
     * @returns {HealthTracker} The health tracker instance
     */
    getHealthTracker() {
        return this.#healthTracker;
    }

    /**
     * Get the token bucket tracker (for testing/debugging)
     * @returns {TokenBucketTracker} The token bucket tracker instance
     */
    getTokenBucketTracker() {
        return this.#tokenBucketTracker;
    }

    /**
     * Get the quota tracker (for testing/debugging)
     * @returns {QuotaTracker} The quota tracker instance
     */
    getQuotaTracker() {
        return this.#quotaTracker;
    }

    /**
     * Diagnose why no candidates are available and compute wait time
     * @private
     * @param {Array} accounts - Array of account objects
     * @param {string} modelId - The model ID
     * @returns {{reason: string, waitMs: number}} Diagnosis result
     */
    #diagnoseNoCandidates(accounts, modelId) {
        let unusableCount = 0;
        let unhealthyCount = 0;
        let noTokensCount = 0;
        let criticalQuotaCount = 0;
        const accountsWithoutTokens = [];

        for (const account of accounts) {
            if (!this.isAccountUsable(account, modelId)) {
                unusableCount++;
                continue;
            }
            if (!this.#healthTracker.isUsable(account.email)) {
                unhealthyCount++;
                continue;
            }
            if (!this.#tokenBucketTracker.hasTokens(account.email)) {
                noTokensCount++;
                accountsWithoutTokens.push(account.email);
                continue;
            }
            const diagThreshold = account.modelQuotaThresholds?.[modelId]
                ?? account.quotaThreshold
                ?? (config.globalQuotaThreshold || undefined);
            if (this.#quotaTracker.isQuotaCritical(account, modelId, diagThreshold)) {
                criticalQuotaCount++;
                continue;
            }
        }

        // If all accounts are blocked by token bucket, calculate wait time
        if (noTokensCount > 0 && unusableCount === 0 && unhealthyCount === 0) {
            const waitMs = this.#tokenBucketTracker.getMinTimeUntilToken(accountsWithoutTokens);
            const reason = `all ${noTokensCount} account(s) exhausted token bucket, waiting for refill`;
            return { reason, waitMs };
        }

        // Build reason string
        const parts = [];
        if (unusableCount > 0) parts.push(`${unusableCount} unusable/disabled`);
        if (unhealthyCount > 0) parts.push(`${unhealthyCount} unhealthy`);
        if (noTokensCount > 0) parts.push(`${noTokensCount} no tokens`);
        if (criticalQuotaCount > 0) parts.push(`${criticalQuotaCount} critical quota`);

        const reason = parts.length > 0 ? parts.join(', ') : 'unknown';
        return { reason, waitMs: 0 };
    }
}

export default HybridStrategy;
