import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react'
import { WORSHIP_TRACKS } from '../data/worshipTracks'
import '../styles/sanctuary-tools.css'
import {
  useWorshipPlaybackState,
  worshipLoadAndPlay,
  worshipNext,
  worshipPrev,
  worshipSetVolume,
  worshipStartPlaybackFromOverlay,
  worshipTransportToggle,
} from '../lib/worshipGlobalAudio'

const tracks = WORSHIP_TRACKS

export default function WorshipPlayer({ visible, onClose, autoPlayToken = 0 }) {
  const wp = useWorshipPlaybackState()
  const { isPlaying, currentIndex, volume } = wp
  const [isMinimized, setIsMinimized] = useState(true)
  const [isVisible, setIsVisible] = useState(visible)

  const current = useMemo(() => tracks[currentIndex], [currentIndex])

  useEffect(() => {
    setIsVisible(visible)
  }, [visible])

  useEffect(() => {
    if (!autoPlayToken) return
    setIsVisible(true)
    worshipStartPlaybackFromOverlay()
  }, [autoPlayToken])

  const togglePlay = () => {
    worshipTransportToggle()
  }

  const nextTrack = () => worshipNext()
  const prevTrack = () => worshipPrev()

  /** Hide overlay only — does not stop playback */
  const closePlayer = () => {
    setIsVisible(false)
    onClose?.()
  }

  const handleVolumeChange = (e) => {
    const newVolume = parseFloat(e.target.value)
    if (Number.isFinite(newVolume)) worshipSetVolume(newVolume)
  }

  if (!isVisible) return null

  return (
    <div className={isMinimized ? 'sanctuary-worship-float' : 'sanctuary-worship-float'} data-mini={isMinimized || undefined}>
      {isMinimized ? (
        <button type="button" onClick={() => setIsMinimized(false)} aria-label="Open worship player">Worship</button>
      ) : (
        <article>
          <div className="sanctuary-tool-actions">
            <p className="sanctuary-tool-kicker">Worship</p>
            <button type="button" onClick={() => setIsMinimized(true)} aria-label="Minimize">–</button>
          </div>
          <p>{current?.name}</p>
          <div className="sanctuary-worship-controls">
            <button type="button" onClick={prevTrack} aria-label="Previous track"><SkipBack size={16} /></button>
            <button type="button" data-primary="true" onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>{isPlaying ? <Pause size={16} /> : <Play size={16} />}</button>
            <button type="button" onClick={nextTrack} aria-label="Next track"><SkipForward size={16} /></button>
          </div>
          <input type="range" min="0" max="1" step="0.01" value={volume} onChange={handleVolumeChange} aria-label="Volume" />
          <div className="sanctuary-tool-stack">
            {tracks.map((track, index) => (
              <button key={track.file} type="button" aria-current={currentIndex === index} onClick={() => void worshipLoadAndPlay(index)}>
                {track.name}
              </button>
            ))}
          </div>
          <button type="button" onClick={closePlayer}><X size={14} aria-hidden="true" /> Close</button>
        </article>
      )}
    </div>
  )
}
