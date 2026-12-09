'use client'

import { useEffect } from 'react'

export default function TripEffects() {
  useEffect(() => {
    const root = document.querySelector('.trip')
    if (!root) return
    root.classList.add('trip-js')

    const reveal = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-in')
          reveal.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    )
    root.querySelectorAll('[data-reveal]').forEach(el => reveal.observe(el))

    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.trip-nav a'))
    const spy = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          for (const link of links) {
            link.setAttribute('aria-current', String(link.hash === `#${entry.target.id}`))
          }
        }
      },
      { rootMargin: '-45% 0px -50% 0px' }
    )
    root.querySelectorAll('[data-chapter]').forEach(el => spy.observe(el))

    return () => {
      reveal.disconnect()
      spy.disconnect()
    }
  }, [])

  return null
}
