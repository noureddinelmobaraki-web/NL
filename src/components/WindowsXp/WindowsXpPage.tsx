import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/components/xp.css';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DesktopViewportProvider } from '../DesktopViewportProvider';
import { useBackToClose } from '../../hooks/useBackToClose';
import { trackVaultActivity } from '../../features/universalVault/vaultActivityQueue';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../../features/agentControl/pageCapabilityRegistry';

interface WindowsXpPageProps {
  onClose: () => void;
}

const XP_SRC = 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/xp/index.html';
const XP_ORIGIN = new URL(XP_SRC).origin;

export const WindowsXpPage: React.FC<WindowsXpPageProps> = ({ onClose }) => {
  const { t } = useTranslation();
  const [showNotice, setShowNotice] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useBackToClose(true, onClose, {
    priority: 10,
    layerId: 'windows-xp',
  });

  const handleLoad = useCallback(() => {
    const base = import.meta.env.BASE_URL || './';
    fetch(`${base}data/songs.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((songs) => {
        if (!Array.isArray(songs)) return;
        try {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'NL_SONGS_UPDATE', songs },
            XP_ORIGIN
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

  const xpRef = useRef({ onClose });
  xpRef.current = { onClose };

  useEffect(() => {
    const SAFE_APPS = new Set([
      'notepad',
      'paint',
      'calculator',
      'minesweeper',
      'solitaire',
      'ie',
      'cmd',
      'wmp',
      'vlc',
      'nl_spotify',
      'nl_tv',
      'movies',
      'control_panel',
      'task_manager',
    ]);

    const unregisterReader = registerPageStateReader('xp', () => ({
      open: true,
      iframeSrc: XP_SRC,
    }));

    const unregisterHandler = registerPageCommandHandler('xp', (command, params = {}) => {
      switch (command) {
        case 'read_state':
          return { ok: true, message: 'Windows XP Simulator is open.', data: { open: true } };
        case 'exit':
          xpRef.current.onClose();
          return { ok: true, message: 'Exited Windows XP Simulator.' };
        case 'bridge_open_app': {
          const app = String(params.app || '').toLowerCase().trim();
          if (/danger|malware|virus|hydra|bonzi|memz/i.test(app) || !SAFE_APPS.has(app)) {
            return {
              ok: false,
              message: `App "${app}" is blocked or unsupported in voice control.`,
              data: { forbidden: true },
            };
          }
          try {
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'NL_XP_OPEN_APP', app },
              XP_ORIGIN,
            );
          } catch {
            /* ignore */
          }
          return { ok: true, message: `Requested opening ${app} inside XP.` };
        }
        case 'bridge_window':
        case 'bridge_wallpaper':
        case 'bridge_audio': {
          try {
            iframeRef.current?.contentWindow?.postMessage(
              { type: `NL_XP_${command.toUpperCase()}`, ...params },
              XP_ORIGIN,
            );
          } catch {
            /* ignore */
          }
          return { ok: true, message: `Sent ${command} to XP bridge.` };
        }
        default:
          return { ok: false, message: `Unknown xp command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  return (
    <DesktopViewportProvider desktopWidth={1024}>
      <div className="xp-page-root">
        {/* زر الخروج العائم */}
        <button
          data-nl-action="xp.exit"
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
          sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-downloads allow-popups allow-forms"
          referrerPolicy="no-referrer"
          loading="eager"
        />
      </div>
    </DesktopViewportProvider>
  );
};

export default WindowsXpPage;
