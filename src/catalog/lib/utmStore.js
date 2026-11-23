// Метки входа: на визит — в sessionStorage (nd_utm, его читают события), на 30
// дней — в localStorage (nd_utm_last, последний вход) и ПЕРВЫЙ вход за 30 дней —
// nd_utm_first: по нему строится код обращения (владелец 23.11.2026: «учитывать
// именно первый переход на сайт»). Иначе человек с рекламы, который пошёл
// проверить профиль и вернулся по ссылке из шапки, записывался «шапкой», и
// продажа терялась для креатива.
//
// Без второго хранилища человек из рекламы, вернувшийся через три дня по
// закладке, становился «прямым заходом» и реклама теряла его заявку.
//
// Правила:
//   • новые непустые метки в адресе перезаписывают обе записи;
//   • в адресе меток нет и в этом визите их ещё не было — берём сохранённые,
//     если им не больше 30 дней;
//   • заход без меток сохранённые метки не стирает;
//   • первый вход с метками держится 30 дней — новые метки его не перезаписывают;
//     прошло 30 дней — первым становится следующий вход с метками.
//     Заходы без меток (прямые) первым входом не считаются.

export const SESSION_KEY = 'nd_utm';
export const LAST_KEY = 'nd_utm_last';
export const FIRST_KEY = 'nd_utm_first';
export const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

function read(storage, key) {
  try { return JSON.parse(storage.getItem(key) ?? 'null'); } catch { return null; }
}

/**
 * Запоминает метки из адреса. Хранилища передаются параметрами, чтобы
 * правило проверялось тестом без браузера.
 * @returns {object} метки, с которыми идёт визит
 */
export function captureUtm({ search, session, local, now = Date.now() }) {
  const p = new URLSearchParams(search);
  const utm = {};
  for (const k of KEYS) {
    const v = (p.get(k) ?? '').trim();
    if (v) utm[k] = v;
  }
  const fresh = (rec) => rec?.utm && Object.keys(rec.utm).length && now - Number(rec.at) <= KEEP_MS;

  // Первый вход: нет живого — сохранённый вход за 30 дней (он был раньше этого визита;
  // у тех, кто заходил до появления правила, точнее ничего не известно), иначе этот
  // визит с метками.
  if (!fresh(read(local, FIRST_KEY))) {
    const last = read(local, LAST_KEY);
    const seed = fresh(last) ? last : Object.keys(utm).length ? { utm, at: now } : null;
    if (seed) {
      try { local.setItem(FIRST_KEY, JSON.stringify(seed)); } catch { /* приватный режим */ }
    }
  }

  if (Object.keys(utm).length) {
    try { session.setItem(SESSION_KEY, JSON.stringify(utm)); } catch { /* приватный режим */ }
    try { local.setItem(LAST_KEY, JSON.stringify({ utm, at: now })); } catch { /* приватный режим */ }
    return utm;
  }

  const current = read(session, SESSION_KEY);
  if (current && Object.keys(current).length) return current;

  const last = read(local, LAST_KEY);
  if (fresh(last)) {
    try { session.setItem(SESSION_KEY, JSON.stringify(last.utm)); } catch { /* приватный режим */ }
    return last.utm;
  }
  return {};
}

/**
 * Метки для кода обращения: первый вход за 30 дней. Исключение — ссылка-намёк:
 * она несёт вход отправителя (его первый вход), и для получателя это сильнее всего.
 * Первого входа нет — метки визита.
 */
export function codeUtm({ session, local, now = Date.now() }) {
  const current = read(session, SESSION_KEY) ?? {};
  if (String(current.utm_medium ?? '').trim().toLowerCase() === 'hint') return current;
  const first = read(local, FIRST_KEY);
  if (first?.utm && Object.keys(first.utm).length && now - Number(first.at) <= KEEP_MS) return first.utm;
  return current;
}
