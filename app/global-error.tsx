'use client'

// Last resort: the root layout itself failed, so nothing it loads (fonts, CSS
// variables) can be relied on here.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: '20vh 24px', background: '#F5F0E8', color: '#2C1F0E', fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
        <p>The page failed to load.</p>
        <button onClick={reset} style={{ padding: '12px 20px', border: 0, borderRadius: 8, background: '#C9A84C', color: '#2C1F0E', fontSize: 16 }}>
          Try again
        </button>
      </body>
    </html>
  )
}
