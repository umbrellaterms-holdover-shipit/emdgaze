import test from 'node:test';
import assert from 'node:assert/strict';
import {config,createState,reconfigureState,step,draw} from './gaze.js';
import {initialWorkspace,readWorkspace,writeWorkspace,patchWorkspace,WORKSPACE_KEY,renameColor,rgbToHex,hexToRgb,sameConfig} from './workspace.js';

test('controller workspace survives new sessions and does not touch client overrides',()=>{
  const data=new Map([['emdgaze-overrides-v1','{"dot":{"speed":2}}']]);
  const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
  assert.equal(readWorkspace(storage),null);
  const cfg=config({text:{font_size:48,shuffle:false},layout:{target_y_percent:25,head_y_percent:75}});
  writeWorkspace(storage,cfg,false);
  const saved=readWorkspace(storage);
  assert.deepEqual(saved,{cfg,autoApply:false});
  assert.equal(data.get('emdgaze-overrides-v1'),'{"dot":{"speed":2}}');
  assert.throws(()=>writeWorkspace(storage,patchWorkspace(cfg,{text:{font_size:0}}),true));
  assert.equal(readWorkspace(storage).cfg.text.font_size,48);
  data.set(WORKSPACE_KEY,'{}');assert.throws(()=>readWorkspace(storage),/invalid/);
});

test('named color rename follows role and repeated sequence references',()=>{
  const cfg=config({colors:{Ocean:[12,34,56]},background_sequence:['Ocean','bg1','Ocean'],dot:{color:'Ocean'},text:{color:'Ocean'}});
  const renamed=renameColor(cfg,'Ocean','Sea');
  assert.deepEqual(renamed.background_sequence,['Sea','bg1','Sea']);
  assert.equal(renamed.text.color,'Sea');assert.equal(renamed.dot.color,'Sea');
  assert.equal(renamed.colors.Ocean,undefined);
  assert.deepEqual(hexToRgb(rgbToHex([12,34,56])),[12,34,56]);
  assert.throws(()=>renameColor(cfg,'Ocean','text'),/already exists/);
  assert.throws(()=>config({...cfg,background_sequence:[]}));
  assert.throws(()=>config({...cfg,colors:{Ocean:[999,0,0]}}));
  assert.ok(sameConfig({a:1,b:{x:2,y:3}},{b:{y:3,x:2},a:1}));
});

test('unshuffled messages follow the list across repeated cycles',()=>{
  const cfg=config({text:{messages:['a','b','c'],seconds_per_message:.1,shuffle:false}}),state=createState(cfg);
  const seen=[];
  for(let i=0;i<7;i++){seen.push(state.messages[state.message]);step(state,cfg,100);}
  assert.deepEqual(seen,['a','b','c','a','b','c','a']);
  const shuffled=config({...cfg,text:{...cfg.text,shuffle:true}});
  const running=createState(shuffled);running.messages=['c','a','b'];running.message=2;running.elapsed=900;
  reconfigureState(running,shuffled,cfg);
  assert.deepEqual(running.messages,['a','b','c']);assert.equal(running.message,0);assert.equal(running.lastText,900);
});

test('Y placement renders at configured percentages without changing horizontal alignment',()=>{
  const cfg=config({layout:{target_y_percent:20,head_y_percent:80},dot:{speed:0}}),state=createState(cfg),circles=[];
  const ctx=new Proxy({arc(...values){circles.push(values);}}, {get:(target,key)=>target[key]??(()=>{})});
  draw(ctx,state,cfg);
  assert.equal(circles[0][1],160);assert.equal(circles[1][1],640);
  assert.equal(step(state,cfg,0),true);
  assert.throws(()=>config({layout:{target_y_percent:101}}));
});


test('first-start and unavailable storage always provide an editable workspace immediately',()=>{
  for(const storage of [{getItem:()=>null},{getItem:()=>'{broken'},{getItem:()=>{throw Error('Storage blocked');}}]){
    const initial=initialWorkspace(storage);
    assert.ok(initial.cfg);assert.equal(initial.saved,null);assert.equal(initial.autoApply,true);
    assert.equal(initial.cfg.text.font_name,'sans-serif');assert.equal(initial.cfg.text.font_size,30);
    assert.ok(initial.cfg.typing.y_percent>initial.cfg.layout.head_y_percent);
  }
});

test('new ALLCAPS palette colors are added to old workspaces while preserving custom values and sequence',()=>{
  const saved={cfg:{colors:{BLUE:[1,2,3],CUSTOM:[4,5,6]},background_sequence:['CUSTOM','BLUE']},autoApply:false};
  const initial=initialWorkspace({getItem:()=>JSON.stringify(saved)});
  for(const name of ['RED','ORANGE','YELLOW','GREEN','BLUE','INDIGO','VIOLET','TEAL','CORAL','BLACK','WHITE'])assert.equal(initial.cfg.colors[name].length,3);
  assert.deepEqual(initial.cfg.colors.BLUE,[1,2,3]);assert.deepEqual(initial.cfg.background_sequence,['CUSTOM','BLUE']);
  assert.equal(initial.autoApply,false);
});
