export const defaults = {
  screen:{width:1200,height:800},
  colors:{bg1:[20,20,25],text:[200,200,200],dot:[255,255,255],head:[255,0,0],head_center:[255,255,255],link:[255,255,255],ring:[255,255,255],guide:[50,50,60],
    RED:[235,65,65],ORANGE:[255,150,50],YELLOW:[255,225,75],GREEN:[134,245,136],BLUE:[30,60,150],INDIGO:[75,45,145],VIOLET:[155,95,235],
    PURPLE:[90,40,140],PINK:[255,105,180],MAGENTA:[230,65,200],CYAN:[70,220,235],TEAL:[40,160,155],LIME:[185,235,80],
    GOLD:[225,180,65],CORAL:[255,125,105],LAVENDER:[195,175,235],NAVY:[20,35,75],BROWN:[130,85,55],WHITE:[255,255,255],GRAY:[145,145,155],BLACK:[0,0,0]},
  background_sequence:['bg1'],
  text:{font_name:'sans-serif',font_size:30,color:'text',y_offset:-80,messages:['EMD Gaze Tracking'],seconds_per_message:5,shuffle:true},
  typing:{font_name:'monospace',font_size:20,color:'text',y_percent:80},
  dot:{radius:15,speed:8,gutter:40,color:'dot'},
  layout:{target_y_percent:100/3,head_y_percent:200/3},
  link_distance_threshold:300,alignment_tolerance:4,timers:{color_change_interval_ms:10000},
  fps:60,max_yaw_deg:18,smooth_factor:.2,audio:{background_volume:.5,chime_volume:.8}
};
export function config(raw={}) {
  if(!raw || typeof raw!=='object' || Array.isArray(raw))throw Error('Settings must be a mapping');
  const c={...defaults,...raw};
  for(const k of ['screen','colors','text','typing','dot','layout','timers','audio'])c[k]={...defaults[k],...raw[k]};
  if(!raw.background_sequence&&raw.colors)c.background_sequence=Object.keys(raw.colors);
  const numbers=[
    ['Screen width',c.screen.width,100,4096],['Screen height',c.screen.height,100,4096],
    ['Motion frame rate',c.fps,1,120],['Head range',c.max_yaw_deg,.1,90],['Smoothing',c.smooth_factor,0,1],
    ['Background volume',c.audio.background_volume,0,1],['Chime volume',c.audio.chime_volume,0,1],
    ['Target radius',c.dot.radius,1,200],['Target gutter',c.dot.gutter,0,2000],['Target speed',c.dot.speed,0,100],
    ['Message interval',c.text.seconds_per_message,.1,3600],['Background interval',c.timers.color_change_interval_ms,100,3600000],
    ['Font size',c.text.font_size,1,300],['Message vertical offset',c.text.y_offset,-4096,4096],
    ['Typing font size',c.typing.font_size,1,300],['Typing height',c.typing.y_percent,0,100],
    ['Target height',c.layout.target_y_percent,0,100],['Head dot height',c.layout.head_y_percent,0,100],
    ['Link distance',c.link_distance_threshold,0,10000],['Alignment tolerance',c.alignment_tolerance,0,4096]
  ];
  for(const [name,v,min,max] of numbers)if(!Number.isFinite(v)||v<min||v>max)throw Error(name+' must be between '+min+' and '+max);
  if(c.dot.initial_x!==undefined&&(!Number.isFinite(c.dot.initial_x)||c.dot.initial_x<0||c.dot.initial_x>c.screen.width))throw Error('Starting X must be within the screen width');
  if(c.dot.radius+c.dot.gutter>=c.screen.width/2)throw Error('Dot and gutter too large for screen width');
  if(!Array.isArray(c.text.messages)||!c.text.messages.every(x=>typeof x==='string'))throw Error('Messages must be a list of text');
  if(typeof c.text.shuffle!=='boolean')throw Error('Shuffle messages must be enabled or disabled');
  if(typeof c.text.font_name!=='string'||!c.text.font_name.trim()||c.text.font_name.length>100)throw Error('Enter a font family (up to 100 characters)');
  if(typeof c.typing.font_name!=='string'||!c.typing.font_name.trim()||c.typing.font_name.length>100)throw Error('Enter a typing font family (up to 100 characters)');
  for(const [name,value] of Object.entries(c.colors))if(!Array.isArray(value)||value.length!==3||!value.every(v=>Number.isInteger(v)&&v>=0&&v<=255))throw Error('Color '+name+' must contain three RGB values from 0 to 255');
  if(!Array.isArray(c.background_sequence)||!c.background_sequence.length||!c.background_sequence.every(name=>Object.hasOwn(c.colors,name)))throw Error('Background sequence must include at least one existing color');
  if(!Object.hasOwn(c.colors,c.text.color)||!Object.hasOwn(c.colors,c.dot.color)||!Object.hasOwn(c.colors,c.typing.color))throw Error('Text and target colors must refer to existing color names');
  return c;
}
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function yawToX(yaw,offset,width,maxYaw=18){return clamp(-(yaw-offset)/(2*maxYaw)+.5,0,1)*width;}
// MediaPipe row-major face pose matrix; mirrored input, yaw sign calibrated against head movement.
export function matrixYaw(matrix){const m=matrix?.data;if(!m||m.length!==16)return null;const length=Math.hypot(m[0],m[4],m[8]);return length?Math.asin(clamp(-m[8]/length,-1,1))*180/Math.PI:null;}
export function createState(c){const w=c.screen.width;return {top:clamp(c.dot.initial_x??w/2,c.dot.gutter+c.dot.radius,w-c.dot.gutter-c.dot.radius),bottom:w/2,speed:c.dot.speed,rawYaw:0,offset:0,aligned:false,bubbles:[],messages:[...c.text.messages],message:0,color:0,elapsed:0,lastText:0,lastColor:0,hasFace:false};}
export function reconfigureState(state, previous, next) {
  state.top = state.top / previous.screen.width * next.screen.width;
  if(previous.dot.initial_x!==next.dot.initial_x)state.top=next.dot.initial_x??next.screen.width/2;
  state.top=clamp(state.top,next.dot.gutter+next.dot.radius,next.screen.width-next.dot.gutter-next.dot.radius);
  state.bottom=state.bottom/previous.screen.width*next.screen.width;
  state.speed=(Math.sign(state.speed)||1)*next.dot.speed;
  if(JSON.stringify(previous.text.messages)!==JSON.stringify(next.text.messages)||previous.text.shuffle!==next.text.shuffle){
    state.messages=[...next.text.messages];state.message=0;state.lastText=state.elapsed;
  }
  if(JSON.stringify(previous.background_sequence)!==JSON.stringify(next.background_sequence)){
    state.color=0;state.lastColor=state.elapsed;
  }
}
export function track(s,c,yaw){s.hasFace=Number.isFinite(yaw);if(!s.hasFace)return;s.rawYaw=yaw;s.bottom+=(yawToX(yaw,s.offset,c.screen.width,c.max_yaw_deg)-s.bottom)*c.smooth_factor;}
export function step(s,c,dt){const w=c.screen.width,h=c.screen.height,scale=dt*c.fps/1000,lo=c.dot.gutter+c.dot.radius,hi=w-lo;s.top+=s.speed*scale;if(s.top<=lo||s.top>=hi){s.top=clamp(s.top,lo,hi);s.speed=s.top<=lo?Math.abs(s.speed):-Math.abs(s.speed);}const aligned=Math.abs(s.top-s.bottom)<=c.alignment_tolerance;const newAlignment=aligned&&!s.aligned;if(newAlignment)s.bubbles.push({radius:10,max:Math.max(w,h)*.75});s.aligned=aligned;s.bubbles=s.bubbles.filter(b=>(b.radius+=18*scale)<b.max);s.elapsed+=dt;if(s.messages.length&&s.elapsed-s.lastText>=c.text.seconds_per_message*1000){if(s.message===0&&c.text.shuffle)for(let i=s.messages.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[s.messages[i],s.messages[j]]=[s.messages[j],s.messages[i]];}s.message=(s.message+1)%s.messages.length;s.lastText=s.elapsed;}if(s.elapsed-s.lastColor>=c.timers.color_change_interval_ms){s.color++;s.lastColor=s.elapsed;}return newAlignment;}
const rgb=(v,fallback)=>`rgb(${(Array.isArray(v)&&v.length===3?v:fallback).join(',')})`;
export function draw(ctx,s,c,typing=null){const {width:w,height:h}=c.screen;const colors=c.background_sequence.filter(k=>c.colors[k]);ctx.fillStyle=rgb(c.colors[colors[s.color%colors.length]],[20,20,25]);ctx.fillRect(0,0,w,h);const circle=(x,y,r,fill)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();};for(const b of s.bubbles){ctx.beginPath();ctx.arc(w/2,h/2,b.radius,0,Math.PI*2);ctx.strokeStyle='rgba('+c.colors.ring.join(',')+','+(1-b.radius/b.max)+')';ctx.lineWidth=4;ctx.stroke();}ctx.fillStyle=rgb(c.colors[c.text.color],[200,200,200]);ctx.font=`${c.text.font_size}px ${c.text.font_name}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s.messages[s.message]??'',w/2,h/2+c.text.y_offset);if(typing?.word){ctx.save();ctx.globalAlpha=typing.opacity??1;ctx.fillStyle=rgb(c.colors[c.typing.color],[200,200,200]);ctx.font=`${c.typing.font_size}px ${c.typing.font_name}`;ctx.fillText(typing.word,w/2,h*c.typing.y_percent/100);ctx.restore();}const y=Math.floor(h*c.layout.target_y_percent/100),by=Math.floor(h*c.layout.head_y_percent/100);function line(x1,y1,x2,y2,color,width){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}if(Math.hypot(s.top-s.bottom,y-by)<=c.link_distance_threshold)line(s.top,y,s.bottom,by,rgb(c.colors.link,[255,255,255]),2);circle(s.top,y,c.dot.radius,rgb(c.colors[c.dot.color],[255,255,255]));line(0,by,w,by,rgb(c.colors.guide,[50,50,60]),1);circle(s.bottom,by,18,rgb(c.colors.head,[255,0,0]));circle(s.bottom,by,6,rgb(c.colors.head_center,[255,255,255]));}
