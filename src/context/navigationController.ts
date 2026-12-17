import type { CraftSuitePageId } from '../features/craftSuite/craftSuiteRegistry';

export type PageId = 'home' | 'games' | 'cinema' | 'anime' | 'cartoon' | 'sharat' | 'noir' | 'commercials' | 'art' | 'magazines' | 'manga' | 'poetry' | 'quran' | 'tv' | 'retro' | 'xp' | 'music' | 'musicBattle' | 'radio' | 'earth' | 'room' | 'accounts' | 'portrait' | 'liquidGlass' | 'sub' | 'txtToAudio' | 'bgRe' | 'aiImages' | 'photoLab' | 'chat' | CraftSuitePageId | 'converter' | 'call' | 'aiVideo' | 'voiceCloning' | 'vocalRemover' | 'aiMusic' | 'aiStyleLab' | 'admin';
export type CinemaTab = 'movies' | 'series';

export interface NavState {
  activePage: PageId;        // صفحة واحدة فقط دائماً (home = لا صفحة)
  cinemaTab: CinemaTab;      // movies | series داخل صفحة cinema
  transitioning: boolean;    // قفل أثناء الانتقال لمنع التعارض
}

export type NavAction =
  | { type: 'NAVIGATE'; page: PageId; cinemaTab?: CinemaTab }
  | { type: 'TRANSITION_END' }
  | { type: 'RESET' };

export const initialNavState: NavState = {
  activePage: 'home',
  cinemaTab: 'movies',
  transitioning: false,
};

export function navReducer(state: NavState, action: NavAction): NavState {
  switch (action.type) {
    case 'NAVIGATE': {
      const nextTab = action.cinemaTab ?? state.cinemaTab;
      const same =
        state.activePage === action.page &&
        (action.page !== 'cinema' || state.cinemaTab === nextTab);
      if (same) return state;
      return { activePage: action.page, cinemaTab: nextTab, transitioning: false };
    }
    case 'TRANSITION_END':
      return state.transitioning ? { ...state, transitioning: false } : state;
    case 'RESET':
      return initialNavState;
    default:
      return state;
  }
}
