import test from 'node:test';import assert from 'node:assert/strict';import {config,createState,step,track,matrixYaw,yawToX} from './gaze.js';
test('yaw mapping and smoothing',()=>{const c=config(),s=createState(c);assert.equal(yawToX(18,0,1200),0);assert.equal(yawToX(-18,0,1200),1200);track(s,c,18);assert.equal(s.bottom,480);track(s,c,null);assert.equal(s.bottom,480);});
test('alignment makes one expanding ring and bounce reverses',()=>{const c=config({dot:{speed:0}}),s=createState(c);step(s,c,1000/60);step(s,c,1000/60);assert.equal(s.bubbles.length,1);s.top=1150;s.speed=8;step(s,c,1000/60);assert.ok(s.speed<0);});
test('rotation matrix yaw',()=>{const a=Math.PI/6;assert.ok(Math.abs(matrixYaw({data:[Math.cos(a),0,Math.sin(a),0,0,1,0,0,-Math.sin(a),0,Math.cos(a),0,0,0,0,1]})-30)<1e-9);});

test('step returns one event per alignment entry',()=>{
  const c=config({dot:{speed:0}}),s=createState(c);
  assert.equal(step(s,c,0),true);
  assert.equal(step(s,c,0),false);
  s.bottom+=50;
  assert.equal(step(s,c,0),false);
  s.bottom=s.top;
  assert.equal(step(s,c,0),true);
});
