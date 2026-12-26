import {
  MAX_PENDING_PER_NUMBER,
  NAME_MAX,
  WA_LIMITS,
  clip,
  dayOptions,
  hoursLabel,
  hoursOn,
  longDate,
  localParts,
  priceText,
  servicesAt,
  specialHoursNotes,
  timeBlocks,
  type BotBranch,
  type BotConfig,
  type BotService,
} from '../../src/content/bookingBot';

/**
 * Mesin status percakapan bot booking: fungsi murni (sesi + masukan + konfigurasi build + jam → sesi baru + balasan).
 * Tanpa jaringan & database; worker/bot/webhook.ts yang menyimpan sesi dan mengirim balasan. Bot TIDAK mengecek
 * ketersediaan slot dan tidak menjanjikan slot: hasil akhirnya hanya permintaan (BookingInput) yang diputuskan staf.
 */

export type Out =
  | { type: 'text'; body: string }
  | { type: 'buttons'; body: string; buttons: { id: string; title: string }[] }
  | { type: 'list'; body: string; button: string; rows: { id: string; title: string; description?: string }[] };

export type Step = 'menu' | 'branch' | 'category' | 'service' | 'barber' | 'day' | 'time' | 'name' | 'confirm' | 'edit';

export interface Draft {
  branch?: string;
  category?: string;
  service?: string;
  /** '' = siapa saja */
  barber?: string;
  date?: string;
  time?: string;
  name?: string;
  /** true = sedang mengubah dari ringkasan (kapster/nama): setelah dipilih kembali ke ringkasan */
  edit?: boolean;
}

export interface Session {
  step: Step;
  draft: Draft;
  /** Halaman daftar panjang (layanan, kapster) */
  page: number;
}

export type Input = { kind: 'text'; text: string } | { kind: 'id'; id: string };

/** Keadaan di luar sesi yang dimuat webhook per pesan */
export interface Context {
  /** Nama profil WhatsApp pengirim (contacts[].profile.name); kosong = tanyakan nama */
  profileName?: string;
  /** Belum pernah ada sesi untuk nomor ini: sapaan memuat pemberitahuan privasi */
  firstContact?: boolean;
  /** Jumlah permintaan berstatus Menunggu milik nomor ini */
  pending?: number;
}

export interface BookingInput {
  branchSlug: string;
  branchName: string;
  service: string;
  barber: string;
  date: string;
  time: string;
  name: string;
}

export interface Result {
  session: Session;
  out: Out[];
  /** Ada = pelanggan menekan Kirim: simpan sebagai permintaan Menunggu */
  submit?: BookingInput;
}

export const EMPTY: Session = { step: 'menu', draft: {}, page: 0 };

const STAFF_WORD = /(^|[^\p{L}])(staf|staff|admin)([^\p{L}]|$)/iu;
const MORE = 'more';
const PAGE_SIZE = WA_LIMITS.maxRows - 1;

const text = (body: string): Out => ({ type: 'text', body });
const row = (id: string, title: string, description?: string) => ({ id, title: clip(title, WA_LIMITS.rowTitle), ...(description ? { description: clip(description, WA_LIMITS.rowDescription) } : {}) });
const list = (body: string, button: string, rows: ReturnType<typeof row>[]): Out => ({ type: 'list', body: clip(body, WA_LIMITS.body), button: clip(button, WA_LIMITS.listButton), rows: rows.slice(0, WA_LIMITS.maxRows) });
const buttons = (body: string, items: { id: string; title: string }[]): Out => ({
  type: 'buttons',
  body: clip(body, WA_LIMITS.body),
  buttons: items.slice(0, WA_LIMITS.maxButtons).map((b) => ({ id: b.id, title: clip(b.title, WA_LIMITS.buttonTitle) })),
});

