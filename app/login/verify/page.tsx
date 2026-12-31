import { Suspense } from 'react'
import { inter, playfair } from '@/lib/fonts-public'
import VerifyForm from '@/components/auth/VerifyForm'

export const metadata = { title: 'Enter your code', robots: { index: false } }

export default function VerifyPage() {
  return (
    <main className={`${inter.variable} ${playfair.variable} font-inter min-h-screen bg-beige flex flex-col items-center justify-center px-6 py-24`}>
      <div className="w-full max-w-sm text-center">
        <h1 className="font-playfair text-3xl md:text-4xl font-bold text-textPrimary mb-2">Enter your code</h1>
        <p className="text-textMuted mb-8">Open your authenticator app and type the 6-digit code for this site.</p>
        <Suspense fallback={<div className="h-12 bg-surface rounded-lg animate-pulse" />}>
          <VerifyForm />
        </Suspense>
      </div>
    </main>
  )
}
