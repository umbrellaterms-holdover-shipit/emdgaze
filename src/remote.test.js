import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePairing, createRemote, candidateSummary} from './remote.js';

test('pairing accepts only the expected SDP description', () => {
  const offer = {type: 'offer', sdp: 'v=0\r\nexample'};
  assert.deepEqual(decodePairing(JSON.stringify(offer), 'offer'), offer);
  assert.throws(() => decodePairing(JSON.stringify(offer), 'answer'), /controller reply/);
  for (const value of ['garbage', 'null', '{}', '{"type":"offer","sdp":42}'])
    assert.throws(() => decodePairing(value, 'offer'));
  assert.throws(() => decodePairing('x'.repeat(100001), 'offer'), /too long/);
});

test('remote reports unsupported browsers clearly', () => {
  if (!globalThis.RTCPeerConnection) assert.throws(() => createRemote({}), /does not support/);
});

test('slow ICE gathering preserves usable invitations and reports missing public addresses', async () => {
  const original = globalThis.RTCPeerConnection;
  const candidate = 'a=candidate:1 1 udp 123 device.local 5000 typ host\r\n';
  let sdp = 'v=0\r\n'+candidate;
  class Peer {
    iceGatheringState = 'gathering';
    createDataChannel() { return {close(){}}; }
    async createOffer() { return {type: 'offer', sdp}; }
    async setLocalDescription(value) { this.localDescription = value; }
    addEventListener() {}
    removeEventListener() {}
    close() {}
  }
  globalThis.RTCPeerConnection = Peer;
  try {
    const statuses = [], diagnostics = [];
    const remote = createRemote({onMessage(){}, onStatus: s => statuses.push(s), onDiagnostic: s => diagnostics.push(s)}, {gatherTimeoutMs: 1});
    assert.equal(JSON.parse(await remote.offer()).sdp, sdp);
    assert.match(statuses.at(-1), /Invitation ready/);
    assert.match(diagnostics.at(-1), /Only local addresses/);
    remote.close();
    sdp = 'v=0\r\n';
    const empty = createRemote({onMessage(){}, onStatus(){}}, {gatherTimeoutMs: 1});
    await assert.rejects(empty.offer(), /gathered no connection addresses/);
    empty.close();
  } finally { globalThis.RTCPeerConnection = original; }
});

test('public candidate detection does not confuse host addresses with STUN results', () => {
  assert.deepEqual(candidateSummary('v=0\r\na=candidate:1 1 udp 123 host.local 5000 typ host\r\n'), {count: 1, publicAddress: false});
  assert.deepEqual(candidateSummary('v=0\r\na=candidate:2 1 udp 123 192.0.2.1 5000 typ srflx\r\n'), {count: 1, publicAddress: true});
});

test('controller reply survives gathering timeout after early connection failure with public candidates', async () => {
  const original=globalThis.RTCPeerConnection;
  class Peer extends EventTarget {
    iceGatheringState='gathering';iceConnectionState='disconnected';connectionState='failed';
    async setRemoteDescription(value){this.remoteDescription=value;}
    async createAnswer(){return {type:'answer',sdp:'v=0\r\na=candidate:1 1 udp 123 192.0.2.1 5000 typ srflx\r\n'};}
    async setLocalDescription(value){this.localDescription=value;}
    close(){}
  }
  globalThis.RTCPeerConnection=Peer;
  try {
    const statuses=[];
    const remote=createRemote({onMessage(){},onStatus:value=>statuses.push(value)}, {gatherTimeoutMs:1});
    const reply=JSON.parse(await remote.answer(JSON.stringify({type:'offer',sdp:'v=0\r\n'})));
    assert.equal(reply.type,'answer');assert.equal(candidateSummary(reply.sdp).publicAddress,true);
    assert.match(statuses.at(-1),/Reply ready/);remote.close();
  } finally {globalThis.RTCPeerConnection=original;}
});

