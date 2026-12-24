import { store } from './store'

/** WMO weather codes: drizzle, rain, snow, showers and storms all count as wet. */
export const isWet = (code: number) => code >= 51 && code <= 99

const here = () => new Promise<GeolocationPosition>((ok, no) => {
  if (!navigator.geolocation) return no(new Error('no location'))
  navigator.geolocation.getCurrentPosition(ok, no, { maximumAge: 3_600_000, timeout: 15_000 })
})

/** Make it rain in the room when it rains outside. Throws if location or the forecast is unavailable. */
export async function matchWeather() {
  const { coords } = await here()
  // One decimal is about 10 km: enough for weather, not enough to find anyone.
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude.toFixed(1)}&longitude=${coords.longitude.toFixed(1)}&current=weather_code`
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!r.ok) throw new Error(`forecast ${r.status}`)
  const code: unknown = (await r.json())?.current?.weather_code
  if (typeof code !== 'number') throw new Error('forecast has no weather')
  store.set((s) => { if (s.room.liveWeather) s.room.rain = isWet(code) })
}
