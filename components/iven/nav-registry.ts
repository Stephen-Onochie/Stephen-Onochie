import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  Clock,
  CheckSquare,
  Timer,
  Sprout,
  Shirt,
  MessageCircle,
  Hourglass,
  Tv2,
  Sofa,
  Activity,
  BookOpen,
  Clapperboard,
  Briefcase,
  Globe,
  ShieldCheck,
  GraduationCap,
  Gift,
  Trophy,
  Cpu,
  Wallet,
} from 'lucide-react'

export interface NavItem {
  id: string
  label: string
  icon: LucideIcon
  href: string
}

// Home is pinned above the reorderable list and never moves.
export const HOME_NAV_ITEM: NavItem = { id: 'home', label: 'HOME', icon: LayoutDashboard, href: '/apps' }

// Every mini app gets an entry here. The array order is the default sidebar
// order; a user's saved order (iven_preferences.sidebar_order) overrides it,
// and apps added here later are appended to the end of that saved order.
export const NAV_APPS: NavItem[] = [
  { id: 'native-clock', label: 'NATIVE CLOCK', icon: Clock, href: '/apps/native-clock' },
  { id: 'todo', label: 'TODO', icon: CheckSquare, href: '/apps/todo' },
  { id: 'standing-timer', label: 'STANDING TIMER', icon: Timer, href: '/apps/standing-timer' },
  // Replaced Project Waves; the old id keeps its saved place in the sidebar.
  { id: 'waves', label: 'HAIR GROWTH', icon: Sprout, href: '/apps/hair' },
  { id: 'stylemate', label: 'STYLEMATE', icon: Shirt, href: '/apps/stylemate' },
  { id: 'bubbles', label: 'BUBBLES', icon: MessageCircle, href: '/apps/bubbles' },
  { id: 'fast', label: 'FASTTRACK', icon: Hourglass, href: '/apps/fast' },
  { id: 'reading', label: 'READING', icon: BookOpen, href: '/apps/reading' },
  { id: 'watchlist', label: 'WATCHLIST', icon: Clapperboard, href: '/apps/watchlist' },
  { id: 'internship', label: 'INTERNSHIP', icon: Briefcase, href: '/apps/internship' },
  { id: 'health', label: 'HEALTH', icon: Activity, href: '/apps/health' },
  { id: 'lg-remote', label: 'LG REMOTE', icon: Tv2, href: '/apps/lg-remote' },
  { id: 'dorm', label: 'DORM OS', icon: Sofa, href: '/apps/dorm' },
  { id: 'site-settings', label: 'SITE SETTINGS', icon: Globe, href: '/apps/site-settings' },
  { id: 'ojis', label: 'OJIS @ 50', icon: ShieldCheck, href: '/apps/ojis' },
  { id: 'study', label: 'STUDY', icon: GraduationCap, href: '/apps/study' },
  { id: 'wishlist', label: 'WISHLIST', icon: Gift, href: '/apps/wishlist' },
  { id: 'deca', label: 'DECA', icon: Trophy, href: '/apps/deca' },
  { id: 'compute-node', label: 'COMPUTE NODE', icon: Cpu, href: '/apps/compute-node' },
  { id: 'finance', label: 'FINANCE', icon: Wallet, href: '/apps/finance' },
]

// Longest match wins so /apps/native-clock/settings belongs to Native Clock.
export function navItemFor(pathname: string): NavItem | undefined {
  return NAV_APPS.filter(i => pathname === i.href || pathname.startsWith(`${i.href}/`)).sort(
    (a, b) => b.href.length - a.href.length
  )[0]
}

// Labels are stored in capitals for the sidebar; this is the sentence-case name.
const NAME_OVERRIDES: Record<string, string> = {
  stylemate: 'StyleMate',
  fast: 'FastTrack',
  'lg-remote': 'LG Remote',
  dorm: 'Dorm OS',
  ojis: 'Ojis @ 50',
  deca: 'DECA',
  todo: 'To-do',
}
export function navName(item: NavItem): string {
  return NAME_OVERRIDES[item.id] ?? item.label.charAt(0) + item.label.slice(1).toLowerCase()
}

export const DEFAULT_NAV_ORDER = NAV_APPS.map(item => item.id)

// Retired ids whose app was merged into another: a saved order keeps the merged
// app in the slot the old one held.
const MERGED_NAV_IDS: Record<string, string> = {
  'public-view': 'site-settings',
  analytics: 'site-settings',
}

// Reconcile a saved order against the registry: drop ids that no longer exist,
// then append any registry apps missing from the saved order.
export function reconcileNavOrder(savedOrder: string[] | null | undefined): string[] {
  if (!savedOrder || savedOrder.length === 0) return DEFAULT_NAV_ORDER
  const known = new Set(DEFAULT_NAV_ORDER)
  const mapped = savedOrder.map(id => MERGED_NAV_IDS[id] ?? id)
  const kept = mapped.filter((id, index) => known.has(id) && mapped.indexOf(id) === index)
  const keptSet = new Set(kept)
  return [...kept, ...DEFAULT_NAV_ORDER.filter(id => !keptSet.has(id))]
}
