import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {git,state} from '../server/git.mjs';
import {historyEvidence,parseRangeMatches,parseRebaseReflog} from '../server/graph-evidence.mjs';
import {layout} from '../src/local-graph.mjs';
async function fixture(fn){const repo=await mkdtemp(path.join(os.tmpdir(),'bc-graph-'));try{await git(repo,['init','-b','main']);await git(repo,['config','user.name','Fixture']);await git(repo,['config','user.email','fixture@localhost']);const commit=async(file,message)=>{await writeFile(path.join(repo,file),message+'\n');await git(repo,['add','--',file]);await git(repo,['commit','-m',message]);return (await git(repo,['rev-parse','HEAD'])).trim();};const root=await commit('root.txt','Root');await fn(repo,commit,root);}finally{await rm(repo,{recursive:true,force:true,maxRetries:5,retryDelay:100});}}
test('real branch forks and merge parents are distinct, fast-forward remains linear',async()=>fixture(async(repo,commit)=>{
 await git(repo,['switch','-c','feature']);const f=await commit('f.txt','Feature');await git(repo,['switch','main']);const m=await commit('m.txt','Main');
 let s=await state(repo),e=await historyEvidence(repo,s);assert.deepEqual(e.branchStates.find(b=>b.name==='feature'),{name:'feature',status:'unmerged',ahead:1,behind:1});
 let g=layout(s);assert.notEqual(g.nodes.find(n=>n.hash===f).lane,g.nodes.find(n=>n.hash===m).lane);assert.notEqual(g.nodes.find(n=>n.hash===f).color,g.nodes.find(n=>n.hash===m).color);
 await git(repo,['merge','--no-ff','--no-edit','feature']);s=await state(repo);assert.deepEqual(s.commits.find(c=>c.hash===s.head).parents,[m,f]);e=await historyEvidence(repo,s);assert.equal(e.branchStates.find(b=>b.name==='feature').status,'contained');
 await git(repo,['switch','-c','linear']);const l=await commit('l.txt','Linear');await git(repo,['switch','main']);await git(repo,['merge','--ff-only','linear']);s=await state(repo);e=await historyEvidence(repo,s);assert.equal(s.head,l);assert.equal(s.commits.find(c=>c.hash===l).parents.length,1);assert.equal(e.branchStates.find(b=>b.name==='linear').status,'same');
}));
test('real rebase recovers old objects, matching patches, and old/new bases',async()=>fixture(async(repo,commit,root)=>{
 await git(repo,['switch','-c','feature']);const old1=await commit('f.txt','Feature one'),old2=await commit('g.txt','Feature two');await git(repo,['switch','main']);const onto=await commit('m.txt','Main');await git(repo,['switch','feature']);await git(repo,['rebase','main']);const s=await state(repo),next2=s.head,next1=s.commits.find(c=>c.hash===next2).parents[0],e=await historyEvidence(repo,s);
 assert.ok(e.ghostHashes.includes(old1)&&e.ghostHashes.includes(old2));assert.ok(e.extraCommits.some(c=>c.hash===old1));assert.ok(e.relations.some(r=>r.from===old1&&r.to===next1&&r.evidence==='range-diff'&&r.oldBase===root&&r.newBase===onto));assert.ok(e.relations.some(r=>r.from===old2&&r.to===next2&&r.evidence==='range-diff'));
 await git(repo,['branch','backup',old2]);assert.ok(!(await historyEvidence(repo,await state(repo))).ghostHashes.includes(old2));
}));
test('cherry-pick and squash merge attribution do not invent parent edges',async()=>fixture(async(repo,commit)=>{
 await git(repo,['switch','-c','topic']);const source=await commit('topic.txt','Topic');await git(repo,['switch','main']);await commit('main.txt','Main');
 await git(repo,['cherry-pick','-x',source]);let s=await state(repo),e=await historyEvidence(repo,s);assert.ok(e.relations.some(r=>r.kind==='cherry-pick'&&r.from===source&&r.to===s.head));assert.ok(!s.commits.find(c=>c.hash===s.head).parents.includes(source));
 await git(repo,['switch','-c','squash-topic']);const t=await commit('s.txt','Squash');await git(repo,['switch','main']);await git(repo,['merge','--squash','squash-topic']);await git(repo,['commit','-m','Squashed commit of the following:\n\ncommit '+t+'\n\n    Squash']);s=await state(repo);e=await historyEvidence(repo,s);assert.ok(e.relations.some(r=>r.kind==='squash-merge'&&r.from===t&&r.to===s.head));assert.ok(!s.commits.find(c=>c.hash===s.head).parents.includes(t));
}));
test('matching requires exact patches within both ranges',()=>{const a='a'.repeat(40),b='b'.repeat(40),c='c'.repeat(40);assert.deepEqual(parseRebaseReflog(b+'\x1frebase (finish): refs/heads/f onto '+c+'\n'+a+'\x1fcommit: old'),[{oldTip:a,newTip:b,newBase:c}]);assert.deepEqual(parseRangeMatches('1: '+a+' ! 1: '+b+' changed\n2: '+a+' = 2: '+c+' exact',[a],[b,c]),[{from:a,to:c}]);});
