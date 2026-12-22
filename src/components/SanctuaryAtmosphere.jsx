import { useThemeBackgroundType } from '../hooks/useThemeBackgroundType'

const PHOTO = {
  day: '/images/sanctuary-welcome.webp',
  sunset: '/images/SunsetSky.jpg',
}

export default function SanctuaryAtmosphere() {
  const theme = useThemeBackgroundType()
  const photo = PHOTO[theme]

  return (
    <div className={`sanctuary-atmosphere sanctuary-atmosphere-${theme}`} aria-hidden="true">
      {photo ? (
        <img
          className="sanctuary-atmosphere-photo"
          src={photo}
          alt=""
        />
      ) : (
        <div className="sanctuary-atmosphere-moon" />
      )}
      {photo ? (
        <div className="sanctuary-atmosphere-clouds">
          <span />
          <span />
        </div>
      ) : null}
      <div className="sanctuary-atmosphere-fade" />
    </div>
  )
}
