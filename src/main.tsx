import '@fontsource-variable/readex-pro/index.css';
import '@fontsource/cairo/arabic-400.css';
import '@fontsource/cairo/arabic-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.tsx';
import { LazyMotion } from 'framer-motion';
import { SectionErrorBoundary } from './components/SectionErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import './index.css';
import { registerServiceWorker } from './utils/registerSW';
import { isAutomatedEnv } from './utils/env';
import { initSentry } from './utils/sentry';
import i18n, { applyDirection } from './i18n';
import { restoreSpaRedirectFromQuery } from './utils/nlRouter';

const loadMotionFeatures = () => import('framer-motion').then((m) => m.domMax);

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
}

// Restore clean SPA path from GitHub Pages 404.html redirect (?__p=...) synchronously before React mounts
restoreSpaRedirectFromQuery();

// Restore deep-link page (e.g. /music-battle) if OAuth redirected to root `/`
try {
  const pendingAuthReturn = window.sessionStorage.getItem('nl_auth_return_path');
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
      const targetBase = pendingAuthReturn.split('?')[0] || '/music-battle';
      window.history.replaceState(null, '', `${targetBase}${authSearch}${authHash}`);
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
        <LazyMotion features={loadMotionFeatures} strict>
          <App />
        </LazyMotion>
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

