const {app,BrowserWindow,Menu,dialog,shell}=require('electron');
const {spawn,execFileSync}=require('node:child_process');
const path=require('node:path');
let server,main,origin,token,quitting=false;
const runtime=app.isPackaged?path.join(process.resourcesPath,'runtime'):path.join(__dirname,'runtime');
app.setAppUserModelId('in.ravero.branchcraft');
function startServer(){
 return new Promise((resolve,reject)=>{
  const child=spawn(path.join(runtime,'node.exe'),[path.join(runtime,'server','index.mjs')],{cwd:runtime,env:{...process.env,BRANCHCRAFT_PORT:'0',BRANCHCRAFT_OPEN:''},windowsHide:true,stdio:['ignore','pipe','pipe']});server=child;
  let output='',errors='',ready=false;const timer=setTimeout(()=>{child.kill();reject(Error('Local Git workspace did not start.'));},25000);
  child.once('error',e=>{clearTimeout(timer);reject(e);});child.stderr.on('data',b=>{errors=(errors+b).slice(-2000);});
  child.once('exit',code=>{clearTimeout(timer);if(!ready)reject(Error('Local workspace stopped ('+code+'): '+errors));else if(!quitting){dialog.showErrorBox('Branchcraft','The local workspace stopped. Restart Branchcraft.');app.quit();}});
  child.stdout.on('data',b=>{output=(output+b).slice(-8192);const match=output.match(/http:\/\/127\.0\.0\.1:\d+\/\?session=([a-f0-9]{64})/);if(match&&!ready){ready=true;clearTimeout(timer);origin=new URL(match[0]).origin;token=match[1];resolve(match[0]);}});
 });
}
async function chooseProject(){
 if(!main||!origin)return;
 const result=await dialog.showOpenDialog(main,{title:'Open a local Git project',properties:['openDirectory']});
 if(result.canceled||!result.filePaths[0])return;
 try{const response=await fetch(origin+'/api/open',{method:'POST',headers:{'Content-Type':'application/json','X-Branchcraft-Token':token},body:JSON.stringify({path:result.filePaths[0]})});const body=await response.json();if(!response.ok)throw Error(body.error||'Could not open project.');await main.loadURL(origin+'/');}catch(e){dialog.showErrorBox('Could not open project',e.message);}
}
app.whenReady().then(async()=>{
 try{execFileSync('git',['--version'],{windowsHide:true,stdio:'ignore'});}catch{dialog.showErrorBox('Git is required','Install Git for Windows from https://git-scm.com/download/win and restart Branchcraft. Node.js is included with Branchcraft.');app.quit();return;}
 const url=await startServer();
 main=new BrowserWindow({width:1320,height:860,minWidth:720,minHeight:550,title:'Branchcraft',backgroundColor:'#101218',webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
 main.webContents.setWindowOpenHandler(({url:target})=>{try{const u=new URL(target);if(u.protocol==='https:')void shell.openExternal(u.href);}catch{}return {action:'deny'};});
 main.webContents.on('will-navigate',(event,target)=>{try{if(new URL(target).origin===origin)return;}catch{}event.preventDefault();});
 main.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'File',submenu:[{label:'Open Git Project…',accelerator:'CmdOrCtrl+O',click:()=>void chooseProject()},{role:'quit'}]},{label:'View',submenu:[{role:'reload'},{role:'togglefullscreen'}]},{label:'Help',submenu:[{label:'Branchcraft GitHub',click:()=>void shell.openExternal('https://github.com/RaghavSharma006/branchcraft')}]}]));
 await main.loadURL(url);
 if(process.argv.includes('--smoke-test'))app.quit();
}).catch(e=>{dialog.showErrorBox('Branchcraft could not start',e.message);app.quit();});
app.on('before-quit',()=>{quitting=true;server?.kill();});
app.on('window-all-closed',()=>app.quit());
