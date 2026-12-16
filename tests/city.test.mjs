import test from 'node:test';
import assert from 'node:assert/strict';
import {englishLocation} from '../scraper/lib/city.mjs';
test('Hebrew locations are shown in English', () => {
  assert.equal(englishLocation('חיפה · כרמיאל, ישראל (לפי תיאור המשרה)'), 'Haifa · Karmiel, Israel (per job ad)');
  assert.equal(englishLocation('תל אביב - יפו · ישראל'), 'Tel Aviv-Yafo · Israel');
  assert.equal(englishLocation('צפון, חיפה והקריות, ישראל'), 'North, Haifa & Krayot, Israel');
  assert.equal(englishLocation('ישראל (העיר לא צוינה במודעה)'), 'Israel');
  assert.equal(englishLocation('Tel Aviv, Israel'), 'Tel Aviv, Israel');
});
