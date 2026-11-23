// PDF-каталог taena — чтобы менеджеры отправляли клиентам в WhatsApp.
//
//   npm run catalog:pdf                 — PDF с живого сайта в текущую папку
//   npm run catalog:pdf -- <папка>      — в указанную папку
//
// Всё берётся с живого сайта, как видят клиенты: модели и их порядок, тексты и
// фото ленты (админка → «Лента»), цены (админка → «Модели и цены»). Поэтому PDF
// не устаревает: поменяли в админке — собрали заново.
//
// Страница — 540 × 960 (9:16): клиент листает PDF на телефоне, одна страница —
// один экран. Крутить кольцо в PDF нельзя, поэтому у каждой модели кнопка «3D»
// и огранки — ссылки на её страницу на сайте.
//
// Цена — только текущая «от», без зачёркнутой старой: брендбук taena — без
// скидок в том, что уходит клиентам. Ссылки помечены как «менеджер в
// WhatsApp» (utm_source=whatsapp, utm_medium=manager) с utm_content=pdf:
// каталог пересылает менеджер, и инфоцентр так и разнесёт обращение.
//
// Рисует Chrome без окна (как превью ссылок, scripts/og-cards.mjs).
import { existsSync, mkdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import sharp from 'sharp';
import { SHAPES, ringImage } from '../src/catalog/data/config.js';
import { mergeProducts, productPath, keyOf } from '../src/catalog/data/models.js';
import { fromPrice, formatPrice } from '../src/catalog/data/priceCalc.js';
import { SHOWROOMS, HOURS_NOTE } from '../src/catalog/data/org.js';
import { waMessage } from '../src/catalog/lib/waMessage.js';
import { PAGES } from '../src/catalog/lib/leadCode.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const FONT_DIR = join(__dirname, 'assets');
const SITE = (process.env.SITE_URL || 'https://taena.neodiamond.kz').replace(/\/$/, '');
const OUT_DIR = resolve(process.argv[2] || '.');
const W = 540, H = 960;
const PROMISE = 'То, что между вами, должно остаться';
const UTM = { utm_source: 'whatsapp', utm_medium: 'manager', utm_content: 'pdf' };

const CHROME = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(p => p && existsSync(p));

const fileUrl = (p) => pathToFileURL(p).href;
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Короткий предлог не висит в конце строки.
const nbsp = (t) => String(t ?? '').replace(/(^|\s)(о|в|с|к|и|а|за|на|не|без|что|от|до)\s/giu, '$1$2 ');
const withUtm = (path) => `${SITE}${path}?${new URLSearchParams(UTM)}`;
const waHref = (s) => `https://wa.me/${s.wa}?text=${encodeURIComponent(waMessage('price', { city: s.city }, UTM, PAGES.other))}`;
const priceText = (n) => `от ${formatPrice(n)}`;
const cutsWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'огранка' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'огранки' : 'огранок');

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const today = new Date();
const dateRu = `${today.getDate()} ${MONTHS[today.getMonth()]} ${today.getFullYear()}`;
const dateIso = today.toISOString().slice(0, 10);

