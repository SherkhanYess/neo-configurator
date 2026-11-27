// Netlify Background Function (до 15 минут): пересчёт дневных сводок аналитики и досылка нажатий
// WhatsApp в инфоцентр.
//
// Когда меняется формат сводок (ROLLUP_VERSION в stats.js), админка пересчитывала бы каждый день
// периода из сырых событий прямо в запросе — тысячи чтений на день, запрос не укладывается по
// времени. Эта функция делает пересчёт заранее, день за днём, и кладёт сводки в кэш; заодно
// отправляет в хаб нажатия, которых он ещё не знает (lib/waReal.js).
//
// POST { from, to } с заголовком x-site-key = HUB_SITE_KEY (тот же ключ, что у хаба).
// Посчитанные дни пропускаются — повторный вызов продолжает с места остановки.

import { getStore } from '@netlify/blobs';
import { dayStats, daysBetween } from './stats.js';
import { hubFacts } from '../lib/waReal.js';

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export default async (req, context) => {
  const key = process.env.HUB_SITE_KEY ?? '';
  if (!key || !safeEqual(req.headers.get('x-site-key') ?? '', key)) return new Response('unauthorized', { status: 401 });
  let body = {};
  try { body = await req.json(); } catch { /* пусто */ }
  if (!isDay(body.from) || !isDay(body.to) || body.from > body.to) return new Response('range', { status: 400 });

  const store = getStore({ name: 'nd-events', context });
  const rollups = getStore({ name: 'nd-rollups', context });
  for (const day of daysBetween(body.from, body.to)) {
    const started = Date.now();
    try {
      const d = await dayStats(store, rollups, day);
      const f = await hubFacts(day, day, d.waClicks ?? []);
      console.log(JSON.stringify({ day, events: d.events, wa: d.waClicks?.length ?? 0, sent: f?.sent ?? null, ms: Date.now() - started }));
    } catch (err) {
      console.error(day, err?.message ?? err);
    }
  }
  return new Response('ok');
};
