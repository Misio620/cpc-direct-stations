// 純計算函式：不碰畫面，方便測試
export function distanceKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// 一律以台灣時間判斷，回傳當日第幾分鐘
export function taipeiMinutes(date = new Date()) {
  const t = new Date(date.getTime() + 8 * 3600e3);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

// 0 是週日
export const taipeiDay = (date = new Date()) => new Date(date.getTime() + 8 * 3600e3).getUTCDay();

// 官方把備註寫在地址後面的括號裡，拆成地址與備註；畫面上的中文括號一律用全形
export const wide = t => t.replace(/\(/g, '（').replace(/\)/g, '）');
export function splitAddress(raw) {
  const at = raw.search(/[(（]/);
  if (at < 0) return { address: raw.trim(), note: '' };
  let note = raw.slice(at + 1).replace(/[)）]\s*$/, '');
  if (note.split(/[)）]/).length > note.split(/[(（]/).length) note = note.replace(/[)）]\s*$/, '');
  return { address: raw.slice(0, at).trim(), note: wide(note.replace(/^備註[:：]\s*/, '').trim()) };
}

// 依備註算出星期幾的實際營業時間；國定假日沒有資料可判斷，只留備註
export function dayPlan(s, day) {
  const { note } = splitAddress(s.address ?? ''), W = '日一二三四五六', has = t => t.includes(W[day]);
  let m, hours = s.hours, closed = false, rest = null;
  if (day == null) return { hours, closed, rest };
  if ((m = note.match(/^營業時間[:：]週([日一二三四五六、&]+)$/))) closed = !has(m[1]);
  if ((m = note.match(/週([日一二三四五六、]+)(?:及國定假日)?暫停營業/))) closed = has(m[1]);
  if ((m = note.match(/[週周]([日一二三四五六])營業時間[:：](\d\d)~(\d\d)/)) && has(m[1])) hours = `${m[2]}:00-${m[3]}:00`;
  if ((m = note.match(/週([日一二三四五六、]+)營業至(\d\d:\d\d)/)) && has(m[1])) hours = hours.slice(0, 6) + m[2];
  if ((m = note.match(/週([日一二三四五六])(\d\d:\d\d)-(\d\d:\d\d)僅提供自助加油/)) && has(m[1])) hours = hours.slice(0, 6) + m[3];
  if ((m = note.match(/^(\d\d:\d\d)-(\d\d:\d\d)暫停營業/))) rest = [toMin(m[1]), toMin(m[2])];
  return { hours, closed, rest };
}

// open 為 null 代表營業時間無法判讀；hours 是當天完整的營業時間範圍
export function status(s, now, day) {
  const plan = dayPlan(s, day), ok = /^\d\d:\d\d-\d\d:\d\d$/.test(plan.hours);
  const [from, to] = ok ? plan.hours.split('-').map(toMin) : [];
  const allDay = from === 0 && to >= 1439, hours = !ok ? '' : allDay ? '24 小時' : plan.hours.replace('-', '–');
  if (!s.active) return { open: false, label: '未營業', hours: '官方標示' };
  if (plan.closed) return { open: false, label: '今日公休', hours };
  if (!ok) return { open: null, label: '時間不明', hours };
  if (allDay) return { open: true, label: '營業中', hours };
  const open = from < to ? now >= from && now < to : now >= from || now < to;
  if (!open || (plan.rest && now >= plan.rest[0] && now < plan.rest[1])) return { open: false, label: '休息中', hours };
  const pause = plan.rest && now < plan.rest[0], left = ((pause ? plan.rest[0] : to) - now + 1440) % 1440;
  return left <= 60 ? { open: true, soon: true, label: `${left} 分後${pause ? '休息' : '打烊'}`, hours } : { open: true, label: '營業中', hours };
}

// 沒有建檔不等於沒有廁所，所以不寫「無」
export function toiletText(s) {
  if (!s.toilet) return '未查到廁所';
  const extra = ['無障礙', '親子', '性別友善'].filter(x => s.toilet.some(t => t.includes(x)));
  return '有廁所' + (extra.length ? `（${extra.join('、')}）` : '');
}

export const formatPhone = p => p.replace(/^\((\d+)\)/, '$1-');

