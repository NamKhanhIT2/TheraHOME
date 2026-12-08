// What the AI assistant may ask the app to DO, and the text it reads aloud.
// Pure: no React, no native modules, so `tests/ai-actions.test.cjs` can pin
// it. The side that offers these to the model is
// `supabase/functions/_shared/appActions.ts`; the side that carries them out
// is `src/hooks/useAiActions.ts`.
//
// Everything arriving from the server is re-checked here. The list was
// written by a language model, and an action is carried out at once with no
// confirmation (owner 2026-12-04) — so a shape this file does not recognise
// is dropped, never guessed at. That is also what makes a NEWER server safe
// for this build: an action type added later is simply not in the list.

/** The action version this build can carry out; sent as `client.actions`. */
export const AI_ACTIONS_VERSION = 1;

/** Screen name → route. Tabs are plain paths; none of these needs a param. */
export const AI_SCREEN_ROUTES = {
  home: '/home',
  roadmap: '/roadmap',
  store: '/store',
  community: '/community',
  new_post: '/community/create',
  profile: '/profile',
  edit_profile: '/profile/edit',
  account: '/profile/account',
  reminder_settings: '/profile/notifications-settings',
  notifications: '/notifications',
  support_chat: '/chat/human',
  appointments: '/appointments',
  book_appointment: '/appointments/book',
  subscription: '/subscription',
  referral: '/profile/referral',
  help: '/profile/help',
} as const;
export type AiScreen = keyof typeof AI_SCREEN_ROUTES;

export type AiAction =
  | { type: 'open_screen'; screen: AiScreen }
  | { type: 'open_day'; day: number }
  | { type: 'log_discomfort'; score: number }
  | { type: 'set_reminder'; kind: 'morning' | 'evening'; enabled: boolean; time: string | null }
  | { type: 'log_water'; cups: number; mode: 'add' | 'set' };

const MAX_ACTIONS = 3;
/** The water card stops here too. */
export const MAX_WATER_CUPS = 20;

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** "HH:MM" on a 24-hour clock, or null. */
export function validTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) <= 23 && Number(match[2]) <= 59 ? value : null;
}

function parseOne(raw: unknown): AiAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case 'open_screen':
      return typeof a.screen === 'string' && Object.prototype.hasOwnProperty.call(AI_SCREEN_ROUTES, a.screen)
        ? { type: 'open_screen', screen: a.screen as AiScreen }
        : null;
    case 'open_day':
      return isInt(a.day, 1, 366) ? { type: 'open_day', day: a.day } : null;
    case 'log_discomfort':
      return isInt(a.score, 0, 10) ? { type: 'log_discomfort', score: a.score } : null;
    case 'set_reminder': {
      if ((a.kind !== 'morning' && a.kind !== 'evening') || typeof a.enabled !== 'boolean') return null;
      // A time that is present but malformed drops the whole action: setting
      // the switch while ignoring the hour is not what was asked for.
      if (a.time !== null && a.time !== undefined && !validTime(a.time)) return null;
      return { type: 'set_reminder', kind: a.kind, enabled: a.enabled, time: validTime(a.time) };
    }
    case 'log_water':
      if (a.mode !== 'add' && a.mode !== 'set') return null;
      return isInt(a.cups, a.mode === 'add' ? 1 : 0, MAX_WATER_CUPS) ? { type: 'log_water', cups: a.cups, mode: a.mode } : null;
    default:
      return null;
  }
}

/**
 * The actions in a `chat-ai-reply` response, checked. Data changes come
 * first and at most ONE navigation is kept, last — "ghi mức đau 4 rồi mở bài
 * hôm nay" must write the score before the screen changes, and two
 * navigations in a row would only show the second.
 */
export function parseAiActions(raw: unknown): AiAction[] {
  if (!Array.isArray(raw)) return [];
  const parsed = raw.map(parseOne).filter((action): action is AiAction => action !== null).slice(0, MAX_ACTIONS);
  const isNavigation = (action: AiAction) => action.type === 'open_screen' || action.type === 'open_day';
  const navigation = parsed.filter(isNavigation).slice(-1);
  return [...parsed.filter((action) => !isNavigation(action)), ...navigation];
}

// ── Spoken "open X" commands, answered on the phone ────────────────────────
//
// "Mở cộng đồng" should open Cộng đồng NOW (owner, 2026-12-04), not after a
// round trip to the model. So the plainest commands — go to a screen, and
// nothing else in the sentence — are recognised here and never leave the
// phone. Everything else still goes to the assistant, which is the one that
// understands free speech; this is a shortcut for the obvious, not a second
// brain. The whole utterance has to be the command: "cộng đồng là gì" and
// "mở cộng đồng rồi ghi mức đau 4" both fall through.

