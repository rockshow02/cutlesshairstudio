import { describe, expect, it } from 'vitest';
import { WA_LIMITS, dayOptions, hoursOn, timeBlocks, type BotConfig } from '../src/content/bookingBot';
import { EMPTY, cleanName, handle, hoursSummary, priceInfo, privacyNotice, type Context, type Input, type Out, type Result, type Session } from '../worker/bot/flow';
import { FIXTURE, NOW, clone, service } from './helpers/botFixture';

const id = (v: string): Input => ({ kind: 'id', id: v });
const txt = (v: string): Input => ({ kind: 'text', text: v });
const last = (r: Result): Out => r.out[r.out.length - 1];
const rowsOf = (o: Out) => (o.type === 'list' ? o.rows : []);

/** Jalankan serangkaian masukan dari sesi baru; kembalikan hasil terakhir dan semua keluaran */
function run(inputs: Input[], cfg: BotConfig = FIXTURE, now = NOW, start: Session | null = null, ctx: Context = {}) {
  let session: Session | null = start;
  let result!: Result;
  const all: Out[] = [];
  for (const input of inputs) {
    result = handle(session, input, cfg, now, ctx);
    session = result.session;
    all.push(...result.out);
  }
  return { result, all };
}

const toCategory = [txt('hai'), id('m:book'), id('b:cabang-a')];
/** Dari cabang sampai ringkasan: layanan pertama kategori pertama, hari 29 Des, blok jam pertama (nama dari profil) */
const toSummary = [...toCategory, id('c:0'), id('s:0'), id('d:2026-12-29'), id('t:0900-1030')];
const PROFILE: Context = { profileName: 'Budi Santoso' };

