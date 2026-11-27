export const EMPTY_TRANSCRIPT = {entries:[],word:'',recent:[],stream:null,seq:0,sharing:true,lastActivity:0,words:0,trimmed:false};
const LIMIT = 200000;

// The camera sends new input only. Nothing typed while sharing is off, or
// before a connection exists, is replayed to a future controller.
export function receiveTyping(previous, packet, now = Date.now()) {
  if(typeof packet.stream!=='string'||!Number.isSafeInteger(packet.seq)||packet.seq<1||!['text','sharing'].includes(packet.kind))return previous;
  if(packet.kind==='text'&&(typeof packet.text!=='string'||packet.text.length>4000))return previous;
  if(packet.kind==='sharing'&&typeof packet.enabled!=='boolean')return previous;
  if(packet.stream===previous.stream&&packet.seq<=previous.seq)return previous;
  let state={...previous,entries:previous.entries.map(entry=>({...entry}))};
  function commit(text, boundary=false) {
    const last=state.entries.at(-1);
    if(!last||last.stream!==state.stream||boundary||now-last.startedAt>60000){
      state.entries.push({id:state.stream+'-'+packet.seq+'-'+state.entries.length,stream:state.stream,startedAt:now,text});
    }else last.text+=text;
  }
  function finishWord(separator) {
    if(!state.word)return;
    commit(state.word+separator);state.recent=[...state.recent,state.word.length>120?'…'+state.word.slice(-120):state.word].slice(-12);state.words++;state.word='';
  }
  if(packet.stream!==state.stream){
    finishWord(' ');
    state.stream=packet.stream;state.word='';state.recent=[];state.sharing=true;state.seq=0;
  }
  state.seq=packet.seq;state.lastActivity=now;
  if(packet.kind==='sharing'){
    finishWord(' ');
    state.word='';state.sharing=packet.enabled;
    if(packet.enabled)state.recent=[];
    commit(packet.enabled?'[Typing sharing on]\n':'[Typing sharing paused]\n',true);
  }else if(state.sharing){
    for(const char of packet.text){
      if(/\s/u.test(char)){
        if(state.word)finishWord(char);
        else if(char==='\n')commit('\n',true);
      }else state.word+=char;
    }
  }
  let count=state.entries.reduce((total,entry)=>total+entry.text.length,0)+state.word.length;
  while((count>LIMIT||state.entries.length>1000)&&state.entries.length>1){count-=state.entries.shift().text.length;state.trimmed=true;}
  // Long unbroken input must not grow memory without bound either.
  if(state.word.length>LIMIT){state.word=state.word.slice(-LIMIT);state.trimmed=true;}
  if(state.entries.length===1&&state.entries[0].text.length>LIMIT){state.entries[0].text=state.entries[0].text.slice(-LIMIT);state.trimmed=true;}
  return state;
}

export function advanceWord(word, text, initialFading = false) {
  let visible=word, fading=initialFading;
  for(const char of text){
    if(/\s/u.test(char)){fading=!!visible;}
    else {if(fading){visible='';fading=false;}visible+=char;}
  }
  return {word:visible,fading};
}