/** Baris bertahap untuk daftar > 10: 9 baris + "Lainnya" (id more), halaman terakhir menampilkan sisanya */
function paged<T>(items: T[], page: number, toRow: (item: T, index: number) => ReturnType<typeof row>): ReturnType<typeof row>[] {
  if (items.length <= WA_LIMITS.maxRows) return items.map(toRow);
  const start = Math.min(page * PAGE_SIZE, Math.max(0, items.length - 1));
  const rest = items.length - start;
  const shown = rest <= WA_LIMITS.maxRows ? rest : PAGE_SIZE;
  const rows = items.slice(start, start + shown).map((item, i) => toRow(item, start + i));
  if (rest > WA_LIMITS.maxRows) rows.push(row(MORE, 'Lainnya ▸'));
  return rows;
}

const activeBranches = (cfg: BotConfig) => cfg.branches;
const branchOf = (cfg: BotConfig, slug?: string) => cfg.branches.find((b) => b.slug === slug);
const waLink = (number: string) => `https://wa.me/${number}`;

/* ---------- Menu & info ---------- */

/**
 * Pemberitahuan privasi pada pesan pertama ke pelanggan baru.
 * MENUNGGU PERSETUJUAN PEMILIK: teks ini usulan (docs/bot-booking.md); jangan dianggap final sebelum disetujui.
 */
export const privacyNotice = (cfg: BotConfig) =>
  `Nama dan nomor WhatsApp kamu dipakai untuk memproses booking dan dihapus otomatis setelah ${cfg.retentionDays} hari. Kebijakan Privasi: ${cfg.privacyUrl}`;

export function menu(cfg: BotConfig, greeting: boolean, notice = false): Out {
  const opening = greeting
    ? `${cfg.greeting || `Halo! Selamat datang di ${cfg.siteName} 👋`}${notice ? `\n\n${privacyNotice(cfg)}` : ''}`
    : 'Mau bantu apa lagi? Pilih dari menu ya 👇';
  return list(opening, 'Buka menu', [row('m:book', 'Booking'), row('m:price', 'Harga & layanan'), row('m:loc', 'Lokasi & jam buka'), row('m:staff', 'Bicara dengan staf')]);
}

function chunk(lines: string[]): Out[] {
  const outs: string[] = [];
  let cur = '';
  for (const line of lines) {
    if (cur && cur.length + line.length + 1 > WA_LIMITS.text - 200) {
      outs.push(cur);
      cur = '';
    }
    cur += `${cur ? '\n' : ''}${line}`;
  }
  if (cur) outs.push(cur);
  return outs.map(text);
}

export function priceInfo(cfg: BotConfig): Out[] {
  const lines: string[] = [];
  for (const b of activeBranches(cfg)) {
    const items = servicesAt(cfg, b.slug);
    if (!items.length) continue;
    lines.push(`*${b.name}*`);
    let category = '';
    for (const s of items) {
      if (s.category !== category) {
        category = s.category;
        lines.push(`_${category}_`);
      }
      lines.push(`• ${s.name}: ${priceText(s, b.slug)}`);
    }
    lines.push('');
  }
  return lines.length ? chunk(lines) : [text('Daftar harga belum tersedia. Silakan bicara dengan staf ya.')];
}

/** Ringkas jam buka: hari berurutan dengan jam sama digabung ("Senin–Minggu 09.00–21.00") */
export function hoursSummary(b: BotBranch): string {
  const groups: { from: string; to: string; label: string }[] = [];
  for (const h of b.hours) {
    const label = h.closed || !h.open || !h.close ? 'tutup' : hoursLabel(h);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.to = h.day;
    else groups.push({ from: h.day, to: h.day, label });
  }
  return groups.map((g) => `${g.from === g.to ? g.from : `${g.from}–${g.to}`} ${g.label}`).join(', ');
}

export function locationInfo(cfg: BotConfig): Out[] {
  const lines = activeBranches(cfg).flatMap((b) => [`*${b.name}*`, b.address, `Jam buka: ${hoursSummary(b)}`, ...(b.mapsUrl ? [`Peta: ${b.mapsUrl}`] : []), '']);
  return lines.length ? chunk(lines) : [text('Info lokasi belum tersedia. Silakan bicara dengan staf ya.')];
}

