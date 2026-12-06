// Общие правила цены — те же, что на витрине taena (~/neo-diamond-lenta,
// src/catalog/data/priceCalc.js). С 06.12.2026 у сайтов одни цены: каталог и
// конструктор берут их из админки taena (netlify/functions/get-prices.js), и
// считают по этим же правилам (владелец: «сделай одинаковые сайты»).
// Меняете правило здесь — поменяйте и там.

/** Скидка модели, ₸: базовая цена минус цена со скидкой (saleByShank). */
export function discountOf(prices, shank) {
  const base = Number(prices?.baseByShank?.[shank]) || 0;
  const sale = Number(prices?.saleByShank?.[shank]) || 0;
  return sale > 0 && sale < base ? base - sale : 0;
}

/** С этого веса (целых карат) каждый карат сверху — по caratPriceOver3. */
export const CARAT_TIER_FROM = 4;
export const CARAT_DEFAULTS = { caratPriceOver3: 200000, halfCaratPrice: 100000 };

/**
 * Доплата за каратность, ₸. 1 ct уже в цене модели. До 3,5 ct — каждый целый
 * карат сверх 1 по caratPrice; от 4 ct — по caratPriceOver3; половинка
 * (1,5 / 2,5 / 3,5) — плюс halfCaratPrice.
 */
export function caratExtra(prices, carat) {
  if (!prices || !(carat > 1)) return 0;
  const base = Number(prices.caratPrice) || 0;
  const over = Number(prices.caratPriceOver3 ?? CARAT_DEFAULTS.caratPriceOver3) || 0;
  const half = Number(prices.halfCaratPrice ?? CARAT_DEFAULTS.halfCaratPrice) || 0;
  const rate = Math.floor(carat) >= CARAT_TIER_FROM ? over : base;
  const whole = Math.floor(carat - 1);
  const halves = Math.round((carat - 1 - whole) * 2);
  return whole * rate + halves * half;
}
