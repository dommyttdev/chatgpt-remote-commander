import {spawn} from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url));
import fs from 'node:fs';
const logPath=path.join(dir,'../runtime/logs/gateway-observation.jsonl');
function observe(event){
  try{
    const line=JSON.stringify({time:new Date().toISOString(),...event})+'\n';
    if(fs.existsSync(logPath)&&fs.statSync(logPath).size+Buffer.byteLength(line)>5*1024*1024){
      for(let i=4;i>=1;i--){
        const from=i===1?logPath:logPath+'.'+(i-1);
        const to=logPath+'.'+i;
        if(fs.existsSync(from)){if(fs.existsSync(to))fs.unlinkSync(to);fs.renameSync(from,to);}
      }
    }
    fs.appendFileSync(logPath,line,{encoding:'utf8'});
  }catch{}
}
let observationId=0;
function observeRequest(req,res){
  const id=++observationId, start=Date.now();
  const version=req.headers['mcp-protocol-version'];
  const meta={id,method:['GET','POST','DELETE','OPTIONS','HEAD'].includes(req.method)?req.method:'other',version:['2024-11-05','2025-03-26','2025-06-18','2025-11-25','2026-07-28'].includes(version)?version:version?'other':null,session:!!req.headers['mcp-session-id'],discovery:req.headers['mcp-method']==='server/discover'};
  observe({event:'request',...meta});
  res.once('close',()=>observe({event:'close',id,status:res.headersSent?res.statusCode:null,ms:Date.now()-start,complete:res.writableFinished}));
  res.once('finish',()=>observe({event:'finish',id,status:res.statusCode,ms:Date.now()-start}));
  return id;
}
const backend=spawn(process.execPath,['dist/index.js','--config',path.join(dir,'../runtime/config/gateway.json')],{cwd:process.env.MCP_SUPERGATEWAY_DIR || path.resolve(dir,'../../supergateway'),windowsHide:true,stdio:'ignore',env:{...process.env,DC_LOCAL_COMMAND_REVIEW:'1'}});
let stopping=false,server;
function stop(code){if(stopping)return;stopping=true;server?.closeAllConnections();server?.close();const k=spawn('taskkill.exe',['/PID',String(backend.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});k.once('exit',()=>process.exit(code));k.once('error',()=>process.exit(code));setTimeout(()=>process.exit(code),15000).unref();}
backend.once('exit',()=>{observe({event:'backend_exit'});stop(1);});backend.once('error',()=>stop(1));process.on('SIGINT',()=>stop(0));process.on('SIGTERM',()=>stop(0));
const hop=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade']);
function headers(h){const drop=new Set([...hop,...String(h.connection??'').toLowerCase().split(',').map(x=>x.trim())]);return Object.fromEntries(Object.entries(h).filter(([k])=>!drop.has(k)));}
for(let i=0;i<40;i++){const ok=await new Promise(r=>{const s=net.connect(18769,'127.0.0.1');s.once('connect',()=>{s.destroy();r(true)});s.once('error',()=>r(false));});if(ok)break;if(i===39){stop(1);break;}await new Promise(r=>setTimeout(r,250));}
if(!stopping){server=http.createServer((req,res)=>{const observation=observeRequest(req,res);
if(req.method==='POST'&&req.url==='/mcp'&&req.headers['mcp-protocol-version']==='2026-07-28'&&req.headers['mcp-method']==='server/discover'){req.resume();res.writeHead(404,{'content-length':'0'});res.end();return;}
const up=http.request({hostname:'127.0.0.1',port:18769,path:req.url,method:req.method,headers:headers(req.headers)},r=>{observe({event:'upstream_status',id:observation,status:r.statusCode});res.writeHead(r.statusCode,headers(r.headers));r.pipe(res);res.on('close',()=>r.destroy());});up.on('error',()=>{observe({event:'upstream_error',id:observation});if(!res.headersSent){res.writeHead(502);res.end();}else res.destroy();});req.on('aborted',()=>up.destroy());res.on('close',()=>up.destroy());req.pipe(up);
});server.on('error',()=>stop(1));server.listen(18765,'127.0.0.1',()=>observe({event:'listening',pid:process.pid,backendPid:backend.pid}));}
