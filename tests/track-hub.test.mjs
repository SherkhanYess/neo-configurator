// Нажатие WhatsApp → инфоцентр (site-click): тело запроса по договорённости с хабом (миграция 0043).
import { hubClick, HUB_SITE_CLICK_URL } from '../netlify/functions/track.js';

let ok = 0, fail = 0;
const is = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { console.log('  ok ', name); ok++; }
  else { console.log('  FAIL', name, '\n    получено:', g, '\n    ожидали :', w); fail++; }
};

const record = {
  event: 'wa_click', sessionId: 's1', visitorId: 'v1', path: '/product/neo',
  props: { type: 'price', city: 'Астана', code: '[T·ib-ОБ·m]', model: 'Neo' },
  city: 'Astana', ts: 1,
};

console.log('\nтело для site-click:');
is('время сервера, шоурум, код', hubClick('events/2026-11-27/s1/1-ab', record, Date.parse('2026-11-27T10:00:00Z')), {
  id: 'events/2026-11-27/s1/1-ab', at: '2026-11-27T10:00:00.000Z', city: 'Астана', code: '[T·ib-ОБ·m]',
  type: 'price', path: '/product/neo', visitorId: 'v1', sessionId: 's1', geoCity: 'Astana',
});
is('без города и кода — null', hubClick('k', { ...record, props: {} }, 0).city, null);
is('адрес хаба', HUB_SITE_CLICK_URL, 'https://kpsvtmryzzjwtkmlnruy.supabase.co/functions/v1/site-click');

console.log(`\n${ok} ok, ${fail} fail`);
if (fail) process.exit(1);
