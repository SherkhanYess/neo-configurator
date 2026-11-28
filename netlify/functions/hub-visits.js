// GET /api/hub-visits?from=YYYY-MM-DD&to=YYYY-MM-DD — посещения сайта по дням и источникам для
// инфоцентра (Маркетинг → Конвертеры, столбец «Посещения»). Заголовок x-site-key = HUB_SITE_KEY
// (тот же ключ, что у хаба). Отдаёт только числа визитов — без людей и событий.
import { getStore } from '@netlify/blobs';
import { dayStats, daysBetween } from './stats.js';
import { visitsOfDay } from '../lib/visits.js';

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');
const MAX_DAYS = 92;

function safeEqual(a, b) {
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export default async (req, context) => {
  const key = process.env.HUB_SITE_KEY ?? '';
  if (!key || !safeEqual(req.headers.get('x-site-key') ?? '', key)) return new Response('unauthorized', { status: 401 });
  const url = new URL(req.url);
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  if (!isDay(from) || !isDay(to) || from > to) return Response.json({ ok: false, error: 'range' }, { status: 400 });
  const days = daysBetween(from, to);
  if (days.length > MAX_DAYS) return Response.json({ ok: false, error: 'range' }, { status: 400 });

  const store = getStore({ name: 'nd-events', context });
  const rollups = getStore({ name: 'nd-rollups', context });
  const out = {};
  for (let i = 0; i < days.length; i += 10) {
    const chunk = days.slice(i, i + 10);
    const res = await Promise.all(chunk.map((d) => dayStats(store, rollups, d).catch(() => null)));
    chunk.forEach((d, j) => { if (res[j]) out[d] = visitsOfDay(res[j]); });
  }
  return Response.json({ ok: true, days: out });
};
