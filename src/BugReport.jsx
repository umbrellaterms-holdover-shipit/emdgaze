import React,{useState} from 'react';

export function BugReport({report}) {
  const [copied,setCopied]=useState(false),[copyError,setCopyError]=useState('');
  if(!report)return null;
  async function copy(){try{await navigator.clipboard.writeText(report);setCopied(true);setCopyError('');}catch{setCopyError('Copy is unavailable. Download the report or select the text below.');}}
  function download(){const url=URL.createObjectURL(new Blob([report],{type:'text/plain;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='emdgaze-bug-report-'+new Date().toISOString().replace(/[:.]/g,'-')+'.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <section className="bug-report" aria-label="Connection bug report"><h3>Something went wrong. A bug report is ready.</h3><p>Copy or download this report and send it to the app developer. If both devices failed, send a report from each device.</p><div className="inline-actions"><button className="secondary" onClick={copy}>{copied?'Report copied ✓':'Copy bug report'}</button><button className="secondary" onClick={download}>Download report (.txt)</button></div><p className="hint">Includes browser details, connection events, and connection-check statistics. Excludes IP addresses, pairing credentials, messages, and typing. Nothing is sent automatically. Available until you reload or leave this page.</p>{copyError&&<p role="status">{copyError}</p>}<details><summary>View report text</summary><textarea readOnly aria-label="Bug report text" value={report} spellCheck={false} onFocus={event=>event.target.select()}/></details></section>;
}
