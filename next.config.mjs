/** @type {import('next').NextConfig} */

// Content-Security-Policy scoped to what the site actually loads:
// - self for app assets/API; Supabase for auth + storage (https + websocket realtime)
// - Instagram for the profile embed iframe; youtube-nocookie for Watchlist trailers
// - 'unsafe-inline' on scripts is required by Next.js' inline runtime; 'unsafe-eval'
//   only by its dev server, so production doesn't allow it
//   (tighten later with nonces if desired)
const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.trycloudflare.com",
  "frame-src https://www.instagram.com https://www.youtube-nocookie.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
]

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: cspDirectives.join('; '),
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(), geolocation=(self), browsing-topics=()',
  },
]

// Plaid Link runs from Plaid's own site, on the private apps only.
const plaidCsp = cspDirectives
  .map(d =>
    d.startsWith('script-src') || d.startsWith('frame-src') ? `${d} https://cdn.plaid.com`
      : d.startsWith('connect-src') ? `${d} https://production.plaid.com`
        : d
  )
  .join('; ')

const nextConfig = {
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      ...['/apps', '/apps/:path*', '/login/:path*'].map(source => ({ source, headers: [{ key: 'Content-Security-Policy', value: plaidCsp }] })),
    ]
  },
}

export default nextConfig
