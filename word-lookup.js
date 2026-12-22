/* Missing-word suggestions. No credentials or personal profile data are sent. */
(function (root) {
  'use strict';
  const normalize = value => String(value || '').normalize('NFKC').replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase();
  const plain = value => normalize(value).replace(/[\u0591-\u05c7]/g, '');
  const isEnglish = value => /^[a-z][a-z '\-]{0,79}$/i.test(value);
  const isHebrew = value => /^[\u05d0-\u05ea][\u0590-\u05ff '"־\-]{0,79}$/.test(value);
  const eligible = value => isEnglish(normalize(value)) || isHebrew(plain(value));
  const rules = {
    'איברי הגוף': ['body part','limb','anatomy','anatomical','eyebrow','eyelash','elbow','wrist','ankle','forehead','shoulder','thumb','lung','kidney','skeleton','organ'],
    'גופים ושייכות': ['pronoun','possessive','reflexive','ourselves','themselves','yourselves','herself','himself','itself','mine','ours','theirs'],
    'כלי תחבורה': ['vehicle','transport','locomotive','aircraft','bicycle','motorcycle','helicopter','submarine','scooter','tractor','ambulance','spaceship','rocket','sailboat','ferry'],
    'מילות שאלה': ['interrogative','whom','whose','which','why','whether'],
    'מילות קישור ודקדוק': ['conjunction','auxiliary','determiner','although','however','therefore','because','neither','either','unless'],
    'אנשים ומשפחה': ['family member','relative','sibling','parent','grandparent','cousin','nephew','niece','granddaughter','grandson','twin','toddler','teenager','human being'],
    'פעלים': ['verb','action','whisper','explore','discover','imagine','borrow','lend','climb','swim','dance','laugh','sneeze','whistle','remember','forget'],
    'מקום, כיוון ותיאור': ['location','direction','geographical','landscape','mountain','valley','island','desert','forest','waterfall','beach','ocean','village','city','town','cave','bridge','tall','tiny','huge','narrow','wide','smooth','rough'],
    'ימים וזמן': ['time of day','weekday','month','season','calendar','duration','century','decade','midnight','noon','yesterday','tomorrow','weekend','autumn','spring','winter','summer'],
    'מקצועות': ['occupation','profession','a person whose job','someone whose job','engineer','architect','dentist','veterinarian','scientist','astronaut','firefighter','plumber','electrician','journalist','librarian'],
    'רגשות': ['emotion','emotional','feeling','anxiety','anxious','excited','proud','nervous','lonely','jealous','curious','surprised','disappointed','delighted','embarrassed','happiness','sadness'],
    'מילות יחס': ['preposition','among','between','beneath','underneath','towards','beside','beyond','within','without','through','across'],
    'בעלי חיים': ['animal','mammal','reptile','amphibian','insect','bird','fish','rodent','primate','hedgehog','dolphin','penguin','octopus','jellyfish','butterfly','caterpillar','squirrel','porcupine','raccoon','chameleon','kangaroo','koala','giraffe','elephant','turtle','whale','shark','ladybug','beetle','spider','otter','owl','flamingo','peacock'],
    'אוכל ושתייה': ['food','edible','beverage','fruit','vegetable','cereal','dessert','bread','cheese','yogurt','yoghurt','sandwich','avocado','pineapple','strawberry','blueberry','raspberry','watermelon','cucumber','broccoli','cauliflower','lemonade','smoothie','pancake','waffle','spaghetti'],
    'בית, חפצים ולימודים': ['furniture','household','school supply','instrument','appliance','utensil','stationery','garment','clothing','telescope','microscope','backpack','notebook','scissors','stapler','sofa','wardrobe','cupboard','refrigerator','umbrella','flashlight','headphones','keyboard','pillow','blanket','sweater','gloves','scarf','boots','necklace'],
    'צבעים וצורות': ['color','colour','geometric','polygon','triangle','rectangle','hexagon','octagon','oval','sphere','cube','cylinder','purple','violet','turquoise','crimson','scarlet','magenta','beige','maroon','navy','silver','golden'],
    'מספרים': ['number','numeral','integer','fraction','ordinal','million','billion','trillion','dozen','hundred','thousand','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety']
  };
  const groupThemes = [
    {name:'צמחים', en:'Plants', color:'#4b8d50', terms:['plant','tree','flower','shrub','succulent','cactus','cacti','fern','moss','bamboo','rose','tulip','sunflower','orchid','daisy','oak','pine','palm','bush','aloe']},
    {name:'מוזיקה', en:'Music', color:'#9861a8', terms:['music','musical','musical instrument','melody','guitar','piano','violin','flute','saxophone','trumpet','drum','cello','harp']},
    {name:'מזג אוויר', en:'Weather', color:'#4a8fa8', terms:['weather','rain','snow','hail','storm','thunder','lightning','rainbow','cloud','fog','wind','tornado','hurricane','drizzle']},
    {name:'ספורט', en:'Sports', color:'#cd7b29', terms:['sport','athletic','athletics','basketball','football','soccer','tennis','volleyball','gymnastics','badminton','hockey','baseball']}
  ];
  groupThemes.forEach(g => { rules[g.name] = g.terms; });
  function validGroup(group) {
    if (!group || typeof group !== 'object' || typeof group.name !== 'string') return null;
    const name = group.name.trim().replace(/\s+/g,' ');
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ,&'’־-]{0,39}$/u.test(name) || ['__proto__','constructor','prototype'].includes(name.toLowerCase())) return null;
    const en = typeof group.en === 'string' && /^[a-z][a-z ,&'’-]{0,59}$/i.test(group.en.trim()) ? group.en.trim() : '';
    return {name, en, color:/^#[0-9a-f]{6}$/i.test(group.color || '') ? group.color : '#298c87'};
  }
  function findGroup(cats, name) { return Object.keys(cats).find(c => plain(c) === plain(name)); }
  function proposeGroup(en, entries, cats) {
    const word = normalize(en);
    const definitions = (Array.isArray(entries) ? entries : []).filter(e => normalize(e.word) === word).flatMap(e => e.meanings || []).flatMap(m => (m.definitions || []).slice(0,2)).slice(0,3).map(d => normalize(d.definition));
    const theme = groupThemes.find(g => g.terms.some(t => hasTerm(word,t))) || groupThemes.find(g => g.terms.some(t => definitions.some(d => hasTerm(d,t))));
    if (!theme || findGroup(cats, theme.name)) return null;
    return {name:theme.name, en:theme.en, color:theme.color};
  }
  const hasTerm = (text, term) => (' ' + text.replace(/[^a-z0-9' -]+/g, ' ') + ' ').includes(' ' + term + ' ');
  function suggestCategories(en, he, entries, cats, words) {
    const scores = new Map();
    const add = (cat, score) => { if (Object.hasOwn(cats, cat)) scores.set(cat, (scores.get(cat) || 0) + score); };
    const word = normalize(en);
    // Check only leading definitions: examples and incidental words are not evidence.
    const meanings = (Array.isArray(entries) ? entries : []).filter(e => normalize(e.word) === word).flatMap(e => e.meanings || []);
    const definitions = meanings.flatMap(m => (m.definitions || []).slice(0, 2).map(d => normalize(d.definition))).slice(0, 4);
    Object.entries(rules).forEach(([cat, terms]) => {
      if (terms.some(term => hasTerm(word, term))) add(cat, 7);
      if (terms.some(term => definitions.some(d => hasTerm(d, term)))) add(cat, 3);
    });
    const partOfSpeech = meanings.map(m => m.partOfSpeech);
    if (partOfSpeech[0] === 'verb') add('פעלים', 6);
    if (partOfSpeech.includes('preposition')) add('מילות יחס', 6);
    if (partOfSpeech.includes('pronoun')) add('גופים ושייכות', 6);
    if (partOfSpeech.includes('conjunction')) add('מילות קישור ודקדוק', 6);
    const synonyms = new Set(meanings.flatMap(m => [...(m.synonyms || []), ...(m.definitions || []).slice(0, 2).flatMap(d => d.synonyms || [])]).map(normalize));
    const translations = plain(he).split(/[,;\/]/).map(x => x.trim()).filter(Boolean);
    (words || []).forEach(w => {
      const sameMeaning = plain(w.he).split(/[,;\/]/).some(x => translations.includes(x.trim()));
      if (sameMeaning || synonyms.has(normalize(w.en))) (w.cats || []).forEach(cat => add(cat, 5));
    });
    return [...scores].filter(([, score]) => score >= 3).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([cat]) => cat);
  }
  async function fetchJSON(url, signal, timeout = 8000) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    signal?.addEventListener('abort', abort, {once:true});
    const timer = setTimeout(abort, timeout);
    try {
      const response = await fetch(url, {signal:controller.signal, credentials:'omit', referrerPolicy:'no-referrer'});
      if (!response.ok) throw new Error('lookup-unavailable');
      return await response.json();
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
  }
  async function translate(query, direction, signal) {
    const params = new URLSearchParams({q:query, langpair:direction});
    const data = await fetchJSON('https://api.mymemory.translated.net/get?' + params, signal);
    if (Number(data.responseStatus) !== 200 || data.quotaFinished) throw new Error('translation-unavailable');
    const translated = String(data.responseData?.translatedText || '').trim();
    if (!translated || translated.length > 250) throw new Error('translation-unavailable');
    return translated;
  }
  const cache = new Map();
  async function lookup(query, {cats, words, signal} = {}) {
    const q = normalize(query);
    if (!eligible(q)) throw new Error('invalid-word');
    let result = cache.get(q);
    if (!result) {
      const hebrewInput = isHebrew(plain(q));
      let en = q, he;
      let definitions = [];
      if (hebrewInput) {
        en = normalize(await translate(plain(q), 'he|en', signal));
        he = plain(q);
        if (!isEnglish(en)) throw new Error('translation-unavailable');
      }
      const translationPromise = hebrewInput ? Promise.resolve(he) : translate(en, 'en|he', signal);
      const definitionPromise = fetchJSON('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(en), signal, 3500).catch(() => []);
      [he, definitions] = await Promise.all([translationPromise, definitionPromise]);
      if (!/[\u05d0-\u05ea]/.test(he)) throw new Error('translation-unavailable');
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      result = {en, he, definitions:Array.isArray(definitions) ? definitions : []};
      if (cache.size >= 50) cache.delete(cache.keys().next().value);
      cache.set(q, result);
    }
    const groups = cats || {};
    const newGroup = proposeGroup(result.en, result.definitions, groups);
    let suggested = suggestCategories(result.en, result.he, result.definitions, groups, words || []);
    // A more specific missing theme takes precedence over the broad objects group.
    if (newGroup) suggested = suggested.filter(c => c !== 'בית, חפצים ולימודים').slice(0,1);
    return {en:result.en, he:result.he, cats:suggested, newGroup};
  }
  root.WordLookup = {normalize, plain, eligible, isEnglish, lookup, suggestCategories, validGroup, findGroup, proposeGroup};
})(typeof window === 'undefined' ? globalThis : window);
