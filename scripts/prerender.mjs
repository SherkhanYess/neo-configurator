// Writes real HTML for the catalog's pages after the Vite build.
//
// The catalog is a single-page app: without JavaScript the server returns an
// empty shell, so every crawler — Google's, and the ones behind AI assistants —
// sees a blank page with a title. Ninety products and their prices effectively
// do not exist on the open web.
//
// This emits a static file per route with the facts already in the HTML: the
// name, the price, the specification, and JSON-LD. React clears #root when it
// mounts, so a visitor with JavaScript still gets the app and never sees this
// copy; a crawler without it gets something to read.
//
// Prices are fetched from the live API at build time so the static copy matches
// what the admin last set, falling back to the defaults compiled into the app.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { generateOgCards, generateGuideCards } from './og-cards.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
// Адреса, телефоны и условия берутся из того же файла, что и видимый футер, —
// чтобы текст на странице и разметка для машин не разошлись.
import { HOME_TITLE, ORG, SHOWROOMS, HOURS_NOTE, INSTAGRAM_HANDLE, showroomLine, organizationJsonLd } from '../src/catalog/data/org.js';
import { guidePath, minutesLabel, outlineOf } from '../src/catalog/data/guides.js';
import { guideList } from '../src/catalog/data/guidesDefault.js';
import { mergeProducts, shankSlug as slug } from '../src/catalog/data/models.js';
import { fromPrice as basePrice, wasPrice } from '../src/catalog/data/priceCalc.js';
import { renderSlug, modelShapeIds } from '../src/catalog/data/config.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

// Адрес сайта: витрина taena в корне своего домена. От него — канонические
// ссылки, Open Graph и карта сайта.
const SITE = (process.env.SITE_URL || 'https://taena.neodiamond.kz').replace(/\/$/, '');

// Песочница: отдельный сайт для разработки новой витрины. В поиске ей делать
// нечего — это копия каталога, и в индексе она конкурировала бы с основным
// сайтом за те же запросы, а ассистент мог бы процитировать её вместо него.
const SANDBOX = process.env.IS_SANDBOX === '1';

// ─── data (mirrors src/catalog/data/config.js) ───────────────────────────────
const SHAPES = [
  ['round','Круглый'], ['princess','Принцесса'], ['radiant','Радиант'], ['cushion','Кушон'],
  ['oval','Овал'], ['pear','Груша'], ['heart','Сердце'], ['marquise','Маркиз'],
  ['emerald','Изумруд'], ['asscher','Ашер'],
];
// Модели — [шинка, оправа, имя]: список из админки (loadModels), без связи —
// стартовый из кода. Удалили модель в админке — следующая сборка не делает
// её страниц, превью и строк в каталоге.
const COMBOS = [];
// Имя модели → файл студийного рендера (для OG-превью). У моделей,
// добавленных в админке, рендеров нет — их страницы без своей картинки.
const MODEL_SLUG = {};
const PRICE_FALLBACK = {
  baseByShank: { 'Neo':800000,'Neo Luxe':900000,'Sirius':550000,'Sirius Luxe':650000,'Bezel':550000,'Rise':550000 },
  casts: { halo:150000, bezel:100000 },
};

// Огранки модели: у цельного кольца (RISE) — только те, что есть в 3D.
const shapesOf = (shank, cast) => {
  const own = modelShapeIds(shank, cast);
  return own ? SHAPES.filter(([id]) => own.includes(id)) : SHAPES;
};

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
const money = (n) => `${n.toLocaleString('ru-KZ')} ₸`;

