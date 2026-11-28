import React, {useEffect, useRef, useState} from 'react';
import {createRemote} from './remote.js';
import {draw, createState, config} from './gaze.js';
import {messageSettings, withMicrophonePermission} from './controller-data.js';
import {parse} from 'yaml';
import {initialWorkspace,writeWorkspace,patchWorkspace,sameConfig,MESSAGE_DRAFT_KEY,CAMERA_MESSAGE_DRAFT_KEY} from './workspace.js';
import {WorkspaceSettings} from './WorkspaceSettings.jsx';
import {Transcript} from './Typing.jsx';
import {EMPTY_TRANSCRIPT,receiveTyping} from './typing.js';
import {BugReport} from './BugReport.jsx';
import {createDiagnostics} from './diagnostics.js';

export function PrivacyNotice() {
  return <p className="privacy"><span aria-hidden="true">◈</span><span>Camera and microphone data is processed locally and never recorded. Settings, dot positions, display state, and typing you choose to share go to your paired controller. Typed history stays in session memory and is not saved by this app.</span></p>;
}

export function AppHeader({controller = false}) {
  return <header className="app-header"><a className="brand" href="#/"><span className="brand-mark" aria-hidden="true"><i/><i/></span>EMDGaze</a><nav className="page-switch" aria-label="App pages"><a href="#/" aria-current={!controller ? 'page' : undefined}>Camera</a><a href="#/controller" aria-current={controller ? 'page' : undefined}>Controller</a></nav></header>;
}

