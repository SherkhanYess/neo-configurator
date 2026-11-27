// «Нажали» и «написали на самом деле» (lib/waReal.js, stats.js addWhatsApp).
import { pageOf, waClickOf, waSummary } from '../netlify/lib/waReal.js';
import { rollUp, mergeDays, addWhatsApp, publicDay } from '../netlify/functions/stats.js';

let ok = 0, fail = 0;
const is = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { console.log('  ok ', name); ok++; }
  else { console.log('  FAIL', name, '\n    получено:', g, '\n    ожидали :', w); fail++; }
};

const ev = (key, visitorId, type, code, extra = {}) => ({
  _key: key, event: 'wa_click', sessionId: `s-${visitorId}`, visitorId, ts: 1, path: '/', utm: {},
  props: { type, code, city: 'Алматы' }, ...extra,
});

console.log('\nстраница по коду:');
is('модель', pageOf('[T·ib-ОБ·m]'), 'm');
is('без кода — прочее', pageOf(null), 'o');

console.log('\nсводка:');
const clicks = [
  ev('k1', 'a', 'price', '[T·ib-ОБ·m]'), ev('k2', 'a', 'price', '[T·ib-ОБ·m]'),
  ev('k3', 'b', 'price', '[T·dd-ОБ·m]'), ev('k4', 'c', 'help', '[T·dd-ПД·f]'),
].map(waClickOf);
const s = waSummary(clicks, new Map([['k2', 101], ['k4', 102]]));
is('люди, нажатия, написали', [s.clicked, s.clicks, s.wrote], [3, 4, 2]);
is('по кнопкам', s.byButton, [
  { type: 'price', page: 'm', clicks: 3, clicked: 2, wrote: 1 },
  { type: 'help', page: 'f', clicks: 1, clicked: 1, wrote: 1 },
]);
is('хаб не ответил — написали неизвестно', waSummary(clicks, null).wrote, null);

console.log('\nчерез сводки дней:');
const day = rollUp('2026-11-27', [
  ev('k1', 'a', 'price', '[T·ib-ОБ·m]', { utm: { utm_source: 'instagram', utm_medium: 'bio' } }),
  ev('k3', 'b', 'price', '[T·dd-ОБ·m]'),
]);
is('день без списков в ответе', 'waClicks' in publicDay(day), false);
const total = await addWhatsApp(mergeDays([day]), '2026-11-27', '2026-11-27', { leadOf: new Map([['k1', 7]]), deals: { total: 3, byTime: 1 } });
is('итог', [total.whatsapp.clicked, total.whatsapp.wrote, total.whatsapp.hub.total, 'waClicks' in total], [2, 1, 3, false]);
is('по источнику', total.bySource['instagram / bio'].whatsapp.wrote, 1);

console.log(`\n${ok} ok, ${fail} fail`);
if (fail) process.exit(1);
