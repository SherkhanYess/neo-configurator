// Посещения сайта для инфоцентра: сколько визитов пришло из каждого источника спроса.
//
// Источник — так же, как в коде обращения (src/catalog/lib/leadCode.js, entryCode) и в хабе
// (neo-diamond-hub, _shared/inquiry.js, ENTRIES): instagram / tiktok / 2gis / none. Поэтому
// визиты ложатся на те же конвертеры «Сайт-каталог» / «Гайд-каталог», что и сделки с сайта.
// Визит с открытым гидом — «Гайд-каталог», остальные — «Сайт-каталог».
import { entryCode } from '../../src/catalog/lib/leadCode.js';

const SOURCE_OF_ENTRY = { ib: 'instagram', is: 'instagram', ip: 'instagram', ia: 'instagram', tb: 'tiktok', ta: 'tiktok', gs: '2gis' };

/** «instagram / bio» (ключ дневной сводки, stats.js utmKey) → источник хаба. */
export function hubSourceOf(utmKey) {
  if (!utmKey || utmKey === 'Прямой заход') return 'none';
  const [utm_source, utm_medium = ''] = String(utmKey).split(' / ');
  return SOURCE_OF_ENTRY[entryCode({ utm_source, utm_medium })] ?? 'none';
}

/** Сводка дня (rollUp) → { instagram: { sessions, guide }, … }: визиты и визиты с гидом. */
export function visitsOfDay(rollup) {
  const out = {};
  for (const [key, core] of Object.entries(rollup?.bySource ?? {})) {
    const src = hubSourceOf(key);
    if (!out[src]) out[src] = { sessions: 0, guide: 0 };
    out[src].sessions += core?.sessions ?? 0;
    out[src].guide += core?.funnel?.guide_open ?? 0;
  }
  return out;
}