export function staffInfo(cfg: BotConfig): Out {
  const lines = activeBranches(cfg).map((b) => `• ${b.name}: ${waLink(b.whatsapp)}`);
  return text(lines.length ? `Untuk bicara langsung dengan staf, chat ke nomor cabang ya:\n${lines.join('\n')}` : 'Maaf, nomor staf belum tersedia.');
}

/* ---------- Pertanyaan tiap langkah ---------- */

const chooseHint = 'Pilih salah satu dari daftar ya 🙏';

function askBranch(cfg: BotConfig): Out {
  return list('Mau booking di cabang mana?', 'Pilih cabang', activeBranches(cfg).map((b) => row(`b:${b.slug}`, b.name, b.address)));
}

const categoriesAt = (items: BotService[]) => [...new Set(items.map((s) => s.category))];

function askCategory(items: BotService[]): Out {
  return list('Pilih kategori layanan:', 'Pilih kategori', categoriesAt(items).map((c, i) => row(`c:${i}`, c, `${items.filter((s) => s.category === c).length} layanan`)));
}

function askService(items: BotService[], branch: string, page: number): Out {
  return list('Pilih layanan yang kamu mau:', 'Pilih layanan', paged(items, page, (s, i) => row(`s:${i}`, s.name, priceText(s, branch))));
}

function barbersAt(cfg: BotConfig, branch: string) {
  return cfg.barbers.filter((b) => b.branchSlug === branch);
}

function askBarber(cfg: BotConfig, branch: string, page: number): Out {
  // "Siapa saja" ikut hitungan 10 baris: item terakhir daftar
  const items = [...barbersAt(cfg, branch).map((b) => b.name), ''];
  return list('Mau dilayani kapster siapa?', 'Pilih kapster', paged(items, page, (name, i) => (name ? row(`k:${i}`, name) : row('k:any', 'Siapa saja'))));
}

function askDay(cfg: BotConfig, branch: BotBranch, now: number): Out | undefined {
  const options = dayOptions(cfg, branch, now);
  return options.length ? list('Pilih hari kedatanganmu:', 'Pilih hari', options.map((d) => row(`d:${d.date}`, d.title, d.description))) : undefined;
}

function askTime(cfg: BotConfig, branch: BotBranch, date: string, now: number): Out {
  const hours = hoursOn(branch, date)!;
  const today = localParts(now, branch.timezone);
  const blocks = timeBlocks(hours, date === today.date ? today.minutes : -1);
  const notes = specialHoursNotes(cfg, branch.slug, date);
  const body = `Pilih jam kedatangan (${longDate(date)}):${notes.length ? `\n\n${notes.map((n) => `ℹ️ ${n}`).join('\n')}` : ''}`;
  return list(body, 'Pilih jam', blocks.map((t) => row(`t:${t.id}`, t.title)));
}

const askName = (change: boolean): Out => text(change ? 'Tulis nama yang mau dipakai untuk booking ya.' : 'Terakhir, tulis nama kamu ya (nama untuk booking).');

type Full = Required<Omit<Draft, 'edit' | 'category'>>;

function summary(cfg: BotConfig, d: Full): string {
  const branch = branchOf(cfg, d.branch)!;
  const service = cfg.services.find((s) => s.name === d.service);
  return [
    'Cek dulu ya:',
    `• Cabang: ${branch.name}`,
    `• Layanan: ${d.service}${service ? ` (${priceText(service, branch.slug)})` : ''}`,
    `• Kapster: ${d.barber || 'Siapa saja'}`,
    `• Hari: ${longDate(d.date)}`,
    `• Jam: ${d.time}`,
    `• Nama: ${d.name}`,
    '',
    'Ini baru permintaan booking. Staf kami yang memastikan slot-nya dan mengonfirmasi lewat WhatsApp.',
  ].join('\n');
}

