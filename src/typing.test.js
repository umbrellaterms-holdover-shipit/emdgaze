import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceWord,EMPTY_TRANSCRIPT,receiveTyping} from './typing.js';

test('space fades a word, another word clears it, and repeated spaces do not bring it back',()=>{
  assert.deepEqual(advanceWord('hel','lo'),{word:'hello',fading:false});
  const spaced=advanceWord('hello',' ');
  assert.deepEqual(spaced,{word:'hello',fading:true});
  assert.deepEqual(advanceWord(spaced.word,' ',spaced.fading),spaced);
  assert.deepEqual(advanceWord(spaced.word,'w',spaced.fading),{word:'w',fading:false});
  assert.deepEqual(advanceWord('','one two three '),{word:'three',fading:true});
});

test('controller retains completed words and keeps the present word separate',()=>{
  const packet=(seq,text)=>({stream:'a',seq,kind:'text',text});
  let state=receiveTyping(EMPTY_TRANSCRIPT,packet(1,'first second '),1000);
  assert.equal(state.entries[0].text,'first second ');assert.equal(state.words,2);
  assert.deepEqual(state.recent,['first','second']);
  state=receiveTyping(state,packet(2,'pres'),2000);
  assert.equal(state.word,'pres');assert.equal(state.entries[0].text,'first second ');
  assert.equal(receiveTyping(state,packet(2,'duplicate'),3000),state);
  state=receiveTyping(state,packet(3,'ent '),4000);
  assert.equal(state.entries[0].text,'first second present ');assert.equal(state.word,'');
  assert.deepEqual(state.recent,['first','second','present']);
});

test('sharing pause creates a visible boundary and ignores text until explicitly resumed',()=>{
  let state=receiveTyping(EMPTY_TRANSCRIPT,{stream:'a',seq:1,kind:'text',text:'visible '});
  state=receiveTyping(state,{stream:'a',seq:2,kind:'sharing',enabled:false});
  state=receiveTyping(state,{stream:'a',seq:3,kind:'text',text:'private '});
  assert.ok(!JSON.stringify(state).includes('private'));
  state=receiveTyping(state,{stream:'a',seq:4,kind:'sharing',enabled:true});
  state=receiveTyping(state,{stream:'a',seq:5,kind:'text',text:'new '});
  assert.equal(state.words,2);
  assert.match(state.entries.map(entry=>entry.text).join(''),/visible.*paused.*on.*new/s);
});

test('different client streams keep their history separately and validate packets',()=>{
  const first=receiveTyping(EMPTY_TRANSCRIPT,{stream:'a',seq:1,kind:'text',text:'hello '});
  const second=receiveTyping(first,{stream:'b',seq:1,kind:'text',text:'world '});
  assert.deepEqual(second.entries.map(entry=>entry.stream),['a','b']);
  assert.equal(receiveTyping(second,{stream:'b',seq:2,kind:'text',text:'x'.repeat(4001)}),second);
  assert.equal(receiveTyping(second,{stream:'b',seq:2,kind:'sharing',enabled:'yes'}),second);
  assert.equal(first.entries[0].text,'hello ');
});

test('long histories are bounded and flag trimming rather than silently growing forever',()=>{
  let state=EMPTY_TRANSCRIPT;
  for(let seq=1;seq<60;seq++)state=receiveTyping(state,{stream:'a',seq,kind:'text',text:'x'.repeat(3999)+' '},seq*61000);
  assert.equal(state.trimmed,true);
  assert.ok(state.entries.reduce((count,entry)=>count+entry.text.length,0)<=200000);
});
