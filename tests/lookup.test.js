const {test} = require('node:test');
const assert = require('node:assert/strict');
global.window = globalThis;
require('../data.js');
require('../word-lookup.js');
const W = WordLookup;
const options = {cats:DICT.cats, words:DICT.words};
const response = data => ({ok:true, json:async () => data});
test('matches normalized English and Hebrew without accepting arbitrary input', () => {
  assert.equal(W.normalize("  Hedgehog  "), 'hedgehog');
  assert.equal(W.normalize('lady’s bag'), "lady's bag");
  assert.equal(W.plain('קִפּוֹד'), 'קפוד');
  for (const s of ['', '<script>', '42', 'x'.repeat(81)]) assert.equal(W.eligible(s), false);
  assert.equal(W.eligible('hot air balloon'), true);
  assert.equal(W.eligible('קיפוד'), true);
});
test('uses only existing groups and distinguishes animals, tools and jobs offline', () => {
  for (const [en,he,cat] of [['hedgehog','קיפוד','בעלי חיים'],['telescope','טלסקופ','בית, חפצים ולימודים'],['astronaut','אסטרונאוט','מקצועות']]) {
    const cats = W.suggestCategories(en,he,[],DICT.cats,DICT.words);
    assert.ok(cats.includes(cat)); assert.ok(cats.every(c => Object.hasOwn(DICT.cats,c))); assert.ok(cats.length <= 2);
  }
});
test('recognizes an unfamiliar animal from its actual definition', () => {
  const definitions = [{word:'quokka',meanings:[{partOfSpeech:'noun',definitions:[{definition:'A small mammal from Australia.'}]}]}];
  assert.ok(W.suggestCategories('quokka','קואקה',definitions,DICT.cats,[]).includes('בעלי חיים'));
  assert.deepEqual(W.suggestCategories('unknownword','תרגום',[],DICT.cats,[]),[]);
});
test('returns translation and groups even if the optional definition service fails; caches requests', async () => {
  let count = 0;
  global.fetch = async url => {
    count++;
    if (url.includes('dictionaryapi')) throw new Error('offline');
    return response({responseStatus:200,responseData:{translatedText:'קיפוד'}});
  };
  assert.deepEqual(await W.lookup('hedgehog',options),{en:'hedgehog',he:'קיפוד',cats:['בעלי חיים']});
  const firstCount = count;
  await W.lookup('HEDGEHOG',options);assert.equal(count,firstCount);
});
test('reverse lookup translates Hebrew into an English word for the same add flow', async () => {
  global.fetch = async url => url.includes('dictionaryapi') ? response([]) : response({responseStatus:200,responseData:{translatedText:'telescope'}});
  assert.equal((await W.lookup('טלסקופ',options)).en,'telescope');
});
test('rejects provider quota and untranslated English, rather than inventing a translation', async () => {
  for (const data of [{responseStatus:429,responseDetails:'quota'}, {responseStatus:200,quotaFinished:true,responseData:{translatedText:'ציפור'}}, {responseStatus:200,responseData:{translatedText:'xyzuntranslated'}}]) {
    global.fetch = async url => url.includes('dictionaryapi') ? response([]) : response(data);
    await assert.rejects(W.lookup('xyzuntranslated',options));
  }
});
test('aborted searches never return a new suggestion', async () => {
  const c = new AbortController(); c.abort();
  await assert.rejects(W.lookup('porcupine',{...options,signal:c.signal}),{name:'AbortError'});
});
