import { useTranslation } from 'react-i18next'
import { BookOpen, Bookmark, Check, Flame, HandHeart, NotebookPen, Share2, Sparkles } from 'lucide-react'

export default function DailyEncounterCard({
  encounter,
  verseLoading,
  onWrite,
  onPray,
  onAskAi,
  onShareImage,
  onQuickSave,
  presence = { completedToday: false, currentStreak: 0 },
  onPresenceComplete = () => {},
}) {
  const { t } = useTranslation()
  const { text, reference, reflection, prompt } = encounter

  return (
    <article className="sanctuary-encounter" aria-labelledby="sanctuary-encounter-title">
      <div className="sanctuary-scripture">
        <h2 id="sanctuary-encounter-title" className="sanctuary-kicker">
          <BookOpen size={19} aria-hidden="true" />
          {t('home.dailyEncounterKicker')}
        </h2>
        {text ? (
          <blockquote className="sanctuary-scripture-quote">{text}</blockquote>
        ) : (
          <p className="sanctuary-scripture-status" role="status">
            {t(verseLoading ? 'bible.loading' : 'home.encounterVerseUnavailable')}
          </p>
        )}
        <p className="sanctuary-scripture-reference sanctuary-reference-divider">{reference}</p>
        <div className="sanctuary-verse-actions">
          <button type="button" onClick={onShareImage} aria-label={t('home.shareAsImage')}>
            <Share2 size={16} aria-hidden="true" />
            {t('home.encounterShareLink')}
          </button>
          <button type="button" onClick={onQuickSave} aria-label={t('home.encounterQuickSave')}>
            <Bookmark size={16} aria-hidden="true" />
            {t('home.encounterSaveLink')}
          </button>
        </div>
      </div>

      <div className="sanctuary-encounter-details">
        <div className="sanctuary-reflection">
          <p className="sanctuary-reflection-text">{reflection}</p>
          <p className="sanctuary-reflection-prompt">{prompt}</p>

          <div className="sanctuary-encounter-actions">
            <button className="sanctuary-button" type="button" onClick={onWrite}>
              <NotebookPen size={17} aria-hidden="true" />
              {t('home.encounterWrite')}
            </button>
            <button className="sanctuary-button" type="button" onClick={onPray}>
              <HandHeart size={17} aria-hidden="true" />
              {t('home.encounterPray')}
            </button>
            <button className="sanctuary-button" type="button" onClick={onAskAi}>
              <Sparkles size={17} aria-hidden="true" />
              {t('home.encounterAskAi')}
            </button>
          </div>
        </div>

        <div className="sanctuary-presence" data-celebrating={presence.justCompleted || undefined}>
          <p className="sanctuary-presence-label">
            <Flame size={16} aria-hidden="true" />
            {presence.currentStreak > 0
              ? t('home.presenceStreakLine', { n: presence.currentStreak }).replace(/^✨\s*/, '')
              : t('home.presenceStreakHint')}
          </p>
          {presence.completedToday ? (
            <div role="status">
              <p className="sanctuary-presence-label">
                <Check size={17} aria-hidden="true" />
                {t('home.presenceDoneLine')}
              </p>
              <p>{t('home.presenceComeBack')}</p>
            </div>
          ) : (
            <>
              <button
                className="sanctuary-button sanctuary-button-gold sanctuary-check-in"
                type="button"
                disabled={presence.ctaSyncing}
                aria-busy={presence.ctaSyncing || undefined}
                onClick={() => {
                  if (presence.ctaSyncing) return
                  void Promise.resolve(onPresenceComplete()).catch(() => {})
                }}
              >
                {t(presence.ctaSyncing ? 'home.presenceCtaSaving' : 'home.presenceCta')}
              </button>
              {presence.saveError ? <p className="sanctuary-presence-error" role="alert">{presence.saveError}</p> : null}
              <p>{t('home.presenceSubtleHint')}</p>
            </>
          )}
        </div>
      </div>
    </article>
  )
}
