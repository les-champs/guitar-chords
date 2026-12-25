import { useEffect, useRef, useState } from 'react'
import { micError } from './audio/mic'

/** What to record as: what Safari makes, or else what other browsers do. */
const KINDS = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']

interface Running {
  recorder: MediaRecorder
  stream: MediaStream
  began: number
  /** Where it goes: worked out when you start, so going elsewhere meanwhile doesn't matter. */
  done: (sound: Blob, seconds: number) => void
}

/**
 * Recording with the mic. `seconds` is how long it's been going, or null when it isn't. The mic is
 * open only while you record, with the clean-up for calls off (it eats held notes).
 */
export function useRecorder(onError: (message: string) => void) {
  const [seconds, setSeconds] = useState<number | null>(null)
  const now = useRef<Running | 'starting' | null>(null)

  const start = async (done: Running['done']) => {
    if (now.current) return
    now.current = 'starting'
    let stream: MediaStream | undefined
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('This browser can’t record here.')
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      const mimeType = KINDS.find((k) => MediaRecorder.isTypeSupported(k))
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 128_000 })
      const run: Running = { recorder, stream, began: performance.now(), done }
      const parts: Blob[] = []
      recorder.ondataavailable = (e) => e.data.size && parts.push(e.data)
      // Also when the mic is unplugged: what there is so far is kept.
      recorder.onstop = () => {
        const length = (performance.now() - run.began) / 1000
        run.stream.getTracks().forEach((t) => t.stop())
        now.current = null
        setSeconds(null)
        if (parts.length) run.done(new Blob(parts, { type: recorder.mimeType || mimeType }), length)
        else onError('Nothing was recorded.')
      }
      recorder.start()
      now.current = run
      setSeconds(0)
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop())
      now.current = null
      onError(micError(e))
    }
  }
  const stop = () => {
    if (now.current && now.current !== 'starting' && now.current.recorder.state !== 'inactive') now.current.recorder.stop()
  }

  const on = seconds != null
  useEffect(() => {
    if (!on) return
    const tick = setInterval(() => now.current && now.current !== 'starting' && setSeconds((performance.now() - now.current.began) / 1000), 250)
    // Closing the page would lose it: the browser asks first.
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => {
      clearInterval(tick)
      window.removeEventListener('beforeunload', ask)
    }
  }, [on])
  return { seconds, start, stop }
}
