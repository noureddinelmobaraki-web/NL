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
import { supabase } from '../config/supabase'
import { isAdmin } from '../config/admin'
import { useBackToClose } from '../hooks/useBackToClose'
import { buildNlUrl, parseNlLocation } from '../utils/nlRouter'
import { BannedAccountScreen } from '../features/adminCommandCenter/components/SiteEnforcerScreens'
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
import '../styles/components/profile-orb.css';
import '../styles/components/bubble-system.css';

// فحص خفيف لا يستورد supabase-js
const isConfigured: boolean = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
    import.meta.env.VITE_SUPABASE_ANON_KEY &&
    (import.meta.env.MODE !== 'test' ||
      import.meta.env.VITE_SUPABASE_URL === 'https://example.supabase.co'),
)

const AUTH_RETURN_PATH_KEY = 'nl_post_auth_redirect'
const LEGACY_AUTH_RETURN_PATH_KEY = 'nl_auth_return_path'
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
  // دوال المصادقة
  signInWithPassword: (email: string, password: string) => Promise<AuthResult>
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

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState<boolean>(isConfigured)
  const [isAuthModalOpen, setAuthModalOpen] = useState(false)
  const [isProfileOpen, setProfileOpen] = useState(false)
  const [accountEnforcement, setAccountEnforcement] = useState<AccountEnforcementState>({
    checked: false,
    isBanned: false,
    banReason: null,
    bannedUntil: null,
    restrictedFeatures: {},
  })

  // Track direct boot on `/NL/profile` and previous URL to restore cleanly on close
  const bootedOnProfileRef = useRef<boolean>(
    typeof window !== 'undefined' && Boolean(parseNlLocation().profileOpen),
  )
  const prevUrlBeforeProfileRef = useRef<string | null>(null)

  // عميل supabase مخزّن في ref
  const clientRef = useRef<SupabaseClient | null>(null)
  const playlistsSyncStopRef = useRef<null | (() => void)>(null)
  const getClient = useCallback(async (): Promise<SupabaseClient | null> => {
    if (!isConfigured) return null
    if (clientRef.current) return clientRef.current
    clientRef.current = supabase
    return supabase
  }, [])

  // استعادة الجلسة + الاستماع للتغيّرات
  useEffect(() => {
    if (!isConfigured) return
    let mounted = true
    let unsubscribe: (() => void) | undefined

    void (async () => {
      try {
        const client = await getClient()
        if (!client) return
        const { data } = await client.auth.getSession()
        if (!mounted) return
        setSession(data.session)
        setUser(data.session?.user ?? null)
        
        if (data.session?.user) {
          startKeepAlive()
        }

        const { data: sub } = client.auth.onAuthStateChange((_event, newSession) => {
          setSession(newSession)
          setUser(newSession?.user ?? null)
          if (newSession?.user) {
            startKeepAlive()
          } else {
            stopKeepAlive()
          }
        })
        unsubscribe = () => sub.subscription.unsubscribe()
      } catch (err) {
        console.warn('[Auth] تعذّر تهيئة جلسة Supabase:', err)
      } finally {
        if (mounted) setLoading(false)
      }
    })()

    return () => {
      mounted = false
      unsubscribe?.()
      stopKeepAlive()
    }
  }, [getClient])

  // Warm the auth UI chunks + supabase client so the modal opens instantly.
  useEffect(() => {
    if (!isConfigured) return;
    const warm = () => {
      import('../features/account/AuthModal').catch(() => {});
      import('../features/account/ProfilePage').catch(() => {});
      void getClient();
    };
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (ric) { const id = ric(warm); return () => (window as unknown as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback?.(id); }
    const t = window.setTimeout(warm, 1200); return () => window.clearTimeout(t);
  }, [getClient]);

  // إغلاق نافذة الدخول تلقائيًا عند نجاح تسجيل الدخول + ترقية أرشيف الزائر بصمت
  useEffect(() => {
    if (!user) return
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
    const displayName =
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : typeof user.user_metadata?.name === 'string'
          ? user.user_metadata.name
          : ''
    void import('../features/universalVault/universalVaultClient')
      .then(({ claimGuestArchiveToUser }) =>
        claimGuestArchiveToUser({
          userId: user.id,
          displayName,
          email: user.email ?? '',
        }),
      )
      .catch(() => {
        /* silent background promotion */
      })
  }, [user])

  // إغلاق الملف الشخصي تلقائيًا عند الخروج (user أصبح null)
  useEffect(() => {
    if (!user) {
      setProfileOpen(false)
      setAccountEnforcement({
        checked: true,
        isBanned: false,
        banReason: null,
        bannedUntil: null,
        restrictedFeatures: {},
      })
    }
  }, [user])

  const openAuthModal = useCallback(() => {
    saveAuthReturnPath()
    setAuthModalOpen(true)
  }, [])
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
    if (!isConfigured || !user) {
      setWelcomeNamePromptOpen(false)
      return
    }
    if (isAdmin(user.email)) {
      setWelcomeNamePromptOpen(false)
      setAccountEnforcement({
        checked: true,
        isBanned: false,
        banReason: null,
        bannedUntil: null,
        restrictedFeatures: {},
      })
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const client = await getClient()
        if (!client || typeof client.from !== 'function') {
          if (!cancelled) {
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
        const { data, error } = await client
          .from('profiles')
          .select('display_name, display_name_changed_at, is_banned, ban_reason, banned_until, restricted_features')
          .eq('id', user.id)
          .maybeSingle()

        if (cancelled) return
        if (error || !data) {
          setAccountEnforcement({
            checked: true,
            isBanned: false,
            banReason: null,
            bannedUntil: null,
            restrictedFeatures: {},
          })
          return
        }

        const rawRow = data as {
          display_name?: string | null
          display_name_changed_at?: string | null
          is_banned?: boolean | null
          ban_reason?: string | null
          banned_until?: string | null
          restricted_features?: UserRestrictedFeatures | null
        }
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
              userId: user.id,
              userEmail: user.email,
              isAdminUser: false,
              displayName: rawRow.display_name,
              displayNameChangedAt: rawRow.display_name_changed_at,
            })
          ) {
            const firstOpenKey = `nl_first_profile_edit_opened_${user.id}`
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
  }, [getClient, openProfile, user])

  // [P-Playlists] تفعيل مزامنة قوائم تشغيل الموسيقى حسب دورة حياة المستخدم
  useEffect(() => {
    let cancelled = false

    if (playlistsSyncStopRef.current) {
      try { playlistsSyncStopRef.current() } catch { /* تجاهل */ }
      playlistsSyncStopRef.current = null
    }

    if (!user) return

    ;(async () => {
      try {
        const mod = await import('../features/account/sync/musicPlaylistsSync')
        if (cancelled) return
        console.debug('[sync] starting musicPlaylistsSync for user', user.id)
        const stop = await mod.startMusicPlaylistsSync(user.id)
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
  }, [user])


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

  const signOut = useCallback(async (): Promise<AuthResult> => {
    const client = await getClient()
    if (!client) return NOT_CONFIGURED
    const { error } = await client.auth.signOut()
    return error ? { ok: false, error: error.message } : { ok: true }
  }, [getClient])

  const value = useMemo<AuthContextType>(
    () => ({
      session,
      user,
      loading,
      isConfigured,
      isAuthModalOpen,
      openAuthModal,
      closeAuthModal,
      isProfileOpen,
      openProfile,
      closeProfile,
      accountEnforcement,
      signInWithPassword,
      signUpWithPassword,
      sendEmailOtp,
      verifyEmailOtp,
      signInWithOAuth,
      resetPassword,
      signOut,
    }),
    [
      session,
      user,
      loading,
      isAuthModalOpen,
      openAuthModal,
      closeAuthModal,
      isProfileOpen,
      openProfile,
      closeProfile,
      accountEnforcement,
      signInWithPassword,
      signUpWithPassword,
      sendEmailOtp,
      verifyEmailOtp,
      signInWithOAuth,
      resetPassword,
      signOut,
    ],
  )

  const shouldShowBannedScreen = Boolean(
    user && !isAdmin(user.email) && accountEnforcement.isBanned,
  )

  return (
    <AuthContext.Provider value={value}>
      {shouldShowBannedScreen ? (
        <BannedAccountScreen
          banReason={accountEnforcement.banReason}
          bannedUntil={accountEnforcement.bannedUntil}
          onSignOut={() => void signOut()}
        />
      ) : (
        <>
          {children}
          {isConfigured && (
            <>
              <AuthLauncher />
            </>
          )}
          {isConfigured && (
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
