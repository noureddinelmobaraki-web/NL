import type { RoomAudioPlayerState } from '../../hooks/useRoomAudioPlayer';
import type { VoiceRecorderState } from '../../hooks/useVoiceRecorder';
import type {
  RoomItemStyle,
  RoomItemType,
  RoomSongMeta,
  RoomYouTubeMeta,
} from '../../types/roomTypes';
import {
  DirectPhotoBody,
  DirectVideoBody,
  DirectYouTubeBody,
} from './DirectMediaBodies';
import {
  DirectAudioBody,
  DirectCardBody,
  DirectNoteBody,
} from './DirectNoteAndAudioBodies';

export interface StyleChoice {
  value: RoomItemStyle;
  label: string;
}

export const PHOTO_STYLE_CHOICES: readonly StyleChoice[] = [
  { value: 'polaroid', label: 'Polaroid' },
  { value: 'gold_museum', label: 'Gold Museum' },
  { value: 'walnut_wood', label: 'Walnut' },
  { value: 'film_35mm', label: '35mm Film' },
  { value: 'washi_tape', label: 'Washi Tape' },
  { value: 'bw_stack', label: 'Stack' },
  { value: 'baroque_ornate', label: 'Baroque Gold' },
  { value: 'kodak_slide', label: '35mm Slide Mount' },
  { value: 'slr_viewfinder', label: 'SLR Viewfinder' },
  { value: 'deckle_washi', label: 'Deckle Washi Print' },
  { value: 'museum_mat', label: 'Museum Mat' },
  { value: 'wetplate_brass', label: 'Wet-Plate Brass' },
  { value: 'cyanotype_print', label: 'Cyanotype Print' },
  { value: 'botanical_taped', label: 'Botanical Scrapbook' },
  { value: 'vintage_polaroid_89', label: "Vintage Polaroid '89" },
  { value: 'contact_sheet', label: 'Contact Sheet' },
  { value: 'shoji_lattice', label: 'Shoji Lattice' },
];

export const NOTE_STYLE_CHOICES: readonly StyleChoice[] = [
  { value: 'curled', label: 'Curled' },
  { value: 'pink', label: 'Pink' },
  { value: 'parchment', label: 'Parchment' },
  { value: 'vintage_telegram', label: 'Telegram Slip' },
  { value: 'thermal_receipt', label: 'Thermal Receipt' },
  { value: 'library_wax_card', label: 'Library Wax Card' },
  { value: 'blueprint_slip', label: 'Blueprint Drafting' },
  { value: 'ticket_stub', label: 'Ticket Stub' },
  { value: 'archival_stamp', label: 'Archival Index' },
  { value: 'school_margin', label: 'School Notebook' },
  { value: 'crisp_lined', label: 'Crisp Lined Pad' },
  { value: 'dark_callout', label: 'Dark Callout Note' },
  { value: 'airmail_slip', label: 'Air-Mail Slip' },
  { value: 'matchbook_note', label: 'Vintage Matchbook' },
];

export const MUSIC_STYLE_CHOICES: readonly StyleChoice[] = [
  { value: 'cassette', label: 'Cassette' },
  { value: 'vinyl', label: 'Vinyl' },
  { value: 'glass', label: 'Glass' },
  { value: 'cd_jewel', label: 'CD Jewel Case' },
  { value: 'minidisc_shell', label: 'Sony MiniDisc' },
  { value: 'vinyl_peek_lp', label: '12" LP Sleeve' },
  { value: 'vu_plaque', label: 'Studio VU Plaque' },
  { value: 'matte_sleeve', label: 'Matte Kraft Sleeve' },
  { value: 'cassette_jcard', label: 'Cassette J-Card' },
  { value: 'apple_dark_pill', label: 'Noir Pill Player' },
  { value: 'spotify_mini_bar', label: 'Dark Bar Player' },
  { value: 'sage_turntable', label: 'Sage Turntable' },
  { value: 'eight_track', label: '8-Track Cartridge' },
  { value: 'sheet_folio', label: 'Sheet Music Folio' },
];

