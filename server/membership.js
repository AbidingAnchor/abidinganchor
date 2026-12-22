/** Published Companion allowances for new memberships. Existing purchases keep a stored limit. */
export const NEW_DAILY_LIMITS = {
  free: 5,
  monthly: 20,
  lifetime: 20,
}

/** Allowances already purchased before the 2.0 membership change. */
export const LEGACY_DAILY_LIMITS = {
  monthly: 50,
  lifetime: 200,
}

export const DAILY_LIMITS = NEW_DAILY_LIMITS

function validTier(value) {
  const tier = String(value || 'free')
  return NEW_DAILY_LIMITS[tier] !== undefined ? tier : 'free'
}

function storedLimit(profile) {
  const stored = Number(profile?.companion_daily_limit)
  return Number.isFinite(stored) && stored > 0 ? stored : 0
}

export function companionDailyLimit(profile) {
  const tier = validTier(profile?.supporter_tier)
  if (tier === 'free') return NEW_DAILY_LIMITS.free
  const stored = storedLimit(profile)
  if (stored) return stored
  if (profile?.legacy_cosmetics === true) return LEGACY_DAILY_LIMITS[tier] || NEW_DAILY_LIMITS[tier]
  return NEW_DAILY_LIMITS[tier]
}

export function grantedCompanionLimit(tier, profile = {}) {
  const next = NEW_DAILY_LIMITS[validTier(tier)] || NEW_DAILY_LIMITS.free
  const currentTier = validTier(profile?.supporter_tier)
  const stored = storedLimit(profile)
  const legacy = profile?.legacy_cosmetics === true && currentTier !== 'free'
    ? (LEGACY_DAILY_LIMITS[currentTier] || 0)
    : 0
  return Math.max(next, stored, legacy)
}

export function keepsLegacyCosmetics(profile) {
  return profile?.legacy_cosmetics === true
}
