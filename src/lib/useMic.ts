import { useEffect, useRef, useState } from 'react'
import { micError, releaseSharedMic, acquireMic, type Mic, type MicFrame } from './audio/mic'

export type MicStatus = 'off' | 'starting' | 'on' | 'error'

/**
 * Turns the mic on while `active`, and calls `onFrame` about ten times a second.
 * Status 'starting' covers the permission prompt and the quiet-room check.
 */
export function useMic(active: boolean, onFrame?: (mic: Mic, frame: MicFrame) => void, everyMs = 100) {
  const [status, setStatus] = useState<MicStatus>('off')
  const [error, setError] = useState('')
  const [level, setLevel] = useState(0)
  const cb = useRef(onFrame)
  useEffect(() => {
    cb.current = onFrame
  })

  useEffect(() => {
    if (!active) return
    let stop = false
    let timer: ReturnType<typeof setInterval> | undefined
    // Mic setup is an outside system: state follows its promise.
    queueMicrotask(() => !stop && setStatus('starting'))
    acquireMic().then(
      (mic) => {
        if (stop) return
        setStatus('on')
        timer = setInterval(() => {
          const f = mic.read()
          setLevel(Math.min(1, f.rms * 8))
          cb.current?.(mic, f)
        }, everyMs)
      },
      (e) => {
        if (stop) return
        setError(micError(e))
        setStatus('error')
      },
    )
    return () => {
      stop = true
      clearInterval(timer)
      releaseSharedMic()
      setStatus('off')
      setLevel(0)
    }
  }, [active, everyMs])

  return { status, error, level }
}
