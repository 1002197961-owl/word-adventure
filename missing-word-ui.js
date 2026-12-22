/* One-click missing-word translation, category review and personal dictionary save. */
(function () {
  'use strict';
  const W = window.WordLookup;
  const sheet = document.createElement('div');
  sheet.id = 'wordSuggestion';
  sheet.className = 'sheet';
  sheet.innerHTML = '<section class="panel suggestion-panel" role="dialog" aria-modal="true" aria-labelledby="suggestionTitle"><button class="close" type="button" id="suggestionClose" aria-label="סגירת ההצעה">✕</button><h2 id="suggestionTitle">מגלים מילה חדשה</h2><div id="suggestionBody" aria-live="polite"></div></section>';
  document.body.append(sheet);
  const body = sheet.querySelector('#suggestionBody');
  const closeButton = sheet.querySelector('#suggestionClose');
  const dismissed = new Set();
  let timer, controller, serial = 0, currentQuery = '', selected = [], suggested = [], result, draftGroup=null;
  const isOpen = () => sheet.classList.contains('open');
  function cancelRequest() { clearTimeout(timer); controller?.abort(); controller = null; serial++; }
  function closeSuggestion() {
    dismissed.add(W.normalize(currentQuery));
    cancelRequest();
    close('#wordSuggestion');
    $('#q').focus();
  }
  closeButton.onclick = closeSuggestion;
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSuggestion(); });
  document.addEventListener('keydown', e => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSuggestion(); }
    if (e.key === 'Tab') {
      const focusable = [...sheet.querySelectorAll('button:not(:disabled),input,summary')].filter(el => el.getClientRects().length);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  const exactWord = q => all().find(w => W.normalize(w.en) === W.normalize(q) || W.plain(w.he).split(/[,;\/]/).some(h => h.trim() === W.plain(q)));
  const anyMatches = q => all().some(w => W.normalize(w.en).includes(W.normalize(q)) || W.plain(w.he).includes(W.plain(q)));
  function schedule() {
    cancelRequest();
    const q = W.normalize(state.q);
    if (!W.eligible(q) || q.length < 3 || anyMatches(q) || dismissed.has(q)) return;
    timer = setTimeout(() => {
      if (W.normalize(state.q) === q && !document.querySelector('.sheet.open')) start(q);
    }, 1200);
  }
  function viewWord(word) {
    state.cat = null; state.mineOnly = false; state.letter = null;
    state.q = word.en; $('#q').value = word.en;
    closeSuggestion(); render(); openDetail(word);
  }
  function showExisting(word) {
    body.innerHTML = `<p>המילה כבר נמצאת במילון שלך.</p><button class="btn p" id="suggestionExisting" type="button">לפתיחת המילה</button>`;
    $('#suggestionExisting').onclick = () => viewWord(word);
  }
  async function start(query) {
    cancelRequest(); currentQuery = String(query).trim(); result = null;
    selected = []; suggested = []; draftGroup=null;
    open('#wordSuggestion'); closeButton.focus();
    if (!W.eligible(W.normalize(currentQuery))) {
      body.innerHTML = '<p>כתבו מילה או ביטוי קצר בעברית או באנגלית כדי לקבל הצעה.</p>';
      return;
    }
    const existing = exactWord(currentQuery);
    if (existing) { showExisting(existing); return; }
    body.innerHTML = `<p class="lookup-loading" role="status">מחפשים תרגום למילה <b dir="auto">${esc(currentQuery)}</b>…</p><p class="hint">המילה בלבד נשלחת לשירות התרגום, ללא השם שלכם. אפשר לסגור בכל רגע.</p>`;
    controller = new AbortController();
    const request = serial;
    try {
      const found = await W.lookup(currentQuery, {cats:CATS, words:all(), signal:controller.signal});
      if (request !== serial || !isOpen()) return;
      const duplicate = exactWord(found.en);
      if (duplicate) { showExisting(duplicate); return; }
      result = found; draftGroup=found.newGroup||null; suggested=[...found.cats,...(draftGroup?[draftGroup.name]:[])]; selected=[...suggested];
      showSuggestion();
    } catch (error) {
      if (request !== serial || !isOpen()) return;
      body.innerHTML = '<p>לא הצלחנו לקבל תרגום כרגע. ייתכן שהחיבור או שירות התרגום אינם זמינים, או שכדאי לבדוק את האיות.</p><div class="row"><button class="btn p" type="button" id="suggestionRetry">לנסות שוב</button><button class="btn" type="button" id="suggestionManual">להוסיף בעצמי</button></div>';
      $('#suggestionRetry').onclick = () => start(currentQuery);
      $('#suggestionManual').onclick = () => { const q = currentQuery; closeSuggestion(); openForm(null, q); };
    }
  }
  function showSuggestion() {
    body.innerHTML = `<p>המילה עדיין לא במילון. הנה הצעה שאפשר להוסיף בלחיצה.</p>
      <label for="suggestionEn">המילה באנגלית</label><input class="f en" id="suggestionEn" dir="ltr" maxlength="80" autocomplete="off" spellcheck="false" value="${esc(result.en)}">
      <label for="suggestionHe">תרגום מוצע לעברית</label><input class="f" id="suggestionHe" dir="rtl" maxlength="250" autocomplete="off" value="${esc(result.he)}">
      <p class="hint">תרגום אוטומטי יכול להשתנות לפי ההקשר. אפשר לתקן את ההצעה.</p>
      <label>שיוך אפשרי לקבוצות מילים · עד שתי קבוצות</label>
      <div id="suggestedGroups" class="catpick"></div>
      <p id="suggestionGroupHint" class="hint"></p>
      <details id="otherGroups"><summary>בחירת קבוצה אחרת</summary><div id="allSuggestionGroups" class="catpick"></div></details>
      <details id="newGroupControls"><summary>＋ יצירת קבוצה חדשה</summary>
        <label for="newGroupName">שם הקבוצה בעברית</label><input class="f" id="newGroupName" maxlength="40" placeholder="למשל: צמחים">
        <label for="newGroupEnglish">שם באנגלית (לא חובה)</label><input class="f en" id="newGroupEnglish" maxlength="60" placeholder="Plants">
        <div class="row"><button class="btn" type="button" id="stageNewGroup">שימוש בקבוצה הזאת</button></div>
      </details>
      <p id="suggestionError" class="suggestion-error" role="alert"></p>
      <div class="row"><button class="btn p" id="suggestionSave" type="button">＋ הוספה אוטומטית למילון שלי</button><button class="btn" id="suggestionLater" type="button">אולי אחר כך</button></div>
      <p class="hint">ההוספה נשמרת במכשיר הזה. תרגום: MyMemory; הצעת קבוצות לפי המילון ומידע מילוני מ־Free Dictionary API כשזמין.</p>`;
    if (!suggested.length) $('#otherGroups').open = true;
    renderGroups();
    $('#stageNewGroup').onclick=stageGroup;
    if(!suggested.length)$('#newGroupControls').open=true;
    $('#suggestionSave').onclick = save;
    $('#suggestionLater').onclick = closeSuggestion;
    $('#suggestionEn').addEventListener('input', () => {
      // If spelling changes, the old category suggestion is no longer reliable.
      selected = []; suggested = []; draftGroup=null; $('#otherGroups').open = true; renderGroups();
    });
  }
  function renderGroups() {
    const createChip = cat => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (selected.includes(cat) ? ' on' : '');
      b.style.setProperty('--c', (CATS[cat]||draftGroup).color); b.textContent=cat+(draftGroup?.name===cat?' · קבוצה חדשה':'');
      b.setAttribute('aria-pressed', String(selected.includes(cat)));
      b.onclick = () => {
        if (selected.includes(cat)) selected = selected.filter(x => x !== cat);
        else if (selected.length < 2) selected.push(cat);
        else { $('#suggestionError').textContent = 'אפשר לבחור עד שתי קבוצות. בטלו בחירה כדי לבחור אחרת.'; return; }
        $('#suggestionError').textContent = ''; renderGroups();
      };
      return b;
    };
    $('#suggestedGroups').replaceChildren(...suggested.map(createChip));
    $('#allSuggestionGroups').replaceChildren(...Object.keys(CATS).filter(c => !suggested.includes(c)).map(createChip));
    $('#suggestionGroupHint').textContent = draftGroup&&selected.includes(draftGroup.name)?'הקבוצה החדשה תיווצר יחד עם הוספת המילה. אפשר לשנות את השיוך.':suggested.length?'אלה הצעות בלבד. אפשר לשנות את השיוך לפני ההוספה.':'לא נמצא שיוך ברור. אפשר לבחור קבוצה קיימת או ליצור חדשה.';
    $('#suggestionSave').disabled = selected.length === 0;
  }
  function stageGroup() {
    const group=W.validGroup({name:$('#newGroupName').value,en:$('#newGroupEnglish').value,color:'#298c87'});
    if(!group){$('#suggestionError').textContent='כתבו שם קבוצה תקין, עד 40 תווים.';return}
    const existing=W.findGroup(CATS,group.name), previous=draftGroup?.name;
    const nextSelected=selected.filter(c=>c!==previous), nextSuggested=suggested.filter(c=>c!==previous);
    const name=existing||group.name;
    if(!nextSelected.includes(name)&&nextSelected.length>=2){$('#suggestionError').textContent='בטלו בחירה של קבוצה אחת לפני הוספת קבוצה אחרת.';return}
    draftGroup=existing?null:group;
    selected=[...new Set([...nextSelected,name])];suggested=[...new Set([...nextSuggested,name])];
    $('#suggestionError').textContent='';$('#newGroupControls').open=false;renderGroups();
  }
  function save() {
    const en = W.normalize($('#suggestionEn').value), he = $('#suggestionHe').value.trim();
    const error = $('#suggestionError');
    if (!W.isEnglish(en)) { error.textContent = 'בדקו שהמילה כתובה באנגלית.'; return; }
    if (!/[\u05d0-\u05ea]/.test(he)) { error.textContent = 'כתבו תרגום בעברית לפני ההוספה.'; return; }
    const cats = selected.filter(c => Object.hasOwn(CATS, c)||draftGroup?.name===c).slice(0,2);
    if (!cats.length) { error.textContent = 'בחרו לפחות קבוצה אחת.'; return; }
    const duplicate = all().find(w => W.normalize(w.en) === en);
    if (duplicate) { showExisting(duplicate); return; }
    const word = {id:Date.now(), en, he, cats, added:new Date().toISOString().slice(0,10)};
    const newGroup=draftGroup&&cats.includes(draftGroup.name)&&!Object.hasOwn(CATS,draftGroup.name)?draftGroup:null;
    if (!savePersonalEntry(word,newGroup)) { error.textContent = 'המילה לא נשמרה. בדקו שיש מקום פנוי במכשיר או נסו בדפדפן אחר.'; return; }
    state.cat = null; state.mineOnly = false; state.letter = en[0].toUpperCase();
    state.q = en; $('#q').value = en;
    closeSuggestion(); render(); openDetail({...word, mine:true}); toast('המילה נוספה למילון שלך! ⭐');
  }
  $('#q').addEventListener('input', schedule);
  $('#q').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && W.eligible(W.normalize(state.q)) && !exactWord(state.q)) {
      e.preventDefault(); start(state.q);
    }
  });
  window.MissingWords = {start, schedule};
})();