describe('bot flow: mesin status', () => {
  it('sesi baru: sapaan (teks CMS) + menu 4 pilihan', () => {
    const r = handle(null, txt('halo'), FIXTURE, NOW);
    const menu = last(r);
    expect(menu.type).toBe('list');
    expect(menu.body).toContain('Halo dari Studio Uji!');
    expect(rowsOf(menu).map((x) => x.title)).toEqual(['Booking', 'Harga & layanan', 'Lokasi & jam buka', 'Bicara dengan staf']);
  });

  it('sapaan kosong di CMS → sapaan bawaan singkat dengan nama usaha', () => {
    const cfg = { ...clone(FIXTURE), greeting: '' };
    expect(last(handle(null, txt('p'), cfg, NOW)).body).toContain('Studio Uji');
  });

  it('teks bebas di tengah menu: balasan singkat + menu lagi', () => {
    const { result } = run([txt('hai'), txt('apa kabar')]);
    expect(result.out[0]).toMatchObject({ type: 'text' });
    expect(last(result).type).toBe('list');
  });

  it('cabang: hanya cabang di konfigurasi (Aktif); satu cabang dilewati otomatis', () => {
    const one = { ...clone(FIXTURE), branches: [FIXTURE.branches[0]] };
    const { result } = run([id('m:book')], one);
    expect(result.session.step).toBe('category');
    expect(result.out).toHaveLength(1); // tanpa pesan tambahan: langsung ke langkah berikutnya
    const { result: two } = run([id('m:book')]);
    expect(rowsOf(last(two)).map((r) => r.id)).toEqual(['b:cabang-a', 'b:cabang-b']);
  });

  it('layanan > 10 butir → kategori dulu, lalu layanan kategori itu dengan harga', () => {
    const { result } = run(toCategory);
    expect(result.session.step).toBe('category');
    expect(rowsOf(last(result)).map((r) => r.title)).toEqual(['Potong', 'Perawatan', 'Warna']);
    const next = handle(result.session, id('c:1'), FIXTURE, NOW);
    expect(next.session.step).toBe('service');
    const rows = rowsOf(last(next));
    expect(rows.map((r) => r.title)).toEqual(['Layanan Uji 6', 'Layanan Uji 7', 'Layanan Uji 8', 'Layanan Uji 9']);
    expect(rows[0].description).toBe('Rp56.000');
    expect(rows[2].description).toBe('mulai Rp58.000');
  });

  it('layanan ≤ 10 butir → langsung daftar layanan', () => {
    const cfg = { ...clone(FIXTURE), services: FIXTURE.services.slice(0, 6) };
    const { result } = run([txt('hai'), id('m:book'), id('b:cabang-a')], cfg);
    expect(result.session.step).toBe('service');
    expect(rowsOf(last(result))).toHaveLength(6);
  });

  it('satu kategori > 10 butir: halaman dengan "Lainnya" (9 + lanjut), tidak pernah lebih dari 10 baris', () => {
    const cfg = { ...clone(FIXTURE), services: Array.from({ length: 23 }, (_, i) => service(i + 1, 'Besar')) };
    let { result } = run([txt('hai'), id('m:book'), id('b:cabang-a')], cfg);
    expect(result.session.step).toBe('service');
    const seen: string[] = [];
    for (let guard = 0; guard < 5; guard++) {
      const rows = rowsOf(last(result));
      expect(rows.length).toBeLessThanOrEqual(WA_LIMITS.maxRows);
      seen.push(...rows.filter((r) => r.id !== 'more').map((r) => r.title));
      if (!rows.some((r) => r.id === 'more')) break;
      result = handle(result.session, id('more'), cfg, NOW);
    }
    expect(seen).toHaveLength(23);
    expect(new Set(seen).size).toBe(23);
  });

  it('alur standar tidak menanyakan kapster maupun nama: layanan → hari langsung', () => {
    const { result } = run([...toCategory, id('c:0'), id('s:0')], FIXTURE, NOW, null, PROFILE);
    expect(result.session.step).toBe('day');
    expect(result.session.draft.barber).toBe('');
  });

  it('hari: hari ini sampai 6 hari ke depan; hari tutup jadwal & pengumuman Tutup tidak ditawarkan', () => {
    const a = FIXTURE.branches[0];
    // Senin 28 Des … Minggu 3 Jan: Minggu (3 Jan) tutup di cabang A
    expect(dayOptions(FIXTURE, a, NOW).map((d) => d.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    const b = FIXTURE.branches[1];
    // Cabang B: 30 Des ditutup pengumuman
    expect(dayOptions(FIXTURE, b, NOW).map((d) => d.date)).not.toContain('2026-12-30');
    expect(dayOptions(FIXTURE, b, NOW)).toHaveLength(6);
    expect(dayOptions(FIXTURE, a, NOW)[0].description).toBe('Hari ini · buka 09.00–21.00');
  });

  it('hari ini dibuang bila semua blok jam sudah lewat', () => {
    const late = Date.UTC(2026, 11, 28, 14, 30); // 21.30 WIB
    expect(dayOptions(FIXTURE, FIXTURE.branches[0], late)[0].date).toBe('2026-12-29');
  });

  it('jam khusus (jadwal hari Sabtu cabang B) ikut data cabang', () => {
    const b = FIXTURE.branches[1];
    expect(hoursOn(b, '2027-01-02')).toMatchObject({ open: '10:00', close: '16:00' });
    expect(hoursOn(b, '2026-12-29')).toMatchObject({ open: '10:00', close: '20:00' });
    expect(hoursOn(FIXTURE.branches[0], '2027-01-03')).toBeUndefined();
  });

  it('jam: blok dalam jam buka, maksimal 10 baris, judul ≤ 24 karakter', () => {
    const blocks = timeBlocks({ open: '09:00', close: '21:00' });
    expect(blocks.length).toBeLessThanOrEqual(10);
    expect(blocks[0].title).toBe('09.00–10.30');
    expect(blocks[blocks.length - 1].title.endsWith('21.00')).toBe(true);
    expect(timeBlocks({ open: '10:00', close: '16:00' }).map((b) => b.title)).toEqual(['10.00–11.00', '11.00–12.00', '12.00–13.00', '13.00–14.00', '14.00–15.00', '15.00–16.00']);
  });

  it('jam hari ini: blok yang sudah selesai tidak ditawarkan (zona waktu cabang)', () => {
    const { result } = run([...toCategory, id('c:0'), id('s:0'), id('d:2026-12-28')]);
    const titles = rowsOf(last(result)).map((r) => r.title);
    expect(titles[0]).toBe('09.00–10.30'); // 10.00 WIB: blok 09.00–10.30 belum selesai
    const noon = Date.UTC(2026, 11, 28, 6, 0); // 13.00 WIB
    const r2 = run([...toCategory, id('c:0'), id('s:0'), id('d:2026-12-28')], FIXTURE, noon);
    expect(rowsOf(last(r2.result))[0].title).toBe('12.00–13.30');
  });

  it('pengumuman Jam Khusus tampil sebagai catatan di langkah jam', () => {
    const { result } = run([...toCategory, id('c:0'), id('s:0'), id('d:2026-12-31')]);
    expect(last(result).body).toContain('Jam khusus uji: tutup lebih awal');
  });

  it('alur penuh: ringkasan memuat nama profil WhatsApp & Kapster "Siapa saja"; Kirim → permintaan; sesi dikosongkan', () => {
    const { result } = run(toSummary, FIXTURE, NOW, null, { profileName: '  Budi   Santoso ' });
    expect(result.session.step).toBe('confirm');
    const confirm = last(result);
    expect(confirm.type).toBe('buttons');
    if (confirm.type === 'buttons') {
      expect(confirm.buttons.map((b) => b.title)).toEqual(['Kirim', 'Ubah', 'Batal']);
      expect(confirm.body).toContain('Cabang Uji A');
      expect(confirm.body).toContain('Layanan Uji 1 (Rp51.000)');
      expect(confirm.body).toContain('Kapster: Siapa saja');
      expect(confirm.body).toContain('Selasa, 29 Des 2026');
      expect(confirm.body).toContain('Nama: Budi Santoso');
      expect(confirm.body).toContain('Staf kami yang memastikan slot');
    }
    const sent = handle(result.session, id('ok'), FIXTURE, NOW, { pending: 0 });
    expect(sent.submit).toEqual({ branchSlug: 'cabang-a', branchName: 'Cabang Uji A', service: 'Layanan Uji 1', barber: '', date: '2026-12-29', time: '09.00–10.30', name: 'Budi Santoso' });
    expect(sent.session).toEqual(EMPTY);
    const reply = sent.out[0];
    expect(reply).toMatchObject({ type: 'text' });
    expect(reply.type === 'text' && reply.body).toContain('Permintaan booking kamu sudah kami terima');
    expect(reply.type === 'text' && reply.body).toContain('Catatan uji: toleransi 10 menit.');
    // tidak menjanjikan slot
    expect(reply.type === 'text' && reply.body).not.toMatch(/dijamin|pasti dapat|slot (sudah )?(dipesan|terkunci)/i);
  });

  it('jumlah pesan bot di alur standar (layanan ≤ 10): 1 pesan per langkah, 6 sampai ringkasan, 7 dengan balasan "diterima"', () => {
    const cfg = { ...clone(FIXTURE), services: FIXTURE.services.slice(0, 6) };
    const inputs: Input[] = [txt('halo'), id('m:book'), id('b:cabang-a'), id('s:0'), id('d:2026-12-29'), id('t:0900-1030')];
    let session: Session | null = null;
    const perStep: number[] = [];
    for (const input of inputs) {
      const r = handle(session, input, cfg, NOW, { ...PROFILE, firstContact: true, pending: 0 });
      session = r.session;
      perStep.push(r.out.length);
    }
    expect(perStep).toEqual([1, 1, 1, 1, 1, 1]); // sapaan+menu, cabang, layanan, hari, jam, ringkasan
    expect(session!.step).toBe('confirm');
    const done = handle(session, id('ok'), cfg, NOW, { ...PROFILE, pending: 0 });
    expect(done.out).toHaveLength(1);
    expect(perStep.reduce((a, b) => a + b, 0) + done.out.length).toBe(7);
  });

  it('layanan > 10 butir menambah satu pesan (daftar kategori): 7 sampai ringkasan', () => {
    let session: Session | null = null;
    let total = 0;
    for (const input of [txt('halo'), id('m:book'), id('b:cabang-a'), id('c:0'), id('s:0'), id('d:2026-12-29'), id('t:0900-1030')]) {
      const r = handle(session, input, FIXTURE, NOW, PROFILE);
      session = r.session;
      total += r.out.length;
    }
    expect(total).toBe(7);
  });

  it('nama profil dibersihkan (spasi, karakter kontrol); terlalu pendek/panjang/kosong = tidak dipakai', () => {
    expect(cleanName('  Budi \u200B  Santoso\u0007 ')).toBe('Budi Santoso');
    expect(cleanName('')).toBe('');
    expect(cleanName(undefined)).toBe('');
    expect(cleanName('A')).toBe('');
    expect(cleanName('x'.repeat(61))).toBe('');
    expect(cleanName('💈💈')).toBe('💈💈');
  });

  it('nama profil kosong: nama ditanya sekali (setelah jam), lalu ringkasan; nama pendek ditolak', () => {
    const { result } = run(toSummary, FIXTURE, NOW, null, { profileName: '' });
    expect(result.session.step).toBe('name');
    expect(last(result)).toMatchObject({ type: 'text' });
    expect(handle(result.session, txt('A'), FIXTURE, NOW).session.step).toBe('name');
    expect(handle(result.session, txt('x'.repeat(61)), FIXTURE, NOW).session.step).toBe('name');
    const ok = handle(result.session, txt('  Citra   Uji '), FIXTURE, NOW);
    expect(ok.session.step).toBe('confirm');
    expect(last(ok).body).toContain('Nama: Citra Uji');
  });

  it('Ubah → Ganti nama: isian teks hanya diminta saat ditekan; ringkasan memakai nama baru', () => {
    const { result } = run(toSummary, FIXTURE, NOW, null, PROFILE);
    const edit = handle(result.session, id('edit'), FIXTURE, NOW, PROFILE);
    expect(rowsOf(last(edit)).map((r) => r.title)).toEqual(['Ganti nama', 'Pilih kapster', 'Ulangi dari awal', 'Kembali']);
    const ask = handle(edit.session, id('e:name'), FIXTURE, NOW, PROFILE);
    expect(ask.session.step).toBe('name');
    const done = handle(ask.session, txt('Nama Baru'), FIXTURE, NOW, PROFILE);
    expect(done.session.step).toBe('confirm');
    expect(last(done).body).toContain('Nama: Nama Baru');
    expect(handle(done.session, id('ok'), FIXTURE, NOW, { pending: 0 }).submit?.name).toBe('Nama Baru');
  });

  it('Ubah → Pilih kapster: daftar kapster cabang itu + "Siapa saja" (≤ 10 baris), lalu kembali ke ringkasan', () => {
    const { result } = run(toSummary, FIXTURE, NOW, null, PROFILE);
    const edit = handle(result.session, id('edit'), FIXTURE, NOW, PROFILE);
    const list = handle(edit.session, id('e:barber'), FIXTURE, NOW, PROFILE);
    expect(list.session.step).toBe('barber');
    expect(rowsOf(last(list)).map((r) => r.title)).toEqual(['Kapster Satu', 'Kapster Dua', 'Siapa saja']);
    const picked = handle(list.session, id('k:1'), FIXTURE, NOW, PROFILE);
    expect(picked.session.step).toBe('confirm');
    expect(last(picked).body).toContain('Kapster: Kapster Dua');
    expect(handle(picked.session, id('ok'), FIXTURE, NOW, { pending: 0 }).submit?.barber).toBe('Kapster Dua');
    // banyak kapster: tetap ≤ 10 baris
    const many = { ...clone(FIXTURE), barbers: Array.from({ length: 12 }, (_, i) => ({ name: `K${i}`, branchSlug: 'cabang-a' })) };
    const r2 = run(toSummary, many, NOW, null, PROFILE).result;
    const l2 = handle(handle(r2.session, id('edit'), many, NOW).session, id('e:barber'), many, NOW);
    expect(rowsOf(last(l2)).length).toBeLessThanOrEqual(10);
  });

  it('cabang tanpa kapster: baris "Pilih kapster" tidak ditawarkan', () => {
    const none = { ...clone(FIXTURE), barbers: [] };
    const { result } = run(toSummary, none, NOW, null, PROFILE);
    const edit = handle(result.session, id('edit'), none, NOW, PROFILE);
    expect(rowsOf(last(edit)).map((r) => r.title)).toEqual(['Ganti nama', 'Ulangi dari awal', 'Kembali']);
  });

  it('Ubah → Kembali tanpa mengubah apa pun; Ulangi dari awal → pilih cabang; Batal → menu', () => {
    const { result } = run(toSummary, FIXTURE, NOW, null, PROFILE);
    const edit = handle(result.session, id('edit'), FIXTURE, NOW, PROFILE);
    expect(handle(edit.session, id('e:back'), FIXTURE, NOW, PROFILE).session).toEqual(result.session);
    expect(handle(edit.session, id('again'), FIXTURE, NOW, PROFILE).session.step).toBe('branch');
    expect(handle(result.session, id('again'), FIXTURE, NOW, PROFILE).session.step).toBe('branch');
    const cancelled = handle(result.session, id('cancel'), FIXTURE, NOW);
    expect(cancelled.session).toEqual(EMPTY);
    expect(cancelled.submit).toBeUndefined();
  });

  it('batas 3 permintaan Menunggu per nomor: booking ke-4 dibalas sopan (di awal & saat Kirim), tidak ada permintaan baru', () => {
    for (const pending of [3, 5]) {
      const start = handle(null, id('m:book'), FIXTURE, NOW, { ...PROFILE, pending });
      expect(start.submit).toBeUndefined();
      expect(start.session).toEqual(EMPTY);
      const text = start.out.map((o) => (o.type === 'text' ? o.body : '')).join('\n');
      expect(text).toContain('menunggu konfirmasi staf');
      expect(text).toContain('wa.me');
      expect(last(start).type).toBe('list'); // kembali ke menu
    }
    const { result } = run(toSummary, FIXTURE, NOW, null, { ...PROFILE, pending: 2 });
    const blocked = handle(result.session, id('ok'), FIXTURE, NOW, { ...PROFILE, pending: 3 });
    expect(blocked.submit).toBeUndefined();
    expect(blocked.out[0]).toMatchObject({ type: 'text' });
    expect(blocked.out[0].type === 'text' && blocked.out[0].body).toContain('menunggu konfirmasi staf');
    // 2 menunggu masih boleh (permintaan ke-3)
    expect(handle(result.session, id('ok'), FIXTURE, NOW, { ...PROFILE, pending: 2 }).submit).toBeDefined();
  });

  it('pemberitahuan privasi: hanya di sapaan pelanggan baru; memuat tautan Kebijakan Privasi & retensi; tanpa pesan tambahan', () => {
    const first = handle(null, txt('halo'), FIXTURE, NOW, { firstContact: true });
    expect(first.out).toHaveLength(1);
    const body = first.out[0].type === 'list' ? first.out[0].body : '';
    expect(body).toContain('Halo dari Studio Uji!');
    expect(body).toContain(privacyNotice(FIXTURE));
    expect(body).toContain('https://situs-uji.example/kebijakan-privasi/');
    expect(body).toContain('90 hari');
    expect(body.length).toBeLessThanOrEqual(WA_LIMITS.body);
    // pelanggan lama (sesi kedaluwarsa tetapi pernah ada), atau pesan berikutnya: tanpa pemberitahuan
    const again = handle(null, txt('halo'), FIXTURE, NOW, { firstContact: false });
    expect(again.out[0].type === 'list' && again.out[0].body).not.toContain('Kebijakan Privasi');
    const later = handle(EMPTY, txt('halo'), FIXTURE, NOW, { firstContact: true });
    expect(later.out[0].type === 'list' && later.out[0].body).not.toContain('Kebijakan Privasi');
  });

  it('pilihan tombol basi / tidak cocok langkah → ditanya ulang, tanpa pindah langkah', () => {
    const { result } = run(toCategory);
    const stale = handle(result.session, id('t:0900-1030'), FIXTURE, NOW);
    expect(stale.session.step).toBe('category');
    expect(stale.submit).toBeUndefined();
  });

  it('kata staf/admin kapan saja → tautan wa.me semua cabang; sesi tidak berubah', () => {
    for (const phrase of ['mau ngomong sama admin', 'STAFF dong', 'Staf']) {
      const { result } = run([...toCategory, txt(phrase)]);
      expect(result.session.step).toBe('category');
      const body = result.out[0].type === 'text' ? result.out[0].body : '';
      expect(body).toContain('https://wa.me/628111000001');
      expect(body).toContain('https://wa.me/628111000002');
    }
    expect(run([txt('hai'), id('m:staff')]).result.out[0]).toMatchObject({ type: 'text' });
  });

  it('di langkah nama, "Admin Budi" adalah nama; kata tunggal "admin" meminta staf', () => {
    const { result } = run(toSummary, FIXTURE, NOW, null, { profileName: '' });
    expect(handle(result.session, txt('Admin Budi'), FIXTURE, NOW).session.step).toBe('confirm');
    expect(handle(result.session, txt('admin'), FIXTURE, NOW).session.step).toBe('name');
  });

  it('Harga & layanan dan Lokasi & jam buka: teks dari konten, lalu menu', () => {
    const price = run([txt('hai'), id('m:price')]).result;
    const body = price.out.map((o) => (o.type === 'text' ? o.body : '')).join('\n');
    expect(body).toContain('Layanan Uji 1: Rp51.000');
    expect(body).toContain('Layanan Uji 4: mulai Rp54.000');
    expect(last(price).type).toBe('list');
    const loc = run([txt('hai'), id('m:loc')]).result;
    const locBody = loc.out.map((o) => (o.type === 'text' ? o.body : '')).join('\n');
    expect(locBody).toContain('Jl. Uji A No. 1');
    expect(locBody).toContain('Senin–Sabtu 09.00–21.00, Minggu tutup');
    expect(locBody).toContain('https://maps.example/a');
    expect(locBody).not.toContain('Peta: \n');
  });

  it('daftar harga panjang dipecah agar tiap pesan teks ≤ 4096 karakter', () => {
    const cfg = { ...clone(FIXTURE), services: Array.from({ length: 200 }, (_, i) => service(i + 1, 'Besar')) };
    const outs = priceInfo(cfg);
    expect(outs.length).toBeGreaterThan(1);
    for (const o of outs) expect(o.type === 'text' && o.body.length).toBeLessThanOrEqual(WA_LIMITS.text);
  });

  it('harga & ketersediaan per cabang mengikuti data (harga khusus cabang, tidak tersedia di cabang lain)', () => {
    const cfg = clone(FIXTURE);
    cfg.services[0].branchPrices = { 'cabang-b': 99_000 };
    cfg.services[1].branchSlugs = ['cabang-a'];
    const body = priceInfo(cfg).map((o) => (o.type === 'text' ? o.body : '')).join('\n');
    const [a, b] = body.split('*Cabang Uji B*');
    expect(a).toContain('Layanan Uji 1: Rp51.000');
    expect(b).toContain('Layanan Uji 1: Rp99.000');
    expect(a).toContain('Layanan Uji 2');
    expect(b).not.toContain('Layanan Uji 2:');
  });

  it('hoursSummary menggabungkan hari berurutan dengan jam sama', () => {
    expect(hoursSummary(FIXTURE.branches[1])).toBe('Senin–Jumat 10.00–20.00, Sabtu 10.00–16.00, Minggu 10.00–20.00');
  });

  it('semua keluaran di semua langkah memenuhi batas WhatsApp (tombol ≤3/20, daftar ≤10 baris, judul ≤24, deskripsi ≤72)', () => {
    const long = { ...clone(FIXTURE) };
    long.services = Array.from({ length: 14 }, (_, i) => ({ ...service(i + 1, 'Kategori dengan nama yang sangat panjang sekali'), name: `Layanan dengan nama yang sangat sangat panjang nomor ${i + 1}` }));
    long.branches[0].name = 'Cabang dengan nama yang sangat panjang sekali ya';
    long.branches[0].address = 'Alamat yang panjang '.repeat(10);
    const paths: Input[][] = [
      [txt('hai')],
      toCategory,
      [...toCategory, id('c:0')],
      [...toCategory, id('c:0'), id('s:0')],
      [...toCategory, id('c:0'), id('s:0')],
      [...toCategory, id('c:0'), id('s:0'), id('d:2026-12-29')],
      toSummary,
      [...toSummary, id('edit')],
      [...toSummary, id('edit'), id('e:barber')],
    ];
    for (const cfg of [FIXTURE, long]) {
      for (const p of paths) {
        const { all } = run(p, cfg, NOW, null, { ...PROFILE, firstContact: true });
        for (const o of all) {
          if (o.type === 'buttons') {
            expect(o.buttons.length).toBeLessThanOrEqual(WA_LIMITS.maxButtons);
            for (const b of o.buttons) expect(b.title.length).toBeLessThanOrEqual(WA_LIMITS.buttonTitle);
          }
          if (o.type === 'list') {
            expect(o.rows.length).toBeLessThanOrEqual(WA_LIMITS.maxRows);
            expect(o.button.length).toBeLessThanOrEqual(WA_LIMITS.listButton);
            for (const r of o.rows) {
              expect(r.title.length).toBeLessThanOrEqual(WA_LIMITS.rowTitle);
              expect((r.description ?? '').length).toBeLessThanOrEqual(WA_LIMITS.rowDescription);
            }
          }
          if (o.type !== 'text') expect(o.body.length).toBeLessThanOrEqual(WA_LIMITS.body);
        }
      }
    }
  });

  it('tidak ada hari buka dalam seminggu → minta bicara dengan staf (tidak buntu)', () => {
    const cfg = clone(FIXTURE);
    cfg.branches = [{ ...cfg.branches[0], hours: cfg.branches[0].hours.map((h) => ({ ...h, closed: true })) }];
    const { result } = run([txt('hai'), id('m:book'), id('c:0'), id('s:0')], { ...cfg, services: cfg.services.slice(0, 3) });
    expect(result.session).toEqual(EMPTY);
    expect(result.out.map((o) => (o.type === 'text' ? o.body : '')).join(' ')).toContain('wa.me');
  });
});
