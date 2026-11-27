import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {advanceWord} from './typing.js';

export function useTypingCapture({connected,send}) {
  const [share,setShare]=useState(true),[display,setDisplay]=useState({word:'',fading:false,opacity:1});
  const live=useRef(display),seq=useRef(0),stream=useRef(crypto.randomUUID()),composing=useRef(false),frame=useRef(null),input=useRef(null),handlers=useRef({connected,send,share});
  handlers.current={connected,send,share};
  function packet(values){handlers.current.send({type:'typing',stream:stream.current,seq:++seq.current,...values});}
  useEffect(()=>{if(connected)packet({kind:'sharing',enabled:handlers.current.share});},[connected]);
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[]);
  function update(value){live.current=value;setDisplay(value);}
  function accept(text){
    if(!text)return;
    cancelAnimationFrame(frame.current);
    const next=advanceWord(live.current.word,text,live.current.fading);
    update({word:next.word.slice(-500),fading:next.fading,opacity:1});
    if(next.fading){const start=performance.now();const fade=now=>{const progress=Math.min(1,(now-start)/1100);update({word:progress===1?'':next.word.slice(-500),fading:progress<1,opacity:1-progress});if(progress<1)frame.current=requestAnimationFrame(fade);};frame.current=requestAnimationFrame(fade);}
    if(handlers.current.share&&handlers.current.connected)for(let start=0;start<text.length;start+=4000)packet({kind:'text',text:text.slice(start,start+4000)});
  }
  const acceptRef=useRef(accept);acceptRef.current=accept;
  useEffect(()=>{
    function key(event){
      const target=event.target;
      if(event.defaultPrevented||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||target?.closest?.('textarea,select,[contenteditable]:not([contenteditable="false"]),input:not([type="checkbox"]):not([type="range"]):not([type="color"])'))return;
      if((event.key===' '||event.key==='Enter')&&target?.closest?.('button,a,input'))return;
      if(event.key==='Backspace'||event.key==='Delete'){event.preventDefault();return;}
      if(event.key==='Enter'||Array.from(event.key).length===1){event.preventDefault();acceptRef.current(event.key==='Enter'?'\n':event.key);}
    }
    function paste(event){if(event.target?.closest?.('input,textarea,select,[contenteditable]'))return;const text=event.clipboardData?.getData('text/plain');if(text){event.preventDefault();acceptRef.current(text);}}
    window.addEventListener('keydown',key);window.addEventListener('paste',paste);
    return()=>{window.removeEventListener('keydown',key);window.removeEventListener('paste',paste);};
  },[]);
  function changed(event){if(composing.current||event.nativeEvent.isComposing)return;if(!event.nativeEvent.inputType?.startsWith('delete'))accept(event.currentTarget.value);event.currentTarget.value='';}
  const keyboard=<textarea className="native-typing-input" ref={input} tabIndex={-1} aria-label="Thought stream keyboard input" rows={1} defaultValue="" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} onKeyDown={event=>{if(['Backspace','Delete'].includes(event.key))event.preventDefault();}} onBeforeInput={event=>{if(event.nativeEvent.inputType?.startsWith('delete'))event.preventDefault();}} onCut={event=>event.preventDefault()} onChange={changed} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={event=>{composing.current=false;accept(event.currentTarget.value);event.currentTarget.value='';}}/>;
  const sharing=<label className="check-setting share-typing"><input type="checkbox" checked={share} onChange={event=>{setShare(event.target.checked);if(handlers.current.connected)packet({kind:'sharing',enabled:event.target.checked});}}/>Share typing</label>;
  return {display,live,keyboard,sharing,share,openKeyboard:()=>input.current?.focus({preventScroll:true})};
}
export function Transcript({data,connected}) {
  const history=useRef(null),[following,setFollowing]=useState(true),[readWords,setReadWords]=useState(0),[now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
  useLayoutEffect(()=>{if(following&&history.current){history.current.scrollTop=history.current.scrollHeight;setReadWords(data.words);}},[data,following]);
  function scroll(){const element=history.current;if(!element)return;const atEnd=element.scrollHeight-element.scrollTop-element.clientHeight<32;setFollowing(atEnd);if(atEnd)setReadWords(data.words);}
  function jump(){setFollowing(true);setReadWords(data.words);if(history.current)history.current.scrollTop=history.current.scrollHeight;}
  const active=connected&&data.sharing&&data.lastActivity&&now-data.lastActivity<3000;
  const unread=Math.max(0,data.words-readWords);
  return <section className="panel transcript-panel"><div className="section-heading"><div><span className="eyebrow">CLIENT THOUGHT STREAM</span><h2>Live typing</h2></div><span className={'badge'+(active?' live':'')}>{!connected?'Disconnected':!data.stream?'Waiting':!data.sharing?'Sharing paused':active?'● Typing':'Listening'}</span></div>
    <div className="transcript-history" ref={history} onScroll={scroll} tabIndex={0} aria-label="Shared typing history"><p className="history-label">SESSION HISTORY</p>{data.trimmed&&<p className="hint">Earlier text was trimmed to keep this session responsive.</p>}{!data.entries.length&&<p className="transcript-empty">Shared words will collect here. Scroll back to read without losing the live word below.</p>}{data.entries.map((entry,index)=><div className="transcript-block" key={entry.id}>{(index===0||entry.stream!==data.entries[index-1].stream)&&<span className="transcript-session">{new Date(entry.startedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} · Client stream {data.entries.filter((value,i)=>i<=index&&(i===0||value.stream!==data.entries[i-1].stream)).length}</span>}<p>{entry.text}</p></div>)}</div>
    {!following&&<button className="jump-live" onClick={jump}>↓ Jump to live{unread?' · '+unread+' new '+(unread===1?'word':'words'):''}</button>}
    <div className="live-word"><span className="eyebrow">{following?'LIVE NOW':'LIVE NOW · READING HISTORY'}</span>{data.recent.length>0&&<p className="live-context">{data.recent.join(' ')}</p>}<p>{data.word||(!data.sharing?'Sharing is paused':!connected?'Waiting for a connection':'Waiting for the next word…')}</p></div>
    <p className="hint transcript-note">Recent words and the current word stay in view while you read history. Session-only; not saved to the workspace.</p>
  </section>;
}
