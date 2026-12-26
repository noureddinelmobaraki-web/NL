// src/features/search/SearchOverlay.tsx
import React, { useEffect, useState, useCallback, useRef } from 'react'
import { X } from 'lucide-react'
import { useBackToClose } from '../../hooks/useBackToClose'
import { buildNlUrl, parseNlLocation, syncCleanUrl } from '../../utils/nlRouter'
import { SmartLink } from '../../components/common/SmartLink'
import { useAppActions } from '../../context/AppContext'
import { useAuthSessionOptional } from '../../context/AuthContext'
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton'
import {
  RecentSearchDropdown,
  recordSearchQuerySilently,
} from '../universalVault/components/RecentSearchDropdown'
import { runSearch, ensureIndex, type SearchRecord } from './searchEngine'
import { trackVaultActivity } from '../universalVault/vaultActivityQueue'

const wrap: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 'var(--nl-z-search-overlay, 2147483630)' as unknown as number,
  background: '#080a14',
  color: '#e8eaf0',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  paddingTop: 'max(20px, env(safe-area-inset-top, 0px))',
  paddingRight: 'max(20px, env(safe-area-inset-right, 0px))',
  paddingBottom: 'max(20px, env(safe-area-inset-bottom, 0px))',
  paddingLeft: 'max(20px, env(safe-area-inset-left, 0px))',
  direction: 'rtl',
}
const box: React.CSSProperties = { maxWidth: 720, margin: '0 auto' }
const header: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16, position: 'sticky', top: 0, background: '#080a14', paddingBlock: 8 }
const inputStyle: React.CSSProperties = { flex: 1, minWidth: 0, padding: '14px 18px', borderRadius: 14, border: '1px solid #2a2f45', background: '#11162a', color: '#fff', fontSize: '1.05rem' }
const closeBtn: React.CSSProperties = { background: '#1b2036', color: '#fff', border: 'none', borderRadius: 10, width: 44, height: 44, cursor: 'pointer', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }
const rowStyle: React.CSSProperties = { display: 'flex', gap: 12, alignItems: 'center', padding: '10px 8px', borderBottom: '1px solid #1b2036', textDecoration: 'none', color: '#e8eaf0' }
const imgStyle: React.CSSProperties = { width: 52, height: 52, borderRadius: 10, objectFit: 'cover', background: '#1b2036', flex: '0 0 auto' }
const artistStyle: React.CSSProperties = { opacity: 0.65 }
const badgeStyle: React.CSSProperties = { fontSize: '0.7rem', opacity: 0.7, marginInlineStart: 'auto', whiteSpace: 'nowrap' }

const LABEL: Record<string, string> = {
  song: 'أغنية NL',
  library: 'مكتبة',
  video: 'فيديو',
  game: 'لعبة',
  tool: 'أداة ذكية',
  section: 'قسم',
}

function currentQ(): string {
  return new URLSearchParams(window.location.search).get('q') || ''
}
function syncUrl(q: string) {
  const p = new URLSearchParams(window.location.search)
  if (q) p.set('q', q); else p.delete('q')
  const qs = p.toString()
  window.history.replaceState(window.history.state, '', window.location.pathname + (qs ? '?' + qs : ''))
}

function resolveSearchHref(h: SearchRecord): { href: string; isInternal: boolean } {
  if (!h.link) return { href: buildNlUrl({ page: 'home' }), isInternal: true }
  if (/^https?:\/\//i.test(h.link)) {
    try {
      const parsedUrl = new URL(h.link)
      if (parsedUrl.origin === window.location.origin) {
        const route = parseNlLocation(parsedUrl)
        return { href: buildNlUrl(route), isInternal: true }
      }
      return { href: h.link, isInternal: false }
    } catch {
      return { href: h.link, isInternal: false }
    }
  }
  try {
    const resolved = new URL(h.link, window.location.href)
    const route = parseNlLocation(resolved)
    if (h.t === 'game' && h.id) {
      return { href: buildNlUrl({ page: 'games', itemId: String(h.id) }), isInternal: true }
    }
    if ((h.t === 'song' || h.t === 'library') && h.id) {
      return { href: buildNlUrl({ page: 'music', itemId: String(h.id) }), isInternal: true }
    }
    return { href: buildNlUrl(route), isInternal: true }
  } catch {
    return { href: h.link, isInternal: false }
  }
}

