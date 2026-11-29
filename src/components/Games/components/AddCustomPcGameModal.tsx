/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Add Custom PC Game Modal
 * - Lets players save custom HTTPS PC WebAssembly / WebGL game URLs locally.
 * - Strictly validates http:/https: protocol and explains embed vs new-tab behavior.
 */

import { useState } from 'react';
import { Monitor, Plus, X } from 'lucide-react';
import {
  createCustomPcGameItem,
  isOriginCspEmbeddable,
  normalizeSafeHttpUrl,
} from '../services/pcGamesCatalog';
import type { UnifiedGameItem } from '../types/games.types';

export interface AddCustomPcGameModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (game: UnifiedGameItem) => void;
}

export function AddCustomPcGameModal({
  open,
  onClose,
  onAdd,
}: AddCustomPcGameModalProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [controlsHint, setControlsHint] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const trimmedUrl = url.trim();
  const parsedSafeUrl = trimmedUrl ? normalizeSafeHttpUrl(trimmedUrl) : null;
  const willEmbed = parsedSafeUrl ? isOriginCspEmbeddable(parsedSafeUrl) : false;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Enter a title for the game.');
      return;
    }
    const safeUrl = normalizeSafeHttpUrl(url);
    if (!safeUrl) {
      setError('Enter a valid https:// or http:// URL.');
      return;
    }
    if (coverUrl.trim() && !normalizeSafeHttpUrl(coverUrl)) {
      setError('Cover image must be a valid https:// or http:// URL.');
      return;
    }

    const created = createCustomPcGameItem({
      title,
      url: safeUrl,
      coverUrl: coverUrl.trim() || undefined,
      controlsHint: controlsHint.trim() || undefined,
    });
    if (!created) {
      setError('Unable to create game entry.');
      return;
    }

    onAdd(created);
    setTitle('');
    setUrl('');
    setCoverUrl('');
    setControlsHint('');
    setError(null);
    onClose();
  };

  return (
    <div
      className="nl-pc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Add Custom PC Game"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="nl-pc-modal-card" onSubmit={handleSubmit}>
        <div className="nl-pc-modal-header">
          <div className="nl-pc-modal-title-wrap">
            <Monitor size={16} aria-hidden="true" />
            <h3>Add Custom PC Game</h3>
          </div>
          <button
            type="button"
            className="nl-pc-modal-close"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="nl-pc-modal-body">
          <label className="nl-pc-field">
            <span>Game Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. OpenTTD Web"
              maxLength={80}
              required
            />
          </label>

          <label className="nl-pc-field">
            <span>Playable HTTPS URL</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              required
            />
          </label>

          {parsedSafeUrl && (
            <p className="nl-pc-modal-note">
              {willEmbed
                ? 'Allowlisted host: this game will embed directly inside the NL player.'
                : 'External host: under strict site security, this game will launch cleanly in a new tab.'}
            </p>
          )}

          <label className="nl-pc-field">
            <span>Cover Image URL (optional)</span>
            <input
              type="url"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://.../cover.png"
            />
          </label>

          <label className="nl-pc-field">
            <span>Controls Hint (optional)</span>
            <input
              type="text"
              value={controlsHint}
              onChange={(e) => setControlsHint(e.target.value)}
              placeholder="WASD Move · Mouse Aim · Space Jump"
              maxLength={140}
            />
          </label>

          {error && <p className="nl-pc-modal-error">{error}</p>}
        </div>

        <div className="nl-pc-modal-footer">
          <button
            type="button"
            className="nl-screen-btn nl-screen-btn--ghost"
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className="nl-screen-btn">
            <Plus size={15} aria-hidden="true" />
            <span>Add Game</span>
          </button>
        </div>
      </form>
    </div>
  );
}
