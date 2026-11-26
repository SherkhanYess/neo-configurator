// Фото огранок кешируются браузером навсегда (immutable). Заменили картинки —
// поднимите версию, иначе у вернувшихся посетителей останутся старые.
export const SHAPES_VERSION = 3;
export const shapeImage = (file) => `/assets/shapes/${file}?v=${SHAPES_VERSION}`;

export const SHAPES = [
  { id: 'round',    label: 'Круглый',   file: 'round.webp' },
  { id: 'oval',     label: 'Овал',      file: 'oval.webp' },
  { id: 'pear',     label: 'Груша',     file: 'pear.webp' },
  { id: 'marquise', label: 'Маркиз',    file: 'marquise.webp' },
  { id: 'heart',    label: 'Сердце',    file: 'heart.webp' },
  { id: 'cushion',  label: 'Кушон',     file: 'cushion.webp' },
  { id: 'princess', label: 'Принцесса', file: 'princess.webp' },
  { id: 'radiant',  label: 'Радиант',   file: 'radiant.webp' },
  { id: 'emerald',  label: 'Изумруд',   file: 'emerald.webp' },
  { id: 'asscher',  label: 'Ашер',      file: 'asscher.webp' },
];

// Модели, с которыми витрина работает, пока в админке ничего не сохранено.
// Дальше список моделей живёт в админке («Модели и цены»): там их добавляют и
// удаляют, а это — только стартовый набор (src/catalog/data/models.js).
// id = точное имя вариации шинки в iJewel.
export const SHANKS = [
  { id: 'Neo',         label: 'Neo' },
  { id: 'Neo Luxe',    label: 'Neo Luxe' },
  { id: 'Sirius',      label: 'Sirius' },
  { id: 'Sirius Luxe', label: 'Sirius Luxe' },
  { id: 'Bezel',       label: 'Bezel' },
];

export const CASTS = [
  { id: 'classic', label: 'Classic' },
  { id: 'halo',    label: 'Halo' },
  { id: 'bezel',   label: 'Bezel' },
  { id: 'solid',   label: 'Solid' },
];

// Цельное кольцо (оправа «solid»): шинка, каст и камень — один файл 3D, своей
// шинки в сцене нет. Пример — RISE (26.11.2026). В iJewel такие файлы лежат в
// папке Head с тегами cast_<имя модели> и shape_<огранка>; шинку на странице
// прячем. Огранок у модели столько, сколько таких файлов, — список здесь,
// потому что он нужен и пререндеру, у которого 3D нет.
export const SOLID_SHAPES = {
  Rise: ['round', 'oval', 'pear', 'marquise', 'heart', 'cushion', 'princess', 'asscher'],
};

export const isSolid = (castId) => castId === 'solid';

/** Огранки модели по порядку SHAPES — или null, если у модели все. */
export function modelShapeIds(shankId, castId) {
  if (!isSolid(castId)) return null;
  const own = SOLID_SHAPES[shankId];
  return own ? SHAPES.map(s => s.id).filter(id => own.includes(id)) : null;
}

// Valid shank × cast combinations.
// Rule: Bezel shank → only bezel cast. All other shanks → classic + halo.
export const VALID_COMBOS = [
  { shank: 'Neo',         cast: 'classic' },
  { shank: 'Neo',         cast: 'halo' },
  { shank: 'Neo Luxe',    cast: 'classic' },
  { shank: 'Neo Luxe',    cast: 'halo' },
  { shank: 'Sirius',      cast: 'classic' },
  { shank: 'Sirius',      cast: 'halo' },
  { shank: 'Sirius Luxe', cast: 'classic' },
  { shank: 'Sirius Luxe', cast: 'halo' },
  { shank: 'Bezel',       cast: 'bezel' },
  { shank: 'Rise',        cast: 'solid' },
];

// Имя модели по паре «шинка + оправа» (Sirius + halo = «Halo» и т. п.).
const MODEL_NAMES = {
  'Neo|classic':         'Neo',
  'Neo|halo':            'Neo Halo',
  'Neo Luxe|classic':    'Neo Luxe',
  'Neo Luxe|halo':       'Neo Halo Luxe',
  'Sirius|classic':      'Sirius',
  'Sirius|halo':         'Halo',
  'Sirius Luxe|classic': 'Sirius Luxe',
  'Sirius Luxe|halo':    'Halo Luxe',
  'Bezel|bezel':         'Bezel',
  'Rise|solid':          'Rise',
};

export function modelName(shankId, castId) {
  return MODEL_NAMES[`${shankId}|${castId}`] ?? shankId;
}

// Студийные рендеры public/assets/rings/<файл>-<огранка>.webp — по паре
// «шинка + оправа», а не по имени: имя меняют в админке, файлы остаются.
// У моделей, добавленных в админке, рендеров нет — там фото из «Ленты».
const RENDERS = {
  'Neo|classic':         'neo',
  'Neo|halo':            'neo-halo',
  'Neo Luxe|classic':    'neo-luxe',
  'Neo Luxe|halo':       'neo-halo-luxe',
  'Sirius|classic':      'sirius',
  'Sirius|halo':         'halo',
  'Sirius Luxe|classic': 'sirius-luxe',
  'Sirius Luxe|halo':    'halo-luxe',
  'Bezel|bezel':         'bezel',
  'Rise|solid':          'rise',
};

export const renderSlug = (shankId, castId) => RENDERS[`${shankId}|${castId}`] ?? null;

export function ringImage(shankId, castId, shapeId) {
  const slug = renderSlug(shankId, castId);
  if (!slug) return null;
  return `/assets/rings/${slug}-${shapeId ?? 'round'}.webp`;
}

export const METAL_COLORS = [
  { id: 'white',  label: 'Белое' },
  { id: 'yellow', label: 'Жёлтое' },
  { id: 'rose',   label: 'Розовое' },
];

// ── Пусеты ────────────────────────────────────────────────────────────────────
// Casts available for pusety
export const PUSETЫ_CASTS = [
  { id: 'classic', label: 'Classic' },
  { id: 'halo',    label: 'Halo' },
];

// Shapes available per cast for pusety.
// Halo missing: heart, asscher, princess, cushion (to be added later)
export const PUSETЫ_SHAPES_BY_CAST = {
  classic: ['round','princess','radiant','cushion','oval','pear','heart','marquise','emerald','asscher'],
  halo:    ['round','oval','pear','marquise','emerald','radiant'],
};

export const WA_NUMBER = '77766708505';

// Каждый шоурум отвечает со своего номера. «Другой город» ведёт в Алматы —
// там головной офис. Те же номера, что и в конструкторе на главной.
export const WA_BY_CITY = {
  'Алматы':       '77766708505',
  'Астана':       '77776908505',
  'Другой город': '77766708505',
};

export const SHAPE_IJEWEL = {
  round:    'shape: round',
  princess: 'shape: princess',
  radiant:  'shape: radiant',
  cushion:  'shape: cushion',
  oval:     'shape: oval',
  pear:     'shape: pear',
  heart:    'shape: heart',
  marquise: 'shape: marquise',
  emerald:  'shape: emerald',
  asscher:  'shape: asscher',
};

export const CAST_IJEWEL = {
  classic: 'cast: classic',
  halo:    'cast: halo',
  bezel:   'cast: bezel',
};

/** Метка оправы в iJewel. У цельного кольца она — имя модели: cast_rise. */
export function castTagFor(shankId, castId) {
  return isSolid(castId) ? `cast: ${String(shankId).toLowerCase()}` : CAST_IJEWEL[castId];
}
