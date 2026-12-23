// 把環境部「全國公廁建檔資料」CSV 對應到中油直營站
import { distanceKm } from '../lib.js';

export function parseCsv(t) {
  const rows = []; let row = [], cell = '', q = false;
  t = t.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// 官方下載檔的標題可能是英文欄位名或中文欄位名
const COLS = { name: '建檔名稱', address: '地址', administration: '主管機關', latitude: '緯度', longitude: '經度', type: '公廁類型', exec: '管理單位' };
const norm = s => s.normalize('NFKC').replace(/臺/g, '台').replace(/\s/g, '')
  .replace(/([一二三四五六七八九])段/g, (_, d) => '一二三四五六七八九'.indexOf(d) + 1 + '段');
const roadNo = s => norm(s).match(/([^縣市鄉鎮區村里鄰\d]+(?:路|街|大道)(?:\d+段)?.*?\d+(?:[-之]\d+)?號)/)?.[1];
const OTHER = /台塑|全國加油|全國.*加油站|台亞|山隆|福懋|統一精工|速邁樂|千越|西歐|台糖/;

function records(csv) {
  const [head, ...rows] = parseCsv(csv);
  const at = Object.fromEntries(Object.entries(COLS).map(([k, zh]) => [k, head.findIndex(h => h.trim().toLowerCase() === k || h.trim() === zh)]));
  const missing = Object.keys(at).filter(k => at[k] < 0);
  if (missing.length) throw new Error(`公廁資料缺少欄位：${missing.join('、')}`);
  return rows.filter(r => r.length >= head.length).map(r => Object.fromEntries(Object.keys(at).map(k => [k, norm(r[at[k]])])))
    .map(r => ({ ...r, who: r.name + r.exec + r.administration, lat: +r.latitude, lng: +r.longitude }));
}

// 環境部沒有登記、但高速公路局網頁有列出的廁所（2026-12-23 查證）
// 關西 https://www.freeway.gov.tw/NorthService/Guanxi/facilityDetail.aspx?FID=23
// 楊梅 https://www.freeway.gov.tw/Publish.aspx?cnid=195&p=26093
// 湖口南下 https://www.freeway.gov.tw/NorthService/Hukou/facilityDetail.aspx?FID=17
// 石碇 https://www.freeway.gov.tw/NorthService/Shiding/facility.aspx
const OFFICIAL = { 關西服務區: ['無障礙廁所', '親子廁所'], 楊梅休息站: ['無障礙廁所', '親子廁所'], 石碇服務區: ['無障礙廁所'], 湖口服務區南下: ['無障礙廁所', '親子廁所', '性別友善廁所'] };

// 沒有直營站的服務區與休息站：由公廁紀錄取得位置（中位數）與廁所種類；紀錄有寫方向時只取同方向
export function restAreas(freeways, csv) {
  const rows = records(csv), mid = l => +l.sort((a, b) => a - b)[l.length >> 1].toFixed(6);
  return freeways.map(i => {
    if (i.station) return i;
    const name = i.name.replace(/（.*/, ''), other = { 南下: /北上|北站/, 北上: /南下|南站/ }[i.dir];
    const list = rows.filter(r => r.name.includes(name) && r.lat && r.lng && !other?.test(r.name));
    if (!list.length) throw new Error(`公廁資料找不到 ${i.name} ${i.dir}`);
    return { ...i, lat: mid(list.map(r => r.lat)), lng: mid(list.map(r => r.lng)), toilet: [...new Set(list.map(r => r.type).concat(OFFICIAL[name] ?? OFFICIAL[name + i.dir] ?? []))] };
  });
}

// 加油站本身沒有建檔時，改用所在國道服務區的廁所；分南下、北上的服務區只取同方向的紀錄
export function serviceAreaToilets(stations, freeways, csv) {
  const rows = records(csv), result = new Map();
  for (const i of freeways) {
    if (!i.station || !i.name.endsWith('服務區') || !stations.some(s => s.id === i.station)) continue;
    const types = rows.filter(r => r.name.includes(i.name) && !/加油/.test(r.exec) && (i.dir === '雙向' || r.name.includes(i.dir))).map(r => r.type).concat(OFFICIAL[i.name] ?? []);
    if (types.length) result.set(i.station, new Set(types));
  }
  return result;
}

export function matchToilets(stations, csv) {
  const rows = records(csv);
  const list = rows.filter(r => /加油|中油|中國石油/.test(r.who) && !OTHER.test(r.name));
  const result = new Map();
  for (const t of list) {
    const no = roadNo(t.address);
    let best = null;
    for (const s of stations) {
      const km = distanceKm(s, t), core = norm(s.name).replace(/加油站$|站$/, '');
      const sameName = t.who.includes(core), sameNo = no && no === roadNo(s.address);
      // 名稱相符 700 公尺內、門牌相符 1 公里內、兩者都相符 3 公里內（建檔座標偶有偏差），或 60 公尺內，才算同一站
      const ok = (sameName && km <= .7) || (sameNo && km <= 1) || (sameName && sameNo && km <= 3) || km <= .06;
      // 多站符合時，門牌相符者優先，其次站名相符，最後才比距離（南下、北上兩站很近，只看距離會配錯邊）
      const rank = (sameNo ? 0 : 10) + (sameName ? 0 : 5) + km;
      if (ok && (!best || rank < best.rank)) best = { id: s.id, rank };
    }
    if (best) result.set(best.id, (result.get(best.id) || new Set()).add(t.type));
  }
  return { rows: rows.length, candidates: list.length, matched: result };
}
