'use client'

import { useEffect, useState } from 'react'

// Columns to stack the widgets in when the saved free-form layout is wider than
// the screen (phones, iPads, small windows). 0 means it fits: use it as drawn.
// Takes the element itself, not a ref: the container is a different element in
// each mode, and the observer has to follow it.
export function useFlowColumns(el: HTMLElement | null, layoutWidth: number): number | null {
  const [columns, setColumns] = useState<number | null>(null)

  useEffect(() => {
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      setColumns(w >= layoutWidth - 8 ? 0 : w >= 640 ? 2 : 1)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [el, layoutWidth])

  return columns
}
