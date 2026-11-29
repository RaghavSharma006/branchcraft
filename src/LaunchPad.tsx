import { useState } from 'react';
import { ArrowRight, Download, GitBranch, Github, Search, Blocks, Terminal, Code2, ExternalLink, LoaderCircle } from 'lucide-react';
import './launch-pad.css';

type Result={full_name:string;description:string|null;stargazers_count:number;language:string|null;default_branch:string;private:boolean};
type SearchResult={total_count:number;items:Result[]};
const release='https://github.com/RaghavSharma006/branchcraft/releases/tag/v0.3.0';
const vsix='https://github.com/RaghavSharma006/branchcraft/releases/download/v0.3.0/branchcraft-0.3.0.vsix';
const tgz='https://github.com/RaghavSharma006/branchcraft/releases/download/v0.3.0/branchcraft-0.3.0.tgz';
export function LaunchPad({onExplore}:{onExplore:(repository:string)=>void}){
 const [query,setQuery]=useState(''),[results,setResults]=useState<Result[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[searched,setSearched]=useState(false);
 async function search(e:React.FormEvent){e.preventDefault();const term=query.trim();if(!term||busy)return;setBusy(true);setError('');setSearched(false);
  try{
   const url='https://api.github.com/search/repositories?q='+encodeURIComponent(term+' in:name,description')+'&sort=best-match&per_page=8';
   const response=await fetch(url,{headers:{Accept:'application/vnd.github+json'},credentials:'omit'});
   if(!response.ok){if(response.status===403||response.status===429)throw Error('GitHub search is rate-limited. Paste a repository URL above instead.');throw Error('Could not search GitHub right now.');}
   const data=await response.json() as SearchResult;
   setResults(data.items.filter(r=>!r.private));setSearched(true);
  }catch(err){setResults([]);setError((err as Error).message);}finally{setBusy(false);}
 }
 return <div className="launch-pad">
  <section className="launch-hero">
   <div className="launch-copy"><span className="launch-kicker"><GitBranch size={13}/> GIT HISTORY YOU CAN ACTUALLY SEE</span>
    <h2>Your project has a story.<br/><em>See every branch.</em></h2>
    <p>Explore any public GitHub project without cloning. Follow commits, compare changes and understand how the code evolved. Want to edit? Open the real Git workspace in your IDE.</p>
    <div className="launch-actions"><a className="launch-main-cta" href={vsix}><Download size={17}/> Download for VS Code / Cursor</a><a className="launch-alt-cta" href={tgz}><Terminal size={16}/> Local CLI package</a></div>
    <p className="launch-hint">v0.3.0 alpha · Free downloads · Requires Node.js 20+ and Git · <a href={release} target="_blank" rel="noreferrer">All release files <ExternalLink size={11}/></a></p>
   </div>
   <div className="launch-visual" aria-label="Illustration of two branches connecting commits">
    <div className="launch-window-top"><span/><span/><span/><strong>your-app / history</strong><span className="launch-window-status">LIVE GRAPH</span></div>
    <svg viewBox="0 0 410 206" role="img" aria-label="Commit graph with a main branch and feature branch">
     <path d="M50 38 V177" stroke="#6e7c90" strokeWidth="3" fill="none"/><path d="M50 72 C50 98 136 89 136 121 V169 C136 186 80 177 50 177" stroke="#af9dfa" strokeWidth="3" fill="none"/>
     {[38,72,110,145,177].map(y=><circle key={y} cx="50" cy={y} r="7" fill="#202637" stroke="#7f90a8" strokeWidth="3"/>)}
     {[121,150].map(y=><circle key={y} cx="136" cy={y} r="7" fill="#202637" stroke="#bba5ff" strokeWidth="3"/>)}
     <text x="75" y="43" fill="#f2f2ff" fontSize="13">Start project</text><text x="75" y="76" fill="#aab1c4" fontSize="12">Set up UI</text><text x="158" y="125" fill="#eee6ff" fontSize="12">Redesign navbar</text><text x="158" y="155" fill="#c9b5fa" fontSize="12">Test feature</text><text x="75" y="183" fill="#d5e7db" fontSize="12">Merge feature</text>
     <rect x="263" y="59" width="84" height="24" rx="12" fill="#1d3c36"/><text x="305" y="75" fill="#82e3bf" textAnchor="middle" fontSize="10">main</text>
     <rect x="262" y="94" width="116" height="24" rx="12" fill="#392950"/><text x="320" y="110" fill="#d4bcff" textAnchor="middle" fontSize="10">feature/new-ui</text>
    </svg>
    <div className="launch-window-bottom"><span><span className="launch-green-dot"/> All your history, connected.</span><span>REAL GIT</span></div>
   </div>
  </section>
  <section className="launch-discovery"><div><span className="launch-section-kicker">DISCOVER REPOSITORIES</span><h3>Find a project on GitHub</h3><p>Search by project name or topic, then inspect its real history below.</p></div>
   <form onSubmit={search} className="launch-search"><Search size={18}/><input aria-label="Search public GitHub repositories" placeholder="Search repositories, e.g. react, vite, rust…" value={query} maxLength={140} onChange={e=>setQuery(e.target.value)}/><button disabled={busy||!query.trim()} type="submit">{busy?<LoaderCircle size={16} className="spin"/>:'Search'}<ArrowRight size={15}/></button></form>
   {error&&<p className="launch-search-error" role="alert">{error}</p>}
   {searched&&<div className="launch-results">{results.length?results.map(r=><button className="launch-result" key={r.full_name} onClick={()=>onExplore(r.full_name)}><span><Github size={16}/><strong>{r.full_name}</strong><small>{r.description||'Public GitHub repository'}</small></span><span className="launch-result-tail">{r.language||'Code'} · ★ {r.stargazers_count.toLocaleString()} <ArrowRight size={14}/></span></button>):<p className="launch-search-error">No matching public repositories. Try a different term.</p>}</div>}
   {!searched&&<div className="launch-suggestions"><span>Try a project</span>{['facebook/react','microsoft/vscode','vitejs/vite'].map(n=><button key={n} onClick={()=>onExplore(n)}>{n}<ArrowRight size={13}/></button>)}</div>}
  </section>
  <section className="launch-feature-row"><div><Github size={19}/><strong>Explore GitHub</strong><p>Browse any public repo and inspect its branches, commits and changed files.</p></div><div><Code2 size={19}/><strong>Edit locally</strong><p>Install the alpha VSIX for VS Code/Cursor; work on actual files, not demo data.</p></div><div><Blocks size={19}/><strong>Connect an AI agent</strong><p>Optional MCP setup for supported local clients. Configuration is currently manual.</p></div></section>
 </div>;
}
