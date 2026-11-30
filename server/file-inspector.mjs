import path from 'node:path';
import {open,lstat,realpath} from 'node:fs/promises';
import {git} from './git.mjs';

const MAX_BYTES=128*1024,MAX_ENTRIES=1000;
const secret=/(^|\/)(?:\.git|\.env(?:\.[^/]*)?|\.ssh|\.aws|\.gnupg|node_modules|credentials?|secrets?)(?:\/|$)/i;
const keyFile=/(?:^|[._-])(?:secret|credentials?|private[-_]?key|password|token)(?:[._-]|$)|\.(?:pem|key|p12|pfx)$/i;
export function filePath(value,allowRoot=false){
 if(value===''&&allowRoot)return '';
 if(typeof value!=='string'||!value||value.length>2048||/[\x00-\x1f\\:]/.test(value)||path.posix.isAbsolute(value)||path.win32.isAbsolute(value)||value.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git'))throw Error('Invalid repository path.');
 if(secret.test(value)||value.split('/').some(p=>keyFile.test(p)))throw Error('Sensitive or generated path is not available in the file inspector.');
 return value;
}
const visible=p=>{try{filePath(p);return true;}catch{return false;}};
function commitHash(value){if(typeof value!=='string'||! /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value))throw Error('Select an exact commit snapshot.');return value;}
function classify(text){return text.includes('\0')||text.includes('\ufffd')||/[\x01-\x08\x0b\x0c\x0e-\x1f]/.test(text)?'binary':'text';}
function result(text,size){return classify(text)==='binary'?{kind:'binary',size}:{kind:'text',size,text};}
async function workPaths(repo,folder){
 const args=['--literal-pathspecs','ls-files','-z','--cached','--others','--exclude-standard'];
 if(folder)args.push('--',folder+'/');
 const raw=await git(repo,args);
 return [...new Set(raw.split('\0').filter(Boolean))].filter(visible);
}
function sorted(entries){return entries.sort((a,b)=>Number(b.kind==='directory')-Number(a.kind==='directory')||a.name.localeCompare(b.name));}
function limited(entries){return {entries:sorted(entries).slice(0,MAX_ENTRIES),truncated:entries.length>MAX_ENTRIES};}
async function safeFile(repo,file){
 const root=await realpath(repo);let current=root;
 for(const part of file.split('/')){current=path.join(current,part);const st=await lstat(current);if(st.isSymbolicLink())throw Error('Symbolic links are not opened.');}
 const resolved=await realpath(current),relative=path.relative(root,resolved);
 if(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error('File is outside this repository.');
 return resolved;
}
function treeRows(raw){
 return raw.split('\0').filter(Boolean).flatMap(row=>{const tab=row.indexOf('\t');if(tab<0)return [];const [mode,type,oid,size]=row.slice(0,tab).trim().split(/\s+/),name=row.slice(tab+1);return [{mode,type,oid,size:size==='-'?null:Number(size),name}];});
}
export async function inspectFiles(repo,input){
 const folderOrFile=filePath(input.path??'',input.action==='list');
 if(!['list','read'].includes(input.action))throw Error('Unsupported inspection operation.');
 const ref=input.ref==='working'?'working':commitHash(input.ref);
 if(ref==='working'){
  if(input.action==='list'){
   const prefix=folderOrFile?folderOrFile+'/':'',children=new Map();
   for(const file of await workPaths(repo,folderOrFile)){
    if(!file.startsWith(prefix))continue;
    const rest=file.slice(prefix.length),[name,...tail]=rest.split('/'),childPath=prefix+name;
    if(!name||!visible(childPath))continue;
    if(tail.length)children.set(name,{name,path:childPath,kind:'directory'});
    else if(!children.has(name)){
     let kind='file',size=null;
     try{const st=await lstat(await safeFile(repo,file));if(st.isDirectory())kind='submodule';else if(!st.isFile())kind='unavailable';else size=st.size;}catch{kind='unavailable';}
     children.set(name,{name,path:childPath,kind,size});
    }
   }
   return limited([...children.values()]);
  }
  if(!(await workPaths(repo,'')).includes(folderOrFile))throw Error('Only tracked or non-ignored project files can be opened.');
  const absolute=await safeFile(repo,folderOrFile),handle=await open(absolute,'r');
  try{const st=await handle.stat();if(!st.isFile())throw Error('Only regular files can be previewed.');if(st.size>MAX_BYTES)return {kind:'large',size:st.size};const buffer=Buffer.alloc(MAX_BYTES+1),{bytesRead}=await handle.read(buffer,0,buffer.length,0);if(bytesRead>MAX_BYTES)return {kind:'large',size:bytesRead};return result(buffer.subarray(0,bytesRead).toString('utf8'),bytesRead);}finally{await handle.close();}
 }
 // Commit snapshots read immutable Git objects, never check out a branch or invoke text converters.
 const commit=(await git(repo,['rev-parse','--verify','--end-of-options',ref+'^{commit}'])).trim();
 if(input.action==='list'){
  const tree=commit+(folderOrFile?':'+folderOrFile:''),prefix=folderOrFile?folderOrFile+'/':'';
  const rows=treeRows(await git(repo,['ls-tree','-z','-l',tree]));
  return limited(rows.filter(r=>visible(prefix+r.name)).map(r=>({name:r.name,path:prefix+r.name,kind:r.type==='tree'?'directory':r.mode==='120000'?'symlink':r.type==='commit'?'submodule':'file',size:r.size})));
 }
 const rows=treeRows(await git(repo,['--literal-pathspecs','ls-tree','-z','-l',commit,'--',folderOrFile]));
 const row=rows.find(r=>r.name===folderOrFile);
 if(!row||row.type!=='blob'||row.mode==='120000'||!isFinite(row.size))throw Error('Select a regular file in this commit.');
 if(row.size>MAX_BYTES)return {kind:'large',size:row.size};
 const text=await git(repo,['cat-file','blob',row.oid]);
 return result(text,row.size);
}
