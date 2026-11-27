import React, {useEffect, useState} from 'react';
import {defaults} from './gaze.js';
import {rgbToHex,hexToRgb,renameColor} from './workspace.js';

export function NumberSetting({label,value,min,max,step=1,onCommit}) {
  const display=String(Number(value.toFixed(3)));
  const [draft,setDraft]=useState(display);
  useEffect(()=>setDraft(display),[display]);
  return <label className="setting-field"><span>{label}</span><input type="number" min={min} max={max} step={step} value={draft} onChange={event=>setDraft(event.target.value)} onBlur={()=>{if(draft===display)return;if(draft.trim()&&Number.isFinite(Number(draft))){if(onCommit(Number(draft))===false)setDraft(display);}else setDraft(display);}} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}/></label>;
}
function TextSetting({label,value,onCommit,disabled=false}) {
  const [draft,setDraft]=useState(value);
  useEffect(()=>setDraft(value),[value]);
  return <label className="setting-field"><span>{label}</span><input disabled={disabled} value={draft} onChange={event=>setDraft(event.target.value)} onBlur={()=>{if(onCommit(draft)===false)setDraft(value);}} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}/></label>;
}
function ColorSelect({label,value,colors,onChange}) {
  return <label className="setting-field"><span>{label}</span><select value={value} onChange={event=>onChange(event.target.value)}>{Object.keys(colors).map(name=><option key={name} value={name}>{name}</option>)}</select></label>;
}
function RangeSetting({label,value,min=0,max=100,step=.1,onChange,unit='%'}) {
  return <label className="setting-field range-setting"><span>{label} <output>{Number(value.toFixed(1))}{unit}</output></span><input type="range" min={Math.min(min,value)} max={Math.max(max,value)} step={step} value={value} onChange={event=>onChange(Number(event.target.value))}/></label>;
}
function FontSelect({label,value,onChange}) {
  const fonts=['monospace','sans-serif','serif','system-ui','Arial','Verdana','Georgia','Times New Roman','Courier New'];
  if(!fonts.includes(value))fonts.unshift(value);
  return <label className="setting-field"><span>{label}</span><select value={value} onChange={event=>onChange(event.target.value)}>{fonts.map(font=><option key={font} style={{fontFamily:font}}>{font}</option>)}</select></label>;
}

