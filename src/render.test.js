import test from 'node:test';
import assert from 'node:assert/strict';
import {config, createState} from './gaze.js';
import {fitScene, paintScene} from './render.js';

test('fullscreen maps both dots to the full portrait or landscape width without changing tracking state', () => {
  const cfg = config(), state = createState(cfg);
  state.top = 300; state.bottom = 900;
  for (const [width, height] of [[390,844], [844,390], [1920,1080]]) {
    const fitted = fitScene(state, cfg, width, height);
    assert.deepEqual(fitted.cfg.screen, {width, height});
    assert.equal(fitted.state.top, width / 4);
    assert.equal(fitted.state.bottom, width * .75);
    assert.ok(fitted.cfg.dot.radius >= cfg.dot.radius * .65);
  }
  assert.equal(state.top, 300);
  assert.deepEqual(cfg.screen, {width:1200,height:800});
});

test('paint uses the entire canvas viewport in fullscreen and restores configured dimensions on exit', () => {
  const cfg = config(), state = createState(cfg), transforms = [], backgrounds = [];
  const ctx = new Proxy({setTransform(...args){transforms.push(args);}, fillRect(...args){backgrounds.push(args);}}, {
    get(target, name) { return target[name] ?? (() => {}); }
  });
  const canvas = {width:1200,height:800,clientWidth:390,clientHeight:844,getContext:()=>ctx};
  paintScene(canvas, state, cfg, true);
  assert.deepEqual(backgrounds.at(-1), [0,0,390,844]);
  assert.equal(canvas.width / canvas.height, 390 / 844);
  assert.equal(transforms.at(-1)[1], 0);
  paintScene(canvas, state, cfg, false);
  assert.equal(canvas.width, 1200); assert.equal(canvas.height, 800);
  assert.deepEqual(backgrounds.at(-1), [0,0,1200,800]);
});

test('typing is scene text with configurable placement and scales in fullscreen', () => {
  const cfg=config({typing:{font_name:'Georgia',font_size:32,y_percent:72}}),state=createState(cfg),words=[];
  const ctx=new Proxy({fillText(text,x,y){words.push({text,x,y,font:this.font,opacity:this.globalAlpha});}}, {get:(target,key)=>target[key]??(()=>{})});
  const canvas={clientWidth:390,clientHeight:844,getContext:()=>ctx};
  paintScene(canvas,state,cfg,true,{word:'hello',opacity:.5});
  const word=words.find(value=>value.text==='hello');
  assert.equal(word.x,195);assert.equal(word.y,844*.72);assert.equal(word.font,'20.8px Georgia');assert.equal(word.opacity,.5);
  assert.throws(()=>config({typing:{y_percent:101}}));
});
