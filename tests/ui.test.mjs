import {Window} from 'happy-dom';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const dir=new URL('../',import.meta.url).pathname;
const html=fs.readFileSync(dir+'index.html','utf8');
function boot(saved,groups) {
 const w=new Window({url:'http://localhost:8765'});
 w.document.write(html.replace(/<script[\s\S]*?<\/script>/g,''));
 w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};
 if(saved)w.localStorage.setItem('dict.mine',saved);
 if(groups)w.localStorage.setItem('dict.groups',groups);
 w.eval(fs.readFileSync(dir+'data.js','utf8'));
 w.eval(fs.readFileSync(dir+'word-lookup.js','utf8'));
 w.eval(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]+'\n'+fs.readFileSync(dir+'missing-word-ui.js','utf8')+'\nwindow.__appEval=(code)=>eval(code);');
 return w;
}
const w=boot();
let count=0;
w.fetch=async url=>{
 count++;
 return {ok:true,json:async()=>url.includes('dictionaryapi')?[]:{responseStatus:200,responseData:{translatedText:url.includes('telescope')?'טלסקופ':'קיפוד'}}};
};
await w.MissingWords.start('hedgehog');
assert.equal(w.document.querySelector('#suggestionHe').value,'קיפוד');
assert.equal(w.document.querySelector('#suggestedGroups .on').textContent,'בעלי חיים');
w.document.querySelector('#suggestionSave').click();
let saved=JSON.parse(w.localStorage.getItem('dict.mine'));
assert.equal(saved.length,1);assert.equal(saved[0].en,'hedgehog');assert.equal(saved[0].he,'קיפוד');
assert.ok(w.document.querySelector('#detail').classList.contains('open'));
const w2=boot(w.localStorage.getItem('dict.mine'));
assert.equal(w2.__appEval('all().filter(w=>w.en==="hedgehog").length'),1);
w.__appEval("close('#detail')");
await w.MissingWords.start('HEDGEHOG');
assert.ok(w.document.querySelector('#suggestionExisting'));assert.equal(JSON.parse(w.localStorage.getItem('dict.mine')).length,1);
w.document.querySelector('#suggestionClose').click();
// A filter hiding a known word must not trigger any network lookup.
const before=count;
w.__appEval("state.cat='בעלי חיים';state.q='apple';document.querySelector('#q').value='apple';render()");
assert.ok(w.document.querySelector('.empty').textContent.includes('מוסתרות'));
w.MissingWords.schedule();await new Promise(r=>setTimeout(r,1300));assert.equal(count,before);
// Changing category, changing spelling and storage quota handling.
await w.MissingWords.start('telescope');
assert.ok(w.document.querySelector('#suggestedGroups .on').textContent.includes('בית'));
let input=w.document.querySelector('#suggestionEn');input.value='telescopes';input.dispatchEvent(new w.Event('input'));
assert.equal(w.document.querySelector('#suggestionSave').disabled,true);
[...w.document.querySelectorAll('#allSuggestionGroups button')].find(x=>x.textContent==='בית, חפצים ולימודים').click();
w.__appEval("LS.set=()=>false");w.document.querySelector('#suggestionSave').click();
assert.ok(w.document.querySelector('#suggestionError').textContent.includes('לא נשמרה'));
assert.equal(JSON.parse(w.localStorage.getItem('dict.mine')).length,1);
w.document.querySelector('#suggestionClose').click();
// Failures have a retry/manual fallback, without writing any fake translation.
w.fetch=async()=>{throw Error('network offline')};
await w.MissingWords.start('dolphin');assert.ok(w.document.querySelector('#suggestionRetry'));assert.ok(w.document.querySelector('#suggestionManual'));
w.document.querySelector('#suggestionClose').click();
// Closing an in-flight lookup must keep the dialog closed.
let release;
w.fetch=async url=>url.includes('dictionaryapi')?{ok:true,json:async()=>[]}:new Promise(r=>{release=()=>r({ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:'דביבון'}})})});
const pending=w.MissingWords.start('raccoon');w.document.querySelector('#suggestionClose').click();release();await pending;
assert.equal(w.document.querySelector('#wordSuggestion').classList.contains('open'),false);
assert.equal(JSON.parse(w.localStorage.getItem('dict.mine')).length,1);

// New categories are staged, persisted with the word, restored and backed up.
const w3=boot();
w3.fetch=async url=>({ok:true,json:async()=>url.includes('dictionaryapi')?[]:{responseStatus:200,responseData:{translatedText:'קקטוס'}}});
await w3.MissingWords.start('cactus');
assert.ok(w3.document.querySelector('#suggestedGroups .on').textContent.includes('צמחים'));
assert.equal(w3.localStorage.getItem('dict.groups'),null);
w3.document.querySelector('#suggestionSave').click();
const plantGroups=JSON.parse(w3.localStorage.getItem('dict.groups'));
assert.equal(plantGroups.length,1);assert.equal(plantGroups[0].name,'צמחים');
assert.deepEqual(JSON.parse(w3.localStorage.getItem('dict.mine'))[0].cats,['צמחים']);
const w4=boot(w3.localStorage.getItem('dict.mine'),w3.localStorage.getItem('dict.groups'));
assert.ok([...w4.document.querySelectorAll('#chips button')].some(b=>b.textContent==='צמחים'));
w4.__appEval("state.cat='צמחים';render()");assert.ok(w4.document.querySelector('#grid').textContent.includes('cactus'));
let backupBlob;
w3.URL.createObjectURL=blob=>{backupBlob=blob;return 'blob:test'};
w3.HTMLAnchorElement.prototype.click=function(){};
w3.document.querySelector('#exp').click();
const backup=JSON.parse(await backupBlob.text());assert.equal(backup.groups[0].name,'צמחים');
const w5=boot();
const dt=new w5.DataTransfer();dt.items.add(new w5.File([JSON.stringify(backup)],'backup.json',{type:'application/json'}));
const upload=w5.document.querySelector('#imp');upload.files=dt.files;upload.dispatchEvent(new w5.Event('change'));
await new Promise(r=>setTimeout(r,100));
assert.equal(JSON.parse(w5.localStorage.getItem('dict.groups'))[0].name,'צמחים');
assert.equal(JSON.parse(w5.localStorage.getItem('dict.mine'))[0].en,'cactus');
// Re-import must not duplicate a word or category.
upload.dispatchEvent(new w5.Event('change'));await new Promise(r=>setTimeout(r,100));
assert.equal(JSON.parse(w5.localStorage.getItem('dict.groups')).length,1);
assert.equal(JSON.parse(w5.localStorage.getItem('dict.mine')).length,1);
// Creating an arbitrary new group is possible when no theme is recognized.
w4.fetch=async url=>({ok:true,json:async()=>url.includes('dictionaryapi')?[]:{responseStatus:200,responseData:{translatedText:'חלוק אבן'}}});
await w4.MissingWords.start('pebble');
w4.document.querySelector('#newGroupName').value='אבנים';
w4.document.querySelector('#stageNewGroup').click();
w4.document.querySelector('#suggestionSave').click();
assert.equal(JSON.parse(w4.localStorage.getItem('dict.groups')).length,2);
assert.deepEqual(JSON.parse(w4.localStorage.getItem('dict.mine'))[1].cats,['אבנים']);
await w3.happyDOM.abort();await w4.happyDOM.abort();await w5.happyDOM.abort();

await w.happyDOM.abort();await w2.happyDOM.abort();
console.log('UI PASS: translation → category → save → reload, duplicate/filter guard, edits, quota, offline and stale-response cancellation.');
