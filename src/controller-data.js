// Only scene data is sent to the controller, never camera frames or audio.
export function previewState(state) {
  return {
    top: state.top, bottom: state.bottom, color: state.color,
    hasFace: state.hasFace, aligned: state.aligned,
    bubbles: state.bubbles.map(b => ({radius: b.radius, max: b.max})),
    messages: [state.messages[state.message] ?? ''], message: 0
  };
}

export function messageSettings(text, seconds) {
  const messages = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!messages.length) throw Error('Enter at least one message, one per line.');
  if (messages.length > 100 || messages.some(message => message.length > 500))
    throw Error('Use up to 100 messages, with at most 500 characters each.');
  const seconds_per_message = Number(seconds);
  if (!Number.isFinite(seconds_per_message) || seconds_per_message < .1 || seconds_per_message > 3600)
    throw Error('Seconds per message must be between 0.1 and 3600.');
  return {text: {messages, seconds_per_message}};
}

export async function withMicrophonePermission(action, mediaDevices = globalThis.navigator?.mediaDevices, onStream = () => {}) {
  if (!mediaDevices?.getUserMedia) throw Error('Microphone permission requires HTTPS or localhost.');
  const stream = await mediaDevices.getUserMedia({audio: true, video: false});
  try { onStream(stream); return await action(); }
  finally { stream.getTracks().forEach(track => track.stop()); onStream(null); }
}