// 搜尋：臺／台、全形／半形、3段／三段視為相同；空格分隔的詞都要符合。
// 整個詞就是縣市名（基隆、基隆市）時只比對縣市，避免「基隆」找到台北的基隆路站
// 由北到南，再到東部與離島
const ORDER = ['基隆市', '台北市', '新北市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '台中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '台南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '台東縣', '澎湖縣', '金門縣', '連江縣'];
export const countyList = stations => [...new Set(stations.map(s => s.county))].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
const COUNTIES = /^(台北|新北|基隆|桃園|新竹|苗栗|台中|彰化|南投|雲林|嘉義|台南|高雄|屏東|宜蘭|花蓮|台東|澎湖|金門|連江)[縣市]?$/;
const plain = t => t.normalize('NFKC').toLowerCase().replace(/臺/g, '台').replace(/([1-9])段/g, (_, d) => '零一二三四五六七八九'[d] + '段');
const texts = new WeakMap();
export function search(s, query, extra = '') {
  const list = words(query);
  if (!list.length) return true;
  let c = texts.get(s);
  // 備註不列入比對，否則搜「自助」只會找到備註剛好有寫的站
  if (c?.extra !== extra) texts.set(s, c = { extra, county: plain(s.county), phone: s.phone.replace(/\D/g, ''), text: plain(`${s.name} ${s.county}${s.district} ${splitAddress(s.address).address} ${extra}`) });
  return list.every(w => /^\d[\d-]{5,}$/.test(w) && c.phone.includes(w.replace(/-/g, '')) || (COUNTIES.test(w) ? c.county.startsWith(w) : c.text.includes(w)));
}
// 「中油木柵站」「木柵加油站」都視為「木柵」
let last = { query: null, list: [] };
function words(query) {
  if (last.query !== query) last = { query, list: plain(query).split(/\s+/).map(w => w.replace(/^(台灣)?中油(直營)?/, '').replace(/加油站?$/, '')).filter(Boolean) };
  return last.list;
}
// 讓國道站也能用「國道3號」「國3」「休息站」等說法搜到
export const roadAlias = i => { const zh = ' 一二三四五六'[i.road]; return `國道${i.road}號 國道${zh}號 國${i.road} 國${zh} ${i.name} ${i.name.replace('服務區', '休息站')}`; };

// 1 小時內打烊又在 20 公里外的站可能來不及到，排在其他營業中的站後面
const FAR_KM = 20;
// 營業中的站在前，其餘（非營業中、時間不明）在後；同組內由近到遠，沒有距離時維持原順序
export function sortStations(list, now, day) {
  const rank = new Map(list.map(s => {
    const st = status(s, now, day);
    return [s, st.open !== true ? 2 : st.soon && s.km >= FAR_KM ? 1 : 0];
  }));
  return [...list].sort((a, b) => rank.get(a) - rank.get(b) || (a.km ?? 0) - (b.km ?? 0));
}

// 服務區與休息站本身就有公廁；交流道旁的站只看該站的建檔資料
export const roadToilet = i => !i.name.includes('交流道') || !!i.s?.toilet;

// 國道清單（direct 只留直營站，否則連同沒有直營站的服務區與休息站）：北上依行車順序由南往北排，其餘由里程小到大
export function freewayList(items, stations, { road, dir, direct }) {
  const by = new Map(stations.map(s => [s.id, s]));
  return items.map(i => ({ ...i, s: by.get(i.station) }))
    .filter(i => (!road || i.road === +road) && (!dir || i.dir === dir || i.dir === '雙向') && (i.s || (!direct && i.other)))
    .sort((a, b) => a.road - b.road || (dir === '北上' ? b.km - a.km : a.km - b.km));
}

export const formatKm = km => km < 1 ? `${Math.round(km * 1000 / 10) * 10} 公尺` : `${km < 10 ? km.toFixed(1) : Math.round(km)} 公里`;

// 官方座標可能偏到隔壁巷子，導航改用站名＋地址；括號備註和第二個門牌會干擾搜尋，先去掉
export function navUrl(s) {
  const base = s.name.replace(/[(（].*$/, ''), name = /站$/.test(base) ? base : base + '站';
  const address = s.address.replace(/[(（及、,，].*$/, '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).trim();
  return mapsUrl(`台灣中油${name} ${address}`);
}
const mapsUrl = to => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}&travelmode=driving`;
// 休息站的座標取自公廁位置，南下、北上分開，直接用座標才不會導到對向
export const restNavUrl = i => mapsUrl(`${i.lat},${i.lng}`);
