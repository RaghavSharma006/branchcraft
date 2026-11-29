import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {git} from '../server/git.mjs';
import {projectMap,relativeImports} from '../server/project-map.mjs';
import {installAgent} from '../server/connect.mjs';
test('map resolves source links without reading secret paths or inventing external dependencies',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'branchcraft-map-'));
 try{
  await git(root,['init']);await mkdir(path.join(root,'src'));
  await writeFile(path.join(root,'src','main.ts'),"import { util } from './util.js';\nimport 'react';\n// import './fake';\n");
  await writeFile(path.join(root,'src','util.ts'),'export const util=1;');
  await writeFile(path.join(root,'src','fake.ts'),'');
  await writeFile(path.join(root,'credentials.json'),'{"secret":"fixture"}');
  await writeFile(path.join(root,'.env'),'SECRET=fixture');
  await writeFile(path.join(root,'README.md'),'# Test');
  const map=await projectMap(root);
  assert.deepEqual(map.edges,[{from:'src/main.ts',to:'src/util.ts'}]);
  assert.ok(map.nodes.some(n=>n.id==='README.md'));
  assert.ok(!map.nodes.some(n=>/credentials|\.env/.test(n.id)));
  assert.deepEqual(relativeImports("const mod = require('./file');"),['./file']);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('agent install merges JSON without overwriting an existing agent; defaults to read-only',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'branchcraft-connect-'));
 try{
  await git(root,['init']);
  await mkdir(path.join(root,'.cursor'));await writeFile(path.join(root,'.cursor','mcp.json'),JSON.stringify({mcpServers:{existing:{command:'example'}},note:'keep'}));
  const result=await installAgent('cursor',root);
  assert.equal(result.mode,'read-only');
  const config=JSON.parse(await readFile(path.join(root,'.cursor','mcp.json'),'utf8'));
  assert.equal(config.note,'keep');assert.equal(config.mcpServers.existing.command,'example');assert.equal(config.mcpServers.branchcraft.env.BRANCHCRAFT_AGENT_WRITE,'0');
  await assert.rejects(installAgent('cursor',root,true),/already configured/);
  await installAgent('antigravity',root,true);const ag=JSON.parse(await readFile(path.join(root,'.agents','mcp_config.json'),'utf8'));assert.equal(ag.mcpServers.branchcraft.env.BRANCHCRAFT_AGENT_WRITE,'1');
  await installAgent('codex',root);await assert.rejects(installAgent('codex',root,true),/already exists/);
 }finally{await rm(root,{recursive:true,force:true});}
});
