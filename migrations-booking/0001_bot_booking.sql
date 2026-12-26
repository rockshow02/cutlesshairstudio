-- Bot booking WhatsApp (docs/bot-booking.md). Database TERPISAH: cutless-booking (produksi) & cutless-booking-staging (binding BOOKING_DB).
-- Berisi DATA PRIBADI: nomor WhatsApp & nama pelanggan (tidak bercampur dengan statistik klik). Disimpan seperlunya dan dihapus
-- otomatis setelah bookingBot.retensiHari hari (default 90): permintaan & sesi lewat Cron Worker dan saat tulis.

-- Sesi percakapan: langkah + pilihan sementara. updated_at > 30 menit = kedaluwarsa. last_inbound_at = pesan terakhir
-- pelanggan (jendela balas 24 jam Cloud API); baris dihapus setelah retensi.
CREATE TABLE IF NOT EXISTS bot_sessions (
  wa_id TEXT PRIMARY KEY,           -- nomor WhatsApp pelanggan
  step TEXT NOT NULL,
  draft TEXT NOT NULL DEFAULT '{}', -- JSON pilihan sementara (cabang, layanan, kapster, hari, jam, nama)
  page INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,      -- epoch ms
  last_inbound_at INTEGER NOT NULL  -- epoch ms
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS bot_sessions_inbound ON bot_sessions (last_inbound_at);

-- Permintaan booking: bot hanya mencatat; staf yang memutuskan di /booking/.
CREATE TABLE IF NOT EXISTS booking_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  branch_slug TEXT NOT NULL,
  branch_name TEXT NOT NULL,
  service TEXT NOT NULL,
  barber TEXT NOT NULL DEFAULT '',  -- '' = siapa saja
  day TEXT NOT NULL,                -- YYYY-MM-DD (zona cabang)
  time TEXT NOT NULL,               -- blok jam, mis. 09.00–10.30
  name TEXT NOT NULL,
  wa_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Menunggu' CHECK (status IN ('Menunggu', 'Dikonfirmasi', 'Ditolak')),
  created_at INTEGER NOT NULL,      -- epoch ms
  decided_at INTEGER,
  decided_by TEXT
);
CREATE INDEX IF NOT EXISTS booking_requests_list ON booking_requests (branch_slug, status, created_at);
CREATE INDEX IF NOT EXISTS booking_requests_created ON booking_requests (created_at);

-- Id pesan masuk (wamid) agar kiriman ulang Meta tidak diproses dua kali. Tanpa data pribadi; dihapus setelah 8 hari.
CREATE TABLE IF NOT EXISTS bot_messages (
  wamid TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL
) WITHOUT ROWID;
