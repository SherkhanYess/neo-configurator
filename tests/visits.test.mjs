import assert from 'node:assert/strict';
import { hubSourceOf, visitsOfDay } from '../netlify/lib/visits.js';

assert.equal(hubSourceOf('Прямой заход'), 'none');
assert.equal(hubSourceOf('instagram / bio'), 'instagram');
assert.equal(hubSourceOf('facebook / paid'), 'instagram');
assert.equal(hubSourceOf('tiktok'), 'tiktok');
assert.equal(hubSourceOf('2gis / card'), '2gis');
assert.equal(hubSourceOf('whatsapp / manager'), 'none');

const day = {
  bySource: {
    'instagram / bio': { sessions: 5, funnel: { guide_open: 1 } },
    'instagram / stories': { sessions: 2, funnel: {} },
    'Прямой заход': { sessions: 3, funnel: { guide_open: 2 } },
  },
};
assert.deepEqual(visitsOfDay(day), { instagram: { sessions: 7, guide: 1 }, none: { sessions: 3, guide: 2 } });
assert.deepEqual(visitsOfDay(null), {});
console.log('visits: ok');
