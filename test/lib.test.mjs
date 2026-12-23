import test from 'node:test';
import { current, expected } from '../scripts/stamp.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { distanceKm, taipeiMinutes, status, formatKm, toiletText, freewayList, sortStations, navUrl, roadToilet, taipeiDay, splitAddress, formatPhone, search, countyList, roadAlias } from '../lib.js';
const s = { active: true, hours: '07:00-21:00', fuels: ['95'], self: false };
test('台北車站到台中車站直線約 131 公里', () => assert.ok(Math.abs(distanceKm({ lat: 25.0478, lng: 121.517 }, { lat: 24.1371, lng: 120.6869 }) - 131) < 2));
test('UTC 換算台灣時間', () => assert.equal(taipeiMinutes(new Date('2026-12-23T16:30:00Z')), 30));
test('營業時間邊界', () => {
  assert.equal(status(s, 419).open, false); assert.equal(status(s, 420).open, true);
  assert.deepEqual(status(s, 1200), { open: true, soon: true, label: '60 分後打烊', hours: '07:00–21:00' }); assert.equal(status(s, 1199).label, '營業中'); assert.equal(status(s, 1259).open, true); assert.equal(status(s, 1260).open, false);
});
test('全天、跨夜、未營業、不明', () => {
  assert.equal(status({ ...s, hours: '00:00-24:00' }, 1439).hours, '24 小時');
  const n = { ...s, hours: '18:00-02:00' }; assert.equal(status(n, 60).open, true); assert.equal(status(n, 600).open, false);
  assert.equal(status({ ...s, active: false }, 600).open, false); assert.equal(status({ ...s, hours: '' }, 600).open, null);
});
test('距離格式', () => { assert.equal(formatKm(.434), '430 公尺'); assert.equal(formatKm(3.24), '3.2 公里'); assert.equal(formatKm(12.6), '13 公里'); });
test('正式資料的營業時間都能判讀', () => { const d = JSON.parse(readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8')).stations; assert.ok(d.length > 400); assert.ok(d.every(x => status(x, 600).open !== null)); });

import { matchToilets } from '../scripts/toilets.mjs';
const H = 'county,areacode,village,number,name,address,administration,latitude,longitude,grade,type2,type,exec,diaper\n';
const st = [{ id: 'A', name: '鶯歌站', address: '新北市鶯歌區文化路152號', lat: 24.9504, lng: 121.3522 }];
const row = (name, addr, lat, type, exec = '') => `65000,1,里,1,${name},"${addr}",管理,${lat},121.3522,特優級,商業營業場所,${type},${exec},0\n`;
test('廁所：同站多筆合併', () => {
  const m = matchToilets(st, H + row('中油鶯歌加油站-男廁', '新北市鶯歌區南靖里文化路152號', 24.9507, '男廁所') + row('中油鶯歌加油站-無障礙', '同上', 24.9507, '無障礙廁所'));
  assert.deepEqual([...m.matched.get('A')], ['男廁所', '無障礙廁所']); assert.equal(toiletText({ toilet: [...m.matched.get('A')] }), '有廁所（無障礙）');
});
test('廁所：其他品牌、非加油站、太遠的同名站不算', () => {
  for (const r of [row('全國鶯歌加油站-男廁', 'x', 24.9504, '男廁所'), row('鶯歌公園', 'x', 24.9504, '男廁所'), row('中油鶯歌加油站', 'x', 24.97, '男廁所')]) assert.equal(matchToilets(st, H + r).matched.size, 0);
  assert.match(toiletText({}), /未查到/);
});
test('廁所：欄位改名時中止', () => assert.throws(() => matchToilets(st, 'a,b\n1,2\n'), /缺少欄位/));
test('廁所：座標偏差時，門牌相符的站優先於較近的同名站', () => {
  const two = [{ id: 'X', name: '大林站', address: '嘉義縣大林鎮民生路1號', lat: 24.9504, lng: 121.3522 }, { id: 'Y', name: '大林中正路站', address: '嘉義縣大林鎮中正路801號', lat: 24.965, lng: 121.3522 }];
  assert.deepEqual([...matchToilets(two, H + row('中油大林中正路站-男廁', '嘉義縣大林鎮三村里中正路801號', 24.9507, '男廁所')).matched.keys()], ['Y']);
});
const load = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
test('國道清單與中油直營資料一致', () => {
  const st = load('stations.json').stations, fw = load('freeways.json').items, all = freewayList(fw, st, {});
  assert.ok(all.every(i => !!i.s === !!i.station));
  assert.deepEqual(st.filter(s => s.freeway).map(s => s.id).sort(), fw.map(i => i.station).filter(Boolean).sort());
});
test('國道方向：北上由南往北，並包含雙向', () => {
  const r = freewayList(load('freeways.json').items, load('stations.json').stations, { road: '3', dir: '北上', direct: true });
  assert.deepEqual(r.map(i => i.km), [363, 320, 276, 231, 172, 77]); assert.ok(r.every(i => i.dir !== '南下'));
});
test('地址沒有重複縣市或多餘空白', () => assert.ok(load('stations.json').stations.every(s => !/\s|　/.test(s.address) && s.address.replaceAll('臺', '台').split(s.county).length === 2)));
test('排序：營業中優先，再由近到遠', () => {
  const m = (id, km, hours, active = true) => ({ id, km, hours, active });
  const l = [m('遠開', 9, '00:00-24:00'), m('近關', 1, '07:00-21:00'), m('近開', 3, '00:00-24:00'), m('停', .5, '00:00-24:00', false)];
  assert.deepEqual(sortStations(l, 1380).map(x => x.id), ['近開', '遠開', '停', '近關']);
  assert.deepEqual(sortStations(l.map(({ km, ...x }) => x), 1380).map(x => x.id), ['遠開', '近開', '近關', '停']);
});
test('國道廁所：服務區一定有，交流道看建檔資料', () => {
  assert.ok(roadToilet({ name: '關西服務區' })); assert.ok(!roadToilet({ name: '某交流道', s: {} })); assert.ok(roadToilet({ name: '某交流道', s: { toilet: ['男廁所'] } }));
});
test('導航用站名＋地址，去掉備註並轉半形數字', () => {
  const dest = s => new URL(navUrl(s)).searchParams.get('destination');
  assert.equal(dest({ name: '木柵站', address: '台北市文山區木柵路三段2號' }), '台灣中油木柵站 台北市文山區木柵路三段2號');
  assert.equal(dest({ name: '重陽路', address: '新北市三重區忠孝路一段１號(備註)' }), '台灣中油重陽路站 新北市三重區忠孝路一段1號');
});
test('導航只取第一個門牌', () => {
  assert.match(decodeURIComponent(navUrl({ name: '環河南路站', address: '台北市萬華區環河南路二段274之2及177之1(備註)' })), /環河南路二段274之2&/);
});

const all = JSON.parse(readFileSync(new URL('../data/stations.json', import.meta.url))).stations;
const fw = JSON.parse(readFileSync(new URL('../data/freeways.json', import.meta.url))).items;
const at = (name, day, time, county = '') => { const x = all.find(y => y.name === name && y.county.includes(county)), [h, m] = time.split(':'); return status(x, h * 60 + +m, day); };
test('13 站特殊營業日與時段', () => {
  // [站名, 星期, 時間, 是否營業, 縣市]
  for (const [n, d, t, open, c] of [
    ['五股工業區站', 0, '08:00', false], ['五股工業區站', 0, '10:00', true], ['五股工業區站', 0, '18:30', false], ['五股工業區站', 1, '08:00', true],
    ['三條崙站', 1, '10:00', true], ['三條崙站', 4, '10:00', true], ['三條崙站', 2, '10:00', false], ['三條崙站', 0, '10:00', false],
    ['喜樹站', 0, '10:00', false], ['喜樹站', 6, '10:00', true],
    ['高雄加工區站', 6, '10:00', false], ['高雄加工區站', 0, '10:00', false], ['高雄加工區站', 5, '10:00', true],
    ['36號碼頭站', 6, '11:00', true], ['36號碼頭站', 0, '13:00', false], ['36號碼頭站', 3, '13:00', true],
    ['楠梓加工區站', 0, '10:00', false], ['楠梓加工區站', 6, '10:00', true], ['蚵仔寮站', 0, '10:00', false], ['蚵仔寮站', 6, '10:00', true],
    ['南寮站', 6, '10:00', false, '高雄'], ['南寮站', 0, '10:00', false, '高雄'], ['南寮站', 1, '10:00', true, '高雄'],
    ['七美站', 6, '10:00', false], ['七美站', 0, '10:00', true], ['望安站', 6, '10:00', false], ['望安站', 0, '10:00', true],
    ['外垵站', 0, '10:00', false], ['外垵站', 6, '18:00', true], ['外垵站', 5, '18:00', false],
    ['東河站', 3, '12:30', false], ['東河站', 3, '13:00', true], ['泰源站', 3, '13:15', false], ['泰源站', 3, '13:30', true],
  ]) assert.equal(at(n, d, t, c).open, open, `${n} 星期${d} ${t}`);
  assert.equal(at('喜樹站', 0, '10:00').label, '今日公休'); assert.equal(at('東河站', 3, '11:30').label, '30 分後休息');
});
test('備註提到公休或營業日的站都有對應規則，資料更新後出現新寫法會在這裡失敗', () => {
  const differs = x => [0, 1, 2, 3, 4, 5, 6].some(d => [...Array(96).keys()].some(q => status({ ...x, active: true }, q * 15, d).open !== status({ ...x, active: true }, q * 15).open));
  const noted = all.filter(x => /暫停營業|營業時間|營業至/.test(splitAddress(x.address).note));
  assert.equal(noted.length, 13); assert.deepEqual(noted.filter(x => !differs(x)).map(x => x.name), []);
  assert.equal(all.filter(differs).length, 13);
});
test('台灣星期、地址備註、電話格式', () => {
  assert.equal(taipeiDay(new Date('2026-12-26T16:30:00Z')), 0);
  assert.deepEqual(splitAddress('經五路125號(備註：週日暫停營業(含連續假日))'), { address: '經五路125號', note: '週日暫停營業（含連續假日）' });
  assert.deepEqual(splitAddress('環河南路(柴油7:00~22:00))'), { address: '環河南路', note: '柴油7:00~22:00' });
  assert.equal(formatPhone('(049)2855160'), '049-2855160');
});
test('關鍵字搜尋', () => {
  const find = q => all.filter(x => search(x, q)).map(x => x.name);
  assert.deepEqual(find('木柵站'), ['木柵站']); assert.deepEqual(find('臺北市 木柵路3段'), ['木柵站']);
  assert.ok(find('日月潭').includes('日月潭站')); assert.equal(find('').length, 626); assert.equal(find('沒有這個地方').length, 0);
});
test('搜尋縣市名的站數與選單一致', () => {
  for (const c of new Set(all.map(x => x.county))) {
    const n = f => all.filter(f).length, short = c.slice(0, 2);
    assert.equal(n(x => search(x, c)), n(x => x.county === c), c);
    assert.equal(n(x => search(x, short)), n(x => x.county.startsWith(short)), short);
  }
  assert.deepEqual(all.filter(x => search(x, '基隆路')).map(x => x.name), ['基隆路站']);
});
test('搜尋不比對備註、可加中油兩字；縣市由北到南', () => {
  const find = q => all.filter(x => search(x, q)).map(x => x.name);
  assert.deepEqual(find('中油木柵站'), ['木柵站']); assert.deepEqual(find('台灣中油 木柵站'), ['木柵站']);
  assert.equal(find('24小時').length, 0); assert.equal(find('自助').length, 0); assert.equal(find('中油').length, 626);
  const c = countyList(all);
  assert.equal(c.length, new Set(all.map(x => x.county)).size); assert.deepEqual(c.slice(0, 4), ['基隆市', '台北市', '新北市', '桃園市']); assert.equal(c.at(-1), '澎湖縣');
});
test('又遠又快打烊的站排在其他營業中的站後面', () => {
  const mk = (id, km, hours) => ({ id, km, hours, active: true, address: '' });
  const l = [mk('遠快打烊', 20, '07:00-18:00'), mk('近快打烊', 19.9, '07:00-18:00'), mk('更遠營業', 80, '07:00-21:00'), mk('近已打烊', 1, '07:00-16:00')];
  assert.deepEqual(sortStations(l, 17 * 60 + 1).map(x => x.id), ['近快打烊', '更遠營業', '遠快打烊', '近已打烊']);
  assert.deepEqual(sortStations(l, 16 * 60 + 59).map(x => x.id), ['近快打烊', '遠快打烊', '更遠營業', '近已打烊']);
});
test('搜尋接受常見說法：加油站、電話、國道與休息站', () => {
  const alias = new Map(fw.filter(i => i.station).map(i => [i.station, roadAlias(i)]));
  const find = q => all.filter(x => search(x, q, alias.get(x.id))).map(x => x.name);
  assert.deepEqual(find('木柵加油站'), find('木柵')); assert.deepEqual(find('日月潭 加油'), ['日月潭站']);
  assert.deepEqual(find('049-2855160'), ['日月潭站']); assert.deepEqual(find('0492855160'), ['日月潭站']);
  assert.deepEqual(find('關西休息站'), ['關西服務區站']);
  assert.equal(find('國道3號').length, 7); assert.deepEqual(find('國3'), find('國道三號')); assert.equal(find('國道').length, 18);
});
test('sw.js 的版本與檔案內容一致（不一致時執行 node scripts/stamp.mjs）', () => assert.equal(current(), expected()));
test('國道服務區的站在任何入口都顯示有廁所', () => {
  for (const i of fw.filter(i => i.station && i.name.endsWith('服務區'))) assert.match(toiletText(all.find(x => x.id === i.station)), /^有廁所/, i.name);
});
test('關西與新營南下服務區站有無障礙廁所', () => {
  for (const n of ['關西服務區站', '新營服務區南下站']) assert.match(toiletText(all.find(x => x.name.replace(/[()（）]/g, '') === n)), /無障礙/, n);
});
test('國道清單包含沒有直營站的休息站，且都有位置與廁所', () => {
  const all = freewayList(fw, load('stations.json').stations, { road: '3', dir: '南下' });
  assert.deepEqual(all.map(i => i.km), [77, 96, 134, 172, 231, 276, 320, 350, 363]);
  for (const i of fw.filter(i => !i.station)) assert.ok(i.lat > 22 && i.lng > 120 && i.toilet.length && i.other, i.name);
});
test('南下、北上分開的休息站，南下在西側', () => {
  for (const n of ['湖口服務區', '泰安服務區', '西湖服務區', '新化休息站']) {
    const [s, b] = ['南下', '北上'].map(d => fw.find(i => i.name === n && i.dir === d));
    assert.ok(s.lng < b.lng, n);
  }
});
test('路線選單的每個選項都有資料，且涵蓋所有單向的站', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), st = load('stations.json').stations;
  const opts = [...html.match(/<select id="road">.*?<\/select>/)[0].matchAll(/value="(\d)([^"]*)"/g)], seen = new Set();
  for (const [, road, dir] of opts) {
    const l = freewayList(fw, st, { road, dir });
    assert.ok(l.length, road + dir); l.forEach(i => seen.add(i.road + i.name + i.dir));
  }
  assert.equal(seen.size, fw.length);
});