test('public candidates release the reply before slow STUN gathering times out', async () => {
  const original=globalThis.RTCPeerConnection;
  let peer;
  class Peer extends EventTarget {
    constructor(){super();peer=this;}
    iceGatheringState='gathering';iceConnectionState='checking';connectionState='connecting';
    async setRemoteDescription(value){this.remoteDescription=value;}
    async createAnswer(){return {type:'answer',sdp:'v=0\r\n'};}
    async setLocalDescription(value){
      this.localDescription={...value,sdp:value.sdp+'a=candidate:1 1 udp 123 192.0.2.1 5000 typ srflx\r\n'};
    }
    close(){}
  }
  globalThis.RTCPeerConnection=Peer;
  try {
    const statuses=[];
    const remote=createRemote({onMessage(){},onStatus:value=>statuses.push(value)}, {gatherTimeoutMs:1000,candidateQuietMs:1});
    const result=await Promise.race([
      remote.answer(JSON.stringify({type:'offer',sdp:'v=0\r\n'})),
      new Promise(resolve=>{const timer=setTimeout(()=>resolve('too slow'),200);timer.unref();})
    ]);
    assert.notEqual(result,'too slow');
    assert.equal(JSON.parse(result).type,'answer');
    assert.equal(peer.iceGatheringState,'gathering');
    assert.equal(peer.connectionState,'connecting');
    assert.match(statuses.at(-1),/Reply ready/);remote.close();
  } finally {globalThis.RTCPeerConnection=original;}
});

test('Firefox-style ICE startup failure rejects without waiting for gathering completion', async () => {
  const original = globalThis.RTCPeerConnection;
  class FailedPeer extends EventTarget {
    iceGatheringState = 'gathering';
    iceConnectionState = 'new';
    createDataChannel() { return {close(){}}; }
    async createOffer() { return {type: 'offer', sdp: 'v=0\r\n'}; }
    async setLocalDescription(value) {
      this.localDescription = value;
      setTimeout(() => { this.iceConnectionState = 'failed'; this.dispatchEvent(new Event('iceconnectionstatechange')); }, 0);
    }
    close() {}
  }
  globalThis.RTCPeerConnection = FailedPeer;
  try {
    const statuses = [];
    const remote = createRemote({onMessage(){}, onStatus: s => statuses.push(s)});
    await assert.rejects(remote.offer(), /before pairing/);
    assert.equal(statuses.at(-1), 'Browser could not gather connection addresses');
    remote.close();
  } finally { globalThis.RTCPeerConnection = original; }
});


test('failed connection checks preserve a usable reply and exported JSON diagnostics', async () => {
  const originalPeer=globalThis.RTCPeerConnection, originalConsole={info:console.info,warn:console.warn,error:console.error}, logs=[];
  class Peer {
    iceGatheringState='complete'; iceConnectionState='failed'; connectionState='failed'; signalingState='stable';
    async setRemoteDescription(value){this.remoteDescription=value;}
    async createAnswer(){return {type:'answer',sdp:'v=0\r\na=candidate:1 1 udp 123 192.0.2.77 5000 typ host\r\n'};}
    async setLocalDescription(value){this.localDescription=value;this.onicecandidateerror({url:'stun:stun.l.google.com:19302',errorCode:701,address:'192.0.2.77',errorText:'private-address'});}
    close(){}
  }
  globalThis.RTCPeerConnection=Peer;
  for(const level of Object.keys(originalConsole))console[level]=(...args)=>logs.push(args);
  try {
    const remote=createRemote({onMessage(){},onStatus(){}});
    const reply=await remote.answer(JSON.stringify({type:'offer',sdp:'v=0\r\na=candidate:1 1 udp 123 198.51.100.99 5000 typ host\r\n'}));
    assert.equal(JSON.parse(reply).type,'answer');
    const records=logs.map(([line])=>[line,JSON.parse(line.slice(line.indexOf('{')))]);
    const failure=records.find(([label])=>label.includes('pairing-text-preserved-after-connection-failure'));
    assert.equal(failure[1].role,'controller');assert.equal(failure[1].localCandidates.count,1);
    assert.equal(failure[1].gathering,'complete');assert.equal(failure[1].ice,'failed');
    assert.ok(records.some(([label,details])=>label.includes('stun-error')&&details.errorCode===701));
    assert.ok(records.some(([label])=>label.includes('pairing-text-ready')));
    assert.doesNotMatch(JSON.stringify(logs),/192\.0\.2\.77|198\.51\.100\.99|a=candidate|private-address/);
    remote.close();
  } finally {globalThis.RTCPeerConnection=originalPeer;Object.assign(console,originalConsole);}
});
