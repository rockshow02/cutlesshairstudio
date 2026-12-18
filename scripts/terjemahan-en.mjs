#!/usr/bin/env node
/**
 * Membuat docs/terjemahan-en.md: daftar semua teks Indonesia yang perlu versi Inggris (tahap 1), dihitung dari kode
 * (src/i18n) dan isi src/content/*.json saat ini. Kolom Inggris diambil dari copyEn.json / kolom [EN] bila sudah terisi.
 *
 *   npm run terjemahan-en
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const { buildTranslationDoc } = await server.ssrLoadModule('/src/i18n/terjemahanDoc.ts');
  const { COPY_OBJECTS } = await server.ssrLoadModule('/src/i18n/sources.ts');
  const { EN_FILES } = await server.ssrLoadModule('/src/i18n/enContent.ts');
  const read = async (file) => JSON.parse(await readFile(`src/content/${file}`, 'utf8'));
  const content = {};
  for (const file of Object.keys(EN_FILES)) content[file.replace('.json', '')] = await read(file);
  const doc = buildTranslationDoc(COPY_OBJECTS, content, await read('copyEn.json'));
  await writeFile('docs/terjemahan-en.md', doc.markdown);
  console.log(`✓ docs/terjemahan-en.md: ${doc.total} teks (${doc.copyCount} antarmuka + ${doc.contentCount} konten)`);
  for (const [file, n] of Object.entries(doc.contentCounts)) console.log(`  ${file}: ${n}`);
} finally {
  await server.close();
}
