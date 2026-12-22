import SkyArtwork from './SkyArtwork'

/**
 * Resolves sky/background type from the device clock: "day" | "sunset" | "night".
 * Uses the user's local timezone (Date getters). Bands: day 06:00–18:00, sunset 18:00–20:00, night otherwise.
 * Second parameter is accepted for API compatibility; ignored (manual theme is not used).
 */
export function getBackgroundTypeForTime(date = new Date(), _themePreferenceLegacy = null) {
  const totalMinutes = date.getHours() * 60 + date.getMinutes()
  const dayStart = 6 * 60
  const sunsetStart = 18 * 60
  const nightStart = 20 * 60

  if (totalMinutes >= dayStart && totalMinutes < sunsetStart) return "day"
  if (totalMinutes >= sunsetStart && totalMinutes < nightStart) return "sunset"
  return "night"
}

export default function DayBackground() {
  return <SkyArtwork variant="day" />
}
