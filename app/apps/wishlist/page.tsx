'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, ImageIcon, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import IvenModule from '@/components/iven/IvenModule'
import { createClient } from '@/lib/supabase/client'
import {
  MAX_SIZES, WISHLIST_CATEGORIES, WISHLIST_GOAL, WISHLIST_PATH, WISHLIST_YEAR,
  isWishlistCategory, normalizeImageUrl, normalizeUrl, validateDraft,
} from '@/lib/wishlist/items'
import {
  addItem, deleteItem, findImageFor, loadWishlist, saveOrder, saveSizes, setItemImage, updateItem,
} from '@/lib/wishlist/supabase'
import type { WishlistCategoryId, WishlistItemDraft, WishlistItemRow, WishlistSize } from '@/types/wishlist'

const MODULE_INDEX = 17

const card: React.CSSProperties = {
  background: 'var(--iven-surface)',
  border: '1px solid var(--iven-grid)',
  borderRadius: 14,
}
const label: React.CSSProperties = { color: 'var(--iven-muted)', letterSpacing: '2px' }
const field: React.CSSProperties = {
  background: 'var(--iven-bg)',
  border: '1px solid var(--iven-muted)',
  color: 'var(--iven-text)',
}
const fieldClass = 'w-full px-3 py-2.5 rounded-lg font-inter text-[15px]'
const iconButton = 'inline-flex items-center justify-center w-10 h-10 rounded-lg disabled:opacity-30'

const emptyDraft = (category: WishlistCategoryId): WishlistItemDraft => ({
  category, name: '', brand: '', detail: '', price: '', url: '', imageUrl: '',
})

const draftOf = (item: WishlistItemRow): WishlistItemDraft => ({
  category: isWishlistCategory(item.category) ? item.category : WISHLIST_CATEGORIES[0].id,
  name: item.name,
  brand: item.brand,
  detail: item.detail,
  price: item.price,
  url: item.url ?? '',
  imageUrl: item.image_url ?? '',
})

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'link'
  }
}

// A gift's photo, hot-linked from the store. Falls back to a placeholder when
// there is none or the store stops serving it.
function Thumb({ src, size, busy = false }: { src: string | null; size: number; busy?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null)
  const show = src && failed !== src
  return (
    <div
      className="shrink-0 overflow-hidden rounded-lg flex items-center justify-center"
      style={{ width: size, height: size, background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)', color: 'var(--iven-muted)' }}
    >
      {busy ? (
        <Loader2 size={18} className="animate-spin" aria-label="Finding a photo" />
      ) : show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        <ImageIcon size={18} aria-hidden="true" />
      )}
    </div>
  )
}

// Which form is open: a new gift in a category, or an existing gift by id.
type Editing = { mode: 'new'; category: WishlistCategoryId } | { mode: 'edit'; id: string } | null

