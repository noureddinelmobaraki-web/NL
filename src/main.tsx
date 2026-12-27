import '@fontsource-variable/readex-pro/index.css';
import '@fontsource/cairo/arabic-400.css';
import '@fontsource/cairo/arabic-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.tsx';
import { LazyMotion, MotionConfig } from 'framer-motion';
import { SectionErrorBoundary } from './components/SectionErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import './index.css';
import { ensureServiceWorker, registerServiceWorker } from './utils/registerSW';
import { isPlaybackBusy } from './utils/playbackGuard';
import { isAutomatedEnv } from './utils/env';
import { initSentry } from './utils/sentry';
import { bootstrapClient } from './core/bootstrapClient';
import i18n, { applyDirection } from './i18n';
import { restoreSpaRedirectFromQuery } from './utils/nlRouter';

const loadMotionFeatures = () => import('./utils/motionFeatures').then((m) => m.default);

// Isolate errors thrown solely by injected browser extensions (e.g. extensions attempting
// to overwrite a read-only window.fetch inside sandboxed preview iframes).
if (typeof window !== 'undefined') {
  const isBrowserExtensionOrigin = (source?: string): boolean =>
    typeof source === 'string' && /^(chrome|moz|safari)-extension:\/\//i.test(source);

  window.addEventListener(
    'error',
    (event: ErrorEvent) => {
      const stack = event.error instanceof Error ? event.error.stack : undefined;
      if (
        isBrowserExtensionOrigin(event.filename) ||
        (typeof stack === 'string' && /(chrome|moz|safari)-extension:\/\//i.test(stack))
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  window.addEventListener('vite:preloadError', (event) => {
    try {
      event.preventDefault();
      if (isPlaybackBusy()) return;
      const key = 'nl_vite_preload_reload';
      if (window.sessionStorage.getItem(key) === '1') return;
      window.sessionStorage.setItem(key, '1');
      window.location.reload();
    } catch {
      /* ignore restricted storage */
    }
  });

  window.addEventListener(
    'load',
    () => {
      window.setTimeout(() => {
        try {
          window.sessionStorage.removeItem('nl_vite_preload_reload');
        } catch {
          /* ignore restricted storage */
        }
      }, 10000);
    },
    { once: true },
  );
}

// Restore clean SPA path from GitHub Pages 404.html redirect (?__p=...) synchronously before React mounts
restoreSpaRedirectFromQuery();

// Restore deep-link page (e.g. /music-battle) if OAuth redirected to root `/`
try {
  const pendingAuthReturn =
    window.sessionStorage.getItem('nl_post_auth_redirect') ||
    window.sessionStorage.getItem('nl_auth_return_path');
  const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
  if (
    pendingAuthReturn &&
    currentPath === '/' &&
    pendingAuthReturn !== '/' &&
    pendingAuthReturn.startsWith('/') &&
    !pendingAuthReturn.startsWith('//')
  ) {
    const authSearch = window.location.search || '';
    const authHash = window.location.hash || '';
    const hasAuthCallback =
      authSearch.includes('code=') ||
      authHash.includes('access_token=') ||
      authHash.includes('refresh_token=');
    if (hasAuthCallback) {
      const oauthKeys = new Set([
        'code',
        'state',
        'error',
        'error_code',
        'error_description',
        'access_token',
        'refresh_token',
        'expires_in',
        'token_type',
      ]);
      const savedUrl = new URL(pendingAuthReturn, window.location.origin);
      const mergedParams = new URLSearchParams(authSearch);
      savedUrl.searchParams.forEach((value, key) => {
        if (!oauthKeys.has(key.toLowerCase()) && !mergedParams.has(key)) {
          mergedParams.append(key, value);
        }
      });
      const targetBase = savedUrl.pathname || '/music-battle';
      const mergedQs = mergedParams.toString();
      const targetHash = authHash || savedUrl.hash || '';
      window.history.replaceState(
        null,
        '',
        `${targetBase}${mergedQs ? `?${mergedQs}` : ''}${targetHash}`,
      );
      window.sessionStorage.removeItem('nl_post_auth_redirect');
      window.sessionStorage.removeItem('nl_auth_return_path');
    }
  }
} catch {
  /* ignore */
}

// Dynamic preconnect to Supabase endpoint
try {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  if (supabaseUrl) {
    const origin = new URL(supabaseUrl).origin;
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = origin;
    link.crossOrigin = 'anonymous';
    document.head.appendChild(link);
    
    const dnsLink = document.createElement('link');
    dnsLink.rel = 'dns-prefetch';
    dnsLink.href = origin;
    document.head.appendChild(dnsLink);
  }
} catch (e) {}

initSentry();
applyDirection(i18n.resolvedLanguage || i18n.language || 'en');
const disposeBootstrap = bootstrapClient();
if (import.meta.hot) {
  import.meta.hot.dispose(disposeBootstrap);
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Fatal: #root element not found in index.html');
}
createRoot(rootElement).render(
  <StrictMode>
    <SectionErrorBoundary sectionName="App">
      <AuthProvider>
        {/* domMax مطلوب وليس اختيارياً: domAnimation لا يحمل محرك التخطيط،
        والمشروع يستعمل layoutId في 7 مواضع (SongCard، Lens، MeBit، Movies، AeroGallery).
        قبل أي رجوع إلى domAnimation: grep -rn 'layoutId' src وتأكد أن الناتج صفر. */}
        <MotionConfig reducedMotion="user">
          <LazyMotion features={loadMotionFeatures} strict>
            <App />
          </LazyMotion>
        </MotionConfig>
      </AuthProvider>
    </SectionErrorBoundary>
  </StrictMode>,
);

const isAutomatedMain = isAutomatedEnv();
if (!isAutomatedMain) {
  const swCleanup = registerServiceWorker();
  if (import.meta.hot) {
    import.meta.hot.dispose(swCleanup);
  }
  if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    const registerMediaSw = () => {
      try {
        const base = import.meta.env.BASE_URL || '/';
        const normalizedBase = base.endsWith('/') ? base : `${base}/`;
        void ensureServiceWorker()
          .catch(() => null)
          .then(() => navigator.serviceWorker.getRegistrations())
          .then((regs) => {
            // Never overwrite or conflict with torrent-stream-sw.js or root sw.js
            const hasRootWorker = regs.some((reg) => {
              const worker = reg.active || reg.waiting || reg.installing;
              const scriptUrl = worker?.scriptURL || '';
              return (
                scriptUrl.endsWith('/torrent-stream-sw.js') ||
                scriptUrl.endsWith('/sw.js')
              );
            });
            if (hasRootWorker) return;
            const hasMediaWorker = regs.some((reg) => {
              const worker = reg.active || reg.waiting || reg.installing;
              return Boolean(worker?.scriptURL?.endsWith('/nl-media-sw.js'));
            });
            if (hasMediaWorker) return;
            return navigator.serviceWorker
              .register(`${normalizedBase}nl-media-sw.js`, {
                scope: normalizedBase,
                updateViaCache: 'none',
              })
              .catch(() => {});
          })
          .catch(() => {});
      } catch {
        // Graceful no-op in restricted/private browser contexts
      }
    };
    if (document.readyState === 'complete') {
      registerMediaSw();
    } else {
      window.addEventListener('load', registerMediaSw, { once: true });
    }
  }
  const scheduleVitals = () => {
    void import('./utils/vitals').then((m) => m.reportWebVitals()).catch(() => {});
  };
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(scheduleVitals, { timeout: 4000 });
  } else {
    globalThis.setTimeout(scheduleVitals, 2000);
  }
}

// Activate deferred secondary Google Fonts after first paint (CSP-safe: avoids inline onload)
const activateDeferredFonts = () => {
  document.querySelectorAll<HTMLLinkElement>('link[data-nl-defer-fonts]').forEach((link) => {
    if (link.media !== 'all') {
      link.media = 'all';
    }
  });
};
if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
  window.requestIdleCallback(activateDeferredFonts, { timeout: 1500 });
} else if (typeof window !== 'undefined') {
  globalThis.setTimeout(activateDeferredFonts, 200);
}

// (ahdafa al-kutlah bil-kamil — registerServiceWorker() is handling the update toast)