async function loadPrices() {
  try {
    const res = await fetch(`${SITE}/api/get-prices`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(String(res.status));
    const p = await res.json();
    if (!p?.baseByShank) throw new Error('пустой ответ');
    console.log('  цены: получены с', SITE);
    return { ...PRICE_FALLBACK, ...p };
  } catch (e) {
    console.log('  цены: взяты из кода —', e.message);
    return PRICE_FALLBACK;
  }
}

/**
 * Рейтинг и число отзывов из карточки 2ГИС.
 *
 * Репутация у студии есть, но она заперта в 2ГИС: страница маскирует текст от
 * роботов, а robots.txt отдаёт 403, поэтому ассистент, которого спрашивают
 * «а они надёжные», не находит ничего и отвечает, что данных нет. Заголовок и
 * описание вкладки отзывов при этом открыты — оттуда и берём цифры, ставим их
 * на свои страницы со ссылкой на источник.
 *
 * Цифры не зашиты в код, а запрашиваются при каждой сборке: рейтинг меняется,
 * а устаревшая цифра на сайте хуже её отсутствия. Если запрос не удался,
 * функция возвращает null и блок просто не выводится — выдумывать нечего.
 */
async function loadReputation() {
  const url = SHOWROOMS.find(s => /tab\/reviews/.test(s.twogis || ''))?.twogis;
  if (!url) return null;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'GPTBot/1.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const html = await res.text();
    const meta = html.match(/name="description"\s+content="(.*?)"/s)?.[1] ?? '';
    const rating  = meta.match(/Рейтинг\s+([\d.,]+)/)?.[1];
    const ratings = meta.match(/на основе\s+(\d+)\s+оцен/)?.[1];
    const reviews = meta.match(/^(\d+)\s+отзыв/)?.[1];
    if (!rating || !ratings) throw new Error('в описании нет рейтинга');
    const out = { rating: rating.replace('.', ','), ratings: Number(ratings), reviews: Number(reviews ?? 0), url };
    console.log(`  репутация: ${out.rating} на основе ${out.ratings} оценок`);
    return out;
  } catch (e) {
    console.log('  репутация: не получена —', e.message);
    return null;
  }
}

const reputationLine = (r) =>
  `Рейтинг ${r.rating} из 5 в 2ГИС — ${r.ratings} оценок` +
  (r.reviews ? `, ${r.reviews} отзывов` : '');


// Каратность, из которой собран прайс. Базовая цена уже включает 1 карат,
// доплата идёт только сверх него — те же правила, что в src/catalog/data/priceCalc.js.
const CARAT_OPTIONS = [1, 1.5, 2, 3, 4, 5];

const configuredPrice = (prices, shank, cast, carat) =>
  basePrice(prices, shank, cast) + (prices.caratPrice ?? 0) * Math.max(0, carat - 1);

const caratLabel = (c) => `${String(c).replace('.', ',')} ct`;

const GEM_COLORS = [
  ['white', 'Белый'], ['green', 'Зелёный'], ['yellow', 'Жёлтый'], ['pink', 'Розовый'],
  ['blue', 'Синий'], ['ruby', 'Рубин'], ['red', 'Красный'], ['purple', 'Фиолетовый'],
  ['black', 'Чёрный'], ['orange', 'Оранжевый'],
];
const METAL_COLORS = [['white', 'Белое золото'], ['yellow', 'Жёлтое золото'], ['rose', 'Розовое золото']];

/**
 * Ссылка, открывающая украшение с уже выбранными параметрами.
 *
 * Тот же разбор параметров, что делает src/catalog/lib/bookingUrl.js, — это
 * адрес, который ассистент может собрать сам и отдать человеку.
 */
function configuredUrl({ shank, cast, shape, carat, purity = '585', color = 'white', goldColor = 'white' }) {
  const p = new URLSearchParams({
    line: slug(shank), style: cast, shape,
    ct: String(carat), gold: purity, color, goldColor,
  });
  return `${SITE}/booking?${p}`;
}

// ─── page assembly ───────────────────────────────────────────────────────────
function page(shell, { path, title, description, bodyHtml, jsonLd, image, preload = [] }) {
  const url = `${SITE}${path}`;
  const imageTags = image ? [
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
  ] : [];
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="taena" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:locale" content="ru_KZ" />`,
    SANDBOX ? `<meta name="robots" content="noindex, nofollow" />` : '',
    ...imageTags,
    // Главная картинка первого экрана — качается сразу, с высоким приоритетом.
    ...preload.map(href => `<link rel="preload" as="image" href="${esc(href)}" fetchpriority="high" />`),
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : '',
  ].filter(Boolean).join('\n    ');

  return shell
    // Своё описание у каждой страницы — общее из шапки убираем, чтобы не было двух.
    .replace(/\n\s*<meta name="description"[^>]*>/, '')
    .replace(/<title>.*?<\/title>/s, head)
    // React clears #root on mount, so this copy is for crawlers only.
    .replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
}

const organization = organizationJsonLd(SITE);