export const VOICE_STYLE_CHOICES: readonly StyleChoice[] = [
  { value: 'voice_card', label: 'Voice Card' },
  { value: 'cassette', label: 'Cassette' },
  { value: 'broadcast_mic', label: 'Broadcast Mic Tag' },
  { value: 'micro_dictaphone', label: 'Micro-Dictaphone' },
  { value: 'reel_box', label: 'Reel-to-Reel Box' },
  { value: 'oscilloscope_strip', label: 'Oscilloscope Strip' },
  { value: 'condenser_tag', label: 'Condenser Mic Tag' },
  { value: 'field_recorder', label: 'Field Recorder' },
  { value: 'dictaphone_cart', label: 'Dictaphone Cartridge' },
  { value: 'telephone_memo', label: 'Telephone Memo' },
  { value: 'patchbay_plate', label: 'Patch-Bay Plate' },
];

export const VIDEO_STYLE_CHOICES: readonly StyleChoice[] = [
  { value: 'classic_video', label: 'Classic Frame' },
  { value: 'crt_woodgrain', label: 'Retro CRT TV' },
  { value: 'cinema_clapper', label: 'Cinema Clapperboard' },
  { value: 'vhs_slipcase', label: 'VHS Slipcase' },
  { value: 'super8_gate', label: 'Super-8 Gate' },
  { value: 'broadcast_pvm', label: 'Broadcast PVM' },
  { value: 'cinema_marquee', label: 'Cinema Marquee' },
  { value: 'hi8_camcorder', label: 'Hi8 Camcorder' },
];

export function getStyleChoicesForType(type: RoomItemType): readonly StyleChoice[] {
  switch (type) {
    case 'note':
      return NOTE_STYLE_CHOICES;
    case 'photo':
    case 'photos':
      return PHOTO_STYLE_CHOICES;
    case 'song':
    case 'audio':
      return MUSIC_STYLE_CHOICES;
    case 'voice':
      return VOICE_STYLE_CHOICES;
    case 'video':
    case 'youtube':
      return VIDEO_STYLE_CHOICES;
    default:
      return [];
  }
}

export function getDefaultStyleForType(type: RoomItemType): RoomItemStyle | undefined {
  switch (type) {
    case 'note':
      return 'curled';
    case 'photo':
      return 'polaroid';
    case 'photos':
      return 'bw_stack';
    case 'song':
    case 'audio':
      return 'cassette';
    case 'voice':
      return 'voice_card';
    case 'video':
    case 'youtube':
      return 'classic_video';
    default:
      return undefined;
  }
}

export interface DirectEditorFormState {
  type: RoomItemType;
  style?: RoomItemStyle;
  title: string;
  subtitle: string;
  badge: string;
  body: string;
  caption: string;
  artist: string;
  youtubeUrl: string;
  youtubeId: string;
  youtubeMeta: RoomYouTubeMeta | null;
  songMeta: RoomSongMeta | null;
  previewUrls: string[];
  files: File[];
}

export interface DirectArtifactBodyProps {
  form: DirectEditorFormState;
  voiceRecorder: VoiceRecorderState;
  audioPlayer?: RoomAudioPlayerState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
  onPickFiles: (files: FileList | null) => void;
  onYouTubeUrlChange: (raw: string) => void;
  onOpenSongPicker?: () => void;
  onClearSong?: () => void;
}

export function DirectArtifactBody({
  form,
  voiceRecorder,
  audioPlayer,
  onPatch,
  onPickFiles,
  onYouTubeUrlChange,
  onOpenSongPicker,
  onClearSong,
}: DirectArtifactBodyProps) {
  switch (form.type) {
    case 'note':
      return <DirectNoteBody form={form} onPatch={onPatch} />;
    case 'card':
      return <DirectCardBody form={form} onPatch={onPatch} onPickFiles={onPickFiles} />;
    case 'photo':
    case 'photos':
      return (
        <DirectPhotoBody
          form={form}
          onPatch={onPatch}
          onPickFiles={onPickFiles}
          onOpenSongPicker={onOpenSongPicker}
          onClearSong={onClearSong}
        />
      );
    case 'video':
      return <DirectVideoBody form={form} onPatch={onPatch} onPickFiles={onPickFiles} />;
    case 'youtube':
      return (
        <DirectYouTubeBody
          form={form}
          onPatch={onPatch}
          onYouTubeUrlChange={onYouTubeUrlChange}
        />
      );
    case 'voice':
    case 'audio':
    case 'song':
      return (
        <DirectAudioBody
          form={form}
          voiceRecorder={voiceRecorder}
          audioPlayer={audioPlayer}
          onPatch={onPatch}
          onPickFiles={onPickFiles}
          onOpenSongPicker={onOpenSongPicker}
        />
      );
    default:
      return <DirectNoteBody form={form} onPatch={onPatch} />;
  }
}
