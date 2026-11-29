import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lstat, mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { openRepository } from './git.mjs';
const targets={codex:'.codex/config.toml',claude:'.mcp.json',cursor:'.cursor/mcp.json',antigravity:'.agents/mcp_config.json'};
function ensureClient(client){if(!['codex','claude','cursor','antigravity','generic'].includes(client))throw Error('Choose Codex, Claude Code, Cursor, Antigravity or Generic MCP.');}
export async function connectionConfig(client, folder, write=false) {
 ensureClient(client);
 const repo=await openRepository(path.resolve(folder));
 const command=process.execPath;
 const args=[fileURLToPath(new URL('../bin/branchcraft.mjs',import.meta.url)),repo,'--mcp'];
 const env={BRANCHCRAFT_AGENT_WRITE:write?'1':'0'};
 if(client==='codex')return '[mcp_servers.branchcraft]\ncommand = '+JSON.stringify(command)+'\nargs = '+JSON.stringify(args)+'\nenv = { BRANCHCRAFT_AGENT_WRITE = "'+env.BRANCHCRAFT_AGENT_WRITE+'" }\n';
 return JSON.stringify({mcpServers:{branchcraft:{command,args,env,...(client==='claude'?{type:'stdio'}:{})}}},null,2)+'\n';
}
async function info(file){try{return await lstat(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
export async function installAgent(client,folder,write=false){
 ensureClient(client);
 if(!Object.hasOwn(targets,client))throw Error('Generic MCP clients need their own settings; copy the generated configuration.');
 const repo=await openRepository(path.resolve(folder));
 const relative=targets[client],file=path.join(repo,...relative.split('/')),parent=path.dirname(file);
 if(parent!==repo){const stat=await info(parent);if(stat&&(!stat.isDirectory()||stat.isSymbolicLink()))throw Error('Refusing a non-directory or linked configuration folder.');if(!stat)await mkdir(parent);}
 const existing=await info(file),generated=await connectionConfig(client,repo,write);
 if(existing&&(!existing.isFile()||existing.isSymbolicLink()||existing.size>256000))throw Error('Refusing to replace an unsafe or unusually large configuration.');
 let next=generated,original;
 if(existing){
  if(client==='codex')throw Error('A Codex TOML config already exists. Copy the generated entry and merge it manually; existing TOML is never overwritten.');
  original=await readFile(file,'utf8');const parsed=JSON.parse(original);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Existing configuration is not a JSON object.');
  if(parsed.mcpServers!==undefined&&(!parsed.mcpServers||typeof parsed.mcpServers!=='object'||Array.isArray(parsed.mcpServers)))throw Error('Existing mcpServers is not an object.');
  if(Object.hasOwn(parsed.mcpServers||{},'branchcraft'))throw Error('Branchcraft is already configured. Remove or update that entry in your client settings; it was not overwritten.');
  next=JSON.stringify({...parsed,mcpServers:{...(parsed.mcpServers||{}),...JSON.parse(generated).mcpServers}},null,2)+'\n';
 }
 if(!existing)await writeFile(file,next,{flag:'wx',mode:0o600});
 else {
  const temp=file+'.branchcraft-'+randomBytes(8).toString('hex')+'.tmp';
  try{await writeFile(temp,next,{flag:'wx',mode:0o600});if(await readFile(file,'utf8')!==original||(await lstat(file)).isSymbolicLink())throw Error('Configuration changed; retry after reviewing it.');await rename(temp,file);}
  finally{await unlink(temp).catch(()=>{});}
 }
 return {path:relative,mode:write?'local-write':'read-only',message:'Configuration installed. Reopen the trusted project and restart/reconnect the agent. Keep machine-specific absolute paths out of Git.'};
}