async function getJson(path) {
  const r = await fetch(`${SITE}${path}`);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

// ─── Картинки: скачать/ужать в рабочую папку ─────────────────────────────────

async function prepImage(src, out, { width, height, gray = false, quality = 80 }) {
  const input = /^https?:/.test(src) ? Buffer.from(await (await fetch(src)).arrayBuffer()) : src;
  let img = sharp(input).rotate().resize(width, height, { fit: 'cover', position: 'attention' });
  if (gray) img = img.grayscale();
  await img.jpeg({ quality, mozjpeg: true }).toFile(out);
  return fileUrl(out);
}

// ─── Данные ──────────────────────────────────────────────────────────────────

async function collect(work) {
  const [productsDoc, feed, prices] = await Promise.all([
    getJson('/api/get-products'), getJson('/api/content/feed'), getJson('/api/get-prices'),
  ]);
  const products = mergeProducts(productsDoc);
  const shapes = products.shapes.filter(s => s.enabled).map(s => ({ ...s, label: s.label || SHAPES.find(x => x.id === s.id)?.label }));
  const ringByKey = new Map(products.rings.filter(r => r.enabled).map(r => [keyOf(r.shank, r.cast), r]));

  const models = [];
  for (const [i, item] of (feed.models ?? []).entries()) {
    const ring = ringByKey.get(item.key);
    if (!ring || !ring.feed || !item.photo) continue;
    const { shank, cast } = ring;
    // Ореол без своей карточки (Neo Halo) — строкой у основной модели.
    const halo = cast === 'classic' && ringByKey.get(keyOf(shank, 'halo'));
    const tiles = [];
    for (const s of shapes) {
      const rel = ringImage(shank, cast, s.id);
      const file = rel && join(ROOT, 'public', rel);
      if (!file || !existsSync(file)) continue;
      tiles.push({
        label: s.label,
        href: withUtm(productPath(shank, cast, s.id)),
        img: await prepImage(file, join(work, `tile-${i}-${s.id}.jpg`), { width: 220, height: 220, quality: 82 }),
      });
    }
    models.push({
      name: ring.name,
      text: item.text,
      tone: item.tone || item.toneAuto || '#122D2E',
      price: fromPrice(prices, shank, cast),
      halo: halo && !halo.feed ? { name: halo.name, price: fromPrice(prices, shank, 'halo') } : null,
      href: withUtm(productPath(shank, cast, 'round')),
      photo: await prepImage(new URL(item.photo, SITE).href, join(work, `photo-${i}.jpg`), { width: 1080, height: 1000 }),
      tiles,
    });
  }
  if (!models.length) throw new Error('в ленте нет ни одной модели с фото');

  const heroSrc = feed.hero?.photo ? new URL(feed.hero.photo, SITE).href : join(ROOT, 'public/assets/taena/hero-oval.webp');
  const hero = await prepImage(heroSrc, join(work, 'hero.jpg'), { width: 1080, height: 1160, gray: true });
  return { models, prices, hero };
}

// ─── Вёрстка ─────────────────────────────────────────────────────────────────

const font = (file, weight, style, family) =>
  `@font-face{font-family:${family};src:url("${fileUrl(join(FONT_DIR, file))}");font-weight:${weight};font-style:${style}}`;

const CSS = `
${font('CormorantGaramond-Light.ttf', 300, 'normal', 'CG')}
${font('CormorantGaramond-LightItalic.ttf', 300, 'italic', 'CG')}
${font('Manrope-Regular.ttf', 400, 'normal', 'MR')}
${font('Manrope-Medium.ttf', 500, 'normal', 'MR')}
${font('Manrope-SemiBold.ttf', 600, 'normal', 'MR')}
:root{--deep:#061B1B;--malachite:#122D2E;--bronze:#896E4C;--bronze-dark:#6B5538;--pearl:#E9E1D3;--ivory:#F4EFE7;--line:#DDD3C3;--muted:#5F6E68}
@page{size:${W}px ${H}px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--deep);-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:400 14px/1.55 MR,sans-serif;color:var(--pearl);-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
.page{position:relative;width:100vw;height:100vh;overflow:hidden;break-after:page;display:flex;flex-direction:column;align-items:center;text-align:center}
.page:last-child{break-after:auto}
/* Страница PDF чуть уже 540 px (Chrome округляет) — край закрашиваем цветом страницы. */
.page{box-shadow:0 0 0 8px var(--pg,var(--deep))}
.pill{display:inline-flex;align-items:center;justify-content:center;height:46px;padding:0 26px;border-radius:50px;font:600 14px/1 MR,sans-serif;white-space:nowrap}
.pill--pearl{background:var(--pearl);color:var(--deep)}
.pill--line{border:1px solid rgba(233,225,211,.45);color:var(--pearl)}
.pill--deep{background:var(--deep);color:var(--pearl)}
.photo{position:absolute;left:0;top:0;width:100%;object-fit:cover}
.fade{position:absolute;left:0;width:100%}

/* обложка */
.cover .photo{height:580px}
.cover .fade{top:380px;height:200px;background:linear-gradient(180deg,rgba(6,27,27,0),var(--deep))}
.cover__body{position:absolute;left:40px;right:40px;top:520px;display:flex;flex-direction:column;align-items:center;gap:22px}
.cover__sign{width:64px;height:auto}
.cover__title{font:italic 300 40px/1.12 CG,serif;text-wrap:balance}
.cover__sub{font-size:14px;color:rgba(233,225,211,.72);line-height:1.6}
.cover__date{position:absolute;bottom:34px;font-size:11.5px;color:rgba(233,225,211,.5)}

/* модель */
.model .photo{height:470px}
.model .fade{top:290px;height:200px}
.model__body{position:absolute;left:28px;right:28px;top:418px;bottom:32px;display:flex;flex-direction:column;align-items:center}
.model__name{font:300 54px/1 CG,serif;letter-spacing:-.005em;color:var(--pearl)}
.model__price{margin-top:12px;font:500 17px/1 MR,sans-serif;color:#fff;font-variant-numeric:tabular-nums}
.model__halo{margin-top:8px;font-size:12.5px;color:rgba(233,225,211,.66);font-variant-numeric:tabular-nums}
.model__text{margin-top:14px;max-width:36ch;font-size:14px;line-height:1.55;color:rgba(255,255,255,.82);text-wrap:balance}
.cuts{margin-top:auto;width:100%}
.cuts__cap{font-size:12px;color:rgba(233,225,211,.6);margin-bottom:10px}
.cuts__grid{display:grid;grid-template-columns:repeat(5,1fr);gap:10px 8px}
.cut{display:flex;flex-direction:column;align-items:center;gap:5px}
.cut img{width:100%;aspect-ratio:1;border-radius:14px;display:block}
.cut span{display:block;height:13px;font-size:10.5px;line-height:13px;color:rgba(233,225,211,.74)}
.model__cta{margin-top:20px}

/* цена */
.light{background:var(--ivory);color:var(--deep);padding:40px 40px 40px;justify-content:center}
.h{font:300 40px/1.1 CG,serif;text-wrap:balance}
.lead{margin-top:14px;font-size:14px;color:var(--muted);max-width:34ch}
.rows{margin-top:30px;width:100%;border-top:1px solid var(--line)}
.row{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:15px 4px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}
.row b{font-weight:500;color:var(--bronze-dark);white-space:nowrap;font-variant-numeric:tabular-nums}
.gifts{margin-top:28px;width:100%;background:#fff;border-radius:24px;padding:22px 20px;display:flex;flex-direction:column;gap:10px;font-size:14px}
.light__note{margin-top:28px;font-size:12px;color:var(--muted);max-width:40ch}

/* шоурумы */
.contacts{padding:56px 36px 34px}
.contacts .h{color:var(--pearl)}
.contacts .lead{color:rgba(233,225,211,.66)}
.rooms{margin-top:28px;width:100%;display:flex;flex-direction:column;gap:14px}
.room{background:var(--malachite);border-radius:24px;padding:24px 22px;display:flex;flex-direction:column;align-items:center;gap:6px}
.room__city{font:300 32px/1 CG,serif}
.room__addr{font-size:13.5px;color:rgba(233,225,211,.78)}
.room__btns{margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.room .pill{height:42px;padding:0 20px;font-size:13px}
.contacts__foot{margin-top:auto;display:flex;flex-direction:column;align-items:center;gap:8px}
.contacts__promise{font:italic 300 24px/1.2 CG,serif;color:var(--pearl)}
.contacts__small{font-size:11.5px;color:rgba(233,225,211,.5)}
`;

const coverPage = ({ hero }) => `
<section class="page cover">
  <img class="photo" src="${hero}" alt="">
  <div class="fade"></div>
  <div class="cover__body">
    <img class="cover__sign" src="${fileUrl(join(ROOT, 'public/assets/taena/sign-pearl.png'))}" alt="taena">
    <h1 class="cover__title">${nbsp('Taena — бренд материальных символов отношений')}</h1>
    <p class="cover__sub">Каталог помолвочных колец<br>Шоурумы в Алматы и Астане</p>
  </div>
  <p class="cover__date">Цены на ${dateRu}</p>
</section>`;

const modelPage = (m) => `
<section class="page model" style="background:${esc(m.tone)};--pg:${esc(m.tone)}">
  <img class="photo" src="${m.photo}" alt="">
  <div class="fade" style="background:linear-gradient(180deg,${esc(m.tone)}00 0%,${esc(m.tone)} 85%,${esc(m.tone)} 100%)"></div>
  <div class="model__body">
    <h2 class="model__name">${esc(m.name)}</h2>
    ${m.price ? `<p class="model__price">${priceText(m.price)}</p>` : ''}
    ${m.halo?.price ? `<p class="model__halo">С ореолом — ${esc(m.halo.name)}, ${priceText(m.halo.price)}</p>` : ''}
    ${m.text ? `<p class="model__text">${esc(nbsp(m.text))}</p>` : ''}
    ${m.tiles.length ? `<div class="cuts">
      <p class="cuts__cap">${m.tiles.length} ${cutsWord(m.tiles.length)} — нажмите, чтобы посмотреть на сайте</p>
      <div class="cuts__grid">${m.tiles.map(t => `<a class="cut" href="${esc(t.href)}"><img src="${t.img}" alt=""><span>${esc(t.label)}</span></a>`).join('')}</div>
    </div>` : ''}
    <a class="pill pill--pearl model__cta" href="${esc(m.href)}">Покрутить в 3D на сайте</a>
  </div>
</section>`;

const pricePage = ({ prices }) => {
  const rows = [
    ['Каждый карат сверх 1 ct', prices.caratPrice],
    ['Золото 750 пробы вместо 585', prices.purity750surcharge],
    ['Цветной центральный бриллиант, за карат', prices.fancyColorSurcharge],
  ].filter(([, v]) => v > 0);
  return `
<section class="page light" style="--pg:var(--ivory)">
  <h2 class="h">Как складывается цена</h2>
  <p class="lead">${nbsp('Цена «от» — кольцо с бриллиантом 1 ct в золоте 585. Белое, жёлтое или розовое — по одной цене.')}</p>
  <div class="rows">${rows.map(([t, v]) => `<div class="row"><span>${esc(t)}</span><b>+ ${formatPrice(v)}</b></div>`).join('')}</div>
  <div class="gifts">
    <p>Гравировка внутри кольца — в подарок</p>
    <p>Бриллиант с сертификатом IGI</p>
    <p>Изготовление — 5–10 дней</p>
  </div>
  <p class="light__note">${nbsp(`Цены на ${dateRu}. Точную стоимость под ваш размер и камень назовёт менеджер.`)}</p>
</section>`;
};

const contactsPage = () => `
<section class="page contacts">
  <h2 class="h">Приезжайте примерить вдвоём</h2>
  <p class="lead">${nbsp(HOURS_NOTE)}. Подскажем, как узнать размер, — даже если это сюрприз.</p>
  <div class="rooms">${SHOWROOMS.map(s => `
    <div class="room">
      <p class="room__city">${esc(s.city)}</p>
      <p class="room__addr">${esc(s.place)}, ${esc(s.streetAddress)}</p>
      <div class="room__btns">
        <a class="pill pill--pearl" href="${esc(waHref(s))}">Написать в WhatsApp</a>
        <a class="pill pill--line" href="${esc(s.twogis)}">Маршрут в 2ГИС</a>
      </div>
    </div>`).join('')}
  </div>
  <div class="contacts__foot">
    <img src="${fileUrl(join(ROOT, 'public/assets/taena/sign-pearl.png'))}" alt="taena" style="width:40px">
    <p class="contacts__promise">${PROMISE}</p>
    <a class="contacts__small" href="${esc(withUtm('/'))}">taena.neodiamond.kz · дочерний бренд Neo Diamond</a>
  </div>
</section>`;

// ─── Печать ──────────────────────────────────────────────────────────────────

function printPdf(htmlFile, pdfFile, work) {
  return new Promise((ok, fail) => {
    execFile(CHROME, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--allow-file-access-from-files', `--user-data-dir=${join(work, 'profile')}`,
      '--no-pdf-header-footer', '--virtual-time-budget=10000',
      `--print-to-pdf=${pdfFile}`, fileUrl(htmlFile),
    ], { timeout: 120000 }, (err) => (err || !existsSync(pdfFile) ? fail(err ?? new Error('Chrome не сделал PDF')) : ok()));
  });
}

async function main() {
  if (!CHROME) throw new Error('не найден Chrome — задайте CHROME_PATH');
  const work = join(tmpdir(), `taena-pdf-${process.pid}`);
  mkdirSync(work, { recursive: true });
  try {
    const data = await collect(work);
    const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>taena — каталог</title><style>${CSS}</style></head><body>
${coverPage(data)}
${data.models.map(modelPage).join('\n')}
${pricePage(data)}
${contactsPage()}
</body></html>`;
    const htmlFile = join(work, 'catalog.html');
    writeFileSync(htmlFile, html);
    mkdirSync(OUT_DIR, { recursive: true });
    const pdf = join(OUT_DIR, `taena-katalog-${dateIso}.pdf`);
    await printPdf(htmlFile, pdf, work);
    if (process.env.KEEP_HTML) writeFileSync(join(OUT_DIR, `taena-katalog-${dateIso}.html`), html);
    console.log(`готово: ${pdf} — ${data.models.length} моделей, ${(statSync(pdf).size / 1048576).toFixed(1)} МБ`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error('PDF не собран:', e.message); process.exit(1); });
