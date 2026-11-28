// Reports stay in memory. Never accept SDP, application messages, or raw stats.
export function createDiagnostics(onReport = () => {}) {
  const startedAt = new Date().toISOString(), events = [];
  let failure = null, stats = null;
  function text() {
    return 'EMDGaze connection bug report\n' + JSON.stringify({
      formatVersion: 1, appVersion: '0.1.0', startedAt,
      generatedAt: new Date().toISOString(),
      browser: globalThis.navigator?.userAgent,
      secureContext: globalThis.isSecureContext, online: globalThis.navigator?.onLine,
      failure, candidatePairs: stats, events,
      privacy: 'No IP addresses, pairing text, credentials, camera/audio, messages, or shared typing are included. Nothing is sent automatically.'
    }, null, 2);
  }
  function publish(){if(failure)onReport(text());}
  return {
    record(event, details){events.push({event,...details});if(events.length>250)events.shift();publish();},
    fail(reason){failure={reason,at:new Date().toISOString()};publish();},
    stats(value){stats=value;publish();},
    text
  };
}

export function safeCandidatePairs(stats) {
  const pairs=[];
  stats.forEach(value=>{
    if(value.type!=='candidate-pair')return;
    const local=stats.get(value.localCandidateId),remote=stats.get(value.remoteCandidateId);
    pairs.push({state:value.state,nominated:value.nominated,
      localType:local?.candidateType,remoteType:remote?.candidateType,
      protocol:local?.protocol,localRelayProtocol:local?.relayProtocol,
      requestsSent:value.requestsSent,responsesReceived:value.responsesReceived,
      requestsReceived:value.requestsReceived,responsesSent:value.responsesSent,
      bytesSent:value.bytesSent,bytesReceived:value.bytesReceived,
      currentRoundTripTime:value.currentRoundTripTime});
  });
  return pairs.slice(0,100);
}
