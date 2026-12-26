/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PC WebAssembly & WebGL Engine View
 * - Embeds CSP-allowlisted PC games inside a full-featured iframe with Pointer Lock,
 *   Gamepad, Fullscreen, and Cross-Origin-Isolated capabilities.
 * - For user-added custom URLs outside the strict CSP frame-src allowlist, renders a clean
 *   launch panel opening the game directly in a new tab via native <a target="_blank">.
 * - Includes dismissible controls hint bar, Reload, and Open in New Tab actions.
 */

import { useEffect, useState } from 'react';
import { ExternalLink, Gamepad2, Monitor, RefreshCw, X } from 'lucide-react';
import { isOriginCspEmbeddable } from '../services/pcGamesCatalog';

export interface PcWasmEngineViewProps {
  embedUrl: string;
  title: string | null;
  controlsHint?: string;
  posterUrl?: string | null;
  reloadToken: number;
  onReload: () => void;
  onReadyStateChange: (ready: boolean) => void;
}

export function PcWasmEngineView({
  embedUrl,
  title,
  controlsHint,
  posterUrl,
  reloadToken,
  onReload,
  onReadyStateChange,
}: PcWasmEngineViewProps) {
  const [loaded, setLoaded] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const canEmbed = isOriginCspEmbeddable(embedUrl);

  useEffect(() => {
    setHintDismissed(false);
    if (!canEmbed) {
      setLoaded(true);
      onReadyStateChange(true);
      return;
    }
    setLoaded(false);
    onReadyStateChange(false);
  }, [embedUrl, reloadToken, canEmbed, onReadyStateChange]);

  if (!canEmbed) {
    let hostLabel = embedUrl;
    try {
      hostLabel = new URL(embedUrl).hostname;
    } catch {
      // keep raw label
    }

    return (
      <div className="nl-ruffle-host nl-pc-external-stage">
        {posterUrl && (
          <img
            src={posterUrl}
            alt=""
            aria-hidden="true"
            className="nl-screen-poster"
            referrerPolicy="no-referrer"
          />
        )}
        <div className="nl-pc-external-card">
          <div className="nl-pc-external-icon" aria-hidden="true">
            <Monitor size={28} />
          </div>
          <h3 className="nl-pc-external-title">{title || 'Custom PC Game'}</h3>
          <p className="nl-pc-external-sub">
            {hostLabel} is outside the embedded allowlist under strict site security.
            Launch it directly in a dedicated browser tab for full WebGL &amp; Pointer Lock performance.
          </p>
          {controlsHint && (
            <p className="nl-pc-external-controls">
              <Gamepad2 size={14} aria-hidden="true" />
              <span>{controlsHint}</span>
            </p>
          )}
          <div className="nl-pc-external-actions">
            <a
              href={embedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nl-screen-btn"
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>Launch in New Tab</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="nl-ruffle-host nl-pc-stage">
      {!loaded && (
        <div className="nl-screen-overlay">
          {posterUrl && (
            <img
              className="nl-screen-poster"
              src={posterUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
            />
          )}
          <div className="nl-progress">
            <span />
          </div>
          <p className="nl-screen-hint">Loading PC WebAssembly Engine...</p>
        </div>
      )}

      <iframe
        key={`${embedUrl}_${reloadToken}`}
        src={embedUrl}
        title={title || 'PC WebAssembly Game'}
        className="nl-html5-iframe"
        allow="autoplay; fullscreen; gamepad; pointer-lock; cross-origin-isolated; clipboard-read; clipboard-write"
        allowFullScreen
        sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
        referrerPolicy="no-referrer"
        onLoad={() => {
          setLoaded(true);
          onReadyStateChange(true);
        }}
      />

      {/* Quick corner actions: Reload + Open in New Tab (fixes X-Frame / Pointer Lock edge cases) */}
      <div className="nl-pc-corner-tools">
        <button
          type="button"
          className="nl-pc-pill-btn"
          onClick={onReload}
          title="Reload PC game"
          aria-label="Reload PC game"
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>Reload</span>
        </button>
        <a
          href={embedUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="nl-pc-pill-btn"
          title="Open game in a new tab"
          aria-label="Open game in a new tab"
        >
          <ExternalLink size={13} aria-hidden="true" />
          <span>New Tab</span>
        </a>
      </div>

      {/* Dismissible bottom controls-hint bar */}
      {!hintDismissed && (
        <div className="nl-pc-controls-bar" role="status">
          <div className="nl-pc-controls-text">
            <Gamepad2 size={14} aria-hidden="true" className="shrink-0" />
            <span>
              {controlsHint
                ? `${controlsHint} · Click canvas to capture mouse · Esc releases Pointer Lock`
                : 'Click game canvas for keyboard & mouse capture · Press Esc to release Pointer Lock'}
            </span>
          </div>
          <button
            type="button"
            className="nl-pc-controls-dismiss"
            onClick={() => setHintDismissed(true)}
            aria-label="Dismiss controls hint"
            title="Dismiss"
          >
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
