import { useState } from 'react'
import type { Book, RecordSheet } from '../game/season/book'
import type { Config } from '../game/season/season'
import { drawDays, newestRules, sameMarket, strategies, variants } from '../game/season/season'
import { perkInfo } from '../game/season/market'
import { rivalInfo } from '../game/season/rivals'
import type { Variant } from '../game/season/types'
import { change, money, pct } from './ui'
import { Welcome } from './Park'
import { Seller } from './StaffedCart'

function shuffle() {
  return 1 + Math.floor(Math.random() * 999999)
}

export function Scores({ records, config }: { records: RecordSheet[]; config: Config }) {
  const matches = records.filter(r => sameMarket(r.config, config))
  if (!matches.length) return null
  return <div className="scores">
    <h3>Market #{config.seed} · Same opponents &amp; weather</h3>
    <table><thead><tr><th>Rules</th><th>Cups</th><th>Rating</th><th>Cash</th><th>Lead</th></tr></thead>
      <tbody>{matches.map((r, i) => <tr key={i}>
        <td>{variants[r.config.variant].name}</td><td>{r.sales}</td><td>{pct(r.satisfaction)}</td>
        <td>{money(r.cash)}</td><td>{r.margin === null ? '—' : change(r.margin)}</td>
      </tr>)}</tbody>
    </table>
    {matches.some(m => m.picks.length) && <details>
      <summary>Compare upgrades</summary>
      {matches.map((m, i) => <p key={i}><b>{variants[m.config.variant].name} · {money(m.cash)}</b>
        {' — '}{m.picks.map(id => perkInfo[id].name).join(', ') || 'No picks'}</p>)}
    </details>}
  </div>
}

export function Setup({ book, resume, start, online }: {
  book: Book; resume: () => void; start: (config: Config) => void; online?: () => void
}) {
  const previous = book.session?.run
  const unfinished = previous && previous.history.length < previous.config.days
  const [replace, setReplace] = useState(false)
  const [config, setConfig] = useState<Config>(() => ({
    seed: shuffle(), variant: 'draft', rivals: ['premium'], days: 7, ...previous?.config, rules: newestRules,
  }))
  const { days, variant, rivals, seed } = config
  function update(patch: Partial<Config>) {
    setConfig({ ...config, ...patch })
    setReplace(false)
  }
  const valid = Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff
  return <>
    <Welcome/>
    <div className="ticket setup">
      {online && <div className="line friends">
        <span><b>Play with a friend</b>Two to four people, live on any phone or computer.</span>
        <button onClick={online}>Play online</button>
      </div>}
      {previous && <div className="line recall">
        <button onClick={resume}>{unfinished ? 'Resume run' : 'Last receipt'} · #{previous.config.seed}</button>
        {!unfinished && <span>Change the rules to replay the same market.</span>}
      </div>}
      <div className="line"><h2>Choose your rules</h2>
        <div className="segments">{([7, 14, 30] as const).map(d =>
          <button key={d} aria-pressed={days === d} onClick={() => update({ days: d })}>{d} days</button>)}</div>
      </div>
      <div className="choices">{(Object.keys(variants) as Variant[]).map(id =>
        <button key={id} aria-pressed={variant === id} onClick={() => update({ variant: id })}>
          <b>{variants[id].name}</b>{variants[id].description}
        </button>)}</div>
      <p>{variant === 'classic' ? 'All stands play without upgrades.' : 'Pick on days ' +
        new Intl.ListFormat('en').format(drawDays(days).map(String)) + '. Upgrades last the whole run.'}</p>
      <div className="line"><h2>Computer rivals</h2><span>{rivals.length ? 'Deselect all to play alone.' : 'Practice solo'}</span></div>
      <div className="choices opponents">{strategies.map(style =>
        <button key={style} aria-pressed={rivals.includes(style)}
          onClick={() => update({ rivals: strategies.filter(s => s === style ? !rivals.includes(s) : rivals.includes(s)) })}>
          <Seller name={rivalInfo[style].name}/><span><b>{rivalInfo[style].name}</b>{rivalInfo[style].description}</span>
        </button>)}</div>
      <div className="line market-number">
        <label>Market # <input type="number" inputMode="numeric" min="1" max="4294967295" aria-label="Market number"
          value={seed || ''} onChange={e => update({seed: Number(e.target.value)})}/></label>
        <button onClick={() => update({ seed: shuffle() })}>Shuffle</button>
        {valid ? <span>Same number, same forecast.</span> : <span role="alert">Enter 1 to 4294967295.</span>}
      </div>
      <Scores records={book.records} config={config}/>
    </div>
    <div className="rail">
      {replace ? <><b>Replace your unfinished run?</b><button onClick={() => setReplace(false)}>Cancel</button></> :
        <div><b>{rivals.length ? 'Finish with the most cash.' : 'Set a personal best.'}</b>
          <span>{rivals.length ? 'Reputation breaks a tie.' : 'Keep your cash growing for ' + days + ' days.'}</span></div>}
      <button className="gold" id="start-week" disabled={!valid}
        onClick={() => unfinished && !replace ? setReplace(true) : start(config)}>
        {replace ? 'Replace run' : previous && previous.config.seed === seed && !unfinished ? 'Replay market' : 'Start run'} →</button>
    </div>
  </>
}
