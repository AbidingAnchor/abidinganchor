export const NEW_DAILY_LIMITS = {
  free: 5,
  monthly: 20,
  lifetime: 20,
}

export const LEGACY_DAILY_LIMITS = {
  monthly: 50,
  lifetime: 200,
}

export function keepsLegacyCosmetics(profile) {
  return profile?.legacy_cosmetics === true
}

export function membershipRecognition(profile) {
  if (profile?.is_founding_member) return 'Founder'
  if (profile?.supporter_tier === 'lifetime') return 'Lifetime'
  if (profile?.supporter_tier === 'monthly') return 'Supporter'
  return ''
}

export function companionDailyLimit(profile) {
  const tier = NEW_DAILY_LIMITS[profile?.supporter_tier] !== undefined ? profile.supporter_tier : 'free'
  if (tier === 'free') return NEW_DAILY_LIMITS.free
  const stored = Number(profile?.companion_daily_limit)
  if (Number.isFinite(stored) && stored > 0) return stored
  if (profile?.legacy_cosmetics === true) return LEGACY_DAILY_LIMITS[tier] || NEW_DAILY_LIMITS[tier]
  return NEW_DAILY_LIMITS[tier]
}

const SHIMMER_STYLE = {
  background: 'linear-gradient(90deg, #8B6200, #D4A843, #FFE08A, #D4A843, #8B6200)',
  backgroundSize: '200% auto',
  WebkitBackgroundClip: 'text',
  WebkitTextFillColor: 'transparent',
  backgroundClip: 'text',
  animation: 'shimmer-gold 1.5s linear infinite',
}

export function membershipNameStyle(profile, { onDark = false, isDayTheme = false, fallback = 'var(--text-primary)' } = {}) {
  if (!keepsLegacyCosmetics(profile)) {
    if (onDark) return { color: isDayTheme ? '#B8860B' : 'rgba(255,255,255,0.9)' }
    return { color: fallback }
  }

  const colorToken = String(profile?.name_color || '').trim().toLowerCase()
  if (colorToken === 'shimmer-gold') return { ...SHIMMER_STYLE }
  if (profile?.name_color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(profile.name_color)) {
    return { color: profile.name_color }
  }
  if (profile?.supporter_tier === 'lifetime') return { ...SHIMMER_STYLE }
  if (profile?.supporter_tier === 'monthly') {
    return { color: isDayTheme ? '#4A4A6A' : '#93c5fd' }
  }
  if (onDark) return { color: isDayTheme ? '#B8860B' : 'rgba(255,255,255,0.9)' }
  return { color: fallback }
}