function ItemForm({
  initial, isNew, saving, error, onSave, onCancel,
}: {
  initial: WishlistItemDraft
  isNew: boolean
  saving: boolean
  error: string | null
  onSave: (draft: WishlistItemDraft) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const set = (patch: Partial<WishlistItemDraft>) => setDraft(prev => ({ ...prev, ...patch }))
  const [finding, setFinding] = useState(false)
  const [findNote, setFindNote] = useState<string | null>(null)
  const linkOk = Boolean(normalizeUrl(draft.url))

  async function findPhoto() {
    setFinding(true)
    setFindNote(null)
    const found = await findImageFor(draft.url)
    if (found) set({ imageUrl: found })
    else setFindNote('That store didn’t share a photo. Paste a photo address instead, or leave it blank.')
    setFinding(false)
  }

  return (
    <form
      className="p-4 grid gap-3 sm:grid-cols-2"
      style={{ ...card, borderColor: 'var(--iven-accent)' }}
      onSubmit={ev => {
        ev.preventDefault()
        onSave(draft)
      }}
    >
      <label className="grid gap-1 sm:col-span-2">
        <span className="font-mono text-[10px] font-semibold uppercase" style={label}>Gift name</span>
        <input
          autoFocus
          required
          maxLength={120}
          value={draft.name}
          onChange={ev => set({ name: ev.target.value })}
          placeholder="Crest T-Shirt"
          className={fieldClass}
          style={field}
        />
      </label>
      <label className="grid gap-1">
        <span className="font-mono text-[10px] font-semibold uppercase" style={label}>Brand</span>
        <input
          maxLength={80}
          value={draft.brand}
          onChange={ev => set({ brand: ev.target.value })}
          placeholder="Gymshark"
          className={fieldClass}
          style={field}
        />
      </label>
      <label className="grid gap-1">
        <span className="font-mono text-[10px] font-semibold uppercase" style={label}>Price</span>
        <input
          maxLength={40}
          value={draft.price}
          onChange={ev => set({ price: ev.target.value })}
          placeholder="$22"
          className={fieldClass}
          style={field}
        />
      </label>
      <label className="grid gap-1">
        <span className="font-mono text-[10px] font-semibold uppercase" style={label}>Category</span>
        <select
          value={draft.category}
          onChange={ev => set({ category: ev.target.value as WishlistCategoryId })}
          className={fieldClass}
          style={field}
        >
          {WISHLIST_CATEGORIES.map(c => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span className="font-mono text-[10px] font-semibold uppercase" style={label}>Link (optional)</span>
        <input
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          maxLength={2000}
          value={draft.url}
          onChange={ev => set({ url: ev.target.value })}
          placeholder="https://…"
          className={fieldClass}
          style={field}
        />
      </label>
      <div className="grid gap-1 sm:col-span-2">
        <label htmlFor="gift-photo" className="font-mono text-[10px] font-semibold uppercase" style={label}>
          Photo (optional)
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Thumb src={normalizeImageUrl(draft.imageUrl)} size={46} busy={finding} />
          <input
            id="gift-photo"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={2000}
            value={draft.imageUrl}
            onChange={ev => set({ imageUrl: ev.target.value })}
            placeholder="Photo address"
            className={`${fieldClass} min-w-0 flex-1 basis-40`}
            style={field}
          />
          <button
            type="button"
            disabled={!linkOk || finding}
            onClick={findPhoto}
            aria-label="Find a photo from the link"
            title="Find a photo from the link"
            className="inline-flex grow sm:grow-0 items-center justify-center gap-1.5 h-[46px] px-3 rounded-lg font-inter text-sm disabled:opacity-40"
            style={{ color: 'var(--iven-text)', border: '1px solid var(--iven-muted)' }}
          >
            <Search size={15} aria-hidden="true" /> Find from link
          </button>
        </div>
        <p role="status" className="font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>
          {findNote ?? (isNew ? 'Leave this blank and the photo comes from the link.' : 'Find pulls the photo from the link again.')}
        </p>
      </div>
      <label className="grid gap-1 sm:col-span-2">
        <span className="font-mono text-[10px] font-semibold uppercase" style={label}>
          Note for the buyer (color, fit, size)
        </span>
        <textarea
          rows={2}
          maxLength={300}
          value={draft.detail}
          onChange={ev => set({ detail: ev.target.value })}
          placeholder="Regular fit. Grey or black."
          className={fieldClass}
          style={field}
        />
      </label>

      {error && (
        <p role="alert" className="sm:col-span-2 font-inter text-sm" style={{ color: '#d9534f' }}>
          {error}
        </p>
      )}

      <div className="sm:col-span-2 flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 h-11 px-5 rounded-lg font-inter text-sm font-semibold disabled:opacity-60"
          style={{ background: 'var(--iven-accent)', color: 'var(--iven-bg)' }}
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save gift
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-11 px-4 rounded-lg font-inter text-sm"
          style={{ color: 'var(--iven-muted)', border: '1px solid var(--iven-grid)' }}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

export default function WishlistManagerPage() {
  const supabase = useMemo(() => createClient(), [])
  const [userId, setUserId] = useState<string | null>(null)
  const [items, setItems] = useState<WishlistItemRow[]>([])
  const [sizes, setSizes] = useState<WishlistSize[]>([])
  const [savedSizes, setSavedSizes] = useState<WishlistSize[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [savingSizes, setSavingSizes] = useState(false)
  const [findingFor, setFindingFor] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) {
      setLoadError('Not signed in.')
      setLoading(false)
      return
    }
    setUserId(auth.user.id)
    try {
      const data = await loadWishlist(supabase)
      setItems(data.items)
      setSizes(data.sizes)
      setSavedSizes(data.sizes)
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load.')
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    load()
  }, [load])

  const byCategory = useCallback(
    (category: string) => items.filter(i => i.category === category).sort((a, b) => a.sort - b.sort),
    [items]
  )

  const openForm = (next: Editing) => {
    setFormError(null)
    setEditing(next)
  }

  async function save(draft: WishlistItemDraft) {
    if (!userId || !editing) return
    const invalid = validateDraft(draft)
    if (invalid) {
      setFormError(invalid)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const endOf = (category: string, exceptId?: string) =>
        Math.max(-1, ...items.filter(i => i.category === category && i.id !== exceptId).map(i => i.sort)) + 1
      if (editing.mode === 'new') {
        const row = await addItem(supabase, userId, draft, endOf(draft.category))
        setItems(prev => [...prev, row])
        setEditing(null)
        setNotice('Saved. It’s live on the family page.')
        if (row.url && !row.image_url) void pullPhoto(row)
        return
      } else {
        const current = items.find(i => i.id === editing.id)
        const moved = current && current.category !== draft.category
        const row = await updateItem(supabase, editing.id, draft, moved ? endOf(draft.category, editing.id) : undefined)
        setItems(prev => prev.map(i => (i.id === row.id ? row : i)))
      }
      setEditing(null)
      setNotice('Saved. It’s live on the family page.')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  // First add only: pull the gift's photo from its link in the background.
  async function pullPhoto(row: WishlistItemRow) {
    if (!row.url) return
    setFindingFor(row.id)
    try {
      const found = await findImageFor(row.url)
      if (found) {
        const updated = await setItemImage(supabase, row.id, found)
        setItems(prev => prev.map(i => (i.id === updated.id ? updated : i)))
        setNotice('Saved, with a photo from the link. It’s live on the family page.')
      } else {
        setNotice('Saved. That store didn’t share a photo, so edit the gift to add one if you want.')
      }
    } catch {
      setNotice('Saved, but the photo didn’t stick. Edit the gift and tap Find to try again.')
    } finally {
      setFindingFor(null)
    }
  }

  async function remove(item: WishlistItemRow) {
    const ok = window.confirm(
      `Remove "${item.name}" from the list? If someone already bought it, they won't be told it came off.`
    )
    if (!ok) return
    const before = items
    setItems(prev => prev.filter(i => i.id !== item.id))
    try {
      await deleteItem(supabase, item.id)
      setNotice('Removed.')
    } catch {
      setItems(before)
      setNotice('Could not remove that one. Try again.')
    }
  }

  async function move(item: WishlistItemRow, direction: -1 | 1) {
    const list = byCategory(item.category)
    const from = list.findIndex(i => i.id === item.id)
    const to = from + direction
    if (to < 0 || to >= list.length) return
    const next = [...list]
    next.splice(to, 0, next.splice(from, 1)[0])
    const order = next.map((i, index) => ({ id: i.id, sort: index }))
    const sortById = new Map(order.map(o => [o.id, o.sort]))
    const before = items
    setItems(prev => prev.map(i => (sortById.has(i.id) ? { ...i, sort: sortById.get(i.id)! } : i)))
    try {
      await saveOrder(supabase, order.filter(o => before.find(i => i.id === o.id)?.sort !== o.sort))
    } catch {
      setItems(before)
      setNotice('Could not save the new order. Try again.')
    }
  }

  const sizesDirty = JSON.stringify(sizes) !== JSON.stringify(savedSizes)

  async function persistSizes() {
    if (!userId) return
    setSavingSizes(true)
    try {
      const cleaned = await saveSizes(supabase, userId, sizes)
      setSizes(cleaned)
      setSavedSizes(cleaned)
      setNotice('Sizes saved.')
    } catch {
      setNotice('Could not save sizes. Try again.')
    } finally {
      setSavingSizes(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${WISHLIST_PATH}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setNotice(`Copy didn’t work here. The link is ${window.location.origin}${WISHLIST_PATH}`)
    }
  }

  if (loading) {
    return (
      <IvenModule index={MODULE_INDEX} title="Wishlist">
        <div className="flex items-center gap-2 font-inter text-sm" style={{ color: 'var(--iven-muted)' }}>
          <Loader2 size={16} className="animate-spin" /> Loading your list…
        </div>
      </IvenModule>
    )
  }

  return (
    <IvenModule index={MODULE_INDEX} title="Wishlist">
      <div className="mx-auto w-full max-w-3xl">
        {loadError && (
          <div className="mb-4 px-4 py-3 font-inter text-sm" style={{ ...card, color: '#d9534f' }}>
            Couldn&apos;t load the wishlist: {loadError}
          </div>
        )}

        <div className="p-4 mb-6 flex flex-wrap items-center gap-x-5 gap-y-3" style={card}>
          <div className="mr-auto">
            <div className="font-mono text-[10px] font-semibold uppercase" style={label}>
              Christmas {WISHLIST_YEAR}
            </div>
            <div className="mt-1 font-mono text-3xl font-bold tabular-nums" style={{ color: 'var(--iven-text)' }}>
              {items.length}
              <span className="font-inter text-sm font-medium ml-1.5" style={{ color: 'var(--iven-muted)' }}>
                of about {WISHLIST_GOAL} gifts
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 h-11 px-4 rounded-lg font-inter text-sm font-semibold"
            style={{ background: 'var(--iven-accent)', color: 'var(--iven-bg)' }}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy family link'}
          </button>
          <a
            href={WISHLIST_PATH}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-11 px-4 rounded-lg font-inter text-sm"
            style={{ color: 'var(--iven-text)', border: '1px solid var(--iven-grid)' }}
          >
            <ExternalLink size={15} /> View page
          </a>
        </div>

        <div role="status" aria-live="polite">
          {notice && (
            <div className="mb-4 px-4 py-3 flex items-start gap-3 font-inter text-sm" style={{ ...card, color: 'var(--iven-text)' }}>
              <span className="flex-1">{notice}</span>
              <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} style={{ color: 'var(--iven-muted)' }}>
                <X size={16} />
              </button>
            </div>
          )}
        </div>

        <section className="mb-8" aria-labelledby="sizes-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-2">
            <h2 id="sizes-heading" className="font-playfair font-bold text-xl whitespace-nowrap" style={{ color: 'var(--iven-text)' }}>
              My sizes
            </h2>
            <span className="font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>Shown at the top of the family page</span>
          </div>
          <div className="p-4 grid gap-2" style={card}>
            {sizes.length === 0 && (
              <p className="font-inter text-sm" style={{ color: 'var(--iven-muted)' }}>
                No sizes yet. Add tees and shoes so nobody has to ask.
              </p>
            )}
            {sizes.map((size, index) => (
              <div key={index} className="flex gap-2">
                <input
                  aria-label={`Size ${index + 1} label`}
                  maxLength={40}
                  value={size.label}
                  onChange={ev => setSizes(prev => prev.map((s, i) => (i === index ? { ...s, label: ev.target.value } : s)))}
                  placeholder="Tees"
                  className={`${fieldClass} min-w-0 flex-1`}
                  style={field}
                />
                <input
                  aria-label={`Size ${index + 1} value`}
                  maxLength={40}
                  value={size.value}
                  onChange={ev => setSizes(prev => prev.map((s, i) => (i === index ? { ...s, value: ev.target.value } : s)))}
                  placeholder="L"
                  className={`${fieldClass} min-w-0 flex-1`}
                  style={field}
                />
                <button
                  type="button"
                  aria-label={`Remove size ${size.label || index + 1}`}
                  onClick={() => setSizes(prev => prev.filter((_, i) => i !== index))}
                  className={iconButton}
                  style={{ color: 'var(--iven-muted)' }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 mt-1">
              <button
                type="button"
                disabled={sizes.length >= MAX_SIZES}
                onClick={() => setSizes(prev => [...prev, { label: '', value: '' }])}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg font-inter text-sm disabled:opacity-40"
                style={{ color: 'var(--iven-text)', border: '1px dashed var(--iven-muted)' }}
              >
                <Plus size={15} /> Add a size
              </button>
              {sizesDirty && (
                <button
                  type="button"
                  disabled={savingSizes}
                  onClick={persistSizes}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg font-inter text-sm font-semibold disabled:opacity-60"
                  style={{ background: 'var(--iven-accent)', color: 'var(--iven-bg)' }}
                >
                  {savingSizes ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save sizes
                </button>
              )}
            </div>
          </div>
        </section>

        {WISHLIST_CATEGORIES.map(category => {
          const list = byCategory(category.id)
          const adding = editing?.mode === 'new' && editing.category === category.id
          return (
            <section key={category.id} className="mb-8" aria-labelledby={`cat-${category.id}`}>
              <div className="flex items-baseline gap-3 mb-2">
                <h2 id={`cat-${category.id}`} className="font-playfair font-bold text-xl" style={{ color: 'var(--iven-text)' }}>
                  {category.label}
                </h2>
                <span className="font-mono text-[11px] font-semibold uppercase" style={label}>
                  {list.length} {list.length === 1 ? 'gift' : 'gifts'}
                </span>
              </div>

              <ul className="grid gap-2">
                {list.map((item, index) =>
                  editing?.mode === 'edit' && editing.id === item.id ? (
                    <li key={item.id}>
                      <ItemForm
                        initial={draftOf(item)}
                        isNew={false}
                        saving={saving}
                        error={formError}
                        onSave={save}
                        onCancel={() => setEditing(null)}
                      />
                    </li>
                  ) : (
                    <li key={item.id} className="p-3 sm:p-4" style={card}>
                      <div className="flex items-start gap-3">
                        <Thumb src={item.image_url} size={64} busy={findingFor === item.id} />

                      <div className="min-w-0 flex-1">
                        {item.brand && (
                          <div className="font-mono text-[10px] font-semibold uppercase" style={label}>{item.brand}</div>
                        )}
                        <div className="font-inter text-[16px] font-semibold leading-snug" style={{ color: 'var(--iven-text)' }}>
                          {item.name}
                          {item.price && (
                            <span className="font-mono text-sm font-medium ml-2" style={{ color: 'var(--iven-accent)' }}>
                              {item.price}
                            </span>
                          )}
                        </div>
                        {item.detail && (
                          <div className="mt-0.5 font-inter text-sm leading-snug" style={{ color: 'var(--iven-muted)' }}>
                            {item.detail}
                          </div>
                        )}
                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-inter text-xs underline break-all"
                            style={{ color: 'var(--iven-muted)' }}
                          >
                            {hostOf(item.url)} <ExternalLink size={11} />
                          </a>
                        ) : (
                          <div className="mt-1 font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>No link</div>
                        )}
                      </div>
                      </div>
                      <div className="mt-2 -mb-1 flex items-center justify-between">
                      <div className="flex">
                        <button
                          type="button"
                          aria-label={`Move ${item.name} up`}
                          disabled={index === 0}
                          onClick={() => move(item, -1)}
                          className={iconButton}
                          style={{ color: 'var(--iven-muted)' }}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${item.name} down`}
                          disabled={index === list.length - 1}
                          onClick={() => move(item, 1)}
                          className={iconButton}
                          style={{ color: 'var(--iven-muted)' }}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </div>
                      <div className="flex">
                        <button
                          type="button"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => openForm({ mode: 'edit', id: item.id })}
                          className={iconButton}
                          style={{ color: 'var(--iven-text)' }}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => remove(item)}
                          className={iconButton}
                          style={{ color: 'var(--iven-muted)' }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      </div>
                    </li>
                  )
                )}

                <li>
                  {adding ? (
                    <ItemForm
                      initial={emptyDraft(category.id)}
                      isNew
                      saving={saving}
                      error={formError}
                      onSave={save}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => openForm({ mode: 'new', category: category.id })}
                      className="w-full inline-flex items-center justify-center gap-1.5 h-12 rounded-[14px] font-inter text-sm font-semibold"
                      style={{ color: 'var(--iven-text)', border: '1px dashed var(--iven-muted)' }}
                    >
                      <Plus size={16} /> Add to {category.label}
                    </button>
                  )}
                </li>
              </ul>
            </section>
          )
        })}

        <p className="font-inter text-xs leading-relaxed" style={{ color: 'var(--iven-muted)' }}>
          Changes go live on the family page as soon as you save. This module never shows what has been bought, or by
          whom, so the surprise holds.
        </p>
      </div>
    </IvenModule>
  )
}
