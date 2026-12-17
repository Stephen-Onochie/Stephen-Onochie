'use client'

import { Search, LayoutGrid, List } from 'lucide-react'
import type { Lane, CityTag, RoleType, Priority, ReferralStatus } from '@/types/internship'
import { POSTED_SORT_LABELS, type PostedSort } from '@/lib/internship/expiry'
import {
  LANE_LABELS,
  CITY_LABELS,
  ROLE_TYPE_LABELS,
  PRIORITY_LABELS,
  REFERRAL_LABELS,
} from '@/types/internship'

export interface Filters {
  lane: Lane | 'all'
  city: CityTag | 'all'
  roleType: RoleType | 'all'
  priority: Priority | 'all'
  referral: ReferralStatus | 'all'
  area: string | 'all'
  sort: PostedSort | 'all'
  paidOnly: boolean
  dupesOnly: boolean
}

export const EMPTY_FILTERS: Filters = {
  lane: 'all',
  city: 'all',
  roleType: 'all',
  priority: 'all',
  referral: 'all',
  area: 'all',
  sort: 'all',
  paidOnly: false,
  dupesOnly: false,
}

function FilterSelect<T extends string>({
  value,
  onChange,
  options,
  allLabel,
}: {
  value: T | 'all'
  onChange: (v: T | 'all') => void
  options: Record<string, string>
  allLabel: string
}) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value as T | 'all')}
      className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-lg px-2.5 py-1.5 cursor-pointer"
      style={{
        background: value === 'all' ? 'var(--iven-bg)' : 'color-mix(in srgb, var(--iven-accent) 14%, var(--iven-bg))',
        border: '1px solid var(--iven-border)',
        color: 'var(--iven-text)',
        outline: 'none',
      }}
    >
      <option value="all">{allLabel}</option>
      {Object.entries(options).map(([v, label]) => (
        <option key={v} value={v}>{label}</option>
      ))}
    </select>
  )
}

// Focus areas from the Sources tab sit in the Roles dropdown next to the fixed
// role types, so a new field shows up as a role filter the moment it's added.
const AREA_PREFIX = 'area:'

function RoleSelect({
  filters,
  onChange,
  areaOptions,
}: {
  filters: Filters
  onChange: (f: Filters) => void
  areaOptions: Record<string, string>
}) {
  const value = filters.area !== 'all' ? `${AREA_PREFIX}${filters.area}` : filters.roleType
  const areas = Object.entries(areaOptions)
  return (
    <select
      value={value}
      onChange={e => {
        const v = e.target.value
        if (v.startsWith(AREA_PREFIX)) onChange({ ...filters, roleType: 'all', area: v.slice(AREA_PREFIX.length) })
        else onChange({ ...filters, roleType: v as RoleType | 'all', area: 'all' })
      }}
      className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-lg px-2.5 py-1.5 cursor-pointer"
      style={{
        background: value === 'all' ? 'var(--iven-bg)' : 'color-mix(in srgb, var(--iven-accent) 14%, var(--iven-bg))',
        border: '1px solid var(--iven-border)',
        color: 'var(--iven-text)',
        outline: 'none',
      }}
    >
      <option value="all">All Roles</option>
      <optgroup label="Role types">
        {Object.entries(ROLE_TYPE_LABELS).map(([v, label]) => (
          <option key={v} value={v}>{label}</option>
        ))}
      </optgroup>
      {areas.length > 0 && (
        <optgroup label="Your fields (Sources)">
          {areas.map(([id, name]) => (
            <option key={id} value={`${AREA_PREFIX}${id}`}>{name}</option>
          ))}
        </optgroup>
      )}
    </select>
  )
}

export default function FilterBar({
  filters,
  onChange,
  search,
  onSearch,
  view,
  onView,
  areaOptions,
  dupeCount,
}: {
  filters: Filters
  onChange: (f: Filters) => void
  search: string
  onSearch: (s: string) => void
  view: 'board' | 'table'
  onView: (v: 'board' | 'table') => void
  areaOptions: Record<string, string>
  dupeCount: number
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap mb-4">
      <div
        className="flex items-center gap-2 rounded-lg px-3 py-1.5"
        style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)' }}
      >
        <Search size={14} style={{ color: 'var(--iven-muted)' }} />
        <input
          value={search}
          onChange={e => onSearch(e.target.value)}
          placeholder="Search company or role…"
          className="bg-transparent text-[13px] outline-none"
          style={{ color: 'var(--iven-text)', width: 200 }}
        />
      </div>

      <FilterSelect value={filters.lane} onChange={v => onChange({ ...filters, lane: v })} options={LANE_LABELS} allLabel="All Lanes" />
      <FilterSelect value={filters.city} onChange={v => onChange({ ...filters, city: v })} options={CITY_LABELS} allLabel="All Cities" />
      <RoleSelect filters={filters} onChange={onChange} areaOptions={areaOptions} />
      <FilterSelect value={filters.priority} onChange={v => onChange({ ...filters, priority: v })} options={PRIORITY_LABELS} allLabel="All Priority" />
      <FilterSelect value={filters.referral} onChange={v => onChange({ ...filters, referral: v })} options={REFERRAL_LABELS} allLabel="All Referral" />
      <FilterSelect value={filters.sort} onChange={v => onChange({ ...filters, sort: v })} options={POSTED_SORT_LABELS} allLabel="Default Order" />

      <button
        onClick={() => onChange({ ...filters, paidOnly: !filters.paidOnly })}
        className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-lg px-2.5 py-1.5"
        style={{
          background: filters.paidOnly ? 'color-mix(in srgb, #A8743B 18%, var(--iven-bg))' : 'var(--iven-bg)',
          border: '1px solid var(--iven-border)',
          color: filters.paidOnly ? '#A8743B' : 'var(--iven-muted)',
        }}
      >
        ⚑ Unconfirmed Pay
      </button>

      <button
        onClick={() => onChange({ ...filters, dupesOnly: !filters.dupesOnly })}
        className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-lg px-2.5 py-1.5"
        style={{
          background: filters.dupesOnly ? 'color-mix(in srgb, #A8743B 18%, var(--iven-bg))' : 'var(--iven-bg)',
          border: '1px solid var(--iven-border)',
          color: filters.dupesOnly ? '#A8743B' : 'var(--iven-muted)',
        }}
        title="Show only cards that repeat another card, grouped together"
      >
        ⧉ Duplicates{dupeCount > 0 ? ` ${dupeCount}` : ''}
      </button>

      <div className="flex-1" />

      <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--iven-border)' }}>
        {(['board', 'table'] as const).map(v => (
          <button
            key={v}
            onClick={() => onView(v)}
            className="px-2.5 py-1.5"
            style={{
              background: view === v ? 'var(--iven-accent)' : 'var(--iven-bg)',
              color: view === v ? '#2C1F0E' : 'var(--iven-muted)',
            }}
            title={v === 'board' ? 'Board view' : 'Table view'}
          >
            {v === 'board' ? <LayoutGrid size={15} /> : <List size={15} />}
          </button>
        ))}
      </div>
    </div>
  )
}
