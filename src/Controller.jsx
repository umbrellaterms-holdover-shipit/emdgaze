import React, {useEffect, useRef, useState} from 'react';
import {createRemote} from './remote.js';
import {draw, createState} from './gaze.js';
import {messageSettings, withMicrophonePermission} from './controller-data.js';

export function PrivacyNotice() {
  return <p className="privacy"><span aria-hidden="true">◈</span><span>Camera and microphone data is processed locally and never recorded. Only settings, dot positions, and display state are shared with your paired controller.</span></p>;
}

export function AppHeader({controller = false}) {
  return <header className="app-header"><a className="brand" href="#/"><span className="brand-mark" aria-hidden="true"><i/><i/></span>EMDGaze</a><nav className="page-switch" aria-label="App pages"><a href="#/" aria-current={!controller ? 'page' : undefined}>Camera</a><a href="#/controller" aria-current={controller ? 'page' : undefined}>Controller</a></nav></header>;
}

export function useRemote(onMessage, getSnapshot) {
  const connection = useRef(null), handlers = useRef({onMessage, getSnapshot});
  handlers.current = {onMessage, getSnapshot};
  const [status, setStatus] = useState('Not connected');
  const [diagnostic, setDiagnostic] = useState('');
  useEffect(() => () => connection.current?.close(), []);
  function begin() {
    connection.current?.close();
    setStatus('Preparing connection…');
    setDiagnostic('');
    const remote = createRemote({
      onMessage: message => handlers.current.onMessage(message),
      onDiagnostic: setDiagnostic,
      onStatus: next => {
        setStatus(next);
        if (next === 'Connected') {
          const snapshot = handlers.current.getSnapshot?.();
          if (snapshot) remote.send({type: 'snapshot', ...snapshot});
        }
      }
    });
    connection.current = remote;
    return remote;
  }
  return {status, diagnostic, begin, accept: text => connection.current.accept(text), send: message => connection.current?.send(message) || false,
    disconnect() { connection.current?.close(); connection.current = null; setStatus('Not connected'); setDiagnostic(''); }};
}

