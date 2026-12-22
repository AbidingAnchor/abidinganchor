import { useMemo } from 'react'
import { membershipNameStyle } from '../utils/membership'

const SHIMMER_KEYFRAMES = `
  @keyframes shimmer-gold {
    0%   { background-position: 200% center; }
    100% { background-position: -200% center; }
  }
`

export function useNameStyle(supporterTier, nameColor, { onDark = false, legacyCosmetics = false, isFoundingMember = false } = {}) {
  return useMemo(() => {
    const isDayTheme = !onDark && (document.documentElement.getAttribute('data-theme') === 'day' ||
                       document.body.classList.contains('theme-day') ||
                       document.body.classList.contains('theme-morning') ||
                       document.body.classList.contains('theme-afternoon'));

    return membershipNameStyle({
      supporter_tier: supporterTier,
      name_color: nameColor,
      legacy_cosmetics: legacyCosmetics,
      is_founding_member: isFoundingMember,
    }, { onDark, isDayTheme })
  }, [supporterTier, nameColor, onDark, legacyCosmetics, isFoundingMember])
}

export { SHIMMER_KEYFRAMES }
