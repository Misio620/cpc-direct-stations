// 從中油開放資料下載全部加油站，只保留自營（直營）站，輸出 data/stations.json
// 廁所資料：把環境部「全國公廁建檔資料」CSV 存成 source/toilets.csv，執行時會一併對應
import { readFile, writeFile } from 'node:fs/promises';
import { matchToilets, serviceAreaToilets, restAreas } from './toilets.mjs';
const URL_ = 'https://vipmbr.cpc.com.tw/CPCSTN/STNWebService.asmx/getStationInfo_XML';
const local = process.argv[2]; // 可指定本機 XML 檔，供測試用
const csv = await readFile(new URL('../source/toilets.csv', import.meta.url), 'utf8').catch(e => { if (e.code === 'ENOENT') return null; throw e; });
let xml;
if (local) xml = await readFile(local, 'utf8');
else {
  const r = await fetch(URL_, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`中油資料下載失敗：HTTP ${r.status}`);
  xml = await r.text();
}
const text = s => s.trim().replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const rows = [...xml.matchAll(/<Table>([\s\S]*?)<\/Table>/g)].map(m =>
  Object.fromEntries([...m[1].matchAll(/<([^/<>]+)>([^<]*)<\/\1>/g)].map(x => [x[1], text(x[2])])));
// 部分地址重複寫了縣市或鄉鎮區，先去掉再組合
function address(r) {
  let a = r['地址'].replace(/[\s　]+/g, '').replace(/^臺/, '台');
  for (const p of [r['縣市'], r['鄉鎮區']]) if (a.startsWith(p)) a = a.slice(p.length);
  return r['縣市'] + r['鄉鎮區'] + a;
}
const stations = rows.filter(r => r['類別'] === '自營站').map(r => ({
  id: r['站代號'], name: r['站名'], county: r['縣市'], district: r['鄉鎮區'],
  address: address(r),
  phone: r['電話'], active: r['營業中'] === '1', freeway: r['國道高速公路'] === '1',
  fuels: [['無鉛92', '92'], ['無鉛95', '95'], ['無鉛98', '98'], ['超柴', '柴油']].filter(f => r[f[0]] === '1').map(f => f[1]),
  // 「刷卡自助」就是自助加油：2026-12-23 與中油 SelfServeGasolineStn 名單比對，349 站全部一致，只多出未營業的二重站
  self: r['刷卡自助'] === '1', hours: r['營業時間'] || '',
  lat: +(+r['緯度']).toFixed(6), lng: +(+r['經度']).toFixed(6),
}));
// 資料異常時中止，避免用壞資料覆蓋現有檔案
const bad = stations.filter(s => !s.id || !s.name || !(s.lat > 21.8 && s.lat < 26.5 && s.lng > 118 && s.lng < 122.1));
if (stations.length < 400 || bad.length) throw new Error(`資料異常：直營站 ${stations.length} 站，欄位或座標錯誤 ${bad.length} 站`);
const fwUrl = new URL('../data/freeways.json', import.meta.url), fwData = JSON.parse(await readFile(fwUrl, 'utf8')), freeways = fwData.items;
if (csv) {
  const m = matchToilets(stations, csv);
  for (const s of stations) if (m.matched.has(s.id)) s.toilet = [...m.matched.get(s.id)];
  const area = serviceAreaToilets(stations, freeways, csv);
  for (const s of stations) if (!s.toilet && area.has(s.id)) s.toilet = [...area.get(s.id)];
  const { items, ...meta } = fwData;
  await writeFile(fwUrl, `${JSON.stringify(meta).slice(0, -1)},"items":[\n${restAreas(items, csv).map(i => JSON.stringify(i)).join(',\n')}\n]}\n`);
  console.log(`公廁資料 ${m.rows} 筆，加油站相關 ${m.candidates} 筆，對應到直營站 ${m.matched.size} 站`);
} else console.log('沒有 source/toilets.csv，略過廁所資料');
// 國道清單指到的站若不再是直營，App 會改標示，這裡先提醒要人工更新 data/freeways.json
const fw = freeways.map(i => i.station).filter(Boolean);
const gone = fw.filter(id => !stations.some(s => s.id === id)), added = stations.filter(s => s.freeway && !fw.includes(s.id));
if (gone.length || added.length) console.warn(`國道清單需更新：已非直營 ${gone.join('、') || '無'}；新增 ${added.map(s => s.name).join('、') || '無'}`);
const updated = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(new Date());
await writeFile(new URL('../data/stations.json', import.meta.url), JSON.stringify({ updated, hasToilets: !!csv, stations }) + '\n');
console.log(`完成：${stations.length} 站，${updated}`);
