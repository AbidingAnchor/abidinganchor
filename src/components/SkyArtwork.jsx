const SKY_ART = {
  day: 'images/sanctuary-welcome.webp',
  sunset: 'images/SunsetSky.jpg',
}

export default function SkyArtwork({ variant }) {
  if (variant === 'night' || !SKY_ART[variant]) {
    return (
      <div className="sky-artwork sky-artwork-night pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="sky-artwork-night-fill" />
      </div>
    )
  }

  const src = `${import.meta.env.BASE_URL}${SKY_ART[variant]}`
  return (
    <div className={`sky-artwork sky-artwork-${variant} pointer-events-none absolute inset-0 overflow-hidden`} aria-hidden>
      <img className="sky-artwork-photo" src={src} alt="" />
      <div className="sky-artwork-clouds" style={{ backgroundImage: `url("${src}")` }} />
    </div>
  )
}
