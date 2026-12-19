// SPDX-License-Identifier: MIT
// The video's timeline read top down, from the raw JSON of episode.json (and catalog.json for what each clip shows):
// one row per shot in the order they play, each with when it plays and what goes with it (on-screen text, music,
// narration). It imports nothing, so the project's own tests can hold its times against the engine's layout.

export type TimelineRow = {
  id: string
  /** When the shot plays, in seconds of the finished video. */
  start: number
  end: number
  /** The part of the story it is (cold-open, montage …). */
  beat: string
  /** What is on screen: the clip and what it shows, or a card's text. */
  shows: string
  /** Sped up, silent, held: said only when it is so. */
  how: string[]
  /** What starts during the shot: on-screen text, music, narration lines. */
  with: { kind: 'text' | 'music' | 'narration'; text: string; start: number }[]
}
export type Timeline = { title: string; durationSec: number; rows: TimelineRow[] }

type Json = Record<string, unknown>
const obj = (v: unknown): Json | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)
const list = (v: unknown): Json[] => (Array.isArray(v) ? (v as unknown[]).flatMap((x): Json[] => { const o = obj(x); return o ? [o] : [] }) : [])
const num = (v: unknown, otherwise: number) => (typeof v === 'number' && Number.isFinite(v) ? v : otherwise)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const short = (text: string, max: number) => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line
}

/** 0:07, 12:40, 1:02:05. */
export function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/**
 * The timeline of an episode.json, or null when it is not one (missing, half-written, another shape). Times are laid out
 * in whole frames as the engine lays them: a shot's source range at its speed (a card's seconds), then its held frames.
 */
export function timelineOf(episode: unknown, catalog?: unknown): Timeline | null {
  const ep = obj(episode)
  if (!ep || !Array.isArray(ep.items)) return null
  const fps = num(obj(ep.output)?.fps, 30)
  if (!(fps > 0)) return null
  const clips = new Map(list(obj(catalog)?.clips).map(c => [str(c.id), str(c.notes)]))
  let frame = 0
  const rows: TimelineRow[] = []
  for (const item of list(ep.items)) {
    const card = obj(item.card)
    const src = obj(item.src)
    const speed = num(item.speed, 1)
    if (!card && (!src || !(speed > 0))) return null
    const played = card ? num(card.sec, 0) : (num(src!.out, 0) - num(src!.in, 0)) / speed
    const hold = num(item.hold, 0)
    const start = frame / fps
    frame += Math.max(1, Math.round(played * fps)) + Math.round(hold * fps)
    const about = card ? '' : short(clips.get(str(item.clip)) ?? '', 70)
    rows.push({
      id: str(item.id),
      start,
      end: frame / fps,
      beat: str(item.beat),
      shows: card ? `Card: ${short(str(card.text) || str(card.image).split(/[\\/]/).pop() || str(card.style), 70)}` : about ? `${str(item.clip)} — ${about}` : str(item.clip),
      how: [...(!card && speed !== 1 ? [`${speed}× speed`] : []), ...(item.quiet === true ? ['no sound'] : []), ...(hold > 0 ? [`held ${hold} s`] : [])],
      with: [],
    })
  }
  // Each thing that goes with the picture is listed under the shot it starts in (the last shot, if it starts past the end).
  const under = (start: number) => rows.find(r => start < r.end - 1e-9) ?? rows.at(-1)
  const add = (kind: TimelineRow['with'][number]['kind'], start: number, text: string) => {
    if (text) under(start)?.with.push({ kind, start, text })
  }
  for (const o of list(ep.overlays)) add('text', num(o.start, 0), short(str(o.text), 80))
  for (const m of list(ep.music)) add('music', num(m.start, 0), short(str(m.track), 60))
  for (const s of list(ep.slots)) add('narration', num(s.start, 0), short(str(s.line), 120))
  for (const r of rows) r.with.sort((a, b) => a.start - b.start)
  return { title: str(ep.title), durationSec: frame / fps, rows }
}
