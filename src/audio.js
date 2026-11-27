// Create/resume from the Start camera gesture to satisfy browser autoplay rules.
export function createAudio(settings, base, report=console.warn) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  let context, active=false, closed=false, background=null, chime=null;
  const sources=new Set(), gains=new Map();
  if (!AudioContext) return {activate(){},ring(){},close(){}};
  try { context=new AudioContext(); } catch(e) { report(e); return {activate(){},ring(){},close(){}}; }
  const ready=context.resume().catch(report);
  async function load(name) {
    const response=await fetch(base+'audio/'+name);
    if(!response.ok) throw Error(name+': HTTP '+response.status);
    return context.decodeAudioData(await response.arrayBuffer());
  }
  function play(buffer, volume, loop=false) {
    if(closed||!active||!buffer||volume===0)return null;
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;source.loop=loop;gain.gain.value=volume;
    source.connect(gain);gain.connect(context.destination);sources.add(source);
    gains.set(source,{gain,loop});
    source.onended=()=>{sources.delete(source);gains.delete(source);source.disconnect();gain.disconnect();};
    source.start();return source;
  }
  function startBackground(){if(active&&!closed&&!background&&backgroundBuffer)background=play(backgroundBuffer,settings.background_volume,true);}
  let backgroundBuffer=null;
  const backgroundReady=Promise.all([ready,load('wubwubwub.mp3')]).then(([,buffer])=>{backgroundBuffer=buffer;startBackground();}).catch(report);
  Promise.all([ready,load('chime.mp3')]).then(([,buffer])=>{if(!closed)chime=buffer;}).catch(report);
  return {
    activate(){if(!closed){active=true;backgroundReady.then(startBackground).catch(report);}},
    ring(){if(!closed&&active&&chime)try{play(chime,settings.chime_volume);}catch(e){report(e);}},
    update(next){settings=next;for(const {gain,loop} of gains.values())gain.gain.value=loop?settings.background_volume:settings.chime_volume;startBackground();},
    close(){if(closed)return;closed=true;active=false;for(const source of sources){try{source.stop();}catch{}}sources.clear();context.close().catch(report);}
  };
}
