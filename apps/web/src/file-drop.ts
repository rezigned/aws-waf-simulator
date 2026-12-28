import { useEffect, useRef, useState } from 'react'

const LIMIT = 5 * 1024 * 1024

/** Reads one JSON file, or throws a message meant for the page. */
export async function readFile(files: FileList | null | undefined): Promise<string> {
  if (!files?.length) throw new Error('That was not a file.')
  if (files.length > 1) throw new Error('Load one file at a time.')
  const [file] = files
  if (file.size > LIMIT) throw new Error(`${file.name} is larger than 5 MB.`)
  try {
    return await file.text()
  } catch {
    throw new Error(`${file.name} could not be read.`)
  }
}

/** Accepts a file dropped anywhere on the page. Returns whether one is being dragged over it. */
export function useFileDrop(onFiles: (files: FileList) => void): boolean {
  const [dragging, setDragging] = useState(false)
  const latest = useRef(onFiles)
  useEffect(() => { latest.current = onFiles })
  useEffect(() => {
    const stop = new AbortController()
    // Capture runs before the editor, which would insert the file at the cursor. Dragged text is left alone.
    const on = <K extends 'dragover' | 'dragleave' | 'drop'>(type: K, handle: (e: DragEvent) => void) =>
      window.addEventListener(type, e => { if (e.dataTransfer?.types.includes('Files')) handle(e) }, { capture: true, signal: stop.signal })
    on('dragover', e => {
      e.preventDefault()
      e.dataTransfer!.dropEffect = 'copy'
      setDragging(true)
    })
    on('dragleave', e => { if (!e.relatedTarget) setDragging(false) })
    on('drop', e => {
      e.preventDefault()
      e.stopPropagation()
      setDragging(false)
      latest.current(e.dataTransfer!.files)
    })
    return () => stop.abort()
  }, [])
  return dragging
}
