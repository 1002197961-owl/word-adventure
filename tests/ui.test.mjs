import {Window} from 'happy-dom';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const dir=new URL('../',import.meta.url).pathname;
const html=fs.readFileSync(dir+'index.html','utf8');
function boot(saved) {
 const w=new Window({url:'http://localhost:8765'});
 w.document.write(html.replace(/<script[\s\S]*?<\/script>/g,''));
 w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};
 if(saved)w.localStorage.setItem('dict.mine',saved);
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
await w.happyDOM.abort();await w2.happyDOM.abort();
console.log('UI PASS: translation → category → save → reload, duplicate/filter guard, edits, quota, offline and stale-response cancellation.');
