import type { AppLanguage } from '@/store/useAppStore';

/**
 * The notes the camera flies through in the cinematic cut.
 *
 * They say what TheraHOME is (owner, 2026-11-11): an AI that watches you
 * train, a roadmap of your own, movement therapy at home, and people behind
 * it. They replaced customer thank-you notes, which read as testimonials. Kept
 * here rather than in `i18n.ts` because they belong to one screen and read as
 * handwriting, not as UI copy — and because `i18n.ts` is a 2,500-line file
 * three other screens are usually mid-edit in.
 *
 * Every line has to be something the app does today. Nothing promises a cure
 * or a timescale: "theo dõi mức đau mỗi ngày", not "hết đau sau 14 ngày".
 */
const MESSAGES: Record<AppLanguage, readonly string[]> = {
  vi: [
    'AI theo sát\ntừng động tác',
    'Lộ trình\ncủa riêng bạn',
    'Vận động trị liệu\nngay tại nhà',
    'Hỏi TheraAI\nbất cứ lúc nào',
    'Mỗi ngày một bài,\nvừa sức bạn',
    'Tập cùng\nchuyên viên',
    'Không cần\nđến phòng tập',
    'Báo ngay\nkhi tư thế lệch',
    'Theo dõi mức đau\nmỗi ngày',
    'Theo nhịp\ncủa riêng bạn',
    'Nhắc tập\nđúng giờ bạn chọn',
    'Chuyên viên\nluôn sẵn sàng',
    'Cá nhân hoá\nlộ trình',
    'Từng ngày,\ntừng bước',
  ],
  en: [
    'AI that follows\nevery move',
    'A roadmap\nof your own',
    'Movement therapy\nat home',
    'Ask TheraAI\nany time',
    'One session a day,\nat your level',
    'Train with\na specialist',
    'No gym\nneeded',
    'Told the moment\nyour form slips',
    'Track your pain\nevery day',
    'At your\nown pace',
    'Reminders at\nthe time you pick',
    'Specialists\nstanding by',
    'A personalised\nroadmap',
    'Day by day,\nstep by step',
  ],
  ms: [
    'AI mengikut\nsetiap gerakan',
    'Pelan latihan\nanda sendiri',
    'Terapi pergerakan\ndi rumah',
    'Tanya TheraAI\nbila-bila masa',
    'Satu sesi sehari,\nikut tahap anda',
    'Berlatih bersama\npakar',
    'Tak perlu\nke gim',
    'Diberitahu bila\npostur tersasar',
    'Pantau tahap\nsakit setiap hari',
    'Ikut rentak\nanda sendiri',
    'Peringatan pada\nmasa pilihan anda',
    'Pakar sedia\nmembantu',
    'Pelan yang\ndiperibadikan',
    'Hari demi hari,\nlangkah demi langkah',
  ],
};

/** Longer handwriting between the short notes: each one a sentence or two on
 * one thing the app does, in the brand's voice — not customer quotes. */
const LETTERS: Record<AppLanguage, readonly string[]> = {
  vi: [
    'Trả lời vài câu hỏi ngắn về cơ thể,\nTheraHOME dựng cho bạn một lộ trình riêng:\nmỗi ngày một bài, vừa sức,\nđúng thiết bị bạn đang dùng.',
    'Bật camera và tập cùng chuyên viên.\nAI so tư thế của bạn với bài mẫu\nvà báo ngay chỗ nào đang lệch,\nngay trong lúc bạn tập.',
    'Có điều gì chưa rõ, cứ hỏi TheraAI.\nTrợ lý trả lời ngay, cả lúc khuya,\nvà chuyên viên thật\nluôn ở phía sau khi bạn cần.',
    'Không cần đến phòng tập.\nMột góc nhỏ trong nhà,\nmột thiết bị TheraHOME\nvà vài phút mỗi ngày là đủ bắt đầu.',
    'Sau mỗi buổi, ghi lại mức đau từ 0 đến 10.\nNhìn lại cả chặng đường,\nbạn thấy rõ cơ thể mình\nđã thay đổi ra sao.',
    'Lời nhắc đến đúng giờ bạn chọn,\nbuổi sáng hay buổi tối.\nTập đều đặn dễ hơn nhiều\nkhi có người nhớ giúp bạn.',
    'Vận động trị liệu ngay tại nhà,\ntheo nhịp của riêng bạn.\nHôm nay chậm một chút cũng được,\nngày mai lại tiếp tục.',
    'Cộng đồng những người cùng tập\nchia sẻ từng ngày nhỏ.\nBạn không phải\nbắt đầu một mình.',
    'AI cá nhân hoá lộ trình,\nchuyên viên đồng hành từng bước,\ncòn bạn chỉ cần\nbắt đầu buổi tập hôm nay.',
  ],
  en: [
    'Answer a few short questions about your body\nand TheraHOME builds a roadmap of your own:\none session a day, at your level,\nfor the device you use.',
    'Turn on the camera and train with a specialist.\nThe AI compares your form with the lesson\nand tells you where it slips,\nwhile you are still moving.',
    'Not sure about something? Ask TheraAI.\nIt answers straight away, even late at night,\nand real specialists\nare there when you need them.',
    'No gym needed.\nA corner of your home,\na TheraHOME device\nand a few minutes a day are enough to begin.',
    'After each session, rate your pain from 0 to 10.\nLook back over the whole way\nand see clearly\nhow your body has changed.',
    'Reminders arrive at the time you pick,\nmorning or evening.\nKeeping at it is easier\nwhen something remembers for you.',
    'Movement therapy at home,\nat your own pace.\nA slower day is fine;\ntomorrow you carry on.',
    'A community of people training too,\nsharing each small day.\nYou do not have\nto start alone.',
    'AI shapes the roadmap,\nspecialists walk it with you,\nand all you need to do\nis start today’s session.',
  ],
  ms: [
    'Jawab beberapa soalan ringkas tentang tubuh anda\ndan TheraHOME bina pelan latihan anda sendiri:\nsatu sesi sehari, ikut tahap anda,\nuntuk peranti yang anda guna.',
    'Hidupkan kamera dan berlatih bersama pakar.\nAI membandingkan postur anda dengan contoh\ndan memberitahu di mana ia tersasar,\nsemasa anda masih bergerak.',
    'Ada yang kurang jelas? Tanya TheraAI.\nIa menjawab serta-merta, malam pun boleh,\ndan pakar sebenar\nsedia membantu bila perlu.',
    'Tak perlu ke gim.\nSatu sudut kecil di rumah,\nsebuah peranti TheraHOME\ndan beberapa minit sehari sudah cukup.',
    'Selepas setiap sesi, nilai sakit dari 0 hingga 10.\nLihat semula seluruh perjalanan\ndan nampak dengan jelas\nbagaimana tubuh anda berubah.',
    'Peringatan tiba pada masa pilihan anda,\npagi atau petang.\nLebih mudah berlatih dengan tetap\nbila ada yang mengingatkan.',
    'Terapi pergerakan di rumah,\nikut rentak anda sendiri.\nHari yang perlahan pun tak mengapa;\nesok anda teruskan.',
    'Komuniti yang turut berlatih\nberkongsi setiap hari kecil.\nAnda tidak perlu\nbermula seorang diri.',
    'AI memperibadikan pelan latihan,\npakar mengiringi setiap langkah,\ndan anda hanya perlu\nmulakan sesi hari ini.',
  ],
};

