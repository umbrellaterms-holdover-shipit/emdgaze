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