const QUICK_LEAD = ['trợ lý ơi', 'therahome ơi', 'ơi', 'hãy', 'làm ơn', 'vui lòng', 'giúp tôi', 'giúp mình', 'cho tôi', 'cho mình', 'tôi muốn', 'mình muốn', 'please', 'i want to', 'can you', 'tolong', 'sila', 'saya mahu'];
const QUICK_TAIL = ['giúp tôi', 'giúp mình', 'cho tôi', 'cho mình', 'đi', 'nhé', 'nha', 'luôn', 'giùm', 'với', 'ạ', 'please', 'now', 'for me'];
const QUICK_VERBS = ['chuyển sang', 'chuyển qua', 'đi tới', 'đi đến', 'quay về', 'quay lại', 'trở về', 'mở', 'vào', 'tới', 'đến', 'sang', 'qua', 'về', 'xem', 'go back to', 'go to', 'take me to', 'show me', 'show', 'open', 'pergi ke', 'tunjukkan', 'buka', 'lihat'];
const QUICK_NOUNS = ['màn hình', 'màn', 'tab', 'trang', 'mục', 'phần', 'the', 'my', 'skrin', 'halaman'];
const QUICK_NOUN_TAILS = ['screen', 'tab', 'page'];
const QUICK_SCREENS: Record<string, AiScreen> = {
  'trang chủ': 'home', 'chủ': 'home', home: 'home', 'laman utama': 'home', utama: 'home',
  'lộ trình': 'roadmap', 'lộ trình tập': 'roadmap', roadmap: 'roadmap', program: 'roadmap', 'pelan': 'roadmap',
  'cửa hàng': 'store', store: 'store', shop: 'store', kedai: 'store',
  'cộng đồng': 'community', community: 'community', komuniti: 'community',
  'hồ sơ': 'profile', 'cá nhân': 'profile', profile: 'profile', profil: 'profile',
  'thông báo': 'notifications', notifications: 'notifications', notifikasi: 'notifications', pemberitahuan: 'notifications',
  'lịch hẹn': 'appointments', appointments: 'appointments', 'temu janji': 'appointments',
  'trợ giúp': 'help', help: 'help', bantuan: 'help',
};

function stripFrom(text: string, words: readonly string[], end: 'start' | 'end'): string {
  let out = text;
  for (let again = true; again; ) {
    again = false;
    for (const word of words) {
      if (end === 'start' && out.startsWith(`${word} `)) out = out.slice(word.length + 1);
      else if (end === 'end' && out.endsWith(` ${word}`)) out = out.slice(0, -word.length - 1);
      else continue;
      again = true;
    }
  }
  return out;
}

/** The screen a spoken sentence asks for, when that is ALL it asks. */
export function quickScreenCommand(spoken: string): AiAction | null {
  const said = spoken.normalize('NFC').toLowerCase().replace(/[.,!?…"'“”‘’]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!said || said.length > 60) return null;
  const core = stripFrom(stripFrom(said, QUICK_LEAD, 'start'), QUICK_TAIL, 'end');
  const verb = QUICK_VERBS.find((v) => core.startsWith(`${v} `));
  if (!verb) return null;
  const rest = core.slice(verb.length + 1);
  // "trang chủ" is a name that starts with a filler noun, so the whole
  // remainder is tried before anything is peeled off it.
  const candidates = [rest, stripFrom(rest, QUICK_NOUN_TAILS, 'end')];
  for (const noun of QUICK_NOUNS) if (rest.startsWith(`${noun} `)) candidates.push(stripFrom(rest.slice(noun.length + 1), QUICK_NOUN_TAILS, 'end'));
  for (const candidate of candidates) {
    if (Object.prototype.hasOwnProperty.call(QUICK_SCREENS, candidate)) return { type: 'open_screen', screen: QUICK_SCREENS[candidate] };
  }
  return null;
}

/** Today's water count after an action. */
export function nextWaterCups(current: number, action: { cups: number; mode: 'add' | 'set' }): number {
  const next = action.mode === 'add' ? current + action.cups : action.cups;
  return Math.max(0, Math.min(MAX_WATER_CUPS, next));
}

/** App language → the locale the phone's recogniser is asked for. */
export function speechLocale(language: string): string {
  if (language === 'en') return 'en-US';
  if (language === 'ms') return 'ms-MY';
  return 'vi-VN';
}