/** The two lines the camera slows down for. */
const HERO_LINES: Record<AppLanguage, readonly [string, string]> = {
  vi: ['Bạn đã làm được rồi!', 'TheraHOME\nđồng hành cùng bạn'],
  en: ['You did it!', 'TheraHOME\nis with you'],
  ms: ['Anda berjaya!', 'TheraHOME\nbersama anda'],
};

export const TAGLINE: Record<AppLanguage, string> = {
  vi: 'Vận động trị liệu và hơn cả thế nữa',
  en: 'Movement therapy, and rather more',
  ms: 'Terapi pergerakan, dan lebih lagi',
};

export interface FlyingNote {
  /** Position in the design's 390pt frame; scaled to the real screen. */
  readonly x: number;
  readonly y: number;
  /** Distance along the camera's axis. */
  readonly z: number;
  readonly text: string;
  readonly fontSize: number;
  readonly rotate: number;
  /** A darker pen — roughly one note in three, so the swarm isn't flat. */
  readonly strong: boolean;
  readonly hero: boolean;
  readonly long: boolean;
}

/** The design's own scatter: `Math.sin`-hashed, so it is the same every run
 * and the two hero lines always land where they were composed to land. */
function rnd(i: number, k: number): number {
  const x = Math.sin(i * 91.7 + k * 13.3) * 43758.5;
  return x - Math.floor(x);
}

export function flyingNotes(language: AppLanguage): FlyingNote[] {
  const messages = MESSAGES[language] ?? MESSAGES.vi;
  const letters = LETTERS[language] ?? LETTERS.vi;
  const heroes = HERO_LINES[language] ?? HERO_LINES.vi;
  const notes: FlyingNote[] = [];
  const letterX = [-155, 135, -80, 165, -175, 75, 10, 150, -115];
  const letterY = [-245, -175, 185, 260, -60, 105, -290, 145, 285];
  for (let i = 0; i < 34; i += 1) {
    const long = i % 4 === 1;
    const letterIndex = Math.floor(i / 4);
    // Give the longer handwriting its own lanes so it can be read while
    // the smaller notes drift around it; near notes may still pass the edge.
    notes.push({
      x: long ? letterX[letterIndex] : (rnd(i, 1) - 0.5) * 560,
      y: long ? letterY[letterIndex] : (rnd(i, 2) - 0.5) * 900,
      z: 200 + i * 110,
      text: long ? letters[letterIndex % letters.length] : messages[i % messages.length],
      fontSize: long ? 14 + rnd(i, 3) * 5 : 19 + rnd(i, 3) * 11,
      rotate: (rnd(i, 4) - 0.5) * 10,
      strong: rnd(i, 5) > 0.7,
      hero: false,
      long,
    });
  }
  notes.push({ x: 0, y: -40, z: 2300, text: heroes[0], fontSize: 36, rotate: -3, strong: false, hero: true, long: false });
  notes.push({ x: 0, y: 10, z: 3500, text: heroes[1], fontSize: 40, rotate: -3, strong: false, hero: true, long: false });
  // Painter's order: the far ones first, so a near note covers them. React
  // Native has no z-index per frame, so this has to be settled up front —
  // which is fine, the camera only ever moves forward.
  return notes.sort((a, b) => b.z - a.z);
}