export function Pairing({remote, controller = false}) {
  const [input, setInput] = useState(''), [output, setOutput] = useState(''),
    [busy, setBusy] = useState(false), [error, setError] = useState(''), [copied, setCopied] = useState(false), [accepted, setAccepted] = useState(false);
  const permissionStream = useRef(null), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; permissionStream.current?.getTracks().forEach(track => track.stop()); }; }, []);
  async function generate() {
    if (!mounted.current) throw Error('Pairing cancelled.');
    setOutput('');
    setCopied(false); setAccepted(false);
    setOutput(await (controller ? remote.begin().answer(input) : remote.begin().offer()));
  }
  async function perform(action) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function disconnect() { remote.disconnect(); setOutput(''); setInput(''); setAccepted(false); setCopied(false); setError(''); }
  async function copy(text) {
    try { if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable. Expand the pairing text below and copy it manually.'); await navigator.clipboard.writeText(text); setCopied(true); setError(''); }
    catch (e) { setError(e.message); }
  }
  function outputText() {
    return <div className="pair-output"><div className="inline-actions"><button className="primary" onClick={() => copy(output)}>{copied ? 'Copied ✓' : controller ? 'Copy reply' : 'Copy invitation'}</button><span className="hint">{controller ? 'Send it back to the camera user.' : 'Send it to the controller user.'}</span></div><details><summary>View pairing text</summary><textarea aria-label={controller ? 'Controller reply text' : 'Invitation text'} className="pair-text" readOnly value={output} onFocus={e => e.target.select()}/></details></div>;
  }
  function permissionHelp() {
    return <details className="permission-help" open={error ? true : undefined}><summary>Firefox having trouble? Try permission access</summary><p>Temporarily allow the microphone to create {controller ? 'your reply' : 'an invitation'}. It stops automatically once the pairing text is ready. No audio is recorded or shared.</p><button className="secondary" disabled={busy || (controller && !input.trim())} onClick={() => perform(() => withMicrophonePermission(generate, navigator.mediaDevices, stream => {permissionStream.current = stream;}))}>Allow microphone and {controller ? 'create reply' : 'create invitation'}</button></details>;
  }
  if (remote.status === 'Connected') return <section className="connection-bar" aria-label="Device connection"><div><span className="status-dot online"/><strong>{controller ? 'Camera connected' : 'Controller connected'}</strong><span className="connection-detail">Changes sync live</span></div><button className="text-button" onClick={disconnect}>Disconnect</button></section>;
  return <section className="panel pairing"><div className="section-heading"><div><span className="eyebrow">DEVICE SETUP</span><h2>{controller ? 'Connect to the camera' : 'Connect a controller'}</h2></div><span className={'badge'+(busy ? ' pending' : '')}>{busy ? 'Preparing…' : output ? 'Step 2 of 2' : 'Step 1 of 2'}</span></div>
    <p>{controller ? 'Ask the camera user for an invitation. Exchange the pairing text once, then control the session here.' : 'The other person opens the controller page. Exchange pairing text once to link your devices.'}</p>
    {!controller && <div className="controller-address"><span className="field-caption">Controller address · open on the other device</span><a href="#/controller" target="_blank" rel="noopener">{location.href.split('#')[0]}#/controller</a></div>}
    <ol className="pair-steps">
      <li className={output ? 'complete' : 'active'}><div className="step-marker">{output ? '✓' : '1'}</div><div className="step-content"><h3>{controller ? 'Paste the invitation' : 'Send an invitation'}</h3>
        {controller ? <><label className="sr-only" htmlFor="pair-invitation">Camera invitation</label><textarea id="pair-invitation" className="pair-text" placeholder="Paste the invitation from the camera user…" value={input} onChange={e => setInput(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off"/><button className={output ? 'secondary' : 'primary'} disabled={busy || !input.trim()} onClick={() => perform(generate)}>{output ? 'Create new reply' : 'Create reply'}</button>{!output && permissionHelp()}</>
          : output ? outputText() : <><button className="primary" disabled={busy} onClick={() => perform(generate)}>Create invitation</button>{permissionHelp()}</>}
      </div></li>
      <li className={output ? 'active' : 'upcoming'} aria-disabled={!output}><div className="step-marker">2</div><div className="step-content"><h3>{controller ? 'Send your reply back' : 'Paste the reply & connect'}</h3>
        {controller ? output ? <>{outputText()}<p className="hint">Waiting for the camera user to paste your reply and connect. Keep this page open.</p></> : <p className="hint">Your reply will appear here after step 1.</p>
          : <><label className="sr-only" htmlFor="pair-reply">Controller reply</label><textarea id="pair-reply" className="pair-text" placeholder="Paste the reply from the controller user…" disabled={!output || busy} value={input} onChange={e => setInput(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off"/><button className="primary" disabled={busy || !output || !input.trim() || accepted} onClick={() => perform(async () => { await remote.accept(input); setAccepted(true); })}>{accepted ? 'Connecting…' : 'Connect controller'}</button></>}
      </div></li>
    </ol>
    {(busy || error || output) && <div className="pair-feedback"><p role="status">{remote.status}</p>{error && <p role="alert" className="error">{error}</p>}{output && remote.diagnostic && <p className="hint">{remote.diagnostic}</p>}{!busy && <button className="text-button" onClick={disconnect}>Start over</button>}</div>}
    <details className="network-help"><summary>Connection & privacy details</summary><p>Keep both pages visible. Public STUN helps devices connect across networks, but some networks require a relay, which this app does not use. Pairing text is private session access.</p><PrivacyNotice/></details>
  </section>;
}

const controls = [
  ['Target speed', 'dot', 'speed', 0, 30, .5],
  ['Target radius', 'dot', 'radius', 1, 100, 1],
  ['Head movement range (degrees)', null, 'max_yaw_deg', 1, 90, 1],
  ['Smoothing', null, 'smooth_factor', 0, 1, .01],
  ['Alignment tolerance', null, 'alignment_tolerance', 0, 300, 1],
  ['Background volume', 'audio', 'background_volume', 0, 1, .01],
  ['Chime volume', 'audio', 'chime_volume', 0, 1, .01]
];

function MessageEditor({cfg, connected, send}) {
  const [draft, setDraft] = useState(cfg.text.messages.join('\n'));
  const [seconds, setSeconds] = useState(String(cfg.text.seconds_per_message));
  const [dirty, setDirty] = useState(false), [pending, setPending] = useState(null), [notice, setNotice] = useState('');
  const saved = JSON.stringify(cfg.text.messages), savedSeconds = cfg.text.seconds_per_message;
  useEffect(() => {
    if (!dirty) { setDraft(JSON.parse(saved).join('\n')); setSeconds(String(savedSeconds)); }
    if (pending && JSON.stringify(pending.messages) === saved && pending.seconds_per_message === savedSeconds) {
      setPending(null); setDirty(false); setNotice('Messages applied on the camera device.');
    }
  }, [saved, savedSeconds, dirty, pending]);
  useEffect(() => { if (!connected) { setPending(null); setNotice(''); } }, [connected]);
  function apply(event) {
    event.preventDefault();
    try {
      const patch = messageSettings(draft, seconds);
      if (!send({type: 'settings', patch})) throw Error('Connect to the camera first.');
      setPending(patch.text); setNotice('Sending messages…');
    } catch (e) { setNotice(e.message); }
  }
  return <section className="panel messages-panel"><div className="section-heading"><div><span className="eyebrow">ON-SCREEN CONTENT</span><h2>Messages</h2></div><span className={'badge'+(dirty ? ' pending' : '')}>{pending ? 'Sending…' : dirty ? 'Unsaved edits' : 'Up to date'}</span></div><p>Edit the rotation, then apply it to the current session.</p><form onSubmit={apply}><fieldset disabled={!connected}>
    <div className="field-heading"><label htmlFor="controller-messages">Message list</label><span className="hint">One per line</span></div><textarea id="controller-messages" className="message-editor" value={draft} onChange={event => {setDraft(event.target.value); setDirty(true); setNotice(''); setPending(null);}} spellCheck/>
    <div className="message-actions"><div><label htmlFor="message-seconds">Seconds per message</label><input id="message-seconds" type="number" min="0.1" max="3600" step="0.1" value={seconds} onChange={event => {setSeconds(event.target.value); setDirty(true); setNotice(''); setPending(null);}}/></div><button className="primary" type="submit" disabled={!dirty || !!pending}>Apply messages live</button></div>
    {dirty && <button className="text-button" type="button" onClick={() => {setDraft(cfg.text.messages.join('\n')); setSeconds(String(savedSeconds)); setDirty(false); setPending(null); setNotice('');}}>Discard edits</button>}
  </fieldset></form><p className="form-notice" role="status">{notice || 'Changes apply immediately. Tracking keeps running.'}</p></section>;
}

function Slider({control, cfg, patch}) {
  const [label, group, key, min, max, step] = control;
  const value = group ? cfg[group][key] : cfg[key];
  return <label className="control"><span>{label}<output>{value}</output></span><input type="range" min={min} max={Math.max(max, value)} step={step} value={value} onChange={event => patch(group ? {[group]: {[key]: Number(event.target.value)}} : {[key]: Number(event.target.value)})}/></label>;
}

function DotPreview({cfg, sample, connected, running, send, patch}) {
  const canvas = useRef(null), [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (canvas.current && cfg) draw(canvas.current.getContext('2d'), sample?.state || createState(cfg), cfg);
  }, [cfg, sample]);
  const fresh = connected && running && sample && now - sample.receivedAt < 3000;
  return <section className="panel monitor-panel"><div className="section-heading"><div><span className="eyebrow">SESSION MONITOR</span><h2>Live preview</h2></div><span className={'badge'+(fresh ? ' live' : '')}>{fresh ? '● Live' : 'Paused'}</span></div>
    {cfg && <div className={'stage dot-preview'+(!fresh ? ' preview-paused' : '')}><canvas ref={canvas} width={cfg.screen.width} height={cfg.screen.height} aria-label="Live preview of target dot and head-controlled dot"/></div>}
    <div className="preview-caption"><span><i className="legend-dot target"/>Target</span><span><i className="legend-dot head"/>Head position</span><span className="hint">{sample?.state.aligned && fresh ? 'Aligned' : '12 updates / sec'}</span></div>
    <p className="monitor-status" role="status">{!connected ? 'Connection lost. Reconnect to resume the preview.' : !running ? 'Waiting for the camera user to start the session.' : !fresh ? 'Waiting for live positions. Keep the camera page visible.' : sample.state.hasFace ? 'Face detected · following head movement' : 'No face detected · holding the last head position'}</p>
    <div className="monitor-actions"><button className="secondary" disabled={!connected || !running || !sample?.state.hasFace} onClick={() => send({type:'recenter'})}>Recenter head position</button><button className="danger-quiet" disabled={!connected || !running} onClick={() => send({type:'stop'})}>Stop session</button></div>
    {cfg && <fieldset disabled={!connected} className="quick-controls"><span className="field-caption">TARGET</span>{controls.slice(0,2).map(control => <Slider key={control[2]} control={control} cfg={cfg} patch={patch}/>)}</fieldset>}
  </section>;
}

export function Controller() {
  const [snapshot, setSnapshot] = useState(null), [error, setError] = useState('');
  const [sample, setSample] = useState(null);
  const remote = useRemote(message => {
    if (message.type === 'snapshot') { setSnapshot(message); setError(''); if(message.state)setSample({state:message.state,receivedAt:Date.now()}); }
    if (message.type === 'telemetry') setSample({state:message.state,receivedAt:Date.now()});
    if (message.type === 'error') setError(message.error);
  });
  const connected = remote.status === 'Connected', cfg = snapshot?.cfg;
  function patch(value) { if (!remote.send({type: 'settings', patch: value})) setError('Connect to the camera first.'); }
  return <main className="controller-page"><AppHeader controller/><div className="page-heading"><div><span className="eyebrow">REMOTE SESSION</span><h1>Session controller</h1><p>{connected ? 'Watch the session. Shape what comes next.' : 'Connect once. Guide the session from here.'}</p></div><span className={'badge'+(connected ? ' live' : '')}>{connected ? '● Connected' : 'Awaiting connection'}</span></div>
    <Pairing controller remote={remote}/>
    {error && <p role="alert" className="error">{error}</p>}
    {cfg ? <div className="controller-workspace"><div className="monitor-column"><DotPreview cfg={cfg} sample={sample} connected={connected} running={snapshot?.running} send={remote.send} patch={patch}/></div><div className="editor-column"><MessageEditor cfg={cfg} connected={connected} send={remote.send}/><section className="panel"><div className="section-heading"><div><span className="eyebrow">FINE TUNING</span><h2>Head tracking</h2></div><span className="hint">Saves live</span></div><fieldset disabled={!connected}>{controls.slice(2,5).map(control => <Slider key={control[2]} control={control} cfg={cfg} patch={patch}/>)}</fieldset></section><section className="panel"><div className="section-heading"><div><span className="eyebrow">SOUND</span><h2>Audio levels</h2></div><span className="hint">Saves live</span></div><fieldset disabled={!connected}>{controls.slice(5).map(control => <Slider key={control[2]} control={control} cfg={cfg} patch={patch}/>)}</fieldset></section></div></div>
      : <div className="setup-expectation"><span className="eyebrow">AFTER YOU CONNECT</span><p>Live dot preview <span>·</span> Message editing <span>·</span> Motion & audio controls</p></div>}
    <footer><PrivacyNotice/><p>Head-pose tracking, not measured eye gaze. The camera user starts camera and audio on their device.</p></footer></main>;
}
