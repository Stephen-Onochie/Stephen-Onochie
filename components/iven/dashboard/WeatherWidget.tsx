'use client'

import { useEffect, useState } from 'react'

interface WeatherData {
  temperatureF: number
  condition: string
  location: string
  humidity: number
}

export default function WeatherWidget() {
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/native-clock/weather')
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data) setWeather(data)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  return (
    <div
      className="rounded-[18px] p-6"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)' }}
    >
      <div className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase mb-4" style={{ color: 'var(--iven-accent)' }}>
        WEATHER
      </div>
      {loading ? (
        <div className="h-20 rounded-lg animate-pulse" style={{ background: 'var(--iven-grid)', opacity: 0.3 }} />
      ) : !weather ? (
        <div className="tabular-nums text-[11px] tracking-[0.06em]" style={{ color: 'var(--iven-muted)' }}>UNAVAILABLE</div>
      ) : (
        <div>
          <div className="flex items-baseline gap-1">
            <span className="tabular-nums font-semibold leading-none" style={{ fontSize: 42, color: 'var(--iven-text)' }}>
              {Math.round(weather.temperatureF)}
            </span>
            <span className="tabular-nums text-lg" style={{ color: 'var(--iven-muted)' }}>°F</span>
          </div>
          <div className="text-base mt-2" style={{ color: 'var(--iven-muted)' }}>{weather.condition}</div>
          <div className="tabular-nums text-[11px] tracking-[0.5px] uppercase mt-1" style={{ color: 'var(--iven-muted)' }}>
            {weather.location} · {weather.humidity}% humidity
          </div>
        </div>
      )}
    </div>
  )
}
