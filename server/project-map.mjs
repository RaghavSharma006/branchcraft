import path from 'node:path';
import { lstat, realpath, readFile } from 'node:fs/promises';
import { git } from './git.mjs';
const MAX_FILES=200,MAX_BYTES=128*1024;
const extensions=['.ts','.tsx','.js','.jsx','.mjs','.cjs','.mts','.cts','.json','.css','.scss','.html','.py','.go','.rs','.java','.kt','.c','.h','.cpp','.hpp','.cs','.rb','.php','.vue','.svelte','.md','.yml','.yaml','.toml','.sql'];
const code=/\.(?:[cm]?[jt]sx?|vue|svelte)$/i;
const excluded=/(^|\/)(?:\.git|node_modules|vendor|dist|build|coverage|\.next|\.cache|\.venv|venv|\.env(?:\.[^/]*)?|secrets?|credentials?)(?:\/|$)/i;
const containsSecret=/(?:^|[._-])(?:secret|credentials?|private[-_]?key|token|password)(?:[._-]|$)/i;
function safe(name){return name&&!path.posix.isAbsolute(name)&&!path.win32.isAbsolute(name)&&!name.split('/').some(x=>x==='..'||x==='.'||x==='')&&!excluded.test(name)&&!containsSecret.test(path.posix.basename(name))&&extensions.includes(path.posix.extname(name).toLowerCase());}
export function relativeImports(text){
 const cleaned=text.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');
 const re=/(?:\b(?:import|export)\s+[^;'"\x60]{0,350}?\bfrom\s*|\bimport\s*|\b(?:import|require)\s*\(\s*)['"](\.{1,2}\/[^'"\r\n]+)['"]/g;
 return [...new Set(Array.from(cleaned.matchAll(re),m=>m[1]))].slice(0,150);
}
function resolveImport(from,specifier,known){
 if(specifier.includes('\\')||specifier.includes('\0'))return null;
 const base=path.posix.normalize(path.posix.join(path.posix.dirname(from),specifier));
 if(base==='..'||base.startsWith('../')||base.startsWith('/'))return null;
 const ext=path.posix.extname(base),alternates=ext==='.js'?['.ts','.tsx','.js','.jsx']:ext==='.jsx'?['.tsx','.jsx']:ext==='.mjs'?['.mts','.mjs']:ext==='.cjs'?['.cts','.cjs']:[];
 return [base,...alternates.map(e=>base.slice(0,-ext.length)+e),...extensions.map(e=>base+e),...extensions.map(e=>base+'/index'+e)].find(n=>known.has(n))||null;
}
export async function projectMap(repo){
 const root=await realpath(repo);
 const raw=await git(root,['ls-files','-z','--cached','--others','--exclude-standard']);
 const all=[...new Set(raw.split('\0').filter(safe))].sort((a,b)=>Number(code.test(b))-Number(code.test(a))||a.localeCompare(b));
 const nodes=[],texts=new Map();let skipped=0;
 for(const name of all.slice(0,MAX_FILES)){
  try{
   const absolute=path.join(root,...name.split('/')),stat=await lstat(absolute);
   if(!stat.isFile()||stat.isSymbolicLink()){skipped++;continue;}
   const resolved=await realpath(absolute),relative=path.relative(root,resolved);
   if(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative)){skipped++;continue;}
   const isCode=code.test(name),scannable=isCode&&stat.size<=MAX_BYTES;
   const node={id:name,folder:path.posix.dirname(name),size:stat.size,scanned:false};
   nodes.push(node);
   if(scannable){const b=await readFile(resolved);if(b.length<=MAX_BYTES&&!b.includes(0)){texts.set(name,b.toString('utf8'));node.scanned=true;}else skipped++;}
   else if(isCode)skipped++;
  }catch{skipped++;}
 }
 const known=new Set(nodes.map(n=>n.id)),edges=[],seen=new Set();
 for(const [from,text] of texts)for(const spec of relativeImports(text)){const to=resolveImport(from,spec,known),key=from+'\0'+to;if(to&&to!==from&&!seen.has(key)){edges.push({from,to});seen.add(key);}}
 return {repository:root,nodes,edges,totalCandidates:all.length,scanned:texts.size,skipped,truncated:all.length>MAX_FILES,method:'Relative JS/TS import/require heuristics; aliases, dynamic runtime dependencies and non-JS imports are not resolved.'};
}