const askConfirm = (cfg: BotConfig, d: Full): Out =>
  buttons(summary(cfg, d), [
    { id: 'ok', title: 'Kirim' },
    { id: 'edit', title: 'Ubah' },
    { id: 'cancel', title: 'Batal' },
  ]);

/** Ubah dari ringkasan: nama & kapster hanya ditanya bila diminta */
const askEdit = (cfg: BotConfig, branch: string): Out =>
  list('Mau ubah apa?', 'Pilih', [
    row('e:name', 'Ganti nama'),
    ...(barbersAt(cfg, branch).length ? [row('e:barber', 'Pilih kapster')] : []),
    row('again', 'Ulangi dari awal'),
    row('e:back', 'Kembali'),
  ]);

/** Nama profil WhatsApp dibersihkan: spasi dirapikan, karakter kontrol dibuang; terlalu pendek/panjang = tidak dipakai */
export function cleanName(raw: string | undefined): string {
  const name = (raw ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  return name.length >= 2 && name.length <= NAME_MAX ? name : '';
}

const limitReached = (cfg: BotConfig): Out[] => [
  text(`Kamu masih punya ${MAX_PENDING_PER_NUMBER} permintaan booking yang menunggu konfirmasi staf. Mohon tunggu konfirmasi staf dulu ya 🙏 Kalau ada yang mendesak, hubungi staf di nomor cabang.`),
  staffInfo(cfg),
];

/* ---------- Pilihan id → langkah berikutnya ---------- */

/** Tampilkan pertanyaan untuk `step` dari isi sesi; langkah tanpa pilihan (satu cabang) dilewati */
function enter(cfg: BotConfig, session: Session, now: number, prefix: Out[] = []): Result {
  const { draft } = session;
  const fail = (msg: string): Result => ({ session: EMPTY, out: [...prefix, text(msg), staffInfo(cfg), menu(cfg, false)] });
  switch (session.step) {
    case 'branch': {
      const branches = activeBranches(cfg);
      if (!branches.length) return fail('Maaf, belum ada cabang yang bisa dibooking lewat chat.');
      if (branches.length === 1) return enter(cfg, { step: 'service', draft: { branch: branches[0].slug, ...(draft.name ? { name: draft.name } : {}) }, page: 0 }, now, prefix);
      return { session, out: [...prefix, askBranch(cfg)] };
    }
    case 'service': {
      const items = servicesAt(cfg, draft.branch!);
      if (!items.length) return fail('Maaf, daftar layanan cabang ini belum tersedia.');
      if (items.length > WA_LIMITS.maxRows && !draft.category && categoriesAt(items).length > 1) return enter(cfg, { ...session, step: 'category' }, now, prefix);
      const pool = draft.category ? items.filter((s) => s.category === draft.category) : items;
      return { session, out: [...prefix, askService(pool, draft.branch!, session.page)] };
    }
    case 'category':
      return { session, out: [...prefix, askCategory(servicesAt(cfg, draft.branch!))] };
    case 'barber':
      return { session, out: [...prefix, askBarber(cfg, draft.branch!, session.page)] };
    case 'day': {
      const q = askDay(cfg, branchOf(cfg, draft.branch)!, now);
      if (!q) return fail('Maaf, tidak ada hari buka dalam seminggu ke depan.');
      return { session, out: [...prefix, q] };
    }
    case 'time':
      return { session, out: [...prefix, askTime(cfg, branchOf(cfg, draft.branch)!, draft.date!, now)] };
    case 'name':
      return { session, out: [...prefix, askName(Boolean(draft.edit))] };
    case 'confirm':
      return { session, out: [...prefix, askConfirm(cfg, draft as Full)] };
    case 'edit':
      return { session, out: [...prefix, askEdit(cfg, draft.branch!)] };
    default:
      return { session: EMPTY, out: [...prefix, menu(cfg, false)] };
  }
}

/** Mulai booking; nama profil (bila ada) disimpan lebih dulu agar tidak perlu bertanya nama */
function startBooking(cfg: BotConfig, now: number, ctx: Context): Result {
  if ((ctx.pending ?? 0) >= MAX_PENDING_PER_NUMBER) return { session: EMPTY, out: [...limitReached(cfg), menu(cfg, false)] };
  const name = cleanName(ctx.profileName);
  return enter(cfg, { step: 'branch', draft: name ? { name } : {}, page: 0 }, now);
}

/**
 * Satu langkah percakapan. `session` null = sesi baru / kedaluwarsa (mulai dengan sapaan + menu).
 * Alur standar: menu → cabang → (kategori) → layanan → hari → jam → ringkasan. Nama diambil dari profil WhatsApp dan
 * kapster = "Siapa saja"; keduanya hanya ditanya bila pelanggan menekan Ubah (atau nama profil kosong).
 * Kata staf/admin atau tombol "Bicara dengan staf" kapan saja → tautan WhatsApp cabang; sesi tidak berubah.
 */
export function handle(session: Session | null, input: Input, cfg: BotConfig, now: number, ctx: Context = {}): Result {
  const fresh = session === null;
  const s = session ?? EMPTY;

  if (input.kind === 'id' && input.id === 'm:staff') return { session: s, out: [staffInfo(cfg)] };
  if (input.kind === 'text' && s.step !== 'name' && STAFF_WORD.test(input.text)) return { session: s, out: [staffInfo(cfg)] };
  // Di langkah nama, hanya kata tunggal staf/admin yang dianggap permintaan staf (selain itu isi nama)
  if (input.kind === 'text' && s.step === 'name' && /^(staf|staff|admin)$/i.test(input.text.trim())) return { session: s, out: [staffInfo(cfg)] };

  if (input.kind === 'id' && input.id === 'cancel') return { session: EMPTY, out: [text('Oke, dibatalkan.'), menu(cfg, false)] };
  if (input.kind === 'id' && input.id === 'again' && (s.step === 'confirm' || s.step === 'edit')) return startBooking(cfg, now, ctx);

  const id = input.kind === 'id' ? input.id : '';
  const reprompt = (): Result => enter(cfg, s, now, [text(input.kind === 'text' ? chooseHint : 'Pilihan itu sudah tidak berlaku. Pilih lagi ya 🙏')]);
  /** Ke ringkasan bila nama sudah ada (profil/ketikan), selain itu tanya nama dulu */
  const toSummary = (draft: Draft): Result => {
    const name = draft.name || cleanName(ctx.profileName);
    const base = { ...draft, barber: draft.barber ?? '' };
    return name ? enter(cfg, { step: 'confirm', draft: { ...base, name, edit: false }, page: 0 }, now) : enter(cfg, { step: 'name', draft: base, page: 0 }, now);
  };

  switch (s.step) {
    case 'menu': {
      if (id === 'm:book') return startBooking(cfg, now, ctx);
      if (id === 'm:price') return { session: EMPTY, out: [...priceInfo(cfg), menu(cfg, false)] };
      if (id === 'm:loc') return { session: EMPTY, out: [...locationInfo(cfg), menu(cfg, false)] };
      if (fresh) return { session: EMPTY, out: [menu(cfg, true, Boolean(ctx.firstContact))] };
      return { session: EMPTY, out: [text('Maaf, aku belum paham maksudmu. Pilih dari menu ya 👇'), menu(cfg, false)] };
    }
    case 'branch': {
      const branch = id.startsWith('b:') ? branchOf(cfg, id.slice(2)) : undefined;
      if (!branch) return reprompt();
      return enter(cfg, { step: 'service', draft: { branch: branch.slug, ...(s.draft.name ? { name: s.draft.name } : {}) }, page: 0 }, now);
    }
    case 'category': {
      const items = servicesAt(cfg, s.draft.branch!);
      const category = id.startsWith('c:') ? categoriesAt(items)[Number(id.slice(2))] : undefined;
      if (!category) return reprompt();
      return enter(cfg, { step: 'service', draft: { ...s.draft, category }, page: 0 }, now);
    }
    case 'service': {
      if (id === MORE) return enter(cfg, { ...s, page: s.page + 1 }, now);
      const items = servicesAt(cfg, s.draft.branch!);
      const pool = s.draft.category ? items.filter((x) => x.category === s.draft.category) : items;
      const chosen = id.startsWith('s:') ? pool[Number(id.slice(2))] : undefined;
      if (!chosen) return reprompt();
      // Kapster tidak ditanya: "Siapa saja" (dapat diganti dari ringkasan)
      return enter(cfg, { step: 'day', draft: { ...s.draft, service: chosen.name, barber: '' }, page: 0 }, now);
    }
    case 'barber': {
      if (id === MORE) return enter(cfg, { ...s, page: s.page + 1 }, now);
      const barbers = barbersAt(cfg, s.draft.branch!);
      const chosen = id === 'k:any' ? { name: '' } : id.startsWith('k:') ? barbers[Number(id.slice(2))] : undefined;
      if (!chosen) return reprompt();
      return enter(cfg, { step: 'confirm', draft: { ...s.draft, barber: chosen.name, edit: false }, page: 0 }, now);
    }
    case 'day': {
      const date = id.startsWith('d:') ? id.slice(2) : '';
      const branch = branchOf(cfg, s.draft.branch)!;
      if (!dayOptions(cfg, branch, now).some((d) => d.date === date)) return reprompt();
      return enter(cfg, { step: 'time', draft: { ...s.draft, date }, page: 0 }, now);
    }
    case 'time': {
      const branch = branchOf(cfg, s.draft.branch)!;
      const date = s.draft.date!;
      const today = localParts(now, branch.timezone);
      const blocks = timeBlocks(hoursOn(branch, date) ?? { open: '', close: '' }, date === today.date ? today.minutes : -1);
      const block = id.startsWith('t:') ? blocks.find((b) => b.id === id.slice(2)) : undefined;
      if (!block) return reprompt();
      return toSummary({ ...s.draft, time: block.title });
    }
    case 'name': {
      const name = input.kind === 'text' ? input.text.replace(/\s+/g, ' ').trim() : '';
      if (name.length < 2 || name.length > NAME_MAX) return enter(cfg, s, now, [text(`Namanya ditulis 2–${NAME_MAX} huruf ya.`)]);
      return enter(cfg, { step: 'confirm', draft: { ...s.draft, name, edit: false }, page: 0 }, now);
    }
    case 'edit': {
      if (id === 'e:back') return enter(cfg, { step: 'confirm', draft: s.draft, page: 0 }, now);
      if (id === 'e:name') return enter(cfg, { step: 'name', draft: { ...s.draft, edit: true }, page: 0 }, now);
      if (id === 'e:barber' && barbersAt(cfg, s.draft.branch!).length) return enter(cfg, { step: 'barber', draft: { ...s.draft, edit: true }, page: 0 }, now);
      return reprompt();
    }
    case 'confirm': {
      if (id === 'edit') return enter(cfg, { step: 'edit', draft: s.draft, page: 0 }, now);
      if (id !== 'ok') return reprompt();
      if ((ctx.pending ?? 0) >= MAX_PENDING_PER_NUMBER) return { session: EMPTY, out: limitReached(cfg) };
      const d = s.draft as Full;
      const branch = branchOf(cfg, d.branch);
      if (!branch) return { session: EMPTY, out: [text('Maaf, cabang itu sudah tidak tersedia. Mulai lagi dari menu ya.'), menu(cfg, false)] };
      return {
        session: EMPTY,
        out: [text(`Permintaan booking kamu sudah kami terima ✅\nStaf kami akan mengonfirmasi lewat WhatsApp.${cfg.received ? `\n\n${cfg.received}` : ''}`)],
        submit: { branchSlug: branch.slug, branchName: branch.name, service: d.service, barber: d.barber, date: d.date, time: d.time, name: d.name },
      };
    }
  }
}
