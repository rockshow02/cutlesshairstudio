/**
 * Bot booking WhatsApp: tipe & aturan bersama build (scripts/vite-content-plugin.ts → dist/booking-bot.json) dan Worker
 * (worker/bot/). Murni: tanpa DOM, tanpa jaringan, tanpa database. Semua nama layanan, harga, jam buka, dan cabang
 * berasal dari konten situs; tidak ada yang ditulis ulang di kode Worker.
 */

export const BOT_ENDPOINT = '/api/wa-bot';
/** Konfigurasi hasil build yang dibaca Worker lewat binding ASSETS. Tidak ada file = bot mati. */
export const BOT_CONFIG_PATH = '/booking-bot.json';
export const BOOKING_PATH = '/booking/';

/** Batas pesan interaktif WhatsApp Cloud API (developers.facebook.com → interactive list / reply buttons messages) */
export const WA_LIMITS = {
  maxButtons: 3,
  buttonTitle: 20,
  maxRows: 10,
  rowTitle: 24,
  rowDescription: 72,
  listButton: 20,
  sectionTitle: 24,
  body: 1024,
  text: 4096,
} as const;

export const SESSION_TTL_MS = 30 * 60_000;
export const REPLY_WINDOW_MS = 24 * 3_600_000;
export const DAYS_AHEAD = 6;
export const DEFAULT_RETENTION_DAYS = 90;
export const NAME_MAX = 60;
/** Permintaan berstatus Menunggu yang boleh dimiliki satu nomor; berikutnya dibalas agar menunggu konfirmasi staf */
export const MAX_PENDING_PER_NUMBER = 3;