export function useRemote(onMessage, getSnapshot) {
  const connection = useRef(null), handlers = useRef({onMessage, getSnapshot});
  handlers.current = {onMessage, getSnapshot};
  const [status, setStatus] = useState('Not connected');
  const [diagnostic, setDiagnostic] = useState('');
  const [report,setReport] = useState('');
  const attemptId = useRef(0);
  useEffect(() => () => connection.current?.close(), []);
  function begin() {
    const id=++attemptId.current;
    connection.current?.close();
    setStatus('Preparing connection…');
    setDiagnostic('');
    const remote = createRemote({
      onMessage: message => handlers.current.onMessage(message),
      onDiagnostic: setDiagnostic,
      onReport: text => {if(attemptId.current===id)setReport(text);},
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
  return {status, diagnostic, report, begin, accept: text => connection.current.accept(text), send: message => connection.current?.send(message) || false,
    reportFailure(error) {
      if(connection.current)connection.current.reportFailure('pairing-action',error?.name||'Error');
      else {const diagnostics=createDiagnostics(setReport);diagnostics.record('operation-error',{errorName:error?.name||'Error'});diagnostics.fail('pairing-setup');}
    },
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
    try { await action(); } catch (e) { setError(e.message); remote.reportFailure(e); } finally { setBusy(false); }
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
  if (remote.status === 'Connected') return <><section className="connection-bar" aria-label="Device connection"><div><span className="status-dot online"/><strong>{controller ? 'Camera connected' : 'Controller connected'}</strong><span className="connection-detail">Changes sync live</span></div><button className="text-button" onClick={disconnect}>Disconnect</button></section><BugReport report={remote.report}/></>;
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
    <BugReport report={remote.report}/>
    <details className="network-help"><summary>Connection & privacy details</summary><p>Keep both pages visible. Public STUN helps devices connect across networks, but some networks require a relay, which this app does not use. Pairing text is private session access.</p><PrivacyNotice/></details>
  </section>;
}

const controls = [
  ['Target speed', 'dot', 'speed', 0, 100, .5],
  ['Target radius', 'dot', 'radius', 1, 200, 1],
  ['Head movement range (degrees)', null, 'max_yaw_deg', .1, 90, .1],
  ['Smoothing', null, 'smooth_factor', 0, 1, .01],
  ['Alignment tolerance', null, 'alignment_tolerance', 0, 4096, 1],
  ['Background volume', 'audio', 'background_volume', 0, 1, .01],
  ['Chime volume', 'audio', 'chime_volume', 0, 1, .01]
];

function MessageEditor({cfg, connected, send, local=false}) {
  const draftKey=local?CAMERA_MESSAGE_DRAFT_KEY:MESSAGE_DRAFT_KEY;
  const [initialDraft] = useState(()=>{try{const saved=JSON.parse(localStorage.getItem(draftKey));return saved?.dirty&&typeof saved.draft==='string'&&typeof saved.seconds==='string'?saved:null;}catch{return null;}});
  const [draft, setDraft] = useState(initialDraft?.draft??cfg.text.messages.join('\n'));
  const [seconds, setSeconds] = useState(initialDraft?.seconds??String(cfg.text.seconds_per_message));
  const [dirty, setDirty] = useState(!!initialDraft), [pending, setPending] = useState(null), [notice, setNotice] = useState('');
  useEffect(()=>{try{localStorage.setItem(draftKey,JSON.stringify({draft,seconds,dirty}));}catch{setNotice('Could not save this message draft in browser storage.');}},[draft,seconds,dirty,draftKey]);
  const saved = JSON.stringify(cfg.text.messages), savedSeconds = cfg.text.seconds_per_message;
  useEffect(() => {
    if (!dirty) { setDraft(JSON.parse(saved).join('\n')); setSeconds(String(savedSeconds)); }
    if (pending && JSON.stringify(pending.messages) === saved && pending.seconds_per_message === savedSeconds) {
      setPending(null); setDirty(false); setNotice(local?'Saved on this device.':connected?'Saved to workspace · syncing to camera.':'Saved to this workspace.');
    }
  }, [saved, savedSeconds, dirty, pending, connected,local]);
  useEffect(() => { if (!connected) { setPending(null); setNotice(''); } }, [connected]);
  function apply(event) {
    event.preventDefault();
    try {
      const patch = messageSettings(draft, seconds);
      if (!send({type: 'settings', patch})) throw Error('Could not save messages. See the settings error.');
      setPending(patch.text); setNotice('Saving messages…');
    } catch (e) { setNotice(e.message); }
  }
  return <section className="panel messages-panel"><div className="section-heading"><div><span className="eyebrow">ON-SCREEN CONTENT</span><h2>Messages</h2></div><span className={'badge'+(dirty ? ' pending' : '')}>{pending ? 'Saving…' : dirty ? 'Draft saved' : 'Up to date'}</span></div><p>{local?'Edit the messages shown in your camera session.':connected?'Save this rotation to your workspace and the current session.':'Save a message rotation to your reusable workspace.'}</p><form onSubmit={apply}><fieldset>
    <div className="field-heading"><label htmlFor="controller-messages">Message list</label><span className="hint">One per line</span></div><textarea id="controller-messages" className="message-editor" value={draft} onChange={event => {setDraft(event.target.value); setDirty(true); setNotice(''); setPending(null);}} spellCheck/>
    <div className="message-actions"><div><label htmlFor="message-seconds">Seconds per message</label><input id="message-seconds" type="number" min="0.1" max="3600" step="0.1" value={seconds} onChange={event => {setSeconds(event.target.value); setDirty(true); setNotice(''); setPending(null);}}/></div><button className="primary" type="submit" disabled={!dirty || !!pending}>{local?'Apply messages':connected?'Apply messages live':'Save messages'}</button></div>
    <label className="check-setting"><input type="checkbox" checked={cfg.text.shuffle} onChange={event=>send({type:'settings',patch:{text:{shuffle:event.target.checked}}})}/>Shuffle messages</label>
    {dirty && <button className="text-button" type="button" onClick={() => {setDraft(cfg.text.messages.join('\n')); setSeconds(String(savedSeconds)); setDirty(false); setPending(null); setNotice('');}}>Discard edits</button>}
  </fieldset></form><p className="form-notice" role="status">{notice || (local?'Changes apply live and are saved on this device.':connected?'Changes apply live. Tracking keeps running.':'Build your workspace now; connect a client whenever you’re ready.')}</p></section>;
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
    <p className="monitor-status" role="status">{!connected ? 'Workspace preview · connect a client to monitor live positions.' : !running ? 'Waiting for the camera user to start the session.' : !fresh ? 'Waiting for live positions. Keep the camera page visible.' : sample.state.hasFace ? 'Face detected · following head movement' : 'No face detected · holding the last head position'}</p>
    <div className="monitor-actions"><button className="secondary" disabled={!connected || !running || !sample?.state.hasFace} onClick={() => send({type:'recenter'})}>Recenter head position</button><button className="danger-quiet" disabled={!connected || !running} onClick={() => send({type:'stop'})}>Stop session</button></div>
    {cfg && <fieldset className="quick-controls"><span className="field-caption">TARGET</span>{controls.slice(0,2).map(control => <Slider key={control[2]} control={control} cfg={cfg} patch={patch}/>)}</fieldset>}
  </section>;
}

export function SettingsPanels({cfg,patch,replace,send,connected=false,local=false}) {
  return <><MessageEditor cfg={cfg} connected={connected} send={send} local={local}/>
          <WorkspaceSettings cfg={cfg} patch={patch} replace={replace} part="text"/>
      {local&&<section className="panel"><h2>Target motion</h2><fieldset>{controls.slice(0,2).map(control=><Slider key={control[2]} control={control} cfg={cfg} patch={patch}/>)}</fieldset></section>}
      <section className="panel"><div className="section-heading"><div><span className="eyebrow">FINE TUNING</span><h2>Head tracking</h2></div><span className="hint">Saves live</span></div><fieldset>{controls.slice(2,5).map(control=><Slider key={control[2]} control={control} cfg={cfg} patch={patch}/>)}</fieldset></section>
      <section className="panel"><div className="section-heading"><div><span className="eyebrow">SOUND</span><h2>Audio levels</h2></div><span className="hint">Saves live</span></div><fieldset>{controls.slice(5).map(control=><Slider key={control[2]} control={control} cfg={cfg} patch={patch}/>)}</fieldset></section>
      <WorkspaceSettings cfg={cfg} patch={patch} replace={replace} part="settings"/>
  </>;
}

export function Controller() {
  const [transcript,setTranscript]=useState(EMPTY_TRANSCRIPT);
  const [initial] = useState(()=>initialWorkspace({getItem:key=>localStorage.getItem(key)}));
  const [cfg,setCfg]=useState(initial.cfg),[autoApply,setAutoApply]=useState(initial.autoApply);
  const [loaded,setLoaded]=useState(!!initial.saved);
  const edited=useRef(false);
  const [snapshot,setSnapshot]=useState(null),[sample,setSample]=useState(null),[error,setError]=useState(initial.error||''),[editorKey,setEditorKey]=useState(0);
  const cfgRef=useRef(cfg),autoRef=useRef(autoApply),applied=useRef(false);cfgRef.current=cfg;autoRef.current=autoApply;
  const remote=useRemote(message=>{
    if(message.type==='typing')setTranscript(previous=>receiveTyping(previous,message));
    if(message.type==='snapshot'){setSnapshot(message);if(message.state)setSample({state:message.state,receivedAt:Date.now()});}
    if(message.type==='telemetry')setSample({state:message.state,receivedAt:Date.now()});
    if(message.type==='error')setError('Camera: '+message.error);
  });
  const connected=remote.status==='Connected';
  useEffect(()=>{if(!connected){setSnapshot(null);setSample(null);}},[connected]);
  useEffect(()=>{if(initial.saved)return;let active=true;(async()=>{try{const response=await fetch(import.meta.env.BASE_URL+'config.yaml',{cache:'no-store'});if(!response.ok)throw Error('config.yaml: HTTP '+response.status);const parsed=config(parse(await response.text()));if(!active||edited.current)return;cfgRef.current=parsed;setCfg(parsed);try{writeWorkspace(localStorage,parsed,autoRef.current);}catch(e){setError('Workspace is available, but browser storage could not save it: '+e.message);}}catch(e){if(active)setError('Site defaults could not load; built-in settings remain available. '+e.message);}finally{if(active)setLoaded(true);}})();return()=>{active=false;};},[]);
  useEffect(()=>{if(!connected){applied.current=false;return;}if(!applied.current&&loaded&&snapshot&&snapshot.ready!==false&&autoApply){applied.current=true;remote.send({type:'settings',patch:cfgRef.current,replace:true});}},[connected,snapshot,loaded,autoApply]);
  function replace(next){try{const saved=config(next);edited.current=true;cfgRef.current=saved;setCfg(saved);setError('');try{writeWorkspace(localStorage,saved,autoRef.current);}catch(e){setError('Settings apply now, but browser storage could not save them: '+e.message);}if(connected)remote.send({type:'settings',patch:saved,replace:true});return true;}catch(e){setError('Workspace: '+e.message);return false;}}
  function patch(value){try{return replace(patchWorkspace(cfgRef.current,value));}catch(e){setError('Workspace: '+e.message);return false;}}
  function send(message){return message.type==='settings'?patch(message.patch):remote.send(message);}
  function useCamera(){if(!snapshot?.cfg)return;try{localStorage.removeItem(MESSAGE_DRAFT_KEY);if(replace(snapshot.cfg))setEditorKey(value=>value+1);}catch(e){setError(e.message);}}
  const synced=connected&&cfg&&snapshot?.cfg&&sameConfig(cfg,snapshot.cfg);
  return <main className="controller-page"><AppHeader controller/><div className="page-heading"><div><span className="eyebrow">PERSISTENT WORKSPACE</span><h1>Session controller</h1><p>Your messages, palette, and settings. Ready for any client.</p></div><span className={'badge'+(connected?' live':'')}>{connected?'● Connected':'Workspace saved on this browser'}</span></div>
    <Pairing controller remote={remote}/>
    {error&&<p role="alert" className="error">{error}</p>}
    {cfg&&<><section className="panel workspace-bar"><div><strong>{!loaded?'Loading site defaults · settings are available now':synced?'Workspace synced to camera':connected?'Workspace and camera settings differ':'Your workspace is saved automatically'}</strong><p>{connected?'Edits save here and apply live. Use camera settings only when you want to replace this workspace.':'Configure everything before pairing. Settings persist across refreshes and client sessions.'}</p><label className="check-setting"><input type="checkbox" checked={autoApply} onChange={event=>{edited.current=true;autoRef.current=event.target.checked;setAutoApply(event.target.checked);try{writeWorkspace(localStorage,cfgRef.current,event.target.checked);}catch(e){setError(e.message);}}}/>Apply my workspace automatically when a client connects</label></div><div className="inline-actions"><button className="secondary" disabled={!connected||!loaded} onClick={()=>{applied.current=true;remote.send({type:'settings',patch:cfgRef.current,replace:true});}}>Apply workspace to camera</button><button className="text-button" disabled={!connected||!snapshot?.cfg} onClick={useCamera}>Use camera settings</button></div></section>
    <div className="controller-workspace"><div className="monitor-column"><DotPreview cfg={cfg} sample={connected?sample:null} connected={connected} running={snapshot?.running} send={send} patch={patch}/></div><div className="editor-column"><Transcript data={transcript} connected={connected}/><SettingsPanels key={editorKey} cfg={cfg} connected={connected} send={send} patch={patch} replace={replace}/>

    </div></div></>}
    <footer><PrivacyNotice/><p>Head-pose tracking, not measured eye gaze. The camera user starts camera and audio on their device. Workspaces are stored in this browser; clearing site data removes them.</p></footer></main>;
}