// Тот же футер, что видит человек, — только разметкой без стилей. Адреса и
// телефоны попадают на каждую страницу обычным текстом: ассистенты читают его
// охотнее, чем разметку, а совпадение одного с другим повышает доверие к обоим.
const footerHtml = (rep) => `
      <hr />
      <h2>Контакты</h2>
      <p>${esc(ORG.name)} — ${esc(ORG.tagline)}.</p>
      <ul>
        ${SHOWROOMS.map(s => [
          `<li>${esc(showroomLine(s))}`,
          `— <a href="tel:${esc(s.phone.replace(/[^+\d]/g, ''))}">${esc(s.phone)}</a>`,
          `(<a href="${esc(s.twogis)}">2ГИС</a>)</li>`,
        ].join(' ')).join('\n        ')}
      </ul>
      <p>${esc(HOURS_NOTE)}.</p>
      ${rep ? `<p><a href="${esc(rep.url)}">${esc(reputationLine(rep))}</a></p>` : ''}
      <p><a href="${esc(ORG.instagram)}">Instagram ${esc(INSTAGRAM_HANDLE)}</a></p>`;

function productJsonLd({ name, price, shapeLabel, path }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    url: `${SITE}${path}`,
    category: 'Помолвочные кольца',
    brand: { '@type': 'Brand', name: 'Neo Diamond' },
    material: 'Золото 585/750, лабораторный бриллиант',
    description: `${name} — кольцо с лабораторным бриллиантом огранки «${shapeLabel}», чистота VVS2/VS1, цвет D/E, огранка IDEAL, сертификат IGI/GIA. Золото 585 или 750 пробы. Изготовление 5–10 календарных дней.`,
    offers: {
      '@type': 'Offer',
      price: String(price),
      priceCurrency: 'KZT',
      availability: 'https://schema.org/InStock',
      url: `${SITE}${path}`,
      priceValidUntil: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10),
      seller: { '@type': 'Organization', name: 'Neo Diamond' },
    },
  };
}

/** Список товаров разметкой: машина получает каталог целиком, а не по одной карточке. */
function itemListJsonLd(prices) {
  const items = [];
  for (const [shank, cast, model] of COMBOS) {
    for (const [shapeId, shapeLabel] of shapesOf(shank, cast)) {
      const path = `/product/${slug(shank)}/${cast}/${shapeId}`;
      items.push({
        '@type': 'ListItem',
        position: items.length + 1,
        item: {
          '@type': 'Product',
          name: `${model} ${shapeLabel}`,
          url: `${SITE}${path}`,
          offers: {
            '@type': 'Offer',
            price: String(basePrice(prices, shank, cast)),
            priceCurrency: 'KZT',
            availability: 'https://schema.org/InStock',
          },
        },
      });
    }
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Каталог помолвочных колец Neo Diamond',
    numberOfItems: items.length,
    itemListElement: items,
  };
}

/**
 * Машиночитаемый каталог.
 *
 * Страница с таблицей отвечает на вопрос «сколько стоит вот это». Файл ниже
 * отвечает на вопрос «сколько будет стоить любая конфигурация»: он отдаёт
 * правила расчёта, а не только готовые числа, и описывает, как собрать ссылку
 * на конкретное украшение. Ассистенту этого достаточно, чтобы назвать цену и
 * сразу дать человеку адрес, по которому она открывается.
 */
