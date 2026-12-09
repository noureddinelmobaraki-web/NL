export type RoomCatalogKind = 'movie' | 'series' | 'anime' | 'manga' | 'art';

export type RoomItemType =
  | 'note'
  | 'photo'
  | 'photos'
  | 'card'
  | 'voice'
  | 'audio'
  | 'song'
  | 'video'
  | 'youtube'
  | RoomCatalogKind;

export type RoomUploadFolder =
  | 'photo'
  | 'photos'
  | 'card'
  | 'voice'
  | 'audio'
  | 'video';

export type NoteStyle = 'curled' | 'pink' | 'parchment';

export type PhotoFrameStyle =
  | 'gold_museum'
  | 'walnut_wood'
  | 'film_35mm'
  | 'washi_tape'
  | 'bw_stack'
  | 'polaroid';

export type AudioPlayerStyle = 'cassette' | 'vinyl' | 'glass' | 'voice_card';

export type RoomItemStyle = NoteStyle | PhotoFrameStyle | AudioPlayerStyle;

export interface RoomYouTubeMeta {
  videoId: string;
  title?: string;
  channelTitle?: string;
  duration?: string;
  thumbnailUrl?: string;
}

export interface RoomSongMeta {
  source: string;
  id: string;
  title: string;
  artist?: string;
  url: string;
  coverUrl?: string;
}

export interface RoomCatalogMeta {
  kind: RoomCatalogKind;
  sourceId: string;
  title: string;
  originalTitle?: string;
  posterUrl: string;
  logoUrl?: string;
  backdropUrl?: string;
  rating?: number;
  year?: string;
  overview?: string;
  genres?: string[];
  artist?: string;
  museum?: string;
  routeUrl: string;
}

export interface RoomItem {
  id: string;
  type: RoomItemType;
  style?: RoomItemStyle;
  title?: string;
  subtitle?: string;
  badge?: string;
  body?: string;
  caption?: string;
  artist?: string;
  duration?: string;
  aspectRatio?: number;
  isHidden?: boolean;
  mediaUrls: string[];
  posterUrl?: string;
  youtubeId?: string;
  youtubeMeta?: RoomYouTubeMeta;
  songMeta?: RoomSongMeta;
  signature?: string;
  catalogMeta?: RoomCatalogMeta;
  isPendingUpload?: boolean;
  clientSeed?: string;
  hfPaths: string[];
  authorUserId?: string | null;
  createdAt: string;
}

export interface RoomLayoutEntry {
  item: RoomItem;
  x: number;
  y: number;
  w: number;
  h: number;
  tiltDeg: number;
  pinColor: string;
  cx: string;
  cy: string;
  sx: string;
  sy: string;
  sb: string;
  pinSx: string;
  pinSy: string;
  cassScale: string;
}

export interface RoomVirtualTorch {
  index: number;
  topPx: number;
  isLit: boolean;
}

export interface RoomWallLayoutResult {
  entries: RoomLayoutEntry[];
  spatialBuckets: Map<number, RoomLayoutEntry[]>;
  contentMaxY: number;
  litTorchCount: number;
}

export interface RoomRadialAction {
  type: RoomItemType;
  label: string;
  icon: string;
  gradClass: string;
}
