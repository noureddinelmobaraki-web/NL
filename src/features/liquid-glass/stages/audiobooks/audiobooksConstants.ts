/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import {
  BookOpen,
  Compass,
  Eye,
  Feather,
  Flame,
  Landmark,
  Orbit,
  Sparkles,
} from 'lucide-react';

export const AUDIOBOOK_GENRES = [
  { id: 'popular', label: 'Popular', icon: Sparkles },
  { id: 'literature', label: 'Literature', icon: Feather },
  { id: 'science fiction', label: 'Sci-Fi', icon: Orbit },
  { id: 'mystery', label: 'Mystery', icon: Eye },
  { id: 'philosophy', label: 'Philosophy', icon: Compass },
  { id: 'history', label: 'History', icon: Landmark },
  { id: 'poetry', label: 'Poetry', icon: BookOpen },
  { id: 'fantasy', label: 'Fantasy', icon: Flame },
];

export const AUDIOBOOK_LANGUAGES = [
  { id: 'all', label: 'All Languages' },
  { id: 'English', label: 'English' },
  { id: 'Arabic', label: 'Arabic' },
  { id: 'French', label: 'French' },
  { id: 'Spanish', label: 'Spanish' },
  { id: 'German', label: 'German' },
];