export const REQUEST_STATUSES = ['Menunggu', 'Dikonfirmasi', 'Ditolak'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface BotHour {
  day: string;
  open: string;
  close: string;
  closed: boolean;
}

export interface BotBranch {
  slug: string;
  name: string;
  address: string;
  mapsUrl: string;
  whatsapp: string;
  /** Zona waktu IANA cabang (Asia/Jakarta, Asia/Makassar, Asia/Jayapura) */
  timezone: string;
  hours: BotHour[];
}

export interface BotService {
  name: string;
  category: string;
  price: number;
  priceFrom: boolean;
  /** Kosong = semua cabang */
  branchSlugs: string[];
  /** slug cabang → harga khusus cabang itu */
  branchPrices: Record<string, number>;
}

export interface BotBarber {
  name: string;
  branchSlug: string;
}

/** Pengumuman aktif berjenis Tutup / Jam Khusus (src/content/announcements.json) */
export interface BotNotice {
  type: 'Tutup' | 'Jam Khusus';
  message: string;
  /** YYYY-MM-DD, null = tanpa batas */
  start: string | null;
  end: string | null;
  /** Kosong = semua cabang */
  branchSlugs: string[];
}

export interface BotConfig {
  siteName: string;
  /** Alamat Kebijakan Privasi (pemberitahuan di pesan pertama) */
  privacyUrl: string;
  greeting: string;
  received: string;
  confirmed: string;
  rejected: string;
  retentionDays: number;
  branches: BotBranch[];
  services: BotService[];
  barbers: BotBarber[];
  notices: BotNotice[];
}

/* ---------- Waktu (zona cabang) ---------- */

const TZ_OFFSET_HOURS: Record<string, number> = { 'Asia/Jakarta': 7, 'Asia/Makassar': 8, 'Asia/Jayapura': 9 };
export const DAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const;
const DAY_ABBR = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAY_MS = 86_400_000;

export const tzOffsetMs = (timezone: string) => (TZ_OFFSET_HOURS[timezone] ?? 7) * 3_600_000;

/** Tanggal (YYYY-MM-DD) dan menit sejak tengah malam di zona cabang */
export function localParts(now: number, timezone: string): { date: string; minutes: number } {
  const d = new Date(now + tzOffsetMs(timezone));
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Indeks 0 = Senin … 6 = Minggu */
export const weekdayIndex = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
export const dayName = (date: string) => DAY_NAMES[weekdayIndex(date)];
/** "Sen 28 Des" */
export const shortDate = (date: string) => `${DAY_ABBR[weekdayIndex(date)]} ${Number(date.slice(8))} ${MONTH_ABBR[Number(date.slice(5, 7)) - 1]}`;
/** "Senin, 28 Des 2026" */
export const longDate = (date: string) => `${dayName(date)}, ${Number(date.slice(8))} ${MONTH_ABBR[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`;
export const hoursLabel = (h: Pick<BotHour, 'open' | 'close'>) => `${h.open.replace(':', '.')}–${h.close.replace(':', '.')}`;

export const hoursOn = (branch: BotBranch, date: string): BotHour | undefined => {
  const h = branch.hours.find((x) => x.day === dayName(date));
  return h && !h.closed && h.open && h.close ? h : undefined;
};

const noticeApplies = (n: BotNotice, branch: string, date: string) =>
  (!n.branchSlugs.length || n.branchSlugs.includes(branch)) && (!n.start || n.start <= date) && (!n.end || date <= n.end);

export const isClosedByNotice = (cfg: BotConfig, branch: string, date: string) => cfg.notices.some((n) => n.type === 'Tutup' && noticeApplies(n, branch, date));
export const specialHoursNotes = (cfg: BotConfig, branch: string, date: string) => cfg.notices.filter((n) => n.type === 'Jam Khusus' && noticeApplies(n, branch, date)).map((n) => n.message);

export interface DayOption {
  date: string;
  title: string;
  description: string;
}

/** Hari ini sampai DAYS_AHEAD hari ke depan; hari tutup (jadwal atau pengumuman Tutup) dan hari ini yang sudah lewat jam tutup tidak ikut */
export function dayOptions(cfg: BotConfig, branch: BotBranch, now: number): DayOption[] {
  const today = localParts(now, branch.timezone);
  const options: DayOption[] = [];
  for (let i = 0; i <= DAYS_AHEAD; i++) {
    const date = addDays(today.date, i);
    const h = hoursOn(branch, date);
    if (!h || isClosedByNotice(cfg, branch.slug, date)) continue;
    if (i === 0 && timeBlocks(h, today.minutes).length === 0) continue;
    const when = i === 0 ? 'Hari ini' : i === 1 ? 'Besok' : dayName(date);
    options.push({ date, title: shortDate(date), description: `${when} · buka ${hoursLabel(h)}` });
  }
  return options;
}

export interface TimeBlock {
  id: string;
  title: string;
}

/**
 * Blok jam dalam jam buka: panjang blok dimulai 60 menit dan dinaikkan 30 menit sampai tidak lebih dari WA_LIMITS.maxRows blok.
 * `afterMinutes` (hari ini): blok yang sudah selesai tidak ditawarkan.
 */
export function timeBlocks(hours: Pick<BotHour, 'open' | 'close'>, afterMinutes = -1): TimeBlock[] {
  const open = minutesOf(hours.open);
  const close = minutesOf(hours.close);
  const span = close - open;
  if (span <= 0) return [];
  let size = 60;
  while (Math.ceil(span / size) > WA_LIMITS.maxRows) size += 30;
  const blocks: TimeBlock[] = [];
  for (let start = open; start < close; start += size) {
    const end = Math.min(start + size, close);
    if (end <= afterMinutes) continue;
    blocks.push({ id: `${clock(start)}-${clock(end)}`.replace(/\./g, ''), title: `${clock(start)}–${clock(end)}` });
  }
  return blocks;
}

/* ---------- Layanan & harga ---------- */

export const rupiah = (n: number) => `Rp${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

export const servicesAt = (cfg: BotConfig, branch: string) => cfg.services.filter((s) => !s.branchSlugs.length || s.branchSlugs.includes(branch));
export const servicePrice = (s: BotService, branch: string) => s.branchPrices[branch] ?? s.price;
export const priceText = (s: BotService, branch: string) => `${s.priceFrom ? 'mulai ' : ''}${rupiah(servicePrice(s, branch))}`;

/** Potong ke batas karakter WhatsApp dengan "…" */
export const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);
