const KEYS: [string, string][] = [
  ['In the library', ''],
  ['space or P', 'Hear the chord (down-strum)'],
  ['U', 'Up-strum'],
  ['A', 'Play the strings one by one'],
  ['← →', 'Previous / next shape'],
  ['↑ ↓', 'Previous / next chord in the list'],
  ['N', 'Show every chord note on the neck'],
  ['I', 'Intervals (1 3 5) instead of note names'],
  ['T', 'Tuner (chords, progressions and stats)'],
  ['In progressions', ''],
  ['space', 'Play along (or stop)'],
  ['← →', 'Change key'],
  ['↑ ↓', 'Tempo'],
  ['V · shift V', 'Next / previous version (minor, sevenths …)'],
  ['[ ]', 'Previous / next progression in the library'],
  ['F', 'Find: a name, a song, numerals (ii V I) or chords (Am F C G)'],
  ['R', 'Progression run'],
  ['In a session', ''],
  ['space', 'Check, hear, count a change'],
  ['1 2 3 4', 'Grade a review, or answer a quiz'],
  ['↵', 'Next step'],
  ['H · Y · S', 'Play it: show me · I played it · skip'],
  ['Anywhere', ''],
  ['⌘K or /', 'Search chords and commands'],
  ['?', 'This list'],
]

export function Shortcuts({ onClose }: { onClose: () => void }) {
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mod dialog" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="mod-head">
          <span className="lbl">Keyboard shortcuts</span>
          <button className="key small" onClick={onClose} aria-label="Close" autoFocus>
            ✕
          </button>
        </div>
        <dl className="shortcut-list">
          {KEYS.map(([k, d]) =>
            !d ? (
              <div key={k} className="shortcut-group lbl">
                {k}
              </div>
            ) : (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{d}</dd>
            </div>
            ),
          )}
        </dl>
        <p className="fine">Click any string on the diagram or the neck to hear that note alone.</p>
      </div>
    </div>
  )
}
