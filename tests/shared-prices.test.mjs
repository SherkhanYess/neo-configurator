// Цены как на витрине taena: та же доплата за караты и та же скидка модели.
import { calcPrice as catalogPrice } from '../src/catalog/data/priceCalc.js';
import { calcPrice as configuratorPrice } from '../src/configurator/priceCalc.js';
import { buildBreakdown } from '../src/configurator/priceBreakdown.js';
import { caratExtra } from '../src/shared/pricing.js';

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  FAIL ' + name + ' — получено ' + JSON.stringify(got) + ', ожидалось ' + JSON.stringify(want)); }
};

// Цены из админки taena на 06.12.2026.
const P = {
  baseByShank: { Neo: 800000, 'Neo Luxe': 900000, Sirius: 600000, 'Sirius Luxe': 700000, Bezel: 600000 },
  saleByShank: { Neo: 700000, 'Neo Luxe': 800000, Sirius: 550000, 'Sirius Luxe': 650000, Bezel: 550000 },
  casts: { halo: 100000, bezel: 50000 }, caratPrice: 150000, purity750surcharge: 100000, fancyColorSurcharge: 100000,
};
const ring = (shankLabel, carat, more = {}) => ({ shankLabel, cast: 'classic', carat, ...more });

console.log('карат:');
eq('1,5 / 2 / 3 / 3,5 / 4 / 5 ct', [1.5, 2, 3, 3.5, 4, 5].map(c => caratExtra(P, c)), [100000, 150000, 300000, 400000, 600000, 800000]);

console.log('цены как на taena:');
for (const calc of [catalogPrice, configuratorPrice]) {
  const who = calc === catalogPrice ? 'каталог' : 'конструктор';
  eq(`${who}: Sirius 1 ct 550 000, Neo 1 ct 700 000`, [calc(ring('Sirius', 1), P), calc(ring('Neo', 1), P)], [550000, 700000]);
  eq(`${who}: Sirius 1,5 / 2 ct`, [calc(ring('Sirius', 1.5), P), calc(ring('Sirius', 2), P)], [650000, 700000]);
  eq(`${who}: Neo с ореолом 1 ct`, calc({ ...ring('Neo', 1), cast: 'halo' }, P), 800000);
}

console.log('разбивка в конструкторе сходится с итогом:');
const choices = { ...ring('Sirius', 2.5), castLabel: 'Классика', purity: '750', shapeLabel: 'Овал' };
const lines = buildBreakdown(choices, P);
const sum = lines.reduce((s, l) => s + (l.price ? (l.pricePrefix === '−' ? -l.price : l.price) : 0), 0);
eq('сумма строк = цена', sum, configuratorPrice(choices, P));
eq('строка скидки есть', lines.some(l => l.key === 'discount' && l.price === 50000), true);

console.log(`\n${pass} ok, ${fail} fail`);
if (fail) process.exit(1);
