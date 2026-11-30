import {git} from './git.mjs';

const isHash=s=>typeof s==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(s);
const lines=s=>s.trim().split(/\r?\n/).filter(Boolean);
const hashes=s=>lines(s).filter(isHash);
const optional=async(repo,args)=>{try{return await git(repo,args);}catch{return '';}};
async function batches(values,size,fn){const out=[];for(let i=0;i<values.length;i+=size)out.push(...await Promise.all(values.slice(i,i+size).map(fn)));return out;}
export function signature(s){return JSON.stringify([s.head,s.branches.map(b=>(b.remote?'r:':'l:')+b.name+':'+b.hash).sort()]);}
export function parseRebaseReflog(text){
 const rows=lines(text).map(l=>{const [hash,...message]=l.split('\x1f');return {hash,message:message.join('\x1f')};});
 return rows.flatMap((row,i)=>{const match=row.message.match(/^rebase(?: -i)? \(finish\): .+ onto ([a-f0-9]{40}|[a-f0-9]{64})$/i),oldTip=rows[i+1]?.hash;if(!match||!isHash(row.hash)||!isHash(oldTip)||oldTip===row.hash)return [];return [{oldTip,newTip:row.hash,newBase:match[1]}];});
}
export function parseRangeMatches(text,oldHashes,newHashes){
 const old=new Set(oldHashes),next=new Set(newHashes),usedOld=new Set(),usedNew=new Set(),out=[];
 for(const l of text.split(/\r?\n/)){const m=l.match(/^\s*\d+:\s+([a-f0-9]{40}|[a-f0-9]{64})\s+=\s+\d+:\s+([a-f0-9]{40}|[a-f0-9]{64})(?:\s|$)/i);
 if(m&&old.has(m[1])&&next.has(m[2])&&m[1]!==m[2]&&!usedOld.has(m[1])&&!usedNew.has(m[2])){usedOld.add(m[1]);usedNew.add(m[2]);out.push({from:m[1],to:m[2]});}}
 return out;
}
function parseCommits(text){return text.split('\x1e').map(l=>l.trim()).filter(Boolean).map(l=>{const [hash,parents,refs,author,date,subject]=l.split('\x1f');return {hash,parents:(parents||'').split(' ').filter(isHash),refs:refs||'',author:author||'',date:date||'',subject:subject||''};}).filter(c=>isHash(c.hash));}
export async function historyEvidence(repo,s,requestedBase=''){
 const local=s.branches.filter(b=>!b.remote),base=s.branches.find(b=>b.name===requestedBase)||local.find(b=>b.name==='main')||local.find(b=>b.name==='master')||local.find(b=>b.name==='develop')||s.branches.find(b=>b.name==='origin/main')||local[0]||s.branches[0];
 const warnings=[],relations=[],wanted=new Set(),ghost=new Set(),loaded=new Map(s.commits.map(c=>[c.hash,c])),seen=new Set();
 const shallow=(await optional(repo,['rev-parse','--is-shallow-repository'])).trim()==='true';
 if(shallow)warnings.push('Shallow clone: full ancestry is unavailable.');
 const branches=[...new Set([...(base?[base]:[]),...s.branches])];
 const branchStates=await batches(branches.slice(0,48),6,async b=>{
  if(!base||shallow)return {name:b.name,status:'unknown',ahead:null,behind:null};
  if(b.name===base.name)return {name:b.name,status:'base',ahead:0,behind:0};
  const result=(await optional(repo,['rev-list','--left-right','--count',base.hash+'...'+b.hash])).trim().match(/^(\d+)\s+(\d+)$/);
  if(!result)return {name:b.name,status:'unknown',ahead:null,behind:null};
  const behind=Number(result[1]),ahead=Number(result[2]);
  return {name:b.name,status:!ahead&&!behind?'same':!ahead?'contained':!behind?'ahead':'unmerged',ahead,behind};
 });
 if(branches.length>48)warnings.push('Branch comparison is limited to 48 refs.');
 function add(r,context=[]){if(!isHash(r.from)||!isHash(r.to)||r.from===r.to)return;const key=r.kind+':'+r.from+':'+r.to;if(seen.has(key))return;seen.add(key);relations.push(r);for(const h of [r.from,r.to,r.oldBase,r.newBase,...context])if(isHash(h))wanted.add(h);}
 // Only branch reflog finish events establish rebase provenance. A subject match is not evidence.
 const candidates=[...local].sort((a,b)=>Number(b.name===s.current)-Number(a.name===s.current)||a.name.localeCompare(b.name)).slice(0,12);
 const logs=await batches(candidates,4,async b=>({branch:b.name,events:parseRebaseReflog(await optional(repo,['reflog','show','-n','40','--format=%H%x1f%gs','refs/heads/'+b.name])).slice(0,2)}));
 if(local.length>12)warnings.push('Rebase scan covers 12 local branch reflogs at most.');
 let scanned=0;
 for(const item of logs)for(const event of item.events){
  if(scanned++>=6)break;
  const {oldTip,newTip,newBase}=event;
  const contains=await optional(repo,['for-each-ref','--contains='+newTip,'--format=%(refname)','refs/heads/'+item.branch]);
  if(!lines(contains).includes('refs/heads/'+item.branch))continue;
  const oldBase=(await optional(repo,['merge-base',oldTip,newBase])).trim();if(!isHash(oldBase))continue;
  const [oldText,newText,unreachable]=await Promise.all([optional(repo,['rev-list','--reverse','--max-count=25',oldBase+'..'+oldTip]),optional(repo,['rev-list','--reverse','--max-count=25',newBase+'..'+newTip]),optional(repo,['rev-list','--max-count=25',oldTip,'--not','--branches','--remotes','--tags','HEAD'])]);
  const old=hashes(oldText),next=hashes(newText);if(!old.length||!next.length)continue;
  const context=[...old,...next,oldBase,newBase],metadata={kind:'rebase',branch:item.branch,oldBase,newBase,oldTip,newTip};
  for(const h of hashes(unreachable))ghost.add(h);
  let pairs=[];
  if(old.length<=24&&next.length<=24){
   const range=await optional(repo,['range-diff','--no-color','--no-dual-color','--no-patch','--no-ext-diff','--no-textconv','--abbrev='+oldTip.length,oldBase+'..'+oldTip,newBase+'..'+newTip]);
   pairs=parseRangeMatches(range,old,next);
  }else warnings.push('Large rebase: showing recorded tip movement, not per-commit matches.');
  for(const pair of pairs)add({...metadata,...pair,evidence:'range-diff'},context);
  if(!pairs.some(r=>r.from===oldTip&&r.to===newTip))add({...metadata,from:oldTip,to:newTip,evidence:'reflog-tip'},context);
 }
 // Explicit attribution only. A commit message is a claim, not proof of equal patches.
 const messageHashes=s.commits.slice(0,100).map(c=>c.hash).filter(isHash);
 if(messageHashes.length){
  const log=await optional(repo,['log','--no-walk=unsorted','--format=%H%x1f%B%x1e',...messageHashes]);
  for(const row of log.split('\x1e')){
   const sep=row.indexOf('\x1f');if(sep<0)continue;
   const to=row.slice(0,sep).trim(),body=row.slice(sep+1);if(loaded.get(to)?.parents.length!==1)continue;
   const pick=body.match(/^\(cherry picked from commit ([a-f0-9]{40}|[a-f0-9]{64})\)$/im);
   const squash=body.match(/^Branchcraft-squash-from: ([a-f0-9]{40}|[a-f0-9]{64})$/im);
   const squashBase=body.match(/^Branchcraft-squash-base: ([a-f0-9]{40}|[a-f0-9]{64})$/im);
   const squashMerge=/^Squashed commit of the following:\s*$/m.test(body)?body.match(/^commit ([a-f0-9]{40}|[a-f0-9]{64})$/im):null;
   if(pick)add({kind:'cherry-pick',from:pick[1],to,evidence:'message'});
   if(squash&&squashBase&&squashBase[1]===loaded.get(to).parents[0]){
    const [a,b]=await Promise.all([optional(repo,['rev-parse','--verify',squash[1]+'^{tree}']),optional(repo,['rev-parse','--verify',to+'^{tree}'])]);
    if(a&&a===b)add({kind:'squash',from:squash[1],to,oldBase:squashBase[1],newBase:squashBase[1],evidence:'squash-tree'});
   }
   if(squashMerge)add({kind:'squash-merge',from:squashMerge[1],to,evidence:'message'});
  }
 }
 const extraCommits=(await batches([...wanted].filter(h=>!loaded.has(h)).slice(0,160),6,async h=>parseCommits(await optional(repo,['log','--no-walk','--format=%H%x1f%P%x1f%D%x1f%an%x1f%aI%x1f%s%x1e',h])).find(c=>c.hash===h))).filter(Boolean);
 const available=new Set([...loaded.keys(),...extraCommits.map(c=>c.hash)]);
 const valid=relations.filter(r=>available.has(r.from)&&available.has(r.to));
 if(valid.length!==relations.length)warnings.push('Some source commits have expired or are outside the loaded history.');
 return {repository:s.path,signature:signature(s),baseName:base?.name||'',branchStates,relations:valid,extraCommits,ghostHashes:[...ghost].filter(h=>available.has(h)&&!loaded.has(h)),warnings};
}
