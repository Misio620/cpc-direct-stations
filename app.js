import { distanceKm, taipeiMinutes, status, formatKm, navUrl, toiletText, freewayList, sortStations, roadToilet, taipeiDay, splitAddress, wide, formatPhone, search, countyList, roadAlias, restNavUrl } from './lib.js';
const $ = id => document.getElementById(id);
const PAGE = 20;
let jump = false; // 國道清單下次更新時要停在最近的站
let freeways = [], alias = new Map(), drawn = [];
let stations = [], here = null, hasToilets = false, shown = PAGE, current = [];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function telLink(s) {
  const a = el('a', 'tel'), NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02z');
  svg.append(path);
  a.href = 'tel:' + s.phone.replace(/[^\d+]/g, '');
  a.setAttribute('aria-label', `打電話給${s.name} ${formatPhone(s.phone)}`);
  a.append(svg, el('span', '', formatPhone(s.phone)));
  return a;
}

const lampClass = st => 'lamp ' + (st.open === null ? 'sub' : st.soon ? 'soon' : st.open ? 'good' : 'bad');

// where 是國道項目，附近清單不會傳
function card(s, now, where, nearest = false) {
  const li = el('li'), top = el('div', 'top'), st = status(s, now, taipeiDay()), { address, note } = splitAddress(s.address);
  const name = el('div'), title = el('div', 'title'), state = el('div', 'state');
  title.append(el('h2', '', wide(s.name)));
  if (where) title.append(el('span', 'where', roadText(where)));
  name.append(title);
  if (here) name.append(kmText(s, nearest));
  state.append(el('div', lampClass(st), st.label), el('div', 'hours', st.hours));
  top.append(name, state);
  const fuels = el('div', 'fuels');
  fuels.append(...s.fuels.map(x => el('span', '', x)));
  const go = el('a', 'go', '導航');
  go.href = navUrl(s); go.target = '_blank'; go.rel = 'noopener';
  go.setAttribute('aria-label', `導航到${s.name}`);
  li.append(top);
  const facts = el('p', 'facts');
  if (where && !s.toilet && roadToilet(where)) facts.append(el('span', 'yes', '有廁所'));
  else if (hasToilets) facts.append(el('span', s.toilet ? 'yes' : 'unknown', toiletText(s)));
  facts.append(el('span', s.self ? 'yes' : 'no', s.self ? '有自助加油' : '無自助加油'));
  const place = el('p', '', address);
  if (note) place.append(el('span', 'note', `（${note}）`));
  li.append(fuels, facts, place);
  const act = el('div', 'act');
  act.append(telLink(s), go);
  li.append(act);
  return li;
}

// 沒有直營站的服務區與休息站：只留找廁所、休息需要的資訊
function restCard(i, nearest) {
  const li = el('li'), title = el('div', 'title'), facts = el('p', 'facts'), act = el('div', 'act facts'), go = el('a', 'go', '導航');
  title.append(el('h2', '', i.name), el('span', 'where', roadText(i)));
  li.append(title);
  if (here) li.append(kmText(i, nearest));
  facts.append(el('span', i.toilet ? 'yes' : 'unknown', toiletText(i)));
  go.href = restNavUrl(i); go.target = '_blank'; go.rel = 'noopener';
  go.setAttribute('aria-label', `導航到${i.name}${i.dir}`);
  // 加油資訊與導航同一列，導航和直營站一樣在右下角
  act.append(i.other === '沒有加油站' ? el('span', 'no', i.other) : el('span', 'sub', /中油/.test(i.other) ? '中油加盟站' : i.other), go);
  li.append(facts, act);
  return li;
}
const kmText = (s, nearest) => el('div', nearest ? 'km nearest' : 'km', `${nearest ? '離你最近・' : '離你 '}${formatKm(distanceKm(here, s))}`);

const roadText = i => `國${i.road}・${i.km}K・${i.dir}`;

const find = s => search(s, keyword(), alias.get(s.id));
const keyword = () => $('q').value.trim();
const countText = (area, n) => n ? `${area}${keyword() && `「${keyword()}」`}共 ${n} 站`
  : keyword() ? `${area}找不到「${keyword()}」` : `${area}沒有直營站。`;

// 只在目前範圍找不到、但全台有時，提供一鍵放寬
function offerWide(found) {
  const n = !found && keyword() ? stations.filter(s => find(s)).length : 0;
  $('wide').hidden = !n;
  $('wide').textContent = `全台有 ${n} 站，改看全台`;
}