export default function SearchOverlay({
  onClose,
  initialQuery,
}: {
  onClose?: () => void;
  initialQuery?: string;
}) {
  const { navigateTo, openLiquidGlass, openArt } = useAppActions()
  const auth = useAuthSessionOptional()
  const [q, setQ] = useState<string>(() => initialQuery || currentQ())
  const [hits, setHits] = useState<SearchRecord[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [searchFocused, setSearchFocused] = useState<boolean>(false)
  const [searchRefreshKey, setSearchRefreshKey] = useState<number>(0)
  const lastRecordedRef = useRef<string>('')
  const requestIdRef = useRef<number>(0)
  const mountedRef = useRef<boolean>(true)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    mountedRef.current = true
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches
    ) {
      inputRef.current?.focus()
    }
    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
    }
  }, [])

  const handleClose = useCallback(() => {
    onClose?.()
  }, [onClose])

  useBackToClose(Boolean(onClose), handleClose, {
    priority: 35,
    layerId: 'nl-global-search',
  })

  useEffect(() => {
    const prev = document.body.dataset.hideNotch
    document.body.dataset.hideNotch = 'true'
    return () => {
      if (prev === undefined) {
        delete document.body.dataset.hideNotch
      } else {
        document.body.dataset.hideNotch = prev
      }
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.preventDefault()
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  const doSearch = useCallback((term: string) => {
    const reqId = ++requestIdRef.current
    setLoading(true)
    void runSearch(term)
      .then((r) => {
        if (!mountedRef.current || reqId !== requestIdRef.current) return
        setHits(r)
        setLoading(false)
      })
      .catch(() => {
        if (!mountedRef.current || reqId !== requestIdRef.current) return
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    if (typeof initialQuery === 'string' && initialQuery !== '') {
      setQ(initialQuery)
    }
  }, [initialQuery])

  useEffect(() => { ensureIndex() }, []) // تحميل الفهرس مرة واحدة؛ البحث الأولي يتكفّل به تأثير الـ debounce أدناه

  const commitSearchLog = useCallback((term: string) => {
    const clean = term.trim()
    if (clean.length < 2 || clean === lastRecordedRef.current) return
    lastRecordedRef.current = clean
    recordSearchQuerySilently({ user: auth?.user, tool: 'search', query: clean })
    trackVaultActivity({
      user: auth?.user,
      domain: 'nav_search',
      tool: 'search',
      action: 'search_query',
      title: clean,
    })
    setSearchRefreshKey((k) => k + 1)
  }, [auth?.user])

  useEffect(() => {
    const id = setTimeout(() => { syncUrl(q); doSearch(q) }, 200) // debounce
    return () => clearTimeout(id)
  }, [q, doSearch])

  useEffect(() => {
    const clean = q.trim()
    if (clean.length < 2) return
    const id = window.setTimeout(() => commitSearchLog(clean), 1100)
    return () => window.clearTimeout(id)
  }, [q, commitSearchLog])

  const handleOpenInternal = useCallback(
    (href: string) => {
      try {
        const resolved = new URL(href, window.location.origin)
        const route = parseNlLocation(resolved)
        onClose?.()
        if (route.page === 'music' && route.itemId) {
          try {
            sessionStorage.setItem('nl:pending-song', route.itemId)
          } catch {
            // ignore storage errors
          }
        }
        if (route.page === 'liquidGlass') {
          openLiquidGlass(route.liquidGlassMode || 'orbs')
        } else if (route.page === 'art') {
          openArt(route.artTab || 'photos')
        } else {
          navigateTo(route.page, route.cinemaTab)
        }
        if (route.itemId) {
          syncCleanUrl(route, 'replace')
        }
      } catch {
        window.location.href = href
      }
    },
    [navigateTo, onClose, openArt, openLiquidGlass],
  )

  return (
    <div style={wrap} role="dialog" aria-modal="true" aria-label="بحث NL">
      <div style={box}>
        <div style={header}>
          <div className="relative flex-1 min-w-0" style={{ minWidth: 0 }}>
            <input
              ref={inputRef}
              type="search"
              aria-label="ابحث عن أغنية أو أداة أو قسم"
              autoComplete="off"
              data-nl-input="global-search"
              style={{ ...inputStyle, width: '100%' }}
              value={q}
              placeholder="ابحث عن أغنية أو أداة أو قسم…"
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return
                if (e.key === 'Enter') {
                  commitSearchLog(q)
                  setSearchFocused(false)
                }
              }}
              onChange={(e) => setQ(e.target.value)}
            />
            <RecentSearchDropdown
              open={searchFocused}
              tool="search"
              currentQuery={q}
              refreshKey={searchRefreshKey}
              onSelectQuery={(val) => {
                setQ(val)
                setSearchFocused(false)
              }}
            />
          </div>
          <AdminArchiveDrawerButton toolScope="search" />
          <button type="button" style={closeBtn} onClick={onClose} aria-label="إغلاق"><X size={16} aria-hidden="true" /></button>
        </div>
        <div role="status" aria-live="polite">
          {loading ? <p>جارٍ البحث…</p> : null}
          {!loading && q && hits.length === 0 ? <p>لا نتائج لـ«{q}».</p> : null}
        </div>
        {hits.map((h) => {
          const { href, isInternal } = resolveSearchHref(h)
          if (isInternal) {
            return (
              <SmartLink
                key={h.t + ':' + h.id}
                href={href}
                style={rowStyle}
                onNavigate={() => {
                  commitSearchLog(q)
                  trackVaultActivity({
                    user: auth?.user,
                    domain: 'nav_search',
                    tool: 'search',
                    action: 'open_search_result',
                    title: h.title,
                    itemId: `${h.t}:${h.id}`,
                  })
                  handleOpenInternal(href)
                }}
              >
                {h.cover ? <img src={h.cover} alt={h.title} width={52} height={52} style={imgStyle} loading="lazy" /> : <span style={imgStyle} />}
                <span>
                  <strong>{h.title}</strong>
                  {h.artist ? <span style={artistStyle}> — {h.artist}</span> : null}
                </span>
                <span style={badgeStyle}>{LABEL[h.t] || h.t}</span>
              </SmartLink>
            )
          }
          return (
            <a key={h.t + ':' + h.id} href={href} style={rowStyle} target="_blank" rel="noopener noreferrer" onClick={() => commitSearchLog(q)}>
              {h.cover ? <img src={h.cover} alt={h.title} width={52} height={52} style={imgStyle} loading="lazy" /> : <span style={imgStyle} />}
              <span>
                <strong>{h.title}</strong>
                {h.artist ? <span style={artistStyle}> — {h.artist}</span> : null}
              </span>
              <span style={badgeStyle}>{LABEL[h.t] || h.t}</span>
            </a>
          )
        })}
      </div>
    </div>
  )
}
