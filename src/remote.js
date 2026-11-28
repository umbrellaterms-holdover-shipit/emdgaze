// Manual signaling keeps the static app independent of a signaling service.
// Public STUN discovers network addresses; no signaling backend or TURN relay.
let diagnosticAttempt = 0;
import {createDiagnostics,safeCandidatePairs} from './diagnostics.js';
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

export function createRemote({onMessage, onStatus, onDiagnostic = () => {}, onReport = () => {}}, {gatherTimeoutMs = 25000, candidateQuietMs = 750} = {}) {
  if (!globalThis.RTCPeerConnection) throw Error('This browser does not support device pairing.');
  const peer = new RTCPeerConnection({iceServers: [
    {urls: 'stun:stun.l.google.com:19302'},
    {urls: 'stun:stun.cloudflare.com:3478'}
  ]});
  let channel, closed = false, cancelGather;
  const attempt = ++diagnosticAttempt, started = Date.now();
  let role = 'unknown', operation = 'initialize';
  const serverErrors = new Set();
  const diagnostics = createDiagnostics(onReport);
  let statsPending = false;
  function reportFailure(reason) {
    if(closed)return;
    diagnostics.fail(reason);
    if(!statsPending&&peer.getStats){statsPending=true;Promise.resolve().then(()=>peer.getStats()).then(stats=>diagnostics.stats(safeCandidatePairs(stats))).catch(()=>diagnostics.record('stats-unavailable',{})).finally(()=>{statsPending=false;});}
  }
  // Log only selected metadata: never SDP, candidate addresses, or app messages.
  function log(event, details = {}, level = 'info') {
    const detailsToLog = {
      elapsedMs: Date.now() - started, role, operation,
      gathering: peer.iceGatheringState, ice: peer.iceConnectionState,
      connection: peer.connectionState, signaling: peer.signalingState,
      localCandidates: candidateSummary(peer.localDescription?.sdp),
      remoteCandidates: candidateSummary(peer.remoteDescription?.sdp), ...details
    };
    diagnostics.record(event,detailsToLog);
    console[level](`[EMDGaze WebRTC #${attempt}] ${event} ` + JSON.stringify(detailsToLog));
    if(level==='error')reportFailure(event);
  }
  async function run(nextRole, action) {
    role = nextRole;
    log('pairing-start');
    try { return await action(); }
    catch (error) { log('pairing-error', {errorName: error?.name || 'Error'}, 'error'); throw error; }
  }
  peer.onicecandidate = event => {
    const candidate = event.candidate;
    log(candidate ? 'local-candidate' : 'candidate-events-complete', candidate ? {
      candidateType: candidate.type || 'unknown', protocol: candidate.protocol || 'unknown',
      tcpType: candidate.tcpType || undefined
    } : {});
  };
  peer.onicegatheringstatechange = () => log('gathering-state');
  peer.oniceconnectionstatechange = () => log('ice-state', {}, peer.iceConnectionState === 'failed' ? 'error' : 'info');
  peer.onsignalingstatechange = () => log('signaling-state');
  peer.onicecandidateerror = event => {
    serverErrors.add(`${event.url || 'STUN'}: ${event.errorCode || 'unknown error'}`);
    log('stun-error', {server: event.url, errorCode: event.errorCode}, 'warn');
  };
  log('peer-created', {secureContext: globalThis.isSecureContext,
    online: globalThis.navigator?.onLine, browser: globalThis.navigator?.userAgent});
  function attach(next) {
    channel = next;
    channel.onopen = () => { log('data-channel-open'); onStatus('Connected'); };
    channel.onclose = () => { log('data-channel-close'); if (!closed) {reportFailure('data-channel-close');onStatus('Disconnected — pair again to reconnect');} };
    channel.onerror = () => { log('data-channel-error', {}, 'error'); onStatus('Connection error — pair again'); };
    channel.onmessage = event => {
      if (typeof event.data !== 'string' || event.data.length > 100000) return;
      try { onMessage(JSON.parse(event.data)); } catch { /* Ignore malformed packets. */ }
    };
  }
  peer.ondatachannel = event => attach(event.channel);
  peer.onconnectionstatechange = () => {
    log('connection-state', {}, peer.connectionState === 'failed' ? 'error' : 'info');
    if (!closed && ['failed', 'disconnected'].includes(peer.connectionState)) {
      reportFailure('connection-'+peer.connectionState);
      onStatus('Connection lost or failed — pair again; this network may need a relay');
    }
  };
  async function description(value) {
    onStatus('Gathering connection addresses…');
    onDiagnostic('');
    operation = 'set-local-description';
    log('local-description-start', {descriptionType: value.type});
    await peer.setLocalDescription(value);
    operation = 'gather-local-addresses';
    log('local-description-set');
    const gatheringFailed = () => peer.iceConnectionState === 'failed' || peer.connectionState === 'failed';
    const failure = () => {
      log('ice-failure-during-pairing', {stunErrors: [...serverErrors]}, 'error');
      const summary = candidateSummary(peer.localDescription?.sdp);
      const controller = value.type === 'answer';
      onStatus(summary.count ? 'Connection checks failed' : 'Browser could not gather connection addresses');
      const advice = summary.count
        ? controller
          ? 'The controller gathered addresses, but connection checks failed while creating the reply. Keep the camera page open and ask it to create a fresh invitation, then paste that invitation here and create a new reply. If this repeats, inspect about:webrtc; direct connectivity may be unavailable on these networks.'
          : 'The browser gathered addresses, but connection checks failed. Create a fresh invitation and keep both pages open while pairing.'
        : controller
          ? 'The controller gathered no connection addresses. Try “Allow microphone and create reply”. If you already did, ask the camera user for a fresh invitation and keep both pages open. If it repeats, inspect about:webrtc or compare in Chrome/Edge; microphone permission alone did not resolve this failure.'
          : 'WebRTC failed while gathering local addresses, before pairing. Try starting the camera or using “Allow microphone and create invitation”, then create a fresh invitation. If it repeats, inspect about:webrtc or compare in Chrome/Edge.';
      return Error(advice + ` Details: gathering=${peer.iceGatheringState}; ICE=${peer.iceConnectionState}; connection=${peer.connectionState || 'unknown'}; candidates=${summary.count}; public=${summary.publicAddress ? 'yes' : 'no'}.` + (serverErrors.size ? ' STUN: '+[...serverErrors].join('; ') : ''));
    };
    // An answer starts connectivity checks against the invitation immediately.
    // Failed checks do not prove that local address gathering has finished.
    const abortGathering = () => gatheringFailed() && value.type === 'offer' && !candidateSummary(peer.localDescription?.sdp).count;
    if (abortGathering()) throw failure();
    if (peer.iceGatheringState !== 'complete') await new Promise((resolve, reject) => {
      let settled;
      const timeout = setTimeout(() => { log('gathering-timeout', {timeoutMs: gatherTimeoutMs}, 'warn'); cleanup(); resolve(); }, gatherTimeoutMs);
      function cleanup() { clearTimeout(timeout); clearTimeout(settled); peer.removeEventListener('icecandidate', candidate); peer.removeEventListener('icegatheringstatechange', change); peer.removeEventListener('iceconnectionstatechange', failed); peer.removeEventListener('connectionstatechange', failed); cancelGather = null; }
      // A slow STUN request on another interface can keep gathering open for
      // ~40 seconds. Do not hold manual signaling hostage after public
      // candidates are already available: connectivity checks start now.
      function candidate() {
        clearTimeout(settled);
        if(candidateSummary(peer.localDescription?.sdp).publicAddress)settled=setTimeout(()=>{
          log('public-candidates-settled', {quietMs:candidateQuietMs});cleanup();resolve();
        },candidateQuietMs);
      }
      function change() { if (peer.iceGatheringState === 'complete') { cleanup(); resolve(); } }
      function failed() { if (abortGathering()) { cleanup(); reject(failure()); } }
      cancelGather = () => { cleanup(); reject(Error('Pairing cancelled.')); };
      peer.addEventListener('icecandidate', candidate);
      peer.addEventListener('icegatheringstatechange', change);
      peer.addEventListener('iceconnectionstatechange', failed);
      peer.addEventListener('connectionstatechange', failed);
      change();
      failed();
      if(cancelGather)candidate();
    });
    if (closed) throw Error('Pairing cancelled.');
    const summary = candidateSummary(peer.localDescription?.sdp);
    if (!summary.count) {
      if (gatheringFailed()) throw failure();
      log('no-local-candidates', {stunErrors: [...serverErrors]}, 'error');
      onStatus('Could not create pairing text');
      throw Error('The browser gathered no connection addresses. Check that WebRTC is enabled and UDP is not blocked by a VPN, browser privacy setting, or firewall. ' + [...serverErrors].join('; '));
    }
    if (gatheringFailed()) log('pairing-text-preserved-after-connection-failure', {}, 'warn');
    onDiagnostic(summary.publicAddress ? 'Public network address found.' : 'Only local addresses found. You can try pairing locally, but connecting across networks may fail because STUN did not return a public address.' + (serverErrors.size ? ' '+[...serverErrors].join('; ') : ''));
    onStatus(value.type === 'offer' ? 'Invitation ready — waiting for controller reply' : 'Reply ready — send it to the camera user');
    operation = 'waiting-for-pairing';
    log('pairing-text-ready', {descriptionType: value.type});
    return JSON.stringify(peer.localDescription);
  }
  return {
    reportFailure(reason, errorName) { log('operation-error', {reason, errorName}, 'error'); },
    async offer() { return run('camera', async () => { operation = 'create-offer'; attach(peer.createDataChannel('settings')); return await description(await peer.createOffer()); }); },
    async answer(text) { return run('controller', async () => { operation = 'set-remote-offer'; log('remote-description-start'); await peer.setRemoteDescription(decodePairing(text, 'offer')); log('remote-description-set'); operation = 'create-answer'; return await description(await peer.createAnswer()); }); },
    async accept(text) { return run('camera', async () => { operation = 'set-remote-answer'; log('remote-description-start'); await peer.setRemoteDescription(decodePairing(text, 'answer')); operation = 'connecting'; log('remote-description-set'); onStatus('Connecting…'); }); },
    send(message) { if (channel?.readyState !== 'open') return false; channel.send(JSON.stringify(message)); return true; },
    close() { log('peer-close'); closed = true; cancelGather?.(); channel?.close(); peer.close(); }
  };
}