// 站和順序都沒變時只更新營業狀態，不重建清單：不卡頓，也不會打斷正在操作的連結
let drawnKey = '';
function draw(list, now, make) {
  const key = `${$('freeway').checked}|${here?.lat},${here?.lng}|${$('road').value}${$('dir').value}`, box = $('list');
  if (key === drawnKey && list.length === drawn.length && list.every((s, n) => s === drawn[n])) {
    list.forEach((s, n) => {
      if (!s.id) return;
      const st = status(s, now, taipeiDay()), lamp = box.children[n].querySelector('.lamp');
      if (lamp.textContent === st.label && lamp.nextSibling.textContent === st.hours) return;
      lamp.className = lampClass(st); lamp.textContent = st.label; lamp.nextSibling.textContent = st.hours;
    });
    return;
  }
  const focus = box.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
  box.replaceChildren(...list.map((_, n) => make(n)));
  drawn = [...list]; drawnKey = key;
  if (focus) [...box.querySelectorAll('a')].find(a => a.getAttribute('aria-label') === focus)?.focus({ preventScroll: true });
}

function renderRoad() {
  const now = taipeiMinutes(), list = freewayList(freeways, stations, { road: $('road').value, dir: $('dir').value })
    .filter(i => i.s ? find(i.s) : search(restOf(i), keyword(), roadAlias(i)));
  // 站數只算直營站；清單裡只有休息站時，說明沒有直營站
  const direct = list.filter(i => i.s).length;
  $('count').textContent = list.length ? (direct ? `直營共 ${direct} 站` : '沒有直營站')
    : countText(($('road').value ? `國道 ${$('road').value} 號` : '國道') + $('dir').value, 0);
  offerWide(list.length);
  // 依里程排時，標出最近的站，才看得出哪些站在前方
  const km = i => distanceKm(here, i.s ?? i), near = here && list.length > 1 ? list.reduce((a, b) => km(b) < km(a) ? b : a) : null;
  draw(list.map(i => i.s ?? restOf(i)), now, n => list[n].s ? card(list[n].s, now, list[n], list[n] === near) : restCard(list[n], list[n] === near));
  // 選好路線後停在最近的站：往下是接下來的站，往上是前面的站
  if (jump && near && $('road').value) {
    const at = list.indexOf(near);
    if (at) scrollTo(0, $('list').children[at].getBoundingClientRect().top + scrollY - document.querySelector('.filters').offsetHeight);
  }
  if (here) jump = false;
  current = []; watchEnd();
}

// 休息站沒有站代號；同一處固定回傳同一個物件，清單才不會每分鐘重建
const rests = new Map();
function restOf(i) {
  const k = i.road + i.name + i.dir;
  if (!rests.has(k)) rests.set(k, { name: i.name, county: '', district: '', address: '', phone: '' });
  return rests.get(k);
}

function render() {
  if (!stations.length) return;
  const road = $('freeway').checked;
  document.querySelectorAll('.near').forEach(e => { e.hidden = road; });
  document.querySelectorAll('.road').forEach(e => { e.hidden = !road; });
  if (road) return renderRoad();
  const county = $('county').value, district = $('district').value, area = county + district, now = taipeiMinutes();
  let found = stations.filter(s => (!county || s.county === county) && (!district || s.district === district) && find(s));
  if (here) for (const s of found) s.km = distanceKm(here, s);
  current = sortStations(found, now, taipeiDay());
  $('count').textContent = countText(area || '全台', found.length);
  offerWide(found.length);
  const page = current.slice(0, shown);
  draw(page, now, n => card(page[n], now));
  watchEnd();
}

// 快滑到清單底部時接著載入下一批；重新 observe 是為了在底部仍可見時再觸發一次
const nearEnd = new IntersectionObserver(e => {
  if (!e.at(-1).isIntersecting) return;
  const next = current.slice(shown, shown + PAGE);
  $('list').append(...next.map(s => card(s, taipeiMinutes())));
  drawn.push(...next);
  shown += PAGE;
  watchEnd();
}, { rootMargin: '800px' });
function watchEnd() {
  nearEnd.disconnect();
  $('more').hidden = current.length <= shown;
  if (!$('more').hidden) nearEnd.observe($('more'));
}

// 狀態文字放在按鈕左邊，空間小：| 是允許換行的位置
function say(text, rough = false) {
  $('message').textContent = text.replace(/\|/g, '\u200b');
  $('message').classList.toggle('rough', rough);
}

