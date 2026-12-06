// Netlify Function v2: get-prices
//
// С 06.12.2026 цены общие с витриной taena (владелец: «сделай одинаковые
// сайты»): берём их из её админки. Не ответила за 4 секунды — отдаём то, что
// лежит в своём хранилище, чтобы каталог и конструктор не остались без цен.

import { getStore } from '@netlify/blobs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Content-Type': 'application/json',
};

export default async (req, context) => {
  if (req.method === 'OPTIONS') {
    return new Response('', { status: 204, headers: CORS });
  }

  try {
    const res = await fetch(SOURCE, { signal: AbortSignal.timeout(4000) });
    const shared = res.ok ? await res.json() : null;
    if (shared?.baseByShank) {
      return new Response(JSON.stringify(shared), {
        status: 200,
        headers: { ...CORS, 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
      });
    }
  } catch (err) {
    console.warn('get-prices: taena недоступна, берём свои цены:', err?.message ?? err);
  }

  try {
    const store = getStore({ name: 'nd-prices', context });
    const raw = await store.get('config');
    const prices = raw ? JSON.parse(raw) : null;
    return new Response(JSON.stringify(prices ?? getDefaultPrices()), { status: 200, headers: CORS });
  } catch (err) {
    console.warn('get-prices blob error (returning defaults):', err);
    return new Response(JSON.stringify(getDefaultPrices()), { status: 200, headers: CORS });
  }
};

const SOURCE = 'https://taena.neodiamond.kz/api/get-prices';

export const config = { path: '/api/get-prices' };

function getDefaultPrices() {
  return {
    baseByShank: {
      'Neo':         200000,
      'Neo Luxe':    250000,
      'Sirius':      220000,
      'Sirius Luxe': 280000,
      'Bezel':       230000,
    },
    casts: {
      halo: 30000,
      bezel: 20000,
    },
    caratPrice:           200000, // per carat ABOVE 1
    purity750surcharge:   20000,
    fancyColorSurcharge:  100000, // per carat, central diamond only
    scatterFancySurcharge: 150000, // flat, per scatter zone (россыпь / хало)
  };
}
