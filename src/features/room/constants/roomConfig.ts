import type { RoomRadialAction } from '../types/roomTypes';

export const TORCH_BAY_HEIGHT = 520;
export const TORCH_TOP_OFFSET = 52;
export const BUCKET_SIZE = 600;
export const VIEWPORT_OVERSCAN = 540;
export const INFINITE_CHUNK = 2400;

export const ROOM_MANIFESTO_SEEN_KEY = 'nl_room_manifesto_seen';

export const PIN_COLORS = [
  '#dc2626',
  '#d97706',
  '#2563eb',
  '#059669',
  '#9333ea',
  '#e11d48',
] as const;

export const RADIAL_ROOM_ACTIONS: readonly RoomRadialAction[] = [
  { type: 'note', label: 'Note', icon: 'FileText', gradClass: 'grad-note' },
  { type: 'photo', label: 'Photo', icon: 'Image', gradClass: 'grad-photo' },
  { type: 'photos', label: 'Photos', icon: 'Images', gradClass: 'grad-photos' },
  { type: 'card', label: 'Card', icon: 'Award', gradClass: 'grad-card' },
  { type: 'voice', label: 'Voice', icon: 'Mic', gradClass: 'grad-voice' },
  { type: 'audio', label: 'Audio', icon: 'Disc3', gradClass: 'grad-audio' },
  { type: 'song', label: 'Song', icon: 'Music', gradClass: 'grad-song' },
  { type: 'video', label: 'Video', icon: 'Film', gradClass: 'grad-video' },
  { type: 'youtube', label: 'YouTube', icon: 'Youtube', gradClass: 'grad-youtube' },
] as const;
