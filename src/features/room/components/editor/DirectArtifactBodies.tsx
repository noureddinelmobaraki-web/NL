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

export function getStyleChoicesForType(type: RoomItemType): readonly StyleChoice[] {
  switch (type) {
    case 'note':
      return [
        { value: 'curled', label: 'Curled' },
        { value: 'pink', label: 'Pink' },
        { value: 'parchment', label: 'Parchment' },
      ];
    case 'photo':
      return [
        { value: 'gold_museum', label: 'Gold Museum' },
        { value: 'walnut_wood', label: 'Walnut' },
        { value: 'film_35mm', label: '35mm Film' },
        { value: 'washi_tape', label: 'Washi Tape' },
        { value: 'bw_stack', label: 'Stack' },
        { value: 'polaroid', label: 'Polaroid' },
      ];
    case 'song':
    case 'audio':
      return [
        { value: 'vinyl', label: 'Vinyl' },
        { value: 'glass', label: 'Glass' },
        { value: 'cassette', label: 'Cassette' },
      ];
    case 'voice':
      return [
        { value: 'voice_card', label: 'Voice Card' },
        { value: 'cassette', label: 'Cassette' },
      ];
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
}

export function DirectArtifactBody({
  form,
  voiceRecorder,
  audioPlayer,
  onPatch,
  onPickFiles,
  onYouTubeUrlChange,
  onOpenSongPicker,
}: DirectArtifactBodyProps) {
  switch (form.type) {
    case 'note':
      return <DirectNoteBody form={form} onPatch={onPatch} />;
    case 'card':
      return <DirectCardBody form={form} onPatch={onPatch} onPickFiles={onPickFiles} />;
    case 'photo':
    case 'photos':
      return <DirectPhotoBody form={form} onPatch={onPatch} onPickFiles={onPickFiles} />;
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
