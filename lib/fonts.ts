import { Hanken_Grotesk } from 'next/font/google'

// The private apps' only typeface, and the <body> default. See DESIGN.md.
export const hanken = Hanken_Grotesk({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-ui',
  display: 'swap',
})