function catalogFeed(prices, rep) {
  return {
    организация: {
      название: ORG.name,
      сайт: SITE,
      описание: ORG.description,
      шоурумы: SHOWROOMS.map(s => ({
        город: s.city, адрес: s.streetAddress, ориентир: s.place,
        телефон: s.phone, whatsapp: `https://wa.me/${s.wa}`, карта_2gis: s.twogis,
      })),
      часы: HOURS_NOTE,
      instagram: ORG.instagram,
      поводы: ORG.occasions,
      ...(rep ? { репутация: {
        рейтинг: rep.rating, из: 5, оценок: rep.ratings, отзывов: rep.reviews,
        источник: rep.url,
      } } : {}),
      камни: ORG.stones.map(s => ({ тип: s.type, сертификат: s.cert })),
    },
    валюта: 'KZT',
    обновлено: new Date().toISOString().slice(0, 10),

    правила_расчёта: {
      описание:
        'Базовая цена модели уже включает бриллиант 1 карат и золото 585 пробы. ' +
        'Огранка на цену не влияет. Итог = база модели + доплата за караты сверх одного + надбавки.',
      доплата_за_карат: prices.caratPrice ?? 0,
      формула: 'итог = база + доплата_за_карат * max(0, караты - 1) + надбавки',
      надбавки: {
        золото_750: prices.purity750surcharge ?? 0,
        цветной_центральный_бриллиант_за_карат: prices.fancyColorSurcharge ?? 0,
        цветная_россыпь: prices.scatterFancySurcharge ?? 0,
      },
    },

    опции: {
      караты: CARAT_OPTIONS,
      проба: ['585', '750'],
      цвет_золота: METAL_COLORS.map(([id, label]) => ({ id, название: label })),
      цвет_камня: GEM_COLORS.map(([id, label]) => ({ id, название: label })),
      огранки: SHAPES.map(([id, label]) => ({ id, название: label })),
    },

    модели: COMBOS.map(([shank, cast, model]) => ({
      название: model,
      линия: slug(shank),
      оправа: cast,
      база: basePrice(prices, shank, cast),
      // Скидка из админки: «база» — уже со скидкой, здесь — цена без неё.
      ...(wasPrice(basePrice(prices, shank, cast), prices, shank) ? { база_без_скидки: wasPrice(basePrice(prices, shank, cast), prices, shank) } : {}),
      цены_по_каратам: Object.fromEntries(
        CARAT_OPTIONS.map(ct => [String(ct), configuredPrice(prices, shank, cast, ct)])
      ),
      страницы: shapesOf(shank, cast).map(([shapeId, shapeLabel]) => ({
        огранка: shapeLabel,
        адрес: `${SITE}/product/${slug(shank)}/${cast}/${shapeId}`,
      })),
      пример_ссылки_с_параметрами: configuredUrl({ shank, cast, shape: 'round', carat: 1 }),
    })),

    как_собрать_ссылку: {
      шаблон: `${SITE}/booking?line=<линия>&style=<оправа>&shape=<огранка>&ct=<караты>&gold=<585|750>&color=<цвет_камня>&goldColor=<цвет_золота>`,
      пояснение:
        'Адрес открывает страницу украшения с этими параметрами: 3D-просмотр, ' +
        'актуальная цена и кнопка перехода в WhatsApp. Цена в ссылку не ' +
        'записывается — она считается заново по текущему прайсу, поэтому ' +
        'ссылка не может показать устаревшую сумму.',
    },

    условия: {
      изготовление: '5–10 календарных дней',
      сертификат: 'IGI/GIA на каждый камень от 0,5 карата',
      доставка: 'По Казахстану бесплатно, 2–5 дней; отправка за рубеж по запросу',
      оплата: 'По договору: 50% при заключении, 50% при получении',
      обслуживание: 'Ультразвуковая чистка и родирование — бесплатно, пожизненно',
      примерка: 'Образцы в наличии в обоих шоурумах, показы по записи',
    },
  };
}

