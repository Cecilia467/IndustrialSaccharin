import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

/** 构建体积基线：Web 产物的原始大小与 gzip 大小，用来盯住包体回退。 */
const dist = path.resolve('dist');
const files = [];

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(full);
  }
}

try {
  walk(dist);
} catch {
  console.error('找不到 dist/，先跑 `pnpm run export:web`');
  process.exit(1);
}

const rows = files
  .filter((file) => /\.(js|css|html|png)$/.test(file))
  .map((file) => {
    const buffer = readFileSync(file);
    const gzip = /\.(js|css|html)$/.test(file) ? gzipSync(buffer).length : 0;
    return {
      file: path.relative(dist, file).replace(/\\/g, '/'),
      raw: buffer.length,
      gzip,
    };
  })
  .sort((a, b) => b.raw - a.raw);

const format = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const totalRaw = rows.reduce((sum, row) => sum + row.raw, 0);
const totalGzip = rows.reduce((sum, row) => sum + row.gzip, 0);

console.log('文件'.padEnd(52), '原始'.padStart(10), 'gzip'.padStart(10));
for (const row of rows.slice(0, 10)) {
  console.log(
    row.file.padEnd(52),
    format(row.raw).padStart(10),
    (row.gzip ? format(row.gzip) : '-').padStart(10),
  );
}
console.log('-'.repeat(74));
console.log('合计'.padEnd(52), format(totalRaw).padStart(10), format(totalGzip).padStart(10));
