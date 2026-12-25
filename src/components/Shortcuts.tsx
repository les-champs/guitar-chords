import { Icon } from './ui'

const KEYS: { group: string; keys: [string, string][] }[] = [
  {
    group: 'Song',
    keys: [
      ['space', 'Play or stop'],
      ['← →', 'Previous, next chord'],
      ['↑ ↓', 'Previous, next shape'],
      ['1–8', 'Length in beats'],
      ['← →', 'Over the words: move it a word'],
      ['⌥← ⌥→', 'Move the chord'],
      ['D  R  ⌫', 'Duplicate, replace, remove'],
      ['I', 'Piano or guitar'],
      ['S', 'Add a section'],
      ['N', 'New song'],
    ],
  },
  {
    group: 'Finding a chord',
    keys: [
      ['↵', 'Put it in the song'],
      ['⇧↑ ⇧↓', 'Previous, next root'],
      ['⇧← ⇧→', 'Previous, next on the list'],
      ['E  V', 'All shapes, saved ones'],
      ['F', 'Favorite'],
      ['B', 'Edit the shape'],
    ],
  },
  {
    group: 'Editing a shape',
    keys: [
      ['space', 'Hear it'],
      ['A  U', 'One by one, up-strum'],
      ['← →', 'Down, up the neck'],
      ['X', 'Clear'],
      ['I', 'Intervals'],
      ['K', 'Keep the notes when retuning'],
      ['N  S', 'Name it, save it'],
      ['↵  R', 'Add, replace'],
      ['esc', 'Done'],
    ],
  },
  {
    group: 'Anytime',
    keys: [
      ['⌘Z  ⇧⌘Z', 'Undo, redo'],
      ['⇧R', 'Record, stop'],
      ['M', 'Add audio'],
      ['P', 'Play or pause a recording'],
      ['⇧P', 'Put it in this section, or take it out'],
      ['[  ]', 'Back, on 5 seconds'],
      ['W', 'Write down its tune'],
      ['⇧W', 'Play the section’s tune'],
      ['↑ ↓  ⌫', 'On a note of a tune: change, remove'],
      ['T', 'Tuner'],
      ['H', 'Chord sound on click'],
      ['L', 'Light or dark'],
      [',', 'Settings'],
      ['?', 'This list'],
    ],
  },
  {
    group: 'Tuner',
    keys: [
      ['1–6', 'One string'],
      ['0', 'Any string'],
      ['↑ ↓', 'Tune that string up, down'],
    ],
  },
]

export function Shortcuts({ onClose }: { onClose: () => void }) {
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mod dialog shortcuts" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="mod-head">
          <b>Keys</b>
          <button className="key icon-key" onClick={onClose} aria-label="Close" autoFocus>
            <Icon name="close" size={16} />
          </button>
        </div>
        <div className="shortcut-cols">
          {KEYS.map(({ group, keys }) => (
            <dl key={group}>
              <div className="lbl">{group}</div>
              {keys.map(([k, what]) => (
                <div key={k + what}>
                  <dt>
                    <kbd>{k}</kbd>
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      </div>
    </div>
  )
}