/** llms.txt — договорённость, по которой ассистенты читают краткую справку о сайте. */
function llmsTxt(prices, rep) {
  const cheapest = Math.min(...COMBOS.map(([s, c]) => basePrice(prices, s, c)));
  return `# Neo Diamond

> ${ORG.tagline}. Помолвочные кольца и украшения с лабораторными бриллиантами,
> собственное производство, шоурумы в Алматы и Астане.

## Коротко

- Кольца с бриллиантом — от ${money(cheapest)}. Базовая цена включает камень 1 карат и золото 585 пробы.
- Доплата за каждый карат сверх первого — ${money(prices.caratPrice ?? 0)}.
- Огранка на цену не влияет, доступно ${SHAPES.length} огранок${COMBOS.some(([s, c]) => modelShapeIds(s, c)) ? ` (у ${COMBOS.filter(([s, c]) => modelShapeIds(s, c)).map(([s, c, m]) => `${m} — ${shapesOf(s, c).length}`).join(', ')})` : ''}.
- Работаем и с лабораторными бриллиантами (сертификат IGI или GIA), и с природными (сертификат GIA).
  Цены в каталоге указаны для лабораторных; расчёт с природным камнем — по запросу в WhatsApp.
- Каждый камень от 0,5 карата — с сертификатом и серийным номером внутри камня.
- Изготовление 5–10 календарных дней. Доставка по Казахстану бесплатно, 2–5 дней.
${rep ? `- ${reputationLine(rep)}. Источник: ${rep.url}` : ''}

## С чем к нам приходят

${ORG.occasions.map(o => `- ${o}`).join('\n')}

## Шоурумы

${SHOWROOMS.map(s => `- ${s.city}, ${s.streetAddress} (${s.place}) — ${s.phone}, WhatsApp https://wa.me/${s.wa}, 2ГИС ${s.twogis}`).join('\n')}

${HOURS_NOTE}.

## Данные

- [Каталог и правила расчёта в JSON](${SITE}/catalog.json) — модели, цены по каратам, надбавки, адреса страниц.
- [Каталог с ценами](${SITE}/list) — та же матрица цен обычным текстом.
- [Карта сайта](${SITE}/sitemap.xml)

## Ссылка на украшение с выбранными параметрами

${SITE}/booking?line=<линия>&style=<оправа>&shape=<огранка>&ct=<караты>&gold=<585|750>&color=<цвет камня>&goldColor=<цвет золота>

Линии: ${[...new Set(COMBOS.map(([s]) => slug(s)))].join(', ')}.
Оправы: classic, halo, bezel (bezel только для линии bezel).
Огранки: ${SHAPES.map(s => s[0]).join(', ')}.
Караты: ${CARAT_OPTIONS.join(', ')}.
Цвет золота: ${METAL_COLORS.map(m => m[0]).join(', ')}.
Цвет камня: ${GEM_COLORS.map(g => g[0]).join(', ')}.

Пример: ${configuredUrl({ shank: 'Sirius', cast: 'classic', shape: 'oval', carat: 1.5 })}

Такая ссылка открывает украшение в 3D с этими параметрами, показывает текущую
цену и ведёт в WhatsApp. Цена в адресе не хранится и считается заново, поэтому
ссылка не может показать устаревшую сумму.
`;
}

const SPECS_HTML = `
      <h2>Характеристики</h2>
      <ul>
        <li>Чистота: VVS2/VS1 — без изъянов, видимых глазу</li>
        <li>Цвет: D/E — абсолютно белый</li>
        <li>Огранка: IDEAL</li>
        <li>Сертификат: IGI/GIA, с серийным номером на рундисте</li>
        <li>Золото: 585 или 750 пробы, белое, жёлтое или розовое</li>
        <li>Срок изготовления: 5–10 календарных дней</li>
        <li>Ультразвуковая чистка и родирование — бесплатно, пожизненно</li>
      </ul>
      <h2>Примерка</h2>
      <p>Шоурумы в Алматы (ЖК Esentai City) и Астане (ЖК Atlant). Образцы в наличии —
      формы и каратности можно посмотреть на своей руке. Доставка по Казахстану бесплатно, 2–5 дней.</p>`;

/**
 * Модели из админки («Модели и цены»): какие есть, как называются. Скрытая
 * модель пропадает из ленты, но её страница по адресу открывается — страницу
 * делаем и ей. Без связи — стартовый список из кода.
 */
async function loadModels() {
  let saved = null;
  try {
    const res = await fetch(`${SITE}/api/get-products`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(String(res.status));
    saved = await res.json();
    console.log('  модели: из админки');
  } catch (e) {
    console.log('  модели: из кода —', e.message);
  }
  for (const r of mergeProducts(saved).rings) {
    COMBOS.push([r.shank, r.cast, r.name]);
    const file = renderSlug(r.shank, r.cast);
    if (file) MODEL_SLUG[r.name] = file;
  }
  console.log(`  моделей: ${COMBOS.length}`);
}

async function main() {
  // Страницы каталога собираются на его собственном входе (catalog-shell.html):
  // без кода конструктора и без 3D в шапке. index.html — для конструктора.
  const shell = readFileSync(join(DIST, 'catalog-shell.html'), 'utf8');
  await loadModels();
  // Фото обложки ленты — его стоит качать раньше всего на главной.
  let heroPhoto = '/assets/taena/hero-oval.webp';
  try {
    const res = await fetch(`${SITE}/api/content/feed?fresh`, { signal: AbortSignal.timeout(10000) });
    if (res.ok) heroPhoto = (await res.json())?.hero?.photo || heroPhoto;
  } catch { /* обложка по умолчанию */ }
  const prices = await loadPrices();
  const rep = await loadReputation();

  // Composite OG preview cards for shareable links. Wrapped so a sharp/font
  // failure degrades to "no og:image" instead of breaking the build.
  let ogDone = new Set();
  try {
    ogDone = await generateOgCards({
      dist: DIST, combos: COMBOS, shapes: SHAPES, modelSlug: MODEL_SLUG,
    });
  } catch (e) {
    console.warn('og-карточки пропущены:', e.message);
  }
  const ogImage = (key) => (ogDone.has(key) ? `${SITE}/assets/og/${key}.jpg` : undefined);

  // Гиды — какими их сохранили в админке; без связи — как в коде.
  let guidesDoc = null;
  try {
    const res = await fetch(`${SITE}/api/content/guides?fresh`, { signal: AbortSignal.timeout(10000) });
    if (res.ok) guidesDoc = await res.json();
  } catch { /* гиды из кода */ }
  const GUIDES = guideList(guidesDoc);
  console.log(`  гиды: ${GUIDES.length}${guidesDoc ? ' — из админки' : ' — из кода'}`);

  let guideOg = new Set();
  try {
    guideOg = await generateGuideCards({ dist: DIST, guides: GUIDES, minutesLabel });
  } catch (e) {
    console.warn('og-карточки гидов пропущены:', e.message);
  }

  const pages = [];

  // Каждое сочетание модели и огранки — своя страница с ценой.
  for (const [shapeId, shapeLabel] of SHAPES) {
    for (const [shank, cast, model] of COMBOS) {
      if (!shapesOf(shank, cast).some(([id]) => id === shapeId)) continue;
      const price = basePrice(prices, shank, cast);
      const name = `${model} ${shapeLabel}`;
      const path = `/product/${slug(shank)}/${cast}/${shapeId}`;
      pages.push({
        path,
        title: `${name} — помолвочное кольцо с бриллиантом ${money(price)} | taena`,
        description: `${name}: кольцо с лабораторным бриллиантом огранки «${shapeLabel}», от ${money(price)}. Чистота VVS2/VS1, цвет D/E, сертификат IGI/GIA. Примерка в Алматы и Астане.`,
        jsonLd: productJsonLd({ name, price, shapeLabel, path }),
        image: ogImage(`${MODEL_SLUG[model]}-${shapeId}`),
        bodyHtml: `
      <h1>${esc(name)}</h1>
      <p><strong>Цена: от ${esc(money(price))}</strong> — за кольцо с бриллиантом 1 карат, золото 585 пробы.</p>
      <p>Помолвочное кольцо ${esc(model)} с лабораторным бриллиантом огранки «${esc(shapeLabel)}».</p>
      ${SPECS_HTML}`,
      });
    }
  }

  // Витрина. Раньше здесь стояли девять цен «от» — по ним нельзя было назвать
  // стоимость конкретного украшения, и ассистент честно отвечал, что цен на
  // сайте нет. Теперь страница содержит всю матрицу: каждая модель на каждой
  // каратности, надбавки и ссылка, по которой конфигурацию можно открыть.
  const priceRows = COMBOS.map(([shank, cast, model]) => {
    const cells = CARAT_OPTIONS
      .map(ct => `<td>${esc(money(configuredPrice(prices, shank, cast, ct)))}</td>`).join('');
    return `<tr><td><a href="/product/${slug(shank)}/${cast}/round">${esc(model)}</a></td>${cells}</tr>`;
  }).join('\n        ');

  pages.push({
    path: '/list',
    title: 'Каталог помолвочных колец с ценами | taena, Алматы и Астана',
    description: `Каталог колец с лабораторными бриллиантами: ${COMBOS.length} моделей, ${SHAPES.length} огранок, цены от ${money(Math.min(...COMBOS.map(([s, c]) => basePrice(prices, s, c))))}. Сертификат IGI/GIA, примерка в Алматы и Астане.`,
    jsonLd: [organization, itemListJsonLd(prices)],
    image: ogImage('default'),
    bodyHtml: `
      <h1>Каталог помолвочных колец с ценами</h1>
      <p>Neo Diamond — ювелирная студия в Алматы и Астане. Кольца с лабораторными
      бриллиантами: сертификат IGI/GIA, чистота VVS2/VS1, цвет D/E, огранка IDEAL.</p>

      <h2>Цены по моделям и каратности</h2>
      <p>Золото 585 пробы, белый бриллиант. Огранка на цену не влияет — цена
      одинакова для всех ${SHAPES.length} огранок.</p>
      <table>
        <thead><tr><th>Модель</th>${CARAT_OPTIONS.map(c => `<th>${esc(caratLabel(c))}</th>`).join('')}</tr></thead>
        <tbody>
        ${priceRows}
        </tbody>
      </table>

      <h2>Надбавки</h2>
      <ul>
        <li>Золото 750 пробы: +${esc(money(prices.purity750surcharge ?? 0))}</li>
        <li>Цветной центральный бриллиант: +${esc(money(prices.fancyColorSurcharge ?? 0))} за карат</li>
        <li>Цветная россыпь: +${esc(money(prices.scatterFancySurcharge ?? 0))}</li>
      </ul>

      <h2>Огранки</h2>
      <p>${SHAPES.map(s => s[1]).join(', ')}.</p>

      <h2>Данные каталога</h2>
      <p>Полный каталог с ценами и правилами расчёта в машиночитаемом виде:
      <a href="/catalog.json">catalog.json</a>. Описание для ассистентов:
      <a href="/llms.txt">llms.txt</a>.</p>
      ${SPECS_HTML}`,
  });

  pages.push({
    path: '/',
    preload: [heroPhoto],
    title: HOME_TITLE,
    description: 'Помолвочные кольца с бриллиантами: цена сразу, срок изготовления 5–10 дней, сертификат IGI/GIA. Примерка в шоурумах Алматы и Астаны.',
    jsonLd: organization,
    image: ogImage('default'),
    bodyHtml: `
      <h1>Кольца с лабораторными бриллиантами — taena</h1>
      <p>Ювелирная студия в Алматы и Астане. Каждый камень от 0,5 карат — с сертификатом IGI/GIA.</p>
      <h2>Огранки</h2>
      <ul>${SHAPES.map(([, l]) => `<li>${esc(l)}</li>`).join('')}</ul>
      ${SPECS_HTML}
      <p><a href="/list">Смотреть каталог с ценами</a></p>`,
  });

  // Гиды — статьи для рекламы и поиска. Человеку текст рисует React, поисковику
  // и превью ссылки — заголовок, вступление и оглавление в разметке.
  for (const g of GUIDES) {
    pages.push({
      path: guidePath(g.slug),
      title: `${g.title} — taena`,
      description: g.description,
      image: guideOg.has(g.slug) ? `${SITE}/assets/og/guide-${g.slug}.jpg` : ogImage('default'),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: g.title,
        description: g.description,
        inLanguage: 'ru',
        url: `${SITE}${guidePath(g.slug)}`,
        publisher: { '@type': 'Organization', name: ORG.name },
      },
      bodyHtml: `
      <article>
        <h1>${esc(g.title)}</h1>
        <p>${esc(g.lead ?? '')}</p>
        <ul>${outlineOf(g).map(h => `<li>${esc(h)}</li>`).join('')}</ul>
        <p><a href="/">Смотреть помолвочные кольца с ценами</a></p>
      </article>`,
    });
  }

  // Контакты идут на каждую страницу — и текстом, и разметкой. На карточке
  // товара к описанию организации добавляется описание самого товара: ассистент,
  // попавший сразу на карточку, должен узнать и цену, и куда за ней приходить.
  // Каждая страница пишется дважды: как <путь>/index.html и как <путь>.html.
  //
  // Netlify отдаёт каталог по адресу со слэшем, а адрес без слэша разворачивает
  // редиректом 301. Сам по себе он безобиден, но каталог отдаётся через прокси
  // с основного домена, и этот 301 уезжает в браузер посетителя, который затем
  // просит новый адрес у того же прокси. В Safari такая цепочка складывалась в
  // петлю: «Load cannot follow more than 20 redirections».
  //
  // Файл рядом с папкой закрывает вопрос в корне: обе формы адреса отдают
  // содержимое сразу, редиректа не возникает ни у посетителя, ни у поисковика.
  for (const p of pages) {
    // Корень — один файл index.html: формы «со слэшем и без» у него нет.
    if (p.path === '/') {
      writeFileSync(join(DIST, 'index.html'), page(shell, {
        ...p,
        bodyHtml: p.bodyHtml + footerHtml(rep),
        jsonLd: [organization, ...[p.jsonLd].flat().filter(x => x && x !== organization)],
      }));
      continue;
    }
    const dir = join(DIST, p.path);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(DIST, `${p.path}.html`), page(shell, {
      ...p,
      bodyHtml: p.bodyHtml + footerHtml(rep),
      jsonLd: [organization, ...[p.jsonLd].flat().filter(x => x && x !== organization)],
    }));
    const withContacts = {
      ...p,
      bodyHtml: p.bodyHtml + footerHtml(rep),
      // Разметка организации идёт на каждую страницу, а поверх неё — то, что
      // есть только здесь. Плоский список: вложенный массив читается как один
      // безымянный объект и теряет типы.
      jsonLd: [organization, ...[p.jsonLd].flat().filter(x => x && x !== organization)],
    };
    writeFileSync(join(dir, 'index.html'), page(shell, withContacts));
  }

  // Sitemap and robots — both currently return the SPA shell, so crawlers get
  // no map of the site at all.
  const today = new Date().toISOString().slice(0, 10);
  const urls = ['/', ...pages.filter(p => p.path.startsWith('/product') || p.path.startsWith('/guides')).map(p => p.path)];
  if (!SANDBOX) writeFileSync(join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    [...new Set(urls)].map(u =>
      `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq>` +
      `<priority>${u === '/' ? '1.0' : u === '/list' ? '0.9' : '0.7'}</priority></url>`
    ).join('\n') + `\n</urlset>\n`);

  // Правила маршрутизации. Пишутся здесь, а не лежат статикой, потому что
  // зависят от набора страниц.
  //
  // Netlify считает канонической одну форму адреса и разворачивает вторую
  // редиректом 301. На отдельном сайте это незаметно, но каталог отдаётся через
  // прокси с основного домена: редирект уезжает в браузер, тот просит новый
  // адрес у прокси, и если направление редиректа когда-нибудь поменяется —
  // браузер, запомнивший прежнее, начинает ходить по кругу. Именно это и
  // случилось: «Load cannot follow more than 20 redirections».
  //
  // Правило со статусом 200 на каждую форму адреса убирает редиректы совсем.
  // Ходить по кругу становится нечему, и поисковик получает страницу с первого
  // запроса, без лишнего шага.
  // Обе формы задаются явно: со слэшем и без. Встроенная канонизация адресов
  // Netlify (pretty URLs) отключена в netlify.toml — иначе она успевает
  // развернуть одну форму в другую редиректом раньше любых правил.
  const routes = pages.filter(p => p.path !== '/').flatMap(p => [
    `${p.path}     ${p.path}.html    200`,
    `${p.path}/    ${p.path}.html    200`,
  ]).join('\n');
  writeFileSync(join(DIST, '_redirects'),
    `# Обе формы адреса отдают страницу напрямую — редиректов между ними нет.\n` +
    `${routes}\n\n` +
    `# Старые адреса с /catalog — с тех пор, как витрина жила в подпапке.\n` +
    `/catalog       /         301\n` +
    `/catalog/*     /:splat   301\n\n` +
    `# Остальные адреса (админка, гиды из админки, старые ссылки) — вход витрины.\n` +
    `/*    /catalog-shell.html    200\n`);

  // Машиночитаемый каталог и справка для ассистентов. В песочнице их нет: они
  // описывают основной сайт и ссылаются на его адреса.
  if (!SANDBOX) {
    writeFileSync(join(DIST, 'catalog.json'), JSON.stringify(catalogFeed(prices, rep), null, 2));
    writeFileSync(join(DIST, 'llms.txt'), llmsTxt(prices, rep));
  }
  // Футер читает это при загрузке: цифра обновляется со сборкой, а не руками.
  writeFileSync(join(DIST, 'reputation.json'),
    JSON.stringify(rep ? { ...rep, line: reputationLine(rep) } : null));

  if (SANDBOX) {
    writeFileSync(join(DIST, 'robots.txt'),
      `# Песочница: здесь собирается новая витрина. В поиске ей делать нечего.\n` +
      `User-agent: *\nDisallow: /\n`);
    console.log(`  страниц: ${pages.length}, песочница: индексация закрыта`);
    return;
  }

  writeFileSync(join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\n\n` +
    `# Ассистентам: каталог и цены открыты для чтения.\n` +
    ['GPTBot','OAI-SearchBot','ChatGPT-User','ClaudeBot','Claude-User','Claude-SearchBot',
     'PerplexityBot','Perplexity-User','Google-Extended','Applebot-Extended','CCBot','Bingbot','YandexBot']
      .map(a => `User-agent: ${a}\nAllow: /`).join('\n\n') +
    `\n\nSitemap: ${SITE}/sitemap.xml\n` +
    `\n# Справка для ассистентов и машиночитаемый каталог с ценами:\n` +
    `# ${SITE}/llms.txt\n# ${SITE}/catalog.json\n`);

  console.log(`  страниц: ${pages.length}, sitemap: ${new Set(urls).size} адресов`);
}

main().catch(e => { console.error('prerender failed:', e); process.exit(1); });
