/** Keep something in your notebook (or take it back out). */
export function SaveKey({ saved, onSave, disabled }: { saved: boolean; onSave: () => void; disabled?: boolean }) {
  return (
    <button
      className={`key save-key${saved ? ' on' : ''}`}
      aria-pressed={saved}
      onClick={onSave}
      disabled={disabled}
      title={saved ? 'In your notebook. Click to take it out.' : 'Keep this in your notebook for songwriting'}
    >
      {saved ? '★ Saved' : '☆ Save'} <kbd>S</kbd>
    </button>
  )
}
