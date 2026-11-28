import test from 'node:test';
import assert from 'node:assert/strict';
import {createDiagnostics,safeCandidatePairs} from './diagnostics.js';

test('reports appear on failure, retain a bounded timeline, and update with late statistics',()=>{
  const reports=[],diagnostics=createDiagnostics(value=>reports.push(value));
  diagnostics.record('peer-created',{role:'controller'});
  assert.equal(reports.length,0);
  diagnostics.fail('connection-failed');
  assert.match(reports.at(-1),/connection-failed/);
  for(let index=0;index<300;index++)diagnostics.record('ice-state',{elapsedMs:index});
  diagnostics.stats([{state:'failed',requestsSent:7,responsesReceived:0}]);
  const data=JSON.parse(reports.at(-1).split('\n').slice(1).join('\n'));
  assert.equal(data.events.length,250);
  assert.equal(data.candidatePairs[0].responsesReceived,0);
  assert.equal(data.failure.reason,'connection-failed');
});

test('candidate-pair report includes outcomes without addresses, credentials, or raw stats',()=>{
  const stats=new Map([
    ['local',{type:'local-candidate',candidateType:'srflx',protocol:'udp',address:'192.0.2.15',port:1234,usernameFragment:'secret'}],
    ['remote',{type:'remote-candidate',candidateType:'host',address:'198.51.100.15'}],
    ['pair',{type:'candidate-pair',localCandidateId:'local',remoteCandidateId:'remote',state:'failed',requestsSent:9,responsesReceived:0,secret:'private'}]
  ]);
  const result=safeCandidatePairs(stats);
  assert.equal(result[0].localType,'srflx');assert.equal(result[0].requestsSent,9);
  assert.doesNotMatch(JSON.stringify(result),/192\.0|198\.51|secret|private|1234/);
});
