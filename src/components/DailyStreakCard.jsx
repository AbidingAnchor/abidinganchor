import { Check, Flame } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { WEEK_DAY_SHORT } from '../hooks/useStreakTracker'

const sundayFirst = [WEEK_DAY_SHORT.at(-1), ...WEEK_DAY_SHORT.slice(0, -1)]

/**
 * @param {object} props
 * @param {string[]} props.activeDays Short names present this week (e.g. 'Mon', 'Tue')
 * @param {number} [props.consecutiveStreak] Consecutive calendar-day streak from profiles.reading_streak.
 */
export default function DailyStreakCard({ activeDays = [], consecutiveStreak }) {
  const { t, i18n } = useTranslation()
  const today = new Date()
  const todayIndex = today.getDay()
  const locale = i18n.resolvedLanguage || i18n.language
  const shortDay = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const fullDay = new Intl.DateTimeFormat(locale, { weekday: 'long' })
  const activeThisWeek = sundayFirst.map((day, index) => index <= todayIndex && activeDays.includes(day))
  const days = activeThisWeek.map((active, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - todayIndex + index)
    return { code: sundayFirst[index], date, active, isToday: index === todayIndex }
  })

  let weekStreak = 0
  for (let index = todayIndex; index >= 0 && activeThisWeek[index]; index -= 1) {
    weekStreak += 1
  }

  const streakCount = Number.isFinite(Number(consecutiveStreak))
    ? Math.max(0, Number(consecutiveStreak))
    : weekStreak
  const streakMessage = streakCount === 0
    ? t('home.streakSubZero')
    : t('home.streakDay', { n: streakCount })

  return (
    <section className="sanctuary-streak" aria-labelledby="sanctuary-streak-title">
      <div className="sanctuary-streak-overview">
        <div className="sanctuary-streak-count">
          <Flame size={17} aria-hidden="true" />
          <strong>{new Intl.NumberFormat(locale).format(streakCount)}</strong>
        </div>
        <div>
          <h2 id="sanctuary-streak-title">{t('home.dailyStreak')}</h2>
          <p>{streakMessage}</p>
        </div>
      </div>
      <ol className="sanctuary-streak-days" role="list">
        {days.map(({ code, date, active, isToday }) => (
          <li
            key={code}
            className="sanctuary-streak-day"
            aria-current={isToday ? 'date' : undefined}
            aria-label={active ? `${fullDay.format(date)}, ${t('devotional.completed')}` : fullDay.format(date)}
            data-active={active || undefined}
          >
            <span className="sanctuary-streak-marker" aria-hidden="true">
              {active ? <Check size={15} strokeWidth={2.5} /> : <span />}
            </span>
            <span aria-hidden="true">{shortDay.format(date)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
