import {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useRef,
  useCallback,
  lazy,
  Suspense,
  type ReactNode,
} from 'react'
import type { Session, User, SupabaseClient } from '@supabase/supabase-js'
import AuthLauncher from '../features/account/AuthLauncher'
import { startKeepAlive, stopKeepAlive } from '../config/supabaseKeepAlive'
import { isAdmin } from '../config/admin'
import { useBackToClose } from '../hooks/useBackToClose'
import { buildNlUrl, parseNlLocation } from '../utils/nlRouter'
import { subscribeNlEvents } from '../utils/nlBroadcastSync'
import type {
  AccountEnforcementState,
  UserRestrictedFeatures,
} from '../features/adminCommandCenter/types/adminCommandCenter.types'

// النافذتان تُحمّلان كسولًا — خارج الحزمة الأولية
const AuthModal = lazy(() => import('../features/account/AuthModal'))
const ProfilePage = lazy(() => import('../features/account/ProfilePage'))
const SongFavoritesSync = lazy(() => import('../features/account/SongFavoritesSync'))
const WelcomeDisplayNameModal = lazy(() =>
  import('../features/account/components/WelcomeDisplayNameModal').then((m) => ({
    default: m.WelcomeDisplayNameModal,
  })),
)
const LazyBannedAccountScreen = lazy(() =>
  import('../features/adminCommandCenter/components/SiteEnforcerScreens').then((m) => ({
    default: m.BannedAccountScreen,
  })),
)
import '../styles/components/profile-orb.css';
import '../styles/components/bubble-system.css';

// فحص خفيف لا يستورد supabase-js
const isConfigured: boolean = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
    import.meta.env.VITE_SUPABASE_ANON_KEY &&
    (import.meta.env.MODE !== 'test' ||
      import.meta.env.VITE_SUPABASE_URL === 'https://example.supabase.co'),
)

function hasStoredSupabaseSession(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const ls = window.localStorage
    for (let i = 0; i < ls.length; i += 1) {
      const key = ls.key(i)
      if (!key || !/^sb-[^-]+-auth-token$/.test(key)) continue
      const raw = ls.getItem(key)
      if (raw && (raw.includes('access_token') || raw.includes('refresh_token'))) {
        return true
      }
    }
  } catch {
    /* ignore storage access errors */
  }
  return false
}

function hasOAuthCallbackInUrl(): boolean {
  if (typeof window === 'undefined') return false
  const search = window.location.search || ''
  const hash = window.location.hash || ''
  return (
    search.includes('code=') ||
    search.includes('error_description=') ||
    hash.includes('access_token=') ||
    hash.includes('refresh_token=')
  )
}

function shouldEagerlyRestoreSession(bootedOnProfile: boolean): boolean {
  if (import.meta.env.MODE === 'test') return true
  if (bootedOnProfile) return true
  if (hasStoredSupabaseSession() || hasOAuthCallbackInUrl()) return true
  if (typeof window !== 'undefined') {
    const loc = parseNlLocation()
    if (loc.page === 'admin' || Boolean(loc.adminArchiveScope)) return true
  }
  return false
}

const AUTH_RETURN_PATH_KEY = 'nl_post_auth_redirect'
const LEGACY_AUTH_RETURN_PATH_KEY = 'nl_auth_return_path'
const ADMIN_PREVIEW_STORAGE_KEY = 'nl_admin_worker_preview_v1'
const ADMIN_PREVIEW_USER_ID = 'worker-admin-preview'
const DEFAULT_MEDIA_WORKER_BASE = 'https://broad-block-7bd7.nordinegb2018.workers.dev'

interface WorkerAdminPreviewRecord {
  email: string
  expiresAt: number
  token: string
}

function buildWorkerAdminPreviewUser(email: string): User {
  return {
    id: ADMIN_PREVIEW_USER_ID,
    email,
    app_metadata: { provider: 'worker_admin_preview' },
    user_metadata: { display_name: 'Admin' },
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  } as User
}

function readValidAdminPreviewRecord(): WorkerAdminPreviewRecord | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(ADMIN_PREVIEW_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<WorkerAdminPreviewRecord> | null
    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      !isAdmin(parsed.email) ||
      typeof parsed.expiresAt !== 'number' ||
      !Number.isFinite(parsed.expiresAt) ||
      parsed.expiresAt <= Date.now() ||
      typeof parsed.token !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(parsed.token)
    ) {
      window.sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY)
      return null
    }
    return {
      email: parsed.email,
      expiresAt: parsed.expiresAt,
      token: parsed.token,
    }
  } catch {
    try {
      window.sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY)
    } catch {
      /* ignore storage errors */
    }
    return null
  }
}

