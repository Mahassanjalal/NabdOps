#!/usr/bin/env node
/** Precompress static build assets to Brotli and gzip. Only writes files smaller than the original. */
import { promises as fs } from 'node:fs';
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'node:zlib';
import path from 'node:path';

const target = path.resolve(process.argv[2] || 'dist');
const EXTENSIONS = new Set(['.html', '.js', '.mjs', '.css', '.svg', '.json', '.txt', '.xml', '.map']);
let brotliCount = 0;
let gzipCount = 0;
let savedBytes = 0;

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.isFile() && EXTENSIONS.has(path.extname(entry.name))) await compress(full);
  }
}

async function compress(file) {
  const input = await fs.readFile(file);
  if (file.endsWith('.map') && input.length < 2048) return;
  const original = input.length;
  const br = brotliCompressSync(input, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 } });
  if (br.length < original) {
    await fs.writeFile(file + '.br', br);
    brotliCount++;
    savedBytes += original - br.length;
  }
  const gz = gzipSync(input, { level: 9 });
  if (gz.length < original) {
    await fs.writeFile(file + '.gz', gz);
    gzipCount++;
  }
}

try {
  const stat = await fs.stat(target);
  if (!stat.isDirectory()) throw new Error(`Not a directory: ${target}`);
  await walk(target);
  console.log(`Precompressed ${brotliCount} Brotli and ${gzipCount} gzip files in ${target}. Brotli saved ${(savedBytes / 1024).toFixed(1)} KiB.`);
} catch (error) {
  console.error(String(error?.message || error));
  process.exit(1);
}
