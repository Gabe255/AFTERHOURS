import { useEffect, useRef, useState } from 'react'
import { audio, playStation, STATIONS } from './audio'
import { getBlob } from './db'
import type { Track } from './embeds'
import { isTrashed } from './files'
import { notify, session, store } from './store'

// The one player for the whole app. It is mounted above every device and never unmounts, so
// leaving the computer for the bedroom, or switching on the TV, does not interrupt playback.

let el: HTMLVideoElement | null = null
/** The live <video>, so the bedroom TV can show its frames. */
export const videoElement = () => el

let slot: HTMLElement | null = null
/** Reserve a place for the picture. Without one, it goes to the floating mini player. */
export function MediaSlot({ active = true }: { active?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active) return
    slot = ref.current
    return () => { slot = null }
  }, [active])
  return <div ref={ref} className="media-slot" />
}

export const isVisual = (t: Track | null) => !!t && (t.kind === 'embed' || (t.kind === 'file' && t.media === 'video'))
/** Only YouTube lets the page around it pause playback; the others are controlled in their own player. */
export const canPause = (t: Track | null) => !!t && (t.kind !== 'embed' || t.provider === 'YouTube')

export function play(track: Track) {
  if (track.kind === 'station') audio() // unlock sound while we still have the click
  if (track.kind === 'station' && store.get().station !== track.id) store.set((s) => void (s.station = track.id))
  session.set((s) => { s.track = track; s.playing = true })
}
/** The room is never silent unless you pause it: the last station you picked is what comes on. */
export function playUsual() {
  const s = STATIONS.find((x) => x.id === store.get().station) ?? STATIONS[0]
  play({ id: s.id, kind: 'station', title: s.title })
}
export const stopMedia = playUsual
export const toggle = () => {
  const t = session.get().track
  if (!t) playUsual()
  else if (canPause(t)) session.set((s) => void (s.playing = !s.playing))
}

export function playlist(kind: 'audio' | 'video'): Track[] {
  const files = store.get().files
  return files.filter((f) => f.kind === kind && !isTrashed(files, f)).map((f) => ({ id: f.id, kind: 'file', title: f.name, media: kind }))
}
export function skip(by: number) {
  const t = session.get().track
  if (!t || t.kind === 'embed') return
  const list: Track[] = t.kind === 'station' ? STATIONS.map((s) => ({ id: s.id, kind: 'station', title: s.title })) : playlist(t.media)
  const i = list.findIndex((x) => x.id === t.id)
  if (list.length) play(list[(i + by + list.length) % list.length])
}

export function MediaHost() {
  const { track, playing } = session.use((s) => s)
  const volume = store.use((s) => s.os.volume)
  const view = session.use((s) => s.view)
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [mini, setMini] = useState(true)
  const [pos, setPos] = useState({ x: 16, y: 72 })
  const visual = isVisual(track)

  useEffect(() => { el = video.current }, [])
  useEffect(() => { if (video.current) video.current.volume = volume }, [volume])

  useEffect(() => {
    const v = video.current!
    if (track?.kind !== 'file') { v.removeAttribute('src'); v.load(); return }
    let url: string | undefined
    let live = true
    getBlob(track.id).then((b) => {
      if (!live) return
      if (!b) throw new Error('missing')
      url = URL.createObjectURL(b)
      v.src = url
      if (session.get().playing) return v.play()
    }).catch((e: Error) => {
      // AbortError only means another track was picked meanwhile.
      if (!live || e.name === 'AbortError') return
      session.set((s) => void (s.playing = false))
      notify(`Can't play ${track.title}`, 'This browser may not support the format. MP4, WebM, MP3 and OGG work best.')
    })
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [track])

  useEffect(() => {
    playStation(track?.kind === 'station' && playing ? track.id : null)
    const v = video.current!
    if (track?.kind === 'file' && v.src) { if (playing) v.play().catch(() => {}); else v.pause() }
    if (track?.kind === 'embed' && track.provider === 'YouTube')
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: playing ? 'playVideo' : 'pauseVideo', args: [] }), 'https://www.youtube-nocookie.com')
  }, [track, playing])

  useEffect(() => {
    const ms = navigator.mediaSession
    if (!ms) return
    ms.metadata = track ? new MediaMetadata({ title: track.title, artist: 'AFTERHOURS' }) : null
    const on = (a: MediaSessionAction, f: () => void) => { try { ms.setActionHandler(a, f) } catch { /* action not supported here */ } }
    on('play', toggle)
    on('pause', toggle)
    on('nexttrack', () => skip(1))
    on('previoustrack', () => skip(-1))
  }, [track])

  // Follow the reserved slot. An iframe reloads if moved in the page, so it is only ever repositioned.
  useEffect(() => {
    if (!visual) return
    let raf = 0
    const follow = () => {
      raf = requestAnimationFrame(follow)
      const b = box.current
      if (!b) return
      setMini(!slot)
      if (slot) {
        const r = slot.getBoundingClientRect()
        Object.assign(b.style, { left: `${r.left}px`, top: `${r.top}px`, right: 'auto', bottom: 'auto', width: `${r.width}px`, height: `${r.height}px` })
      }
    }
    follow()
    return () => cancelAnimationFrame(raf)
  }, [visual])
  useEffect(() => {
    if (!mini || !box.current) return
    const h = track?.kind === 'embed' && track.height ? Math.min(track.height, 152) : 200
    Object.assign(box.current.style, { left: 'auto', top: 'auto', right: `${pos.x}px`, bottom: `${pos.y}px`, width: '320px', height: `${h + 32}px` })
  }, [mini, pos, track, view])

  const drag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    const [sx, sy] = [e.clientX, e.clientY]
    const from = pos
    const t = e.currentTarget as HTMLElement
    t.setPointerCapture(e.pointerId)
    t.onpointermove = (m) => setPos({
      x: Math.max(0, Math.min(innerWidth - 320, from.x + sx - m.clientX)),
      y: Math.max(0, Math.min(innerHeight - 232, from.y + sy - m.clientY)),
    })
    t.onpointerup = () => { t.onpointermove = null }
  }

  return (
    <div ref={box} className={`media-host ${visual ? '' : 'hidden'} ${mini ? 'mini' : ''}`}>
      {mini && visual && (
        <div className="media-bar" onPointerDown={drag}>
          <span>{track!.title}</span>
          <button onClick={stopMedia} aria-label="Close player">✕</button>
        </div>
      )}
      <video ref={video} playsInline controls={!mini} className={track?.kind === 'embed' ? 'hidden' : ''}
        onEnded={() => skip(1)}
        onPlay={() => session.set((s) => void (s.playing = true))}
        // Swapping tracks also fires pause, with the element emptied.
        onPause={(e) => { const v = e.currentTarget; if (v.src && !v.ended && v.readyState > 1) session.set((s) => void (s.playing = false)) }} />
      {track?.kind === 'embed' && (
        <iframe key={track.src} ref={frame} title={track.title}
          src={track.provider === 'YouTube' ? `${track.src}${track.src.includes('?') ? '&' : '?'}autoplay=1&enablejsapi=1&playsinline=1` : track.src}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write" referrerPolicy="strict-origin-when-cross-origin" />
      )}
    </div>
  )
}