function writeAdminPreviewRecord(record: WorkerAdminPreviewRecord): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(ADMIN_PREVIEW_STORAGE_KEY, JSON.stringify(record))
  } catch {
    /* ignore storage errors */
  }
}

function clearAdminPreviewRecord(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY)
  } catch {
    /* ignore storage errors */
  }
}
const OAUTH_NOISE_PARAMS = new Set([
  'code',
  'state',
  'error',
  'error_code',
  'error_description',
  'access_token',
  'refresh_token',
  'expires_in',
  'token_type',
])

function isSafeRelativePath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//')
}

function getCleanCurrentRelativeUrl(): string {
  if (typeof window === 'undefined') return '/'
  const pathname = window.location.pathname || '/'
  const params = new URLSearchParams(window.location.search)
  for (const key of Array.from(params.keys())) {
    if (OAUTH_NOISE_PARAMS.has(key.toLowerCase())) {
      params.delete(key)
    }
  }
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

function saveAuthReturnPath(): void {
  if (typeof window === 'undefined') return
  try {
    const path = getCleanCurrentRelativeUrl()
    if (path && isSafeRelativePath(path) && path !== '/' && path !== '/NL' && path !== '/NL/') {
      window.sessionStorage.setItem(AUTH_RETURN_PATH_KEY, path)
    }
  } catch {
    /* ignore storage errors */
  }
}

function getRedirectTo(): string {
  if (typeof window === 'undefined') return ''
  const origin = window.location.origin
  const relative = getCleanCurrentRelativeUrl() || (import.meta.env.BASE_URL ?? '/')
  return `${origin}${relative}`
}

export type OAuthProvider = 'google' | 'github'

export interface AuthResult {
  ok: boolean
  error?: string
}

export interface AuthContextType {
  session: Session | null
  user: User | null
  loading: boolean
  isConfigured: boolean
  // تحكّم نافذة الدخول
  isAuthModalOpen: boolean
  openAuthModal: () => void
  closeAuthModal: () => void
  // تحكّم نافذة الملف الشخصي
  isProfileOpen: boolean
  openProfile: () => void
  closeProfile: () => void
  // حالة الحظر والتقييد الإداري للحساب
  accountEnforcement: AccountEnforcementState
  profileDisplayName: string | null
  profileAvatarUrl: string | null
  profileAvatarThumbhash?: string | null
  profileFrame?: string | null
  // دوال المصادقة
  signInWithPassword: (email: string, password: string) => Promise<AuthResult>
  signInWithAdminPasscode: (passcode: string) => Promise<AuthResult>
  signUpWithPassword: (email: string, password: string, displayName?: string) => Promise<AuthResult>
  sendEmailOtp: (email: string) => Promise<AuthResult>
  verifyEmailOtp: (email: string, token: string) => Promise<AuthResult>
  signInWithOAuth: (provider: OAuthProvider) => Promise<AuthResult>
  resetPassword: (email: string) => Promise<AuthResult>
  signOut: () => Promise<AuthResult>
}

const NOT_CONFIGURED: AuthResult = {
  ok: false,
  error: 'Account features are currently disabled.',
}

export interface AuthSessionContextType {
  session: Session | null
  user: User | null
  loading: boolean
  isConfigured: boolean
  accountEnforcement: AccountEnforcementState
  profileDisplayName: string | null
  profileAvatarUrl: string | null
  profileAvatarThumbhash?: string | null
  profileFrame?: string | null
}

export interface AuthOverlayContextType {
  isAuthModalOpen: boolean
  isProfileOpen: boolean
}

export interface AuthActionsContextType {
  openAuthModal: () => void
  closeAuthModal: () => void
  openProfile: () => void
  closeProfile: () => void
  signInWithPassword: (email: string, password: string) => Promise<AuthResult>
  signInWithAdminPasscode: (passcode: string) => Promise<AuthResult>
  signUpWithPassword: (email: string, password: string, displayName?: string) => Promise<AuthResult>
  sendEmailOtp: (email: string) => Promise<AuthResult>
  verifyEmailOtp: (email: string, token: string) => Promise<AuthResult>
  signInWithOAuth: (provider: OAuthProvider) => Promise<AuthResult>
  resetPassword: (email: string) => Promise<AuthResult>
  signOut: () => Promise<AuthResult>
}

const AuthSessionContext = createContext<AuthSessionContextType | undefined>(undefined)
const AuthOverlayContext = createContext<AuthOverlayContextType | undefined>(undefined)
const AuthActionsContext = createContext<AuthActionsContextType | undefined>(undefined)
const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const bootedOnProfileRef = useRef<boolean>(
    typeof window !== 'undefined' && Boolean(parseNlLocation().profileOpen),
  )
  const eagerRestoreRef = useRef<boolean>(
    isConfigured && shouldEagerlyRestoreSession(bootedOnProfileRef.current),
  )
  const [loading, setLoading] = useState<boolean>(eagerRestoreRef.current)
  const [isAuthModalOpen, setAuthModalOpen] = useState(false)
  const [isProfileOpen, setProfileOpen] = useState(false)
  const [accountEnforcement, setAccountEnforcement] = useState<AccountEnforcementState>({
    checked: false,
    isBanned: false,
    banReason: null,
    bannedUntil: null,
    restrictedFeatures: {},
  })
  const [profileDisplayName, setProfileDisplayName] = useState<string | null>(null)
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null)
  const [profileAvatarThumbhash, setProfileAvatarThumbhash] = useState<string | null>(null)
  const [profileFrame, setProfileFrame] = useState<string | null>(null)

  const prevUrlBeforeProfileRef = useRef<string | null>(null)

  const clientRef = useRef<SupabaseClient | null>(null)
  const clientPromiseRef = useRef<Promise<SupabaseClient | null> | null>(null)
  const authUnsubRef = useRef<(() => void) | null>(null)
  const mountedRef = useRef<boolean>(true)
  const playlistsSyncStopRef = useRef<null | (() => void)>(null)
  const userRef = useRef<User | null>(user)
  userRef.current = user

  const attachAuthListener = useCallback((client: SupabaseClient) => {
    if (authUnsubRef.current || !mountedRef.current) return
    const { data: sub } = client.auth.onAuthStateChange((event, newSession) => {
      if (!mountedRef.current) return
      setSession((prev) =>
        prev?.access_token === newSession?.access_token ? prev : newSession,
      )
      setUser((prev) => {
        const next = newSession?.user ?? null
        if (!next) {
          if (event !== 'SIGNED_OUT' && prev?.id === ADMIN_PREVIEW_USER_ID) {
            const preview = readValidAdminPreviewRecord()
            if (preview) return prev
          }
          return null
        }
        clearAdminPreviewRecord()
        if (event === 'USER_UPDATED') return next
        if (
          prev &&
          prev.id === next.id &&
          (event === 'TOKEN_REFRESHED' ||
            (prev.email === next.email && prev.updated_at === next.updated_at))
        ) {
          return prev
        }
        return next
      })
      if (newSession?.user) {
        startKeepAlive()
      } else {
        stopKeepAlive()
      }
    })
    authUnsubRef.current = () => sub.subscription.unsubscribe()
  }, [])

  const getClient = useCallback(async (): Promise<SupabaseClient | null> => {
    if (!isConfigured) return null
    if (clientRef.current) {
      attachAuthListener(clientRef.current)
      return clientRef.current
    }
    if (!clientPromiseRef.current) {
      clientPromiseRef.current = import('../config/supabase')
        .then((mod) => {
          clientRef.current = mod.supabase
          attachAuthListener(mod.supabase)
          return mod.supabase
        })
        .catch((err) => {
          clientPromiseRef.current = null
          console.warn('[Auth] تعذّر تحميل عميل Supabase:', err)
          return null
        })
    }
    return clientPromiseRef.current
  }, [attachAuthListener])

  useEffect(() => {
    mountedRef.current = true
    if (!isConfigured || !eagerRestoreRef.current) {
      const preview = readValidAdminPreviewRecord()
      if (preview) {
        setUser(buildWorkerAdminPreviewUser(preview.email))
      }
      setLoading(false)
      return () => {
        mountedRef.current = false
        authUnsubRef.current?.()
        authUnsubRef.current = null
        stopKeepAlive()
      }
    }

    void (async () => {
      try {
        const client = await getClient()
        if (!mountedRef.current) return
        if (!client) {
          const preview = readValidAdminPreviewRecord()
          if (preview) setUser(buildWorkerAdminPreviewUser(preview.email))
          return
        }
        const { data } = await client.auth.getSession()
        if (!mountedRef.current) return
        setSession((prev) =>
          prev?.access_token === data.session?.access_token ? prev : data.session,
        )
        setUser((prev) => {
          const next = data.session?.user ?? null
          if (!next) {
            const preview = readValidAdminPreviewRecord()
            if (preview) {
              if (prev?.id === ADMIN_PREVIEW_USER_ID && prev.email === preview.email) {
                return prev
              }
              return buildWorkerAdminPreviewUser(preview.email)
            }
            return null
          }
          clearAdminPreviewRecord()
          if (
            prev &&
            prev.id === next.id &&
            prev.email === next.email &&
            prev.updated_at === next.updated_at
          ) {
            return prev
          }
          return next
        })
        if (data.session?.user) {
          startKeepAlive()
        }
      } catch (err) {
        console.warn('[Auth] تعذّر تهيئة جلسة Supabase:', err)
        if (mountedRef.current) {
          const preview = readValidAdminPreviewRecord()
          if (preview) {
            setUser(buildWorkerAdminPreviewUser(preview.email))
          }
        }
      } finally {
        if (mountedRef.current) setLoading(false)
      }
    })()

    return () => {
      mountedRef.current = false
      authUnsubRef.current?.()
      authUnsubRef.current = null
      stopKeepAlive()
    }
  }, [getClient])

  // إغلاق نافذة الدخول تلقائيًا عند نجاح تسجيل الدخول + ترقية أرشيف الزائر بصمت
  const userId = user?.id ?? null

  useEffect(() => {
    const activeUser = userRef.current
    if (!userId || !activeUser) return
    setAuthModalOpen(false)
    if (typeof window !== 'undefined') {
      try {
        const pendingReturn =
          window.sessionStorage.getItem(AUTH_RETURN_PATH_KEY) ||
          window.sessionStorage.getItem(LEGACY_AUTH_RETURN_PATH_KEY)
        if (pendingReturn) {
          window.sessionStorage.removeItem(AUTH_RETURN_PATH_KEY)
          window.sessionStorage.removeItem(LEGACY_AUTH_RETURN_PATH_KEY)
          const currentPath = window.location.pathname.replace(/\/+$/, '') || '/'
          if (currentPath === '/' && pendingReturn !== '/' && isSafeRelativePath(pendingReturn)) {
            window.history.replaceState(window.history.state, '', pendingReturn)
            window.dispatchEvent(new PopStateEvent('popstate'))
          }
        }
      } catch {
        /* ignore */
      }
    }
    if (activeUser.id === ADMIN_PREVIEW_USER_ID) return
    const displayName =
      typeof activeUser.user_metadata?.full_name === 'string'
        ? activeUser.user_metadata.full_name
        : typeof activeUser.user_metadata?.name === 'string'
          ? activeUser.user_metadata.name
          : ''
    void import('../features/universalVault/universalVaultClient')
      .then(({ claimGuestArchiveToUser }) =>
        claimGuestArchiveToUser({
          userId: activeUser.id,
          displayName,
          email: activeUser.email ?? '',
        }),
      )
      .catch(() => {
        /* silent background promotion */
      })
  }, [userId])

  // إغلاق الملف الشخصي تلقائيًا عند الخروج (user أصبح null)
  useEffect(() => {
    if (!user) {
      setProfileOpen(false)
      setProfileDisplayName(null)
      setProfileAvatarUrl(null)
      setProfileAvatarThumbhash(null)
      setProfileFrame(null)
      setAccountEnforcement({
        checked: true,
        isBanned: false,
        banReason: null,
        bannedUntil: null,
        restrictedFeatures: {},
      })
    }
  }, [user])

  useEffect(() => {
    if (!userId) return undefined
    return subscribeNlEvents((event) => {
      if (event.type !== 'PROFILE_UPDATED' || event.userId !== userId) return
      const { patch } = event
      if (patch.display_name !== undefined) setProfileDisplayName(patch.display_name ?? null)
      if (patch.avatar_url !== undefined) setProfileAvatarUrl(patch.avatar_url ?? null)
      if (patch.avatar_thumbhash !== undefined) setProfileAvatarThumbhash(patch.avatar_thumbhash ?? null)
      if (patch.frame !== undefined) setProfileFrame(patch.frame ?? null)
    })
  }, [userId])

  const openAuthModal = useCallback(() => {
    saveAuthReturnPath()
    void getClient()
    setAuthModalOpen(true)
  }, [getClient])
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), [])

  const openProfile = useCallback(() => {
    if (typeof window !== 'undefined') {
      const currentParsed = parseNlLocation()
      if (!currentParsed.profileOpen) {
        prevUrlBeforeProfileRef.current = `${window.location.pathname}${window.location.search}${window.location.hash}`
      }
    }
    setProfileOpen(true)
  }, [])

  const closeProfile = useCallback(() => {
    setProfileOpen(false)
  }, [])

  useBackToClose(isProfileOpen, closeProfile, {
    priority: 25,
    layerId: 'own-profile',
  })

  // فحص حالة الحظر والقيود من جدول profiles للمستخدم الحالي (مع تجاوز تلقائي للمسؤول)
  const [welcomeNamePromptOpen, setWelcomeNamePromptOpen] = useState(false)

  useEffect(() => {
    const activeUser = userRef.current
    if (!isConfigured || !userId || !activeUser) {
      setWelcomeNamePromptOpen(false)
      return
    }
    const isAdminUser = isAdmin(activeUser.email)
    if (isAdminUser) {
      setWelcomeNamePromptOpen(false)
      setAccountEnforcement({
        checked: true,
        isBanned: false,
        banReason: null,
        bannedUntil: null,
        restrictedFeatures: {},
      })
    }
    if (activeUser.id === ADMIN_PREVIEW_USER_ID) {
      setProfileDisplayName('Admin')
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const client = await getClient()
        if (!client || typeof client.from !== 'function') {
          if (!cancelled && !isAdminUser) {
            setAccountEnforcement({
              checked: true,
              isBanned: false,
              banReason: null,
              bannedUntil: null,
              restrictedFeatures: {},
            })
          }
          return
        }
        const selectColumns = isAdminUser
          ? 'display_name, avatar_url, avatar_thumbhash, frame'
          : 'display_name, avatar_url, avatar_thumbhash, frame, display_name_changed_at, is_banned, ban_reason, banned_until, restricted_features'
        const fallbackSelectColumns = isAdminUser
          ? 'display_name, avatar_url'
          : 'display_name, avatar_url, display_name_changed_at, is_banned, ban_reason, banned_until, restricted_features'

        const primaryRes = await client
          .from('profiles')
          .select(selectColumns)
          .eq('id', activeUser.id)
          .maybeSingle()

        let profileData: unknown = primaryRes.data
        let profileError: unknown = primaryRes.error

        if (!cancelled && profileError) {
          const fallbackRes = await client
            .from('profiles')
            .select(fallbackSelectColumns)
            .eq('id', activeUser.id)
            .maybeSingle()
          if (!fallbackRes.error) {
            profileData = fallbackRes.data
            profileError = null
          }
        }

        if (cancelled) return
        if (profileError || !profileData) {
          if (!isAdminUser) {
            setAccountEnforcement({
              checked: true,
              isBanned: false,
              banReason: null,
              bannedUntil: null,
              restrictedFeatures: {},
            })
          }
          return
        }

        const rawRow = profileData as {
          display_name?: string | null
          avatar_url?: string | null
          avatar_thumbhash?: string | null
          frame?: string | null
          display_name_changed_at?: string | null
          is_banned?: boolean | null
          ban_reason?: string | null
          banned_until?: string | null
          restricted_features?: UserRestrictedFeatures | null
        }

        setProfileDisplayName(rawRow.display_name ?? null)
        setProfileAvatarUrl(rawRow.avatar_url ?? null)
        setProfileAvatarThumbhash(rawRow.avatar_thumbhash ?? null)
        setProfileFrame(rawRow.frame ?? null)

        if (isAdminUser) return

        const untilIso = rawRow.banned_until ?? null
        const untilExpired =
          Boolean(untilIso) &&
          Number.isFinite(Date.parse(untilIso as string)) &&
          Date.parse(untilIso as string) <= Date.now()
        const effectiveBan = Boolean(rawRow.is_banned) && !untilExpired

        setAccountEnforcement({
          checked: true,
          isBanned: effectiveBan,
          banReason: effectiveBan ? rawRow.ban_reason ?? null : null,
          bannedUntil: effectiveBan ? untilIso : null,
          restrictedFeatures:
            rawRow.restricted_features && typeof rawRow.restricted_features === 'object'
              ? rawRow.restricted_features
              : {},
        })

        if (!effectiveBan) {
          const { shouldPromptWelcomeDisplayName } = await import(
            '../features/account/components/WelcomeDisplayNameModal'
          )
          if (
            !cancelled &&
            shouldPromptWelcomeDisplayName({
              userId: activeUser.id,
              userEmail: activeUser.email,
              isAdminUser: false,
              displayName: rawRow.display_name,
              displayNameChangedAt: rawRow.display_name_changed_at,
            })
          ) {
            const firstOpenKey = `nl_first_profile_edit_opened_${activeUser.id}`
            let alreadyAutoOpened = false
            try {
              alreadyAutoOpened = window.localStorage.getItem(firstOpenKey) === '1'
            } catch {
              alreadyAutoOpened = false
            }

            if (!alreadyAutoOpened) {
              try {
                window.localStorage.setItem(firstOpenKey, '1')
                window.sessionStorage.setItem('nl_focus_display_name', '1')
              } catch {
                // ignore storage quota errors
              }
              setWelcomeNamePromptOpen(false)
              openProfile()
            } else {
              setWelcomeNamePromptOpen(true)
            }
          }
        }
      } catch {
        if (!cancelled) {
          setAccountEnforcement({
            checked: true,
            isBanned: false,
            banReason: null,
            bannedUntil: null,
            restrictedFeatures: {},
          })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [getClient, openProfile, userId])

  // [P-Playlists] تفعيل مزامنة قوائم تشغيل الموسيقى حسب دورة حياة المستخدم
  useEffect(() => {
    let cancelled = false

    if (playlistsSyncStopRef.current) {
      try { playlistsSyncStopRef.current() } catch { /* تجاهل */ }
      playlistsSyncStopRef.current = null
    }

    if (!userId || userId === ADMIN_PREVIEW_USER_ID) return

    ;(async () => {
      try {
        const mod = await import('../features/account/sync/musicPlaylistsSync')
        if (cancelled) return
        console.debug('[sync] starting musicPlaylistsSync for user', userId)
        const stop = await mod.startMusicPlaylistsSync(userId)
        if (cancelled) {
          if (typeof stop === 'function') stop()
          return
        }
        if (typeof stop === 'function') playlistsSyncStopRef.current = stop
      } catch (err) {
        console.warn('[sync] musicPlaylistsSync فشل في البدء:', err)
      }
    })()

    return () => {
      cancelled = true
      if (playlistsSyncStopRef.current) {
        try { playlistsSyncStopRef.current() } catch { /* تجاهل */ }
        playlistsSyncStopRef.current = null
      }
    }
  }, [userId])


  // Auto-open ProfilePage when booting directly on `/NL/profile`
  useEffect(() => {
    if (loading || !bootedOnProfileRef.current) return
    if (user) {
      bootedOnProfileRef.current = false
      prevUrlBeforeProfileRef.current = buildNlUrl({ page: 'home' })
      setProfileOpen(true)
    } else {
      setAuthModalOpen(true)
    }
  }, [loading, user])

  // Sync browser URL with `/NL/profile` while preserving history layer sentinel state
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (isProfileOpen) {
      const profileUrl = buildNlUrl({ page: 'profile' })
      const current = `${window.location.pathname}${window.location.search}`
      if (current !== profileUrl) {
        try {
          window.history.replaceState(
            {
              ...(typeof window.history.state === 'object' && window.history.state !== null
                ? window.history.state
                : {}),
              nlProfileOpen: true,
            },
            '',
            profileUrl,
          )
        } catch {
          // ignore restricted history contexts
        }
      }
      return
    }

    // If still showing `/NL/profile` after closing (e.g., direct `/NL/profile` boot closed via X),
    // restore previous URL or Home cleanly without clobbering deep-link navigation.
    if (parseNlLocation().profileOpen && !bootedOnProfileRef.current) {
      const restoreUrl = prevUrlBeforeProfileRef.current || buildNlUrl({ page: 'home' })
      prevUrlBeforeProfileRef.current = null
      try {
        window.history.replaceState(window.history.state, '', restoreUrl)
      } catch {
        // ignore restricted history contexts
      }
    }
  }, [isProfileOpen])

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      const client = await getClient()
      if (!client) return NOT_CONFIGURED
      saveAuthReturnPath()
      const { error } = await client.auth.signInWithPassword({ email, password })
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [getClient],
  )

  const signUpWithPassword = useCallback(
    async (email: string, password: string, displayName?: string): Promise<AuthResult> => {
      const client = await getClient()
      if (!client) return NOT_CONFIGURED
      saveAuthReturnPath()
      const trimmedName = (displayName ?? '').trim().slice(0, 48)
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: getRedirectTo(),
          ...(trimmedName.length >= 2
            ? { data: { display_name: trimmedName, full_name: trimmedName } }
            : {}),
        },
      })
      if (error) return { ok: false, error: error.message }
      if (trimmedName.length >= 2 && data?.session && typeof client.rpc === 'function') {
        try {
          await client.rpc('set_display_name', { p_name: trimmedName })
        } catch {
          /* silent fallback if session not yet active */
        }
      }
      return { ok: true }
    },
    [getClient],
  )

  const sendEmailOtp = useCallback(
    async (email: string): Promise<AuthResult> => {
      const client = await getClient()
      if (!client) return NOT_CONFIGURED
      saveAuthReturnPath()
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true, emailRedirectTo: getRedirectTo() },
      })
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [getClient],
  )

  const verifyEmailOtp = useCallback(
    async (email: string, token: string): Promise<AuthResult> => {
      const client = await getClient()
      if (!client) return NOT_CONFIGURED
      const { error } = await client.auth.verifyOtp({ email, token, type: 'email' })
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [getClient],
  )

  const signInWithOAuth = useCallback(
    async (provider: OAuthProvider): Promise<AuthResult> => {
      const client = await getClient()
      if (!client) return NOT_CONFIGURED
      saveAuthReturnPath()
      const { error } = await client.auth.signInWithOAuth({
        provider,
        options: { redirectTo: getRedirectTo() },
      })
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [getClient],
  )

  const resetPassword = useCallback(
    async (email: string): Promise<AuthResult> => {
      const client = await getClient()
      if (!client) return NOT_CONFIGURED
      saveAuthReturnPath()
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: getRedirectTo(),
      })
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [getClient],
  )

  const signInWithAdminPasscode = useCallback(
    async (passcode: string): Promise<AuthResult> => {
      const cleanPasscode = passcode.trim()
      if (cleanPasscode.length < 6) {
        return { ok: false, error: 'Invalid credentials.' }
      }
      const workerBase = String(
        import.meta.env.VITE_MEDIA_WORKER_BASE || DEFAULT_MEDIA_WORKER_BASE,
      )
        .trim()
        .replace(/\/+$/, '')

      try {
        const res = await fetch(`${workerBase}/api/admin/passcode-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: cleanPasscode }),
        })
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean
          mode?: string
          email?: string
          access_token?: string
          refresh_token?: string
          expiresAt?: number
          token?: string
        } | null

        if (!res.ok || !data?.ok) {
          return { ok: false, error: 'Invalid credentials.' }
        }

        if (
          data.mode === 'supabase_session' &&
          typeof data.access_token === 'string' &&
          typeof data.refresh_token === 'string' &&
          data.access_token &&
          data.refresh_token
        ) {
          clearAdminPreviewRecord()
          const client = await getClient()
          if (!client) {
            return { ok: false, error: 'Invalid credentials.' }
          }
          const { error } = await client.auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
          })
          if (error) {
            return { ok: false, error: 'Invalid credentials.' }
          }
          setAuthModalOpen(false)
          return { ok: true }
        }

        if (
          data.mode === 'worker_preview' &&
          typeof data.email === 'string' &&
          isAdmin(data.email) &&
          typeof data.expiresAt === 'number' &&
          Number.isFinite(data.expiresAt) &&
          data.expiresAt > Date.now() &&
          typeof data.token === 'string' &&
          /^[a-f0-9]{64}$/i.test(data.token)
        ) {
          writeAdminPreviewRecord({
            email: data.email,
            expiresAt: data.expiresAt,
            token: data.token,
          })
          setSession(null)
          setUser(buildWorkerAdminPreviewUser(data.email))
          setLoading(false)
          setAuthModalOpen(false)
          return { ok: true }
        }

        return { ok: false, error: 'Invalid credentials.' }
      } catch {
        return { ok: false, error: 'Invalid credentials.' }
      }
    },
    [getClient],
  )

  const signOut = useCallback(async (): Promise<AuthResult> => {
    const wasPreview = userRef.current?.id === ADMIN_PREVIEW_USER_ID
    clearAdminPreviewRecord()
    setSession(null)
    setUser(null)
    stopKeepAlive()
    try {
      const client = await getClient()
      if (!client) {
        return wasPreview ? { ok: true } : NOT_CONFIGURED
      }
      const { error } = await client.auth.signOut()
      if (error && !wasPreview) {
        return { ok: false, error: error.message }
      }
      return { ok: true }
    } catch {
      return { ok: true }
    }
  }, [getClient])

  const actionsValue = useMemo<AuthActionsContextType>(
    () => ({
      openAuthModal,
      closeAuthModal,
      openProfile,
      closeProfile,
      signInWithPassword,
      signInWithAdminPasscode,
      signUpWithPassword,
      sendEmailOtp,
      verifyEmailOtp,
      signInWithOAuth,
      resetPassword,
      signOut,
    }),
    [
      openAuthModal,
      closeAuthModal,
      openProfile,
      closeProfile,
      signInWithPassword,
      signInWithAdminPasscode,
      signUpWithPassword,
      sendEmailOtp,
      verifyEmailOtp,
      signInWithOAuth,
      resetPassword,
      signOut,
    ],
  )

  const sessionValue = useMemo<AuthSessionContextType>(
    () => ({
      session,
      user,
      loading,
      isConfigured,
      accountEnforcement,
      profileDisplayName,
      profileAvatarUrl,
      profileAvatarThumbhash,
      profileFrame,
    }),
    [
      session,
      user,
      loading,
      accountEnforcement,
      profileDisplayName,
      profileAvatarUrl,
      profileAvatarThumbhash,
      profileFrame,
    ],
  )

  const overlayValue = useMemo<AuthOverlayContextType>(
    () => ({
      isAuthModalOpen,
      isProfileOpen,
    }),
    [isAuthModalOpen, isProfileOpen],
  )

  const value = useMemo<AuthContextType>(
    () => ({
      ...sessionValue,
      ...overlayValue,
      ...actionsValue,
    }),
    [sessionValue, overlayValue, actionsValue],
  )

  const shouldShowBannedScreen = Boolean(
    user && !isAdmin(user.email) && accountEnforcement.isBanned,
  )

  return (
    <AuthActionsContext.Provider value={actionsValue}>
      <AuthSessionContext.Provider value={sessionValue}>
        <AuthOverlayContext.Provider value={overlayValue}>
          <AuthContext.Provider value={value}>
            {shouldShowBannedScreen ? (
              <Suspense fallback={null}>
                <LazyBannedAccountScreen
                  banReason={accountEnforcement.banReason}
                  bannedUntil={accountEnforcement.bannedUntil}
                  onSignOut={() => void signOut()}
                />
              </Suspense>
            ) : (
              <>
                {children}
                {isConfigured && (
                  <>
                    <AuthLauncher />
                  </>
                )}
                {isConfigured && Boolean(user) && (
                  <Suspense fallback={null}>
                    <SongFavoritesSync />
                  </Suspense>
                )}
                {isConfigured && isAuthModalOpen && (
                  <Suspense fallback={null}>
                    <AuthModal />
                  </Suspense>
                )}
                {isConfigured && isProfileOpen && (
                  <Suspense fallback={null}>
                    <ProfilePage />
                  </Suspense>
                )}
                {isConfigured && user && welcomeNamePromptOpen && !isProfileOpen && (
                  <Suspense fallback={null}>
                    <WelcomeDisplayNameModal
                      userId={user.id}
                      onSaved={() => setWelcomeNamePromptOpen(false)}
                      onDismiss={() => setWelcomeNamePromptOpen(false)}
                    />
                  </Suspense>
                )}
              </>
            )}
          </AuthContext.Provider>
        </AuthOverlayContext.Provider>
      </AuthSessionContext.Provider>
    </AuthActionsContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

// نسخة اختيارية لا ترمي خطأً إن غاب المزوّد (تستخدمها الفقاعة بأمان داخل اختباراتها).
export function useAuthOptional(): AuthContextType | undefined {
  return useContext(AuthContext)
}

export function useAuthSession(): AuthSessionContextType {
  const ctx = useContext(AuthSessionContext)
  if (ctx === undefined) throw new Error('useAuthSession must be used within an AuthProvider')
  return ctx
}

export function useAuthSessionOptional(): AuthSessionContextType | undefined {
  return useContext(AuthSessionContext)
}

export function useAuthOverlay(): AuthOverlayContextType {
  const ctx = useContext(AuthOverlayContext)
  if (ctx === undefined) throw new Error('useAuthOverlay must be used within an AuthProvider')
  return ctx
}

export function useAuthActions(): AuthActionsContextType {
  const ctx = useContext(AuthActionsContext)
  if (ctx === undefined) throw new Error('useAuthActions must be used within an AuthProvider')
  return ctx
}

export function useAuthActionsOptional(): AuthActionsContextType | undefined {
  return useContext(AuthActionsContext)
}
