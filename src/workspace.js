import {config} from './gaze.js';
import {merge} from './config.js';

export const WORKSPACE_KEY = 'emdgaze-controller-workspace-v1';
export const MESSAGE_DRAFT_KEY = 'emdgaze-controller-messages-draft-v1';
export const CAMERA_MESSAGE_DRAFT_KEY = 'emdgaze-camera-messages-draft-v1';

export function initialWorkspace(storage) {
  try {
    const saved=readWorkspace(storage);
    return {saved,cfg:saved?.cfg||config(),autoApply:saved?.autoApply??true};
  } catch(error) {
    return {saved:null,cfg:config(),autoApply:true,error:'Saved workspace: '+error.message};
  }
}

export function readWorkspace(storage) {
  const value = storage.getItem(WORKSPACE_KEY);
  if (!value) return null;
  const saved = JSON.parse(value);
  if(!saved?.cfg||typeof saved.cfg!=='object'||Array.isArray(saved.cfg))throw Error('Workspace settings are invalid');
  return {cfg:config(saved.cfg), autoApply:saved.autoApply !== false};
}
export function writeWorkspace(storage, cfg, autoApply) {
  const next = config(cfg);
  storage.setItem(WORKSPACE_KEY, JSON.stringify({cfg:next,autoApply}));
  return next;
}
export function patchWorkspace(cfg, patch) { return config(merge(cfg, patch)); }
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value==='object' ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]).filter(([,v])=>v!==undefined)) : value;
export const sameConfig = (a,b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
export const rgbToHex = rgb => '#'+rgb.map(value=>value.toString(16).padStart(2,'0')).join('');
export function hexToRgb(hex) {
  if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('Use a six-digit hex color');
  return [1,3,5].map(start=>parseInt(hex.slice(start,start+2),16));
}
export function renameColor(cfg, from, to) {
  if(!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(to)||['constructor','prototype','__proto__'].includes(to))throw Error('Use a color name starting with a letter, up to 40 letters, digits, underscores or hyphens');
  if(from===to)return cfg;
  if(Object.hasOwn(cfg.colors,to))throw Error('That color name already exists');
  const colors={...cfg.colors,[to]:cfg.colors[from]}; delete colors[from];
  return config({...cfg,colors,background_sequence:cfg.background_sequence.map(name=>name===from?to:name),
    text:{...cfg.text,color:cfg.text.color===from?to:cfg.text.color},typing:{...cfg.typing,color:cfg.typing.color===from?to:cfg.typing.color},dot:{...cfg.dot,color:cfg.dot.color===from?to:cfg.dot.color}});
}
