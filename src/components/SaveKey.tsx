/** Keep something (in your notebook, unless told where), or take it back out. */
export function SaveKey({ saved, onSave, disabled, where = 'your notebook', why = ' for songwriting' }: { saved: boolean; onSave: () => void; disabled?: boolean; where?: string; why?: string }) {
  return (
    <button
      className={`key save-key${saved ? ' on' : ''}`}
      aria-pressed={saved}
      onClick={onSave}
      disabled={disabled}
      title={saved ? `In ${where}. Click to take it out.` : `Keep this in ${where}${why}`}
    >
      {saved ? '★ Saved' : '☆ Save'} <kbd>S</kbd>
    </button>
  )
}