// 手機剛定位時常先給粗略位置，所以持續收 GPS，誤差降到 20 公尺內或滿 15 秒才停
// 按鈕只在「定位中」閃爍；拿到可用位置就停，之後的微調在背景進行
let stopWatch = null, fixedAt = 0;
function locate() {
  if (!navigator.geolocation) { say('不支援|定位'); return; }
  stopWatch?.();
  let best = Infinity, watch;
  const stop = () => { navigator.geolocation.clearWatch(watch); clearTimeout(timer); stopWatch = null; $('locate').disabled = false; };
  const timer = setTimeout(() => { stop(); if (best === Infinity) fail({ code: 3 }); else if (best > 1000) say('位置不準', true); }, 15000);
  const fail = e => {
    say(e.code === 1 ? '未開啟|定位' : here ? '沿用|上次位置' : '定位失敗', true);
    render();
  };
  say('定位中…');
  $('locate').disabled = true;
  stopWatch = stop;
  watch = navigator.geolocation.watchPosition(p => {
    const { latitude: lat, longitude: lng, accuracy } = p.coords;
    if (accuracy >= best) return;
    const moved = best === Infinity || distanceKm(here, { lat, lng }) > .03;
    // 開了一段路再回來時清單會重排，回到最上面看最近的站
    if (here && distanceKm(here, { lat, lng }) > 1) { scrollTo(0, 0); jump = true; }
    best = accuracy; fixedAt = Date.now();
    here = moved ? { lat, lng } : here;
    // 誤差 1 公里內不太影響找加油站；超過時排序可能不對，才提醒
    if (accuracy <= 1000) { say('已定位'); $('locate').disabled = false; }
    if (moved) render();
    if (accuracy <= 20) stop();
  }, e => {
    if (e.code !== 1 && best !== Infinity) return;
    stop(); fail(e);
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
}

// 換條件後回到清單最上面
function change(fn) { fn(); shown = PAGE; scrollTo(0, 0); render(); }
$('county').onchange = () => change(() => {
  const c = $('county').value, names = new Set(stations.filter(s => s.county === c).map(s => s.district));
  $('district').replaceChildren(new Option('全部', ''), ...[...names].map(d => new Option(d, d)));
  $('district').disabled = !c;
});
$('district').onchange = () => change(() => {});
$('road').onchange = () => {
  // 國道 6 號是東西向，其餘是南北向
  const dirs = $('road').value === '6' ? ['東行', '西行'] : ['南下', '北上'], old = $('dir').value;
  $('dir').replaceChildren(new Option('全部', ''), ...dirs.map(d => new Option(d, d)));
  if (dirs.includes(old)) $('dir').value = old;
  change(() => { jump = true; });
};
$('dir').onchange = () => change(() => { jump = true; });
// 注音選字途中先不搜尋，選完字才更新
$('q').oninput = e => { if (!e.isComposing) change(() => {}); };
$('q').addEventListener('compositionend', () => change(() => {}));
$('q').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) $('q').blur(); };
$('freeway').onchange = () => change(() => { jump = true; });
$('wide').onclick = () => { $('freeway').checked = false; $('county').value = ''; $('county').onchange(); };
$('info').onclick = () => $('about').showModal();
$('about').onclick = e => { if (e.target === $('about')) $('about').close(); };
$('locate').onclick = locate;
// 從導航切回來時，營業狀態與位置都要更新
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  render();
  if (here && Date.now() - fixedAt > 60000) locate();
});
setInterval(render, 60000);

// 已允許定位的人：定位和資料同時進行，並先等位置（最多 1.5 秒），不要先閃過一份沒排序的清單
const allowed = (await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null))?.state === 'granted';
if (allowed) locate();
try {
  const [d, w] = await Promise.all(['data/stations.json', 'data/freeways.json'].map(async u => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }));
  freeways = w.items;
  for (const i of freeways) if (i.station) alias.set(i.station, roadAlias(i));
  stations = d.stations;
  hasToilets = d.hasToilets;
  $('updated').textContent = `（${d.updated}）`;
  for (const c of countyList(stations)) $('county').append(new Option(c, c));
  if (!allowed) { render(); locate(); }
  else if (here || !stopWatch) render();
  else setTimeout(() => { if (!here) render(); }, 1500);
} catch (e) {
  console.error(e);
  $('count').textContent = '加油站資料載入失敗，請檢查網路後重新整理。';
  say('');
}
// 閒置時先備好搜尋用的文字，第一次打字就不卡
setTimeout(() => { for (const s of stations) search(s, '站', alias.get(s.id)); }, 2000);
// 新版下載完成時：還沒開始操作就直接換上；已經在操作就顯示按鈕，不打斷使用
if ('serviceWorker' in navigator) {
  let old = !!navigator.serviceWorker.controller, used = false;
  for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { used = true; }, { once: true, passive: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!old) { old = true; return; }
    if (used) $('update').hidden = false; else location.reload();
  });
  $('update').onclick = () => location.reload();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => {
  // App 常駐在背景時，切回來也檢查新版
  document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
}).catch(() => {});
