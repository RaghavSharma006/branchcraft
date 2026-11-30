import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {git} from '../server/git.mjs';
import {inspectFiles,filePath} from '../server/file-inspector.mjs';
test('browse real working files and immutable snapshots without checking out',async()=>{
 const repo=await mkdtemp(path.join(os.tmpdir(),'bc-files-'));
 try{await git(repo,['init','-b','main']);await git(repo,['config','user.name','Fixture']);await git(repo,['config','user.email','fixture@localhost']);await mkdir(path.join(repo,'src'));await writeFile(path.join(repo,'src','app.js'),'old\n');await writeFile(path.join(repo,'.gitignore'),'ignored.txt\n');await git(repo,['add','.']);await git(repo,['commit','-m','old']);const ref=(await git(repo,['rev-parse','HEAD'])).trim();
 await writeFile(path.join(repo,'src','app.js'),'new\n');await writeFile(path.join(repo,'src','new.js'),'new file\n');await writeFile(path.join(repo,'.env'),'SECRET=test');await writeFile(path.join(repo,'ignored.txt'),'ignored');await writeFile(path.join(repo,'binary.dat'),Buffer.from([0,2,4]));await writeFile(path.join(repo,'large.txt'),'x'.repeat(140000));
 const ls=await inspectFiles(repo,{action:'list',ref:'working',path:''});assert.ok(ls.entries.some(e=>e.name==='src'&&e.kind==='directory'));assert.ok(!ls.entries.some(e=>['.env','ignored.txt','.git'].includes(e.name)));
 const child=await inspectFiles(repo,{action:'list',ref:'working',path:'src'});assert.ok(child.entries.some(e=>e.name==='new.js'));
 assert.equal((await inspectFiles(repo,{action:'read',ref:'working',path:'src/app.js'})).text,'new\n');
 assert.equal((await inspectFiles(repo,{action:'read',ref,path:'src/app.js'})).text,'old\n');
 assert.equal((await inspectFiles(repo,{action:'read',ref:'working',path:'binary.dat'})).kind,'binary');
 assert.equal((await inspectFiles(repo,{action:'read',ref:'working',path:'large.txt'})).kind,'large');
 assert.equal((await git(repo,['rev-parse','HEAD'])).trim(),ref);
 await assert.rejects(inspectFiles(repo,{action:'read',ref:'working',path:'.env'}));
 await assert.rejects(inspectFiles(repo,{action:'read',ref:'working',path:'ignored.txt'}));
 if(process.platform!=='win32'){await symlink('/etc/passwd',path.join(repo,'outside.txt'));await assert.rejects(inspectFiles(repo,{action:'read',ref:'working',path:'outside.txt'}));}
 }finally{await rm(repo,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
});
test('reject traversal and Git metadata',()=>{for(const x of ['../x','.git/config','src/../../x','C:/x','/x','src\\\\x','src//x','.env.local','keys/private-key.pem'])assert.throws(()=>filePath(x));});
