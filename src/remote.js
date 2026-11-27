// Manual signaling keeps the static app independent of a signaling service.
// Public STUN discovers network addresses; no signaling backend or TURN relay.
export function decodePairing(text, type) {
  if (text.length > 100000) throw Error('Pairing text is too long.');
  let value;
  try { value = JSON.parse(text); } catch { throw Error('Paste the complete pairing text.'); }
  if (value?.type !== type || typeof value.sdp !== 'string' || !value.sdp.startsWith('v=0'))
    throw Error(`Expected ${type === 'offer' ? 'camera invitation' : 'controller reply'} text.`);
  return {type: value.type, sdp: value.sdp};
}

export function candidateSummary(sdp = '') {
  const candidates = sdp.split(/\r?\n/).filter(line => line.startsWith('a=candidate:'));
  return {count: candidates.length, publicAddress: candidates.some(line => / typ (srflx|relay)\b/.test(line))};
}

export function createRemote({onMessage, onStatus, onDiagnostic = () => {}}, {gatherTimeoutMs = 25000} = {}) {
  if (!globalThis.RTCPeerConnection) throw Error('This browser does not support device pairing.');
  const peer = new RTCPeerConnection({iceServers: [
    {urls: 'stun:stun.l.google.com:19302'},
    {urls: 'stun:stun.cloudflare.com:3478'}
  ]});
  let channel, closed = false, cancelGather;
  const serverErrors = new Set();
  peer.onicecandidateerror = event => {
    serverErrors.add(`${event.url || 'STUN'}: ${event.errorCode || 'unknown error'}`);
  };
  function attach(next) {
    channel = next;
    channel.onopen = () => onStatus('Connected');
    channel.onclose = () => { if (!closed) onStatus('Disconnected — pair again to reconnect'); };
    channel.onerror = () => onStatus('Connection error — pair again');
    channel.onmessage = event => {
      if (typeof event.data !== 'string' || event.data.length > 100000) return;
      try { onMessage(JSON.parse(event.data)); } catch { /* Ignore malformed packets. */ }
    };
  }
  peer.ondatachannel = event => attach(event.channel);
  peer.onconnectionstatechange = () => {
    if (!closed && ['failed', 'disconnected'].includes(peer.connectionState))
      onStatus('Connection lost or failed — pair again; this network may need a relay');
  };
  async function description(value) {
    onStatus('Gathering connection addresses…');
    onDiagnostic('');
    await peer.setLocalDescription(value);
    const gatheringFailed = () => peer.iceConnectionState === 'failed' || peer.connectionState === 'failed';
    const failure = () => {
      onStatus('Browser could not gather connection addresses');
      return Error('WebRTC failed while gathering local addresses, before pairing. In Firefox, try starting the camera first, then create a fresh invitation. If it still fails, open about:webrtc and inspect the connection log, or compare in Chrome/Edge. A TURN relay is not yet a confirmed fix for this failure.');
    };
    if (gatheringFailed()) throw failure();
    if (peer.iceGatheringState !== 'complete') await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { cleanup(); resolve(); }, gatherTimeoutMs);
      function cleanup() { clearTimeout(timeout); peer.removeEventListener('icegatheringstatechange', change); peer.removeEventListener('iceconnectionstatechange', failed); peer.removeEventListener('connectionstatechange', failed); cancelGather = null; }
      function change() { if (peer.iceGatheringState === 'complete') { cleanup(); resolve(); } }
      function failed() { if (gatheringFailed()) { cleanup(); reject(failure()); } }
      cancelGather = () => { cleanup(); reject(Error('Pairing cancelled.')); };
      peer.addEventListener('icegatheringstatechange', change);
      peer.addEventListener('iceconnectionstatechange', failed);
      peer.addEventListener('connectionstatechange', failed);
      change();
      failed();
    });
    if (closed) throw Error('Pairing cancelled.');
    const summary = candidateSummary(peer.localDescription?.sdp);
    if (!summary.count) {
      onStatus('Could not create pairing text');
      throw Error('The browser gathered no connection addresses. Check that WebRTC is enabled and UDP is not blocked by a VPN, browser privacy setting, or firewall. ' + [...serverErrors].join('; '));
    }
    onDiagnostic(summary.publicAddress ? 'Public network address found.' : 'Only local addresses found. You can try pairing locally, but connecting across networks may fail because STUN did not return a public address.' + (serverErrors.size ? ' '+[...serverErrors].join('; ') : ''));
    onStatus(value.type === 'offer' ? 'Invitation ready — waiting for controller reply' : 'Reply ready — send it to the camera user');
    return JSON.stringify(peer.localDescription);
  }
  return {
    async offer() { attach(peer.createDataChannel('settings')); return description(await peer.createOffer()); },
    async answer(text) { await peer.setRemoteDescription(decodePairing(text, 'offer')); return description(await peer.createAnswer()); },
    async accept(text) { await peer.setRemoteDescription(decodePairing(text, 'answer')); onStatus('Connecting…'); },
    send(message) { if (channel?.readyState !== 'open') return false; channel.send(JSON.stringify(message)); return true; },
    close() { closed = true; cancelGather?.(); channel?.close(); peer.close(); }
  };
}
