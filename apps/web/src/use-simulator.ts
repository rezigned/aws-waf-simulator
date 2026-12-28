import { useEffect, useState } from 'react'
import type { Documents } from './documents'
import { loadEngine, type Answer, type Engine } from './engine'
import { toRequest, type Sample } from './samples'

/** Runs the simulator whenever an input changes. */
export function useSimulator(documents: Documents, search: string, samples: Sample[]) {
  const [engine, setEngine] = useState<Engine | null>(null)
  const [crash, setCrash] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [good, setGood] = useState<Answer | null>(null)
  const [redact, setRedact] = useState(false)
  const empty = !documents.current.trim()

  useEffect(() => { loadEngine().then(e => setEngine(() => e), e => setCrash(String(e))) }, [])

  const evaluate = (run: Engine, redact: boolean) => {
    try {
      const next = run({ ...documents, search, requests: samples.map(toRequest), redact })
      setCrash('')
      setAnswer(next)
      if (!next.fault) setGood(next)
    } catch (e) {
      setCrash(`The simulator stopped on this input: ${String(e)}`)
    }
  }
  useEffect(() => {
    if (!engine) return
    const timer = setTimeout(() => {
      if (empty) {
        setAnswer(null)
        setGood(null)
      } else evaluate(engine, redact)
    }, 120)
    return () => clearTimeout(timer)
  }, [engine, documents, search, samples, redact])

  return {
    ready: engine !== null,
    crash,
    /** The latest answer, which may be a fault. */
    answer,
    /** The latest answer without a fault. */
    good,
    redact,
    /** Evaluates at once rather than after a pause, so the names change in one step and nothing else moves. */
    toggleRedact(on: boolean) {
      if (engine && !empty) evaluate(engine, on)
      setRedact(on)
    },
  }
}
