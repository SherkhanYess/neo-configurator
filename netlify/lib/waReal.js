// «Нажали WhatsApp» и «написали на самом деле» для аналитики админки.
//
// Нажатие ещё не обращение: человек открыл WhatsApp и передумал. Настоящее число знает инфоцентр —
// он склеивает нажатие со сделкой amoCRM по коду или по времени (neo-diamond-hub, миграции 0043–0044,
// Edge Function site-click). Здесь: список нажатий из дневных сводок, запрос в хаб, сводка по кнопкам.
// Нажатия, которых хаб ещё не знает (дни до 27.11.2026, сбой связи), досылаются при открытии аналитики.

export const HUB_SITE_CLICK_URL = 'https://kpsvtmryzzjwtkmlnruy.supabase.co/functions/v1/site-click';
const HUB_TIMEOUT_MS = 6000;
const BATCH = 500;

/** Страница по коду обращения: [T·ib-ОБ·m] → m. */
export function pageOf(code) {
  const m = String(code ?? '').match(/·([fmgo])\]$/);
  return m ? m[1] : 'o';
}

/** Нажатие для сводки дня. id — ключ события: он же id нажатия в хабе. */
export function waClickOf(r) {
  return {
    id: r._key,
    at: r.ts,
    person: r.visitorId ?? `s:${r.sessionId}`,
    sessionId: r.sessionId,
    visitorId: r.visitorId ?? null,
    type: r.props?.type ?? 'other',
    page: pageOf(r.props?.code),
    city: r.props?.city ?? null,
    code: r.props?.code ?? null,
    path: r.path ?? null,
    geoCity: r.city ?? null,
  };
}

/**
 * Сводка: люди, нажавшие WhatsApp, и сделки, к которым привели их нажатия; то же по кнопкам.
 * @param {Array} clicks  нажатия из сводок (waClickOf)
 * @param {Map<string, number>|null} leadOf  id нажатия → сделка; null — хаб не ответил
 */
export function waSummary(clicks, leadOf) {
  const groups = new Map();
  const people = new Set();
  const leads = new Set();
  for (const c of clicks) {
    people.add(c.person);
    const lead = leadOf?.get(c.id);
    if (lead) leads.add(lead);
    const k = `${c.type}|${c.page}`;
    if (!groups.has(k)) groups.set(k, { type: c.type, page: c.page, people: new Set(), leads: new Set(), clicks: 0 });
    const g = groups.get(k);
    g.clicks++;
    g.people.add(c.person);
    if (lead) g.leads.add(lead);
  }
  const known = !!leadOf;
  return {
    clicks: clicks.length,
    clicked: people.size,
    wrote: known ? leads.size : null,
    byButton: [...groups.values()]
      .map(g => ({ type: g.type, page: g.page, clicks: g.clicks, clicked: g.people.size, wrote: known ? g.leads.size : null }))
      .sort((a, b) => b.clicked - a.clicked),
  };
}

async function hubFetch(url, init = {}) {
  const key = process.env.HUB_SITE_KEY;
  if (!key) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), HUB_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', 'x-site-key': key }, signal: ctrl.signal });
    if (!res.ok) {
      console.warn('hub site-click', res.status, (await res.text()).slice(0, 200));
      return null;
    }
    return await res.json();
  } catch (err) {
    console.warn('hub site-click failed:', err?.message ?? err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Тело нажатия для хаба (как у живой отправки из track.js). */
export function hubBody(c) {
  return {
    id: c.id, at: new Date(c.at).toISOString(), city: c.city, code: c.code, type: c.type,
    path: c.path, visitorId: c.visitorId, sessionId: c.sessionId, geoCity: c.geoCity,
  };
}

/**
 * Что хаб знает о периоде: id нажатия → сделка и сделки «Сайт-каталог». Незнакомые нажатия досылает.
 * Нет ключа или хаб молчит — null: админка покажет только нажатия.
 */
export async function hubFacts(fromDay, toDay, clicks) {
  const from = `${fromDay}T00:00:00Z`;
  const to = new Date(Date.parse(`${toDay}T00:00:00Z`) + 86400e3).toISOString();
  const r = await hubFetch(`${HUB_SITE_CLICK_URL}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  if (!r?.ok) return null;
  const known = new Set(r.known ?? []);
  const missing = clicks.filter(c => c.id && !known.has(c.id)).map(hubBody);
  for (let i = 0; i < missing.length; i += BATCH) {
    await hubFetch(HUB_SITE_CLICK_URL, { method: 'POST', body: JSON.stringify(missing.slice(i, i + BATCH)) });
  }
  const deals = r.deals ?? [];
  return {
    leadOf: new Map((r.links ?? []).map(l => [l.id, Number(l.lead_id)])),
    deals: { total: deals.length, byTime: deals.filter(d => d.by === 'time').length },
    sent: missing.length,
  };
}
