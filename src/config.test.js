import test from 'node:test';
import assert from 'node:assert/strict';
import {merge,overrides} from './config.js';
test('only changed settings persist across site updates',()=>{const base={dot:{speed:8,radius:15},messages:['a']};const delta=overrides(base,{dot:{speed:4,radius:15},messages:['a']});assert.deepEqual(delta,{dot:{speed:4}});assert.deepEqual(merge({dot:{speed:9,radius:20},messages:['b']},delta),{dot:{speed:4,radius:20},messages:['b']});});
test('arrays replace and unchanged settings produce no overrides',()=>{assert.deepEqual(merge({a:[1,2]},{a:[3]}),{a:[3]});assert.deepEqual(overrides({a:[1],b:{x:2}},{a:[1],b:{x:2}}),{});});
