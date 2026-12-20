const KEYS: [string, string][] = [
  ['space or P', 'Hear the chord (down-strum)'],
  ['U', 'Up-strum'],
  ['A', 'Play the strings one by one'],
  ['← →', 'Previous / next shape'],
  ['↑ ↓', 'Previous / next chord in the list'],
  ['N', 'Show every chord note on the neck'],
  ['I', 'Intervals (1 3 5) instead of note names'],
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
          {KEYS.map(([k, d]) => (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        <p className="fine">Click any string on the diagram or the neck to hear that note alone.</p>
      </div>
    </div>
  )
}
