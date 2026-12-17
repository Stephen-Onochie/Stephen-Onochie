import type { Metadata, Viewport } from 'next'
import SiteAnalytics from '@/components/SiteAnalytics'
import { hanken } from '@/lib/fonts'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://www.stephenonochie.com'),
  title: 'Stephen Onochie',
  description: 'Computer Engineering student at Purdue. Engineer and founder of SBS Digital LLC.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Stephen',
  },
  other: {
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'default',
    'apple-mobile-web-app-title': 'Stephen',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#C9A84C',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning className={hanken.variable}>
      <body className="font-ui antialiased">
        {children}
        <SiteAnalytics />
      </body>
    </html>
  )
}
