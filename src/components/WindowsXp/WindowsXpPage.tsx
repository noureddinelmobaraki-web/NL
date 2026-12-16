import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/components/xp.css';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DesktopViewportProvider } from '../DesktopViewportProvider';
import { trackVaultActivity } from '../../features/universalVault/vaultActivityQueue';

interface WindowsXpPageProps {
  onClose: () => void;
}

const XP_SRC = 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/xp/index.html';

export const WindowsXpPage: React.FC<WindowsXpPageProps> = ({ onClose }) => {
  const { t } = useTranslation();
  const [showNotice, setShowNotice] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const handleLoad = useCallback(() => {
    const base = import.meta.env.BASE_URL || './';
    fetch(`${base}data/songs.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((songs) => {
        if (!Array.isArray(songs)) return;
        try {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'NL_SONGS_UPDATE', songs },
            '*'
          );
        } catch {}
      })
      .catch(() => {});
  }, []);

  // قفل تمرير الموقع خلف المحاكي + كلاس للتحكم في CSS
  useEffect(() => {
    document.body.classList.add('xp-active');
    trackVaultActivity({
      domain: 'games',
      tool: 'xp',
      action: 'open_xp',
      title: 'Windows XP Simulator',
      itemId: 'xp',
    });
    return () => document.body.classList.remove('xp-active');
  }, []);

  // إخفاء الإشعار تلقائيًا بعد 5 ثوانٍ
  useEffect(() => {
    const timer = window.setTimeout(() => setShowNotice(false), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <DesktopViewportProvider desktopWidth={1024}>
      <div className="xp-page-root">
        {/* زر الخروج العائم */}
        <button
          onClick={onClose}
          className="xp-exit-btn hover:scale-105 active:scale-95 transition-transform"
          aria-label={t('xp.exit')}
          title={t('xp.exit')}
        >
          <X size={18} />
        </button>

        {/* إشعار "أفضل على الحاسوب" يظهر بضع ثوانٍ ثم يختفي */}
        {showNotice && (
          <div className="xp-desktop-notice" role="status" aria-live="polite">
            {t('xp.desktopNotice')}
          </div>
        )}

        {/* المحاكي داخل iframe معزول من نفس النطاق */}
        <iframe
          ref={iframeRef}
          src={XP_SRC}
          onLoad={handleLoad}
          title="Windows XP Simulator"
          className="xp-iframe"
          allow="autoplay; fullscreen; clipboard-read; clipboard-write; gamepad; pointer-lock"
          loading="eager"
        />
      </div>
    </DesktopViewportProvider>
  );
};

export default WindowsXpPage;
