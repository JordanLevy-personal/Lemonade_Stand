import { useEffect, useRef, useState } from 'react'
import { tracks } from '../game/season/soundtrack'
import type { Track } from '../game/season/soundtrack'
import trimDB from './music/mix.json'

// Vite emits asset URLs for the site and embeds the same six recordings
// in the offline build. Only decode the recording that's about to play.
const songs = import.meta.glob<string>('./music/*.mp3', { eager:true, query:'?url', import:'default' })
const key = 'market-week-music-v1'
type Settings = { favorite: Track | null; volume: number; muted: boolean }
type Voice = { song:Track; source:AudioBufferSourceNode; gain:GainNode }
function settings(): Settings {
  const defaults = { favorite:null, volume:32, muted:false }
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (saved && (saved.favorite === null || tracks.includes(saved.favorite)) &&
      Number.isInteger(saved.volume) && saved.volume >= 0 && saved.volume <= 100 && typeof saved.muted === 'boolean') {
      return saved
    }
  } catch { /* A blocked storage area doesn't prevent playback. */ }
  return defaults
}

class Player {
  private context = new AudioContext()
  private master = this.context.createGain()
  private current?: Voice
  private outgoing?: Voice
  private pending?: AbortController
  private loading?: Track

  constructor() {
    this.master.connect(this.context.destination)
  }
  resume() { return this.context.resume() }
  suspend() { return this.context.suspend() }
  close() {
    this.pending?.abort()
    void this.context.close()
  }
  private fade(voice:Voice, end:number) {
    const now = this.context.currentTime
    const level = voice.gain.gain
    const volume = level.value
    level.cancelScheduledValues(now)
    level.setValueAtTime(volume,now).linearRampToValueAtTime(0,end)
    voice.source.stop(end)
  }
  async play(song: Track, level: number) {
    const ctx = this.context
    this.master.gain.setTargetAtTime(level,ctx.currentTime,0.02)
    if (this.loading === song) return
    this.pending?.abort()
    this.loading = undefined
    if (this.current?.song === song || !level) return
    const request = new AbortController()
    this.pending = request
    this.loading = song
    try {
      const url = songs['./music/' + song.replaceAll(' ','-') + '.mp3']
      const response = await fetch(url,{signal:request.signal})
      if (!response.ok) throw Error('Recording unavailable')
      const clip = await ctx.decodeAudioData(await response.arrayBuffer())
      if (request.signal.aborted) return
      const source = ctx.createBufferSource()
      source.buffer = clip
      source.loop = true
      const gain = ctx.createGain()
      source.connect(gain).connect(this.master)
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
        if (this.outgoing?.source === source) this.outgoing = undefined
      }
      const now = ctx.currentTime
      const end = now + (this.current ? 0.85 : 0.32)
      // Each side of a crossfade keeps its own trim. The master belongs to the player.
      const target = 10 ** (trimDB[song] / 20)
      gain.gain.setValueAtTime(0,now).linearRampToValueAtTime(target,end)
      source.start(now)
      if (this.current) {
        // Tapping through the favorites should not leave a stack of older
        // loops playing or cut a half-faded phrase off at full volume.
        if (this.outgoing) this.fade(this.outgoing,now + 0.04)
        this.outgoing = this.current
        this.fade(this.current,end)
      }
      this.current = {song,source,gain}
    } catch (error) {
      if (!request.signal.aborted) throw error
    } finally {
      if (!request.signal.aborted) this.loading = undefined
    }
  }
}

export function Music({ suggestion, open, show }: { suggestion:Track; open:boolean; show:(open:boolean) => void }) {
  const [prefs, setPrefs] = useState(settings)
  const [error, setError] = useState('')
  const [started, setStarted] = useState(false)
  const player = useRef<Player | null>(null)
  const popup = useRef<HTMLDialogElement>(null)
  const selected = prefs.favorite ?? suggestion
  const level = prefs.muted ? 0 : prefs.volume / 100
  const choose = (next: Partial<Settings>) => {
    const value = {...prefs, ...next}
    setPrefs(value)
    setError('')
    try { localStorage.setItem(key,JSON.stringify(value)) }
    catch { setError('Music settings will last for this visit.') }
  }
  useEffect(() => {
    // Safari requires the context to be created during a gesture. Do not
    // start background playback simply because a saved game was restored.
    const activate = (event?: Event) => {
      // Following "Back to classic" can be the very first gesture. Starting
      // a download then races the navigation, especially in Mobile Safari.
      if (event?.target instanceof Element && event.target.closest('a[href]')) return
      if (!window.AudioContext || document.hidden) return
      try {
        player.current ??= new Player()
        void player.current.resume().then(() => setStarted(true)).catch(() => setError('Tap again to start music.'))
      } catch { setError('Audio isn’t available in this browser.') }
    }
    const visibility = () => {
      if (!player.current) return
      if (document.hidden) void player.current.suspend()
      else activate()
    }
    document.addEventListener('click',activate,true)
    document.addEventListener('keydown',activate,true)
    document.addEventListener('visibilitychange',visibility)
    return () => {
      document.removeEventListener('click',activate,true)
      document.removeEventListener('keydown',activate,true)
      document.removeEventListener('visibilitychange',visibility)
      player.current?.close()
      player.current = null
    }
  },[])
  useEffect(() => {
    if (!started) return
    void player.current?.play(selected,level).catch(() => setError('Couldn’t play ' + selected + '. Try another track.'))
  },[selected,level,started])
  useEffect(() => {
    const dialog = popup.current
    if (!dialog || dialog.open === open) return
    if (open) dialog.showModal()
    else dialog.close()
  },[open])
  return <>
    <button className="music-launch" aria-label="Sound and music" aria-haspopup="dialog"
      title={(prefs.muted ? 'Muted · ' : '') + selected} onClick={() => show(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
        <path d="M8 4 21 2v14a4 3 0 1 1-2-2.6V7l-9 1.5V18a4 3 0 1 1-2-2.6Z"/>
        {!level && <path d="M2 2l20 20" stroke="currentColor" strokeWidth="2.5"/>}
      </svg>
    </button>
    <dialog className="sound-panel" aria-labelledby="music-title" ref={popup} onCancel={() => show(false)}>
      <div className="line"><h2 id="music-title">Sound and music</h2><button onClick={() => show(false)}>Done</button></div>
      <p>{!level ? 'Muted' : 'Now playing'} · <b>{selected}</b></p>
      <button aria-label="Automatic · weather and events" aria-pressed={!prefs.favorite}
        onClick={() => choose({favorite:null})}>Automatic · weather &amp; events</button>
      <p>Pick a favorite to keep it playing across days.</p>
      <div className="track-list">{tracks.map(song => <button key={song} aria-label={song} aria-pressed={song === prefs.favorite}
        onClick={() => choose({favorite:song})}>{song}</button>)}</div>
      <label>Music<input type="range" aria-label="Music volume" min="0" max="100" value={prefs.volume}
        onChange={e => choose({volume:e.target.valueAsNumber})}/>{prefs.volume}%</label>
      <label><input type="checkbox" checked={prefs.muted} onChange={e => choose({muted:e.target.checked})}/>Mute music</label>
      {error && <p role="alert">{error}</p>}
    </dialog>
  </>
}