export function WorkspaceSettings({cfg,patch,replace,part='all'}) {
  const [name,setName]=useState(''),[newColor,setNewColor]=useState('#82cdb0'),[error,setError]=useState('');
  const numeric=(label,group,key,min,max,step=1)=><NumberSetting key={key} label={label} value={group?cfg[group][key]:cfg[key]} min={min} max={max} step={step} onCommit={value=>patch(group?{[group]:{[key]:value}}:{[key]:value})}/>;
  function attempt(action) { try {setError('');return action();}catch(e){setError(e.message);return false;} }
  const roles={bg1:'Default background',text:'Message text',dot:'Target dot',head:'Head dot',head_center:'Head dot center',link:'Connecting line',ring:'Alignment rings',guide:'Head-position guide'};
  const sequence=cfg.background_sequence;
  function move(index,direction) {const next=[...sequence];[next[index],next[index+direction]]=[next[index+direction],next[index]];patch({background_sequence:next});}
  return <>
    {part!=='settings'&&<section className="panel"><div className="section-heading"><div><span className="eyebrow">TYPE & PLACEMENT</span><h2>Text appearance</h2></div><span className="hint">Saves live</span></div><div className="setting-grid">
      {numeric('Font size','text','font_size',1,300)}<FontSelect label="Font family" value={cfg.text.font_name} onChange={font_name=>patch({text:{font_name}})}/>
      <RangeSetting label="Message Y position" value={50+cfg.text.y_offset/cfg.screen.height*100} onChange={value=>patch({text:{y_offset:(value-50)*cfg.screen.height/100}})}/><ColorSelect label="Message color" value={cfg.text.color} colors={cfg.colors} onChange={color=>patch({text:{color}})}/>
    </div><h3>Client typing</h3><div className="setting-grid">{numeric('Typing font size','typing','font_size',1,300)}<FontSelect label="Typing font family" value={cfg.typing.font_name} onChange={font_name=>patch({typing:{font_name}})}/><RangeSetting label="Typing Y position" value={cfg.typing.y_percent} onChange={y_percent=>patch({typing:{y_percent}})}/><ColorSelect label="Typing color" value={cfg.typing.color} colors={cfg.colors} onChange={color=>patch({typing:{color}})}/></div><p className="hint">Positions run from the top (0%) to the bottom (100%). Typing appears directly in the scene, one word at a time.</p></section>}
    {part!=='text'&&<>
    <section className="panel"><div className="section-heading"><div><span className="eyebrow">PALETTE</span><h2>Named colors</h2></div><span className="hint">Saves live</span></div><p>Choose a swatch to edit its color. Names can be reused for text, dots, and background steps.</p>
      <div className="palette-list">{Object.entries(cfg.colors).map(([key,rgb])=>{
        const reserved=Object.hasOwn(defaults.colors,key),inUse=sequence.includes(key)||cfg.text.color===key||cfg.typing.color===key||cfg.dot.color===key;
        return <div className="palette-row" key={key}><input type="color" aria-label={'Color '+key} value={rgbToHex(rgb)} onInput={event=>patch({colors:{[key]:hexToRgb(event.currentTarget.value)}})} onChange={event=>patch({colors:{[key]:hexToRgb(event.target.value)}})}/><div className="palette-name"><TextSetting label={roles[key]||'Color name'} value={key} disabled={reserved} onCommit={value=>attempt(()=>replace(renameColor(cfg,key,value)))}/><span className="hint">{rgbToHex(rgb).toUpperCase()}</span></div>{!reserved&&<button className="text-button" disabled={inUse} title={inUse?'Remove this color from the sequence and selections first':'Remove color'} aria-label={'Remove color '+key} onClick={()=>{const colors={...cfg.colors};delete colors[key];replace({...cfg,colors});}}>Remove</button>}</div>;
      })}</div>
      <form className="add-color" onSubmit={event=>{event.preventDefault();attempt(()=>{if(!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(name)||['constructor','prototype','__proto__'].includes(name))throw Error('Use a unique name starting with a letter (letters, digits, underscores and hyphens; up to 40 characters).');if(Object.hasOwn(cfg.colors,name))throw Error('That color name already exists.');if(patch({colors:{[name]:hexToRgb(newColor)}}))setName('');});}}><label className="setting-field"><span>New color name</span><input value={name} onChange={event=>setName(event.target.value)} placeholder="e.g. Ocean" maxLength={40}/></label><input aria-label="New color" type="color" value={newColor} onInput={event=>setNewColor(event.currentTarget.value)} onChange={event=>setNewColor(event.target.value)}/><button type="submit" className="secondary">Add color</button></form>{error&&<p role="alert" className="error">{error}</p>}
    </section>
    <section className="panel"><div className="section-heading"><div><span className="eyebrow">BACKGROUND</span><h2>Color sequence</h2></div><span className="hint">Saves live</span></div><p>Backgrounds cycle in this order. Repeat a color to give it another step.</p><ol className="sequence-list">{sequence.map((color,index)=><li key={index}><span className="sequence-index">{index+1}</span><span className="sequence-swatch" style={{background:rgbToHex(cfg.colors[color])}}/><label className="sr-only" htmlFor={'sequence-'+index}>Background step {index+1}</label><select id={'sequence-'+index} value={color} onChange={event=>patch({background_sequence:sequence.map((value,i)=>i===index?event.target.value:value)})}>{Object.keys(cfg.colors).map(key=><option key={key}>{key}</option>)}</select><button className="text-button" aria-label={'Move step '+(index+1)+' up'} disabled={!index} onClick={()=>move(index,-1)}>↑</button><button className="text-button" aria-label={'Move step '+(index+1)+' down'} disabled={index===sequence.length-1} onClick={()=>move(index,1)}>↓</button><button className="text-button" aria-label={'Remove step '+(index+1)} disabled={sequence.length===1} onClick={()=>patch({background_sequence:sequence.filter((_,i)=>i!==index)})}>×</button></li>)}</ol><button className="secondary" onClick={()=>patch({background_sequence:[...sequence,sequence.at(-1)]})}>Add background step</button><div className="setting-grid sequence-timing"><NumberSetting label="Seconds per background" value={cfg.timers.color_change_interval_ms/1000} min={.1} max={3600} step={.1} onCommit={value=>patch({timers:{color_change_interval_ms:value*1000}})}/></div></section>
    <section className="panel"><div className="section-heading"><div><span className="eyebrow">POSITION & MOTION</span><h2>Dot layout</h2></div><span className="hint">Saves live</span></div><div className="setting-grid">
      <RangeSetting label="Target Y position" value={cfg.layout.target_y_percent} onChange={target_y_percent=>patch({layout:{target_y_percent}})}/><RangeSetting label="Head dot Y position" value={cfg.layout.head_y_percent} onChange={head_y_percent=>patch({layout:{head_y_percent}})}/>
      {numeric('Horizontal gutter (px)','dot','gutter',0,2000)}<ColorSelect label="Target color" value={cfg.dot.color} colors={cfg.colors} onChange={color=>patch({dot:{color}})}/>
      {numeric('Connecting-line distance (px)',null,'link_distance_threshold',0,10000)}
    </div><label className="check-setting"><input type="checkbox" checked={cfg.dot.initial_x!==undefined} onChange={event=>patch({dot:{initial_x:event.target.checked?cfg.screen.width/2:undefined}})}/>Use a custom starting X position</label>{cfg.dot.initial_x!==undefined&&numeric('Starting X (px)','dot','initial_x',0,cfg.screen.width)}<p className="hint">Y positions only move the display. Head tracking and alignment remain horizontal.</p></section>
    <section className="panel"><div className="section-heading"><div><span className="eyebrow">CANVAS & TIMING</span><h2>Screen settings</h2></div><span className="hint">Saves live</span></div><div className="setting-grid">{numeric('Canvas width (px)','screen','width',100,4096)}{numeric('Canvas height (px)','screen','height',100,4096)}{numeric('Motion frame rate',null,'fps',1,120)}</div><p className="hint">These define the simulation coordinates. Fullscreen rendering still fills the client’s screen. Number fields save when you leave the field or press Enter.</p></section>
  </>}
  </>;
}
