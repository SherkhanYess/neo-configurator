import { caratExtra, discountOf } from '../../shared/pricing.js';

/**
 * Calculate estimated ring price based on user choices and admin price config.
 * All values in KZT (₸).
 *
 * Pricing rules:
 * - Base price = ring with 585 purity, 1 carat white diamond (all included)
 * - Carat surcharge: only for carats ABOVE 1 — caratExtra() in src/shared/pricing.js
 * - Model sale price (saleByShank) comes off the whole sum, as on taena
 * - Purity 750: flat KZT surcharge
 * - Fancy color central diamond (gem1): fancyColorSurcharge × carat count
 * - Fancy color scattered diamonds (gem2/россыпь): flat scatterFancySurcharge
 * - Fancy color on halo cast: additional flat scatterFancySurcharge
 *
 * @param {object} choices  — from useConfigurator
 * @param {object} prices   — from GET /api/get-prices
 * @returns {number|null}
 */
export function calcPrice(choices, prices) {
  if (!prices || !choices.carat) return null;

  // Base price depends on shank design
  let total = prices.baseByShank?.[choices.shankLabel] ?? prices.base ?? 0;

  // Cast design surcharge (non-classic)
  if (choices.cast && choices.cast !== 'classic') {
    total += prices.casts?.[choices.cast] ?? 0;
  }

  // Carat: surcharge only for carats ABOVE 1 (base already includes 1 carat)
  total += caratExtra(prices, choices.carat);

  // Purity surcharge: flat KZT for 750
  if (choices.purity === '750' && prices.purity750surcharge) {
    total += prices.purity750surcharge;
  }

  const isFancy = (label) => label && !label.toLowerCase().includes('бел');

  // Fancy color for CENTRAL diamond (gem1): per-carat × carat count
  if (isFancy(choices.gem1Label) && prices.fancyColorSurcharge) {
    total += prices.fancyColorSurcharge * choices.carat;
  }

  // Fancy color for SCATTERED diamonds (gem2/россыпь): flat surcharge
  // Bezel cast has no scatter diamonds — skip entirely
  if (choices.cast !== 'bezel' && isFancy(choices.gem2Label) && prices.scatterFancySurcharge) {
    total += prices.scatterFancySurcharge;
    // Halo cast also has scattered diamonds → additional flat surcharge
    if (choices.castLabel === 'Хало') {
      total += prices.scatterFancySurcharge;
    }
  }

  total -= discountOf(prices, choices.shankLabel);

  return Math.round(total);
}

/**
 * Estimated pusety price.
 *
 * Pusety are a single piece — post and setting in one — so there is no shank
 * and no combined gold. A base of 0 means the owner has not set a price yet;
 * the caller shows "по запросу" rather than a made-up figure.
 *
 * @returns {number|null}
 */
export function calcPusetyPrice({ cast, carat, purity, gem1Label }, prices) {
  const base = prices?.baseByPusety?.[cast] ?? 0;
  if (!base) return null;

  let total = base;

  total += caratExtra(prices, carat);
  if (purity === '750' && prices.purity750surcharge) {
    total += prices.purity750surcharge;
  }
  if (gem1Label && !gem1Label.toLowerCase().includes('бел') && prices.fancyColorSurcharge) {
    total += prices.fancyColorSurcharge * (carat ?? 1);
  }

  return Math.round(total);
}

/**
 * Format price as "450 000 ₸"
 */
export function formatPrice(price) {
  if (!price) return null;
  return price.toLocaleString('ru-KZ') + ' ₸';
}
