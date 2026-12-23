// 依 App 檔案內容更新 sw.js 的版本；改過任何檔案後、上線前執行，手機才會換成新版
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const at = f => new URL('../' + f, import.meta.url);
export const current = () => readFileSync(at('sw.js'), 'utf8').match(/const CACHE = '([^']+)'/)[1];
export function expected() {
  const sw = readFileSync(at('sw.js'), 'utf8').replace(/const CACHE = '[^']+'/, ''), hash = createHash('sha256').update(sw);
  for (const [, f] of sw.match(/const FILES = \[(.*)\]/)[1].matchAll(/'([^']+)'/g)) if (f !== './') hash.update(f).update(readFileSync(at(f)));
  return 'cpc-' + hash.digest('hex').slice(0, 10);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(at('sw.js'), readFileSync(at('sw.js'), 'utf8').replace(/const CACHE = '[^']+'/, `const CACHE = '${expected()}'`));
  console.log('版本', current());
}
