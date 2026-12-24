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

export type NoteStyle =
  | 'curled'
  | 'pink'
  | 'parchment'
  | 'vintage_telegram'
  | 'thermal_receipt'
  | 'library_wax_card'
  | 'blueprint_slip'
  | 'ticket_stub'
  | 'archival_stamp'
  | 'school_margin'
  | 'crisp_lined'
  | 'dark_callout'
  | 'airmail_slip'
  | 'matchbook_note';

export type PhotoFrameStyle =
  | 'gold_museum'
  | 'walnut_wood'
  | 'film_35mm'
  | 'washi_tape'
  | 'bw_stack'
  | 'polaroid'
  | 'baroque_ornate'
  | 'kodak_slide'
  | 'slr_viewfinder'
  | 'deckle_washi'
  | 'museum_mat'
  | 'wetplate_brass'
  | 'cyanotype_print'
  | 'botanical_taped'
  | 'vintage_polaroid_89'
  | 'contact_sheet'
  | 'shoji_lattice';

export type AudioPlayerStyle =
  | 'cassette'
  | 'vinyl'
  | 'glass'
  | 'voice_card'
  | 'cd_jewel'
  | 'minidisc_shell'
  | 'vinyl_peek_lp'
  | 'vu_plaque'
  | 'matte_sleeve'
  | 'cassette_jcard'
  | 'apple_dark_pill'
  | 'spotify_mini_bar'
  | 'sage_turntable'
  | 'eight_track'
  | 'sheet_folio';

export type VoiceFrameStyle =
  | 'voice_card'
  | 'cassette'
  | 'broadcast_mic'
  | 'micro_dictaphone'
  | 'reel_box'
  | 'oscilloscope_strip'
  | 'condenser_tag'
  | 'field_recorder'
  | 'dictaphone_cart'
  | 'telephone_memo'
  | 'patchbay_plate';

export type VideoFrameStyle =
  | 'classic_video'
  | 'crt_woodgrain'
  | 'cinema_clapper'
  | 'vhs_slipcase'
  | 'super8_gate'
  | 'broadcast_pvm'
  | 'cinema_marquee'
  | 'hi8_camcorder';

export type RoomItemStyle =
  | NoteStyle
  | PhotoFrameStyle
  | AudioPlayerStyle
  | VoiceFrameStyle
  | VideoFrameStyle;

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
  posterThumbhash?: string;
  mediaThumbhashes?: string[];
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
