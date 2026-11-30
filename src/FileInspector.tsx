import {useEffect,useState,useRef} from 'react';
import {Folder,FolderOpen,FileCode2,ChevronRight,Search,ArrowUp,RefreshCw,Copy,GitBranch,History,ShieldCheck} from 'lucide-react';
import type {Repo} from './model';
import type {OnlineInput} from './online-core.mjs';
import './file-inspector.css';
type Entry={name:string;path:string;kind:string;size?:number|null;sha?:string};
type Directory={entries:Entry[];truncated:boolean};
type Preview={kind:'text'|'binary'|'large';size:number;text?:string};
type Version={label:string;ref:string};
type Api=<T>(route:string,body?:object)=>Promise<T>;
type Reader={list:(folder:string,ref:string)=>Promise<Directory>;read:(entry:Entry,ref:string)=>Promise<Preview>};
const MAX_BYTES=128*1024;
function humanSize(bytes?:number|null){if(bytes===null||bytes===undefined)return '';return bytes<1024?bytes+' B':(bytes/1024).toFixed(1)+' KB';}
const errorText=(error:unknown)=>error instanceof Error?error.message:String(error);
export function FileInspector({versions,initialRef,reader,description,changed=[],onDiff}:{versions:Version[];initialRef:string;reader:Reader;description:string;changed?:{path:string;code:string}[];onDiff?:(file:string)=>void}){
 const [version,setVersion]=useState(initialRef),[folder,setFolder]=useState(''),[selected,setSelected]=useState<Entry|null>(null),[directory,setDirectory]=useState<Directory|null>(null),[preview,setPreview]=useState<Preview|null>(null),[query,setQuery]=useState(''),[listBusy,setListBusy]=useState(false),[fileBusy,setFileBusy]=useState(false),[error,setError]=useState(''),[fileError,setFileError]=useState(''),[reload,setReload]=useState(0),[copyStatus,setCopyStatus]=useState('');
 const listEpoch=useRef(0),fileEpoch=useRef(0);
 const current=versions.some(v=>v.ref===version)?version:initialRef;
 useEffect(()=>{const id=++listEpoch.current;++fileEpoch.current;let active=true;setDirectory(null);setSelected(null);setPreview(null);setError('');setFileError('');setFileBusy(false);setListBusy(true);setCopyStatus('');setQuery('');
 reader.list(folder,current).then(d=>{if(active&&id===listEpoch.current)setDirectory(d);}).catch(e=>{if(active&&id===listEpoch.current)setError(errorText(e));}).finally(()=>{if(active&&id===listEpoch.current)setListBusy(false);});
 return()=>{active=false;};},[folder,current,reload]);
 async function choose(entry:Entry){if(entry.kind==='directory'){setFolder(entry.path);return;}if(entry.kind!=='file')return;const id=++fileEpoch.current;setSelected(entry);setPreview(null);setFileError('');setFileBusy(true);setCopyStatus('');
 try{const value=await reader.read(entry,current);if(id===fileEpoch.current)setPreview(value);}catch(e){if(id===fileEpoch.current)setFileError(errorText(e));}finally{if(id===fileEpoch.current)setFileBusy(false);}}
 function navigate(p:string){++fileEpoch.current;setFolder(p);setSelected(null);setPreview(null);}
 const pathParts=folder?folder.split('/'):[];
 const visible=(directory?.entries||[]).filter(e=>e.name.toLowerCase().includes(query.trim().toLowerCase()));
 return <section className="working-panel file-inspector"><div className="panel-heading"><div><h2><FolderOpen size={19}/> Files &amp; folders</h2><p>{description}</p></div><button className="outline" disabled={listBusy} onClick={()=>setReload(n=>n+1)}><RefreshCw size={14}/>Refresh</button></div>
 <div className="fi-toolbar"><label><GitBranch size={15}/> Snapshot <select aria-label="File snapshot" value={current} onChange={e=>{setVersion(e.target.value);navigate('');}}>{versions.map(v=><option key={v.ref} value={v.ref}>{v.label}</option>)}</select></label><span><ShieldCheck size={13}/> Read-only preview</span></div>
 <div className="fi-breadcrumb"><button className="fi-root" onClick={()=>navigate('')}><FolderOpen size={14}/>Repository</button>{pathParts.map((part,i)=><span key={i}><ChevronRight size={13}/><button onClick={()=>navigate(pathParts.slice(0,i+1).join('/'))}>{part}</button></span>)}</div>
 <div className="fi-workspace"><aside className="fi-directory"><label className="fi-search"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} aria-label="Filter directory" placeholder="Filter current folder"/></label>
 {folder&&<button className="fi-row" onClick={()=>navigate(pathParts.slice(0,-1).join('/'))}><ArrowUp size={15}/><span>Parent folder</span></button>}
 {listBusy&&<p className="fi-note">Reading directory…</p>}{error&&<p role="alert" className="fi-error">{error}</p>}
 {visible.map(entry=>{const modification=current==='working'?changed.find(f=>f.path===entry.path):undefined;return <button className={'fi-row '+(selected?.path===entry.path?'fi-selected':'')} key={entry.path} title={entry.path} disabled={!['directory','file'].includes(entry.kind)} onClick={()=>void choose(entry)}>{entry.kind==='directory'?<Folder size={16}/>:<FileCode2 size={16}/>}<span>{entry.name}</span>{modification?<em>{modification.code.trim()==='??'?'NEW':'CHANGED'}</em>:<small>{entry.kind==='directory'?<ChevronRight size={13}/>:entry.kind==='file'?humanSize(entry.size):entry.kind}</small>}</button>;})}
 {!listBusy&&!error&&!visible.length&&<p className="fi-note">No matching files in this directory.</p>}{directory?.truncated&&<p className="fi-note">Directory listing is limited; use smaller subfolders.</p>}
 </aside><div className="fi-preview">{selected?<><header><div><FileCode2 size={16}/><strong>{selected.name}</strong><small>{humanSize(preview?.size??selected.size)}</small></div><div>{current==='working'&&changed.some(f=>f.path===selected.path)&&onDiff&&<button className="outline" onClick={()=>onDiff(selected.path)}>View diff</button>}<button className="outline" disabled={preview?.kind!=='text'} onClick={()=>navigator.clipboard.writeText(preview?.text||'').then(()=>setCopyStatus('Copied')).catch(()=>setCopyStatus('Clipboard unavailable'))}><Copy size={13}/>Copy</button></div></header><p className="fi-filepath">{selected.path}{copyStatus?' · '+copyStatus:''}</p>
 {fileBusy&&<p className="fi-note">Reading file…</p>}{fileError&&<p className="fi-error" role="alert">{fileError}</p>}
 {preview?.kind==='large'&&<p className="fi-note">This file exceeds the 128 KiB preview limit.</p>}{preview?.kind==='binary'&&<p className="fi-note">Binary or non-UTF-8 file. Text preview is unavailable.</p>}
 {preview?.kind==='text'&&<div className="fi-code" aria-label="Read-only file contents">{(preview.text||'').split('\n').map((line,i)=><div className="fi-code-row" key={i}><span aria-hidden="true">{i+1}</span><code>{line||' '}</code></div>)}</div>}
 </>:<div className="fi-empty"><History size={30}/><h3>Explore this version of your project.</h3><p>Open a folder or file to see its contents. Select a branch or commit snapshot without changing your working files.</p></div>}</div></div>
 <footer className="fi-footer">Source is displayed as plain text, never executed. Previews are limited to 128 KiB. Local ignored, sensitive and linked paths are excluded.</footer></section>;
}
export function LocalFiles({repo,api,initialRef,onDiff}:{repo:Repo;api:Api;initialRef:string;onDiff:(path:string)=>void}){
 const versions:Version[]=[{label:'Working directory (live)',ref:'working'}],seen=new Set<string>(['working']);
 for(const b of repo.branches){if(!seen.has(b.hash)){seen.add(b.hash);versions.push({label:b.name+' · '+b.hash.slice(0,7),ref:b.hash});}}
 for(const c of repo.commits){if(!seen.has(c.hash)){seen.add(c.hash);versions.push({label:c.hash.slice(0,7)+' · '+c.subject.slice(0,65),ref:c.hash});}}
 const reader:Reader={list:(folder,ref)=>api('files',{expectedRepo:repo.path,action:'list',ref,path:folder}),read:(entry,ref)=>api('files',{expectedRepo:repo.path,action:'read',ref,path:entry.path})};
 return <FileInspector versions={versions} initialRef={initialRef} reader={reader} changed={repo.files} onDiff={onDiff} description="Browse tracked and non-ignored working files, or inspect an exact commit without checking it out."/>;
}
type GithubEntry={type:string;name:string;path:string;size?:number;sha:string;submodule_git_url?:string;git_url?:string|null};
type GithubBlob={size:number;encoding:string;content:string};
export function GithubFiles({repository,tip,branchName,read,privateRepo}:{repository:string;tip:string;branchName:string;read:<T>(input:OnlineInput)=>Promise<T>;privateRepo:boolean}){
 const reader:Reader={
  async list(folder,ref){const d=await read<GithubEntry[]>({repository,kind:'contents',sha:ref,path:folder});if(!Array.isArray(d))throw Error('Choose a directory.');return {entries:d.map(e=>({name:e.name,path:e.path,size:e.size,sha:e.sha,kind:e.type==='dir'?'directory':e.type==='file'&&!e.submodule_git_url&&e.git_url?.includes('/git/blobs/')?'file':e.type==='file'?'unavailable':e.type})).sort((a,b)=>Number(b.kind==='directory')-Number(a.kind==='directory')||a.name.localeCompare(b.name)),truncated:d.length>=1000};},
  async read(entry){if((entry.size??MAX_BYTES+1)>MAX_BYTES)return {kind:'large',size:entry.size??MAX_BYTES+1};if(!entry.sha)throw Error('File object is unavailable.');const blob=await read<GithubBlob>({repository,kind:'blob',sha:entry.sha});if(blob.size>MAX_BYTES)return {kind:'large',size:blob.size};if(blob.encoding!=='base64')throw Error('Unsupported GitHub file encoding.');try{const bytes=Uint8Array.from(atob(blob.content.replace(/\s/g,'')),c=>c.charCodeAt(0));const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return /\x00|[\x01-\x08\x0b\x0c\x0e-\x1f]/.test(text)?{kind:'binary',size:bytes.length}:{kind:'text',size:bytes.length,text};}catch{return {kind:'binary',size:blob.size};}}
 };
 return <FileInspector versions={[{label:branchName+' · '+tip.slice(0,7),ref:tip}]} initialRef={tip} reader={reader} description={(privateRepo?'Authenticated GitHub repository':'Public GitHub repository')+' · files at the selected branch tip. No clone required.'}/>;
}
