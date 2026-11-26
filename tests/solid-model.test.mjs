// Цельное кольцо (оправа «solid»): шинка, каст и камень — один файл 3D, как
// RISE. Своя шинка в сцене не нужна, огранок у модели столько, сколько
// головок с её тегом в iJewel, и ссылки не должны вести на огранку, которой
// у модели нет.
import { castTagFor, modelShapeIds, isSolid } from '../src/catalog/data/config.js';
import { productPath, addModel, defaultProducts, mergeProducts, CASTS_ALL } from '../src/catalog/data/models.js';
import { fromPrice } from '../src/catalog/data/priceCalc.js';
import { shapeColumns } from '../src/catalog/lib/shapeGrid.js';

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  FAIL ' + name + ' — получено ' + JSON.stringify(got) + ', ожидалось ' + JSON.stringify(want)); }
};

console.log('огранки модели:');
eq('у Rise восемь огранок, без изумруда и радианта', modelShapeIds('Rise', 'solid'),
  ['round', 'oval', 'pear', 'marquise', 'heart', 'cushion', 'princess', 'asscher']);
eq('у обычной модели — все', modelShapeIds('Sirius', 'classic'), null);

console.log('метка оправы в iJewel:');
eq('цельное кольцо — по имени модели', castTagFor('Rise', 'solid'), 'cast: rise');
eq('лапки — как раньше', castTagFor('Sirius', 'classic'), 'cast: classic');
eq('ореол — как раньше', castTagFor('Sirius', 'halo'), 'cast: halo');
eq('isSolid', [isSolid('solid'), isSolid('classic')], [true, false]);

console.log('адрес страницы:');
eq('есть такая огранка — она', productPath('Rise', 'solid', 'oval'), '/product/rise/solid/oval');
eq('нет такой огранки — первая из своих', productPath('Rise', 'solid', 'emerald'), '/product/rise/solid/round');
eq('у обычной модели огранка не меняется', productPath('Sirius', 'classic', 'emerald'), '/product/sirius/classic/emerald');

console.log('список моделей:');
eq('solid — допустимая оправа', CASTS_ALL.includes('solid'), true);
eq('Rise в стартовом списке', defaultProducts().rings.some(r => r.shank === 'Rise' && r.cast === 'solid'), true);
eq('сохранённый документ с Rise его не теряет',
  mergeProducts({ version: 2, rings: [{ shank: 'Rise', cast: 'solid', name: 'Rise', enabled: true, feed: true }] }).rings.map(r => `${r.shank}|${r.cast}`),
  ['Rise|solid']);
const added = addModel({ ...defaultProducts(), rings: [] }, { shank: 'Aurora', name: 'Aurora', mount: 'solid' });
eq('админка: «цельное кольцо» — одна строка solid', added.rings.map(r => [r.shank, r.cast, r.feed]), [['Aurora', 'solid', true]]);

console.log('цена:');
const P = { baseByShank: { Rise: 550000 }, saleByShank: { Rise: 500000 }, casts: { halo: 100000, bezel: 50000 } };
eq('цена «от» без доплат за оправу, со скидкой', fromPrice(P, 'Rise', 'solid'), 500000);

console.log('раскладка огранок (не больше 5 в ряд, ряды поровну):');
eq('10 → по 5', shapeColumns(10), 5);
eq('8 → по 4', shapeColumns(8), 4);
eq('9 → по 5 (5 + 4)', shapeColumns(9), 5);
eq('7 → по 4 (4 + 3)', shapeColumns(7), 4);
eq('6 → по 3', shapeColumns(6), 3);
eq('5 → в один ряд', shapeColumns(5), 5);
eq('4 → в один ряд', shapeColumns(4), 4);
eq('12 → по 4 в три ряда', shapeColumns(12), 4);
eq('1 → одна', shapeColumns(1), 1);
eq('0 → не ломается', shapeColumns(0), 1);

console.log(`\n${pass} ok, ${fail} fail`);
if (fail) process.exit(1);
