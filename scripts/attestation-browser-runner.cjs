"use strict";
// Operator-only browser runner. No deployment, remote debug port, or security bypass.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {spawn,spawnSync}=require("node:child_process");
const {setTimeout:sleep}=require("node:timers/promises");
const {ORIGIN,ROUTE,ACCESS_HEADER}=require("./attestation-diagnostic.cjs");
const {checkInput}=require("../Backend/functions/tools/app-check-live-probe.cjs");
const URL=ORIGIN+ROUTE;
const MAX_FRAME=1024*1024;
const MAX_RUN_MS=5*60*1000;
const EXPECTED={status:"PASS",standardVerification:true,standardRepeat:true,limitedFirstUse:true,replayRejected:true,providerConfirmedConsumed:true};
const hex=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const PROBE_CODES=new Set(["PROBE_STANDARD_VERIFY","PROBE_STANDARD_REPEAT","PROBE_LIMITED_FIRST_USE","PROBE_REPLAY_NOT_CONFIRMED","PROBE_CREDENTIAL","PROBE_INPUT","PROBE_SETUP_OR_CLEANUP"]);
const PAGE_CODES=new Set(["DEBUG_PROVIDER","SDK_INITIALIZATION","STANDARD_TOKEN_ACQUISITION","LIMITED_TOKEN_ACQUISITION"]);
const RUN_CODES=new Set(["PREFLIGHT","BROWSER_START","DOCUMENT_NAVIGATION","DOCUMENT_REQUEST","DOCUMENT_RESPONSE","PAGE_INITIALIZATION","USER_ACTION_TIMEOUT","TOKEN_ACQUISITION_TIMEOUT","PAGE_ACQUISITION","PAGE_CLOSED_OR_EXPIRED","TOKEN_TRANSFER","LOCAL_VERIFICATION","BROWSER_CLEANUP",...PROBE_CODES,...PAGE_CODES]);
function fixedFailure(code){return Error(RUN_CODES.has(code)?code:"PREFLIGHT");}
function runnerFailureCode(error,fallback="PREFLIGHT"){return RUN_CODES.has(error?.message)?error.message:(RUN_CODES.has(fallback)?fallback:"PREFLIGHT");}
function probeResultCode(stderr){
 const value=typeof stderr==="string"?stderr.trim():"";
 const match=/^FAIL_CODE: ([A-Z_]+)$/.exec(value);
 return match&&PROBE_CODES.has(match[1])?match[1]:"LOCAL_VERIFICATION";
}
function pageFailureCode(value){return PAGE_CODES.has(value)?value:"PAGE_ACQUISITION";}
const SDK_DETAILS=new Set(["SDK_RECAPTCHA","SDK_RECAPTCHA_INITIALIZATION","SDK_NETWORK","SDK_PARSE","SDK_THROTTLED","SDK_HTTP_BAD_REQUEST","SDK_HTTP_UNAUTHORIZED","SDK_HTTP_FORBIDDEN","SDK_HTTP_NOT_FOUND","SDK_HTTP_RATE_LIMIT","SDK_HTTP_SERVER_ERROR","SDK_HTTP_OTHER","SDK_UNCLASSIFIED","SDK_EXPIRED","SDK_TOKEN_INVALID","SDK_TOKEN_IDENTICAL"]);
const CSP_DETAILS=new Set(["CSP_CONNECT_APPCHECK","CSP_CONNECT_RECAPTCHA","CSP_SCRIPT_RECAPTCHA_OR_GSTATIC","CSP_FRAME_RECAPTCHA","CSP_OTHER"]);
function diagnosticEvidence(value){
 if(!value||typeof value!=="object")return [];
 const detail=SDK_DETAILS.has(value.detail)?value.detail:"SDK_UNCLASSIFIED";
 const csp=Array.isArray(value.csp)&&value.csp.length<=CSP_DETAILS.size?[...new Set(value.csp.filter(x=>CSP_DETAILS.has(x)))].sort():[];
 return [detail,...csp];
}
// Observe only fixed endpoint classes and coarse status/failure labels. No URL, query,
// header, request body, response body, or browser console text is retained or emitted.
function providerEndpoint(value){
 try{
  const u=new URLConstructor(value);
  if(u.protocol!=="https:"||u.port||u.username||u.password)return null;
  if(["www.google.com","recaptcha.google.com","www.recaptcha.net"].includes(u.hostname)){
   const path=u.pathname;
   if(path==="/recaptcha/enterprise.js")return "RECAPTCHA_SCRIPT";
   const m=/^\/recaptcha\/enterprise\/(anchor|reload|clr|bframe|userverify)$/.exec(path);
   if(m)return "RECAPTCHA_"+m[1].toUpperCase();
   if(path.startsWith("/recaptcha/"))return "RECAPTCHA_OTHER";
  }
  if(u.hostname==="www.gstatic.com"&&u.pathname.startsWith("/recaptcha/"))return "RECAPTCHA_STATIC";
  if(["content-firebaseappcheck.googleapis.com","firebaseappcheck.googleapis.com"].includes(u.hostname)&&/^\/v1\/projects\/[^/]+\/apps\/[^/]+:exchangeRecaptchaEnterpriseToken$/.test(u.pathname))return "APPCHECK_EXCHANGE";
  return null;
 }catch{return null;}
}
const URLConstructor=globalThis.URL;
function providerHttp(status){
 if(!Number.isInteger(status))return null;
 if([400,401,403,404,429].includes(status))return "HTTP_"+status;
 if(status>=200&&status<300)return "HTTP_2XX";
 if(status>=300&&status<400)return "HTTP_3XX";
 if(status>=400&&status<500)return "HTTP_OTHER_4XX";
 if(status>=500&&status<600)return "HTTP_5XX";
 return null;
}
function createProviderObserver(){
 const pending=new Map(),labels=new Set();let limited=false,exchangeSeen=false;
 const add=label=>{if(labels.size<96)labels.add(label);else limited=true;};
 function observe(msg){
  const e=msg?.params;
  if(!e||typeof e.requestId!=="string"||e.requestId.length>256||typeof msg.sessionId!=="string"||msg.sessionId.length>256)return;
  const id=msg.sessionId+"\u0000"+e.requestId;
  if(msg.method==="Network.requestWillBeSent"){
   const previous=pending.get(id),redirect=providerHttp(e.redirectResponse?.status);
   if(previous&&redirect)add(previous+"_"+redirect);
   pending.delete(id);
   const endpoint=providerEndpoint(e.request?.url);
   if(!endpoint)return;
   if(endpoint==="APPCHECK_EXCHANGE")exchangeSeen=true;
   add(endpoint+"_REQUEST");
   if(pending.size>=256){limited=true;return;}
   pending.set(id,endpoint);
  }else if(msg.method==="Network.responseReceived"){
   const endpoint=providerEndpoint(e.response?.url);
   const status=providerHttp(e.response?.status);
   if(endpoint&&status){if(endpoint==="APPCHECK_EXCHANGE")exchangeSeen=true;add(endpoint+"_"+status);}
  }else if(msg.method==="Network.loadingFailed"){
   const endpoint=pending.get(id);
   if(endpoint){
    const reason=e.blockedReason==="csp"?"BLOCKED_CSP":e.blockedReason?"BLOCKED_OTHER":e.canceled===true?"CANCELED":"LOAD_FAILED";
    add(endpoint+"_"+reason);
   }
   pending.delete(id);
  }else if(msg.method==="Network.loadingFinished")pending.delete(id);
 }
 return {observe,summary:()=>[...labels].sort().concat(exchangeSeen?"APPCHECK_EXCHANGE_OBSERVED":"APPCHECK_EXCHANGE_NOT_OBSERVED",limited?["NETWORK_OBSERVATION_LIMIT"]:[])};
}
function browserArgs(profile){return ["--remote-debugging-pipe","--user-data-dir="+profile,"--no-first-run","--no-default-browser-check","--disable-extensions","about:blank"];}
function cleanEnv(source){
 const env={...source};
 for(const k of Object.keys(env))if(/^(?:HARIMAGA_|FIREBASE_|GOOGLE_|GCLOUD_|GEMINI_|VERCEL_|NODE_OPTIONS$|NODE_TLS_REJECT_UNAUTHORIZED$|NODE_DEBUG(?:_NATIVE)?$|SSLKEYLOGFILE$|CHROME_LOG_FILE$|CHROME_HEADLESS$|DEBUG$)/i.test(k))delete env[k];
 return env;
}
function requestHeaders(event,access){
 if(!hex(access)||event?.request?.url!==URL||event.request.method!=="GET"||event.resourceType!=="Document"||event.redirectedRequestId||event.responseStatusCode!==undefined||event.responseErrorReason!==undefined)throw Error("Unexpected diagnostic request");
 const h=Object.entries(event.request.headers||{}).filter(([k])=>![ACCESS_HEADER,"cookie","authorization","proxy-authorization"].includes(k.toLowerCase())).map(([name,value])=>({name,value:String(value)}));
 h.push({name:ACCESS_HEADER,value:access});return h;
}
function checkResponse(event){
 if(event?.request?.url!==URL||event.responseStatusCode!==200||event.responseErrorReason)throw Error("Diagnostic document unavailable");
 const headers=new Map();
 for(const {name,value} of event.responseHeaders||[]){const key=name.toLowerCase();if(headers.has(key)&&["content-type","content-security-policy","cache-control","x-robots-tag","referrer-policy"].includes(key))throw Error("Duplicate diagnostic response policy");headers.set(key,value);}
 if(headers.get("referrer-policy")!=="strict-origin")throw Error("Unexpected diagnostic referrer policy");
 const csp=headers.get("content-security-policy")||"";
 if(!/^text\/html(?:;|$)/i.test(headers.get("content-type")||"")||!/(?:^|[,\s])no-store(?:$|[,\s])/i.test(headers.get("cache-control")||"")||!/\bnoindex\b/i.test(headers.get("x-robots-tag")||"")||!csp.includes("default-src 'none'")||!csp.includes("frame-ancestors 'none'")||!/'nonce-[A-Za-z0-9+/=]+'/.test(csp)||csp.includes("'unsafe-eval'")||!csp.includes("https://www.gstatic.com/firebasejs/13.4.0/"))throw Error("Unexpected diagnostic response policy");
}
function validateReport(value){
 if(!value||Object.getPrototypeOf(value)!==Object.prototype||Object.keys(value).length!==Object.keys(EXPECTED).length||!Object.entries(EXPECTED).every(([k,v])=>value[k]===v))throw Error("Verification report rejected");
 return {...EXPECTED};
}
// NUL-delimited CDP pipe. Never write protocol messages to logs.
function createPipe(input,output,timeoutMs=15000){
 let seq=0,buffer=Buffer.alloc(0),closed=false,listener=()=>{};
 const pending=new Map();
 function stop(){if(closed)return;closed=true;for(const x of pending.values()){clearTimeout(x.timer);x.reject(Error("Browser protocol closed"));}pending.clear();}
 function send(method,params={},sessionId){
  if(closed)return Promise.reject(Error("Browser protocol closed"));
  const id=++seq;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(id);reject(Error("Browser protocol timeout"));},timeoutMs);
   pending.set(id,{resolve,reject,timer});
   const message={id,method,params,...(sessionId?{sessionId}:{})};
   input.write(JSON.stringify(message)+"\0",e=>{if(e)stop();});
  });
 }
 output.on("data",chunk=>{
  if(closed)return;
  try{
   buffer=Buffer.concat([buffer,chunk]);
   let i;
   while((i=buffer.indexOf(0))>=0){
    if(i>MAX_FRAME)throw Error("Oversized browser frame");
    const msg=JSON.parse(buffer.subarray(0,i).toString("utf8"));buffer=buffer.subarray(i+1);
    if(Number.isInteger(msg.id)){
     const item=pending.get(msg.id);if(!item)continue;pending.delete(msg.id);clearTimeout(item.timer);
     if(msg.error)item.reject(Error("Browser protocol command rejected"));else item.resolve(msg.result||{});
    }else if(typeof msg.method==="string")listener(msg);
   }
   if(buffer.length>MAX_FRAME)throw Error("Oversized browser buffer");
  }catch{stop();}
 });
 input.on("error",stop);output.on("error",stop);output.on("end",stop);
 return {send,stop,onEvent:fn=>{listener=fn;}};
}
function verifyLocally(input,credential){
 const pair=checkInput(input);
 const result=spawnSync(process.execPath,[path.resolve(__dirname,"../Backend/functions/tools/app-check-live-probe.cjs"),credential],{input:JSON.stringify(pair),encoding:"utf8",env:cleanEnv(process.env),timeout:60000,maxBuffer:65536,stdio:["pipe","pipe","pipe"],windowsHide:true});
 if(result.error||result.status!==0)throw fixedFailure(probeResultCode(result.stderr));
 return validateReport(JSON.parse(result.stdout.trim()));
}
function browserExited(child){return !!child&&(child.exitCode!==null||child.signalCode!==null);}
async function runBrowser({browser,credential,access,smoke=false}){
 if(!smoke&&!hex(access))throw Error("Invalid access value");
 for(const file of smoke?[browser]:[browser,credential])if(!path.isAbsolute(file)||!fs.statSync(file).isFile())throw Error("Expected local absolute file path");
 if(!/^(?:chrome|msedge|chromium)(?:\.exe)?$/i.test(path.basename(browser)))throw Error("Unsupported browser executable");
 const profile=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),"harimaga-attestation-browser-"));
 let child,pipe,session,exit,report;let failed=false,issued=false,documentAccepted=false;
 let phase="BROWSER_START",eventFailure=null,lastState=null;
 try{
  child=spawn(browser,browserArgs(profile),{stdio:["ignore","ignore","ignore","pipe","pipe"],env:cleanEnv(process.env),windowsHide:false});
  exit=new Promise(resolve=>{child.once("exit",resolve);child.once("error",()=>{failed=true;resolve();});});
  pipe=createPipe(child.stdio[3],child.stdio[4]);
  const send=(m,p={})=>pipe.send(m,p,session);
  await pipe.send("Browser.getVersion");
  const {targetId}=await pipe.send("Target.createTarget",{url:"about:blank"});
  ({sessionId:session}=await pipe.send("Target.attachToTarget",{targetId,flatten:true}));
  await send("Page.enable");
  await send("Runtime.enable");
  await pipe.send("Target.activateTarget",{targetId});
  if(smoke){const result=await send("Runtime.evaluate",{expression:"location.href",returnByValue:true});if(result.result?.value!=="about:blank"||result.exceptionDetails)throw Error("Unexpected smoke document");return {status:"PASS",browserPipe:true,isolatedBlankPage:true};}
  phase="DOCUMENT_NAVIGATION";
  const observer=createProviderObserver(),observedSessions=new Set([session]);
  let coveragePartial=false;
  const attachOptions={autoAttach:true,waitForDebuggerOnStart:false,flatten:true,filter:[{type:"iframe"},{exclude:true}]};
  const {frameTree}=await send("Page.getFrameTree");
  const topFrame=frameTree.frame.id;
  pipe.onEvent(msg=>{
   if(observedSessions.has(msg.sessionId)){
    if(msg.method==="Target.attachedToTarget"){
     const id=msg.params?.sessionId;
     if(msg.params?.targetInfo?.type==="iframe"&&typeof id==="string"&&id.length<=256&&observedSessions.size<32){
      observedSessions.add(id);
      void (async()=>{try{await pipe.send("Network.enable",{maxPostDataSize:0},id);await pipe.send("Target.setAutoAttach",attachOptions,id);}catch{coveragePartial=true;}})();
     }else coveragePartial=true;
    }
    if(msg.method==="Target.detachedFromTarget")observedSessions.delete(msg.params?.sessionId);
    if(msg.method.startsWith("Network."))observer.observe(msg);
   }
   if(msg.sessionId!==session)return;
   if(msg.method==="Page.frameNavigated"&&msg.params?.frame?.id===topFrame&&msg.params.frame.url!==URL&&msg.params.frame.url!=="about:blank"){failed=true;eventFailure="DOCUMENT_NAVIGATION";}
   if(msg.method!=="Fetch.requestPaused")return;
   const e=msg.params;
   const eventPhase=e.responseStatusCode!==undefined||e.responseErrorReason!==undefined?"DOCUMENT_RESPONSE":"DOCUMENT_REQUEST";
   void (async()=>{
    try{
     if(e.frameId!==topFrame)throw Error("Unexpected frame");
     if(e.responseStatusCode!==undefined||e.responseErrorReason!==undefined){
      if(!issued||documentAccepted)throw Error("Unexpected response");
      checkResponse(e);await send("Fetch.continueResponse",{requestId:e.requestId});documentAccepted=true;
     }else{
      if(issued)throw Error("Repeated diagnostic navigation");
      const headers=requestHeaders(e,access);issued=true;
      await send("Fetch.continueRequest",{requestId:e.requestId,headers,interceptResponse:true});
     }
    }catch{failed=true;eventFailure=eventPhase;try{await send("Fetch.failRequest",{requestId:e.requestId,errorReason:"Aborted"});}catch{}}
   })();
  });
  try{await send("Network.enable",{maxPostDataSize:0});await send("Target.setAutoAttach",attachOptions);}catch{coveragePartial=true;}
  await send("Fetch.enable",{patterns:[{urlPattern:URL,resourceType:"Document",requestStage:"Request"}]});
  const nav=await send("Page.navigate",{url:URL});if(nav.errorText||nav.frameId!==topFrame)throw Error("Navigation failed");
  phase="PAGE_INITIALIZATION";
  const deadline=Date.now()+MAX_RUN_MS;
  const evaluate=async expression=>{
   const result=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:false});
   if(result.exceptionDetails)throw Error("Diagnostic execution unavailable");return result.result?.value;
  };
  const literal=JSON.stringify(URL);
  console.log("Open the diagnostic tab in the new browser window. Click Run one attestation check once. Stop if Chrome displays a security warning.");
  while(Date.now()<deadline&&!failed){
   if(documentAccepted){
    const state=await evaluate("location.href==="+literal+" && document.title==='HARIMAGA — App Check diagnostic' && typeof window.harimagaDiagnosticStatus==='function' ? window.harimagaDiagnosticStatus() : null");
    if(state!==lastState&&["ready","running","complete"].includes(state)){console.log("DIAGNOSTIC_STAGE: "+({ready:"PAGE_READY",running:"ACQUISITION_STARTED",complete:"ACQUISITION_COMPLETE"}[state]));lastState=state;}
    if(state==="failed"){
     const code=await evaluate("location.href==="+literal+" && typeof window.harimagaDiagnosticFailure==='function' ? window.harimagaDiagnosticFailure() : null");
     const evidence=await evaluate("location.href==="+literal+" && document.title==='HARIMAGA — App Check diagnostic' && typeof window.harimagaDiagnosticEvidence==='function' ? window.harimagaDiagnosticEvidence() : null");
     for(const label of diagnosticEvidence(evidence))console.log("DIAGNOSTIC_EVIDENCE: "+label);
     for(const label of observer.summary())console.log("DIAGNOSTIC_EVIDENCE: NET_"+label);
     console.log("DIAGNOSTIC_EVIDENCE: "+(coveragePartial?"NET_COVERAGE_PARTIAL":"NET_COVERAGE_BEST_EFFORT"));
     throw fixedFailure(pageFailureCode(code));
    }
    if(["expired","closed","transferred"].includes(state))throw fixedFailure("PAGE_CLOSED_OR_EXPIRED");
    if(state==="complete"){
     if(failed)throw Error("Navigation changed");
     phase="TOKEN_TRANSFER";
     const pair=await evaluate("location.href==="+literal+" && document.title==='HARIMAGA — App Check diagnostic' && typeof window.harimagaDiagnosticTake==='function' ? window.harimagaDiagnosticTake() : null");
     if(failed)throw Error("Navigation changed");
     phase="LOCAL_VERIFICATION";
     report=verifyLocally(pair,credential);break;
    }
   }
   await sleep(300);
  }
  if(!report)throw fixedFailure(eventFailure||(!documentAccepted?"DOCUMENT_RESPONSE":lastState==="ready"?"USER_ACTION_TIMEOUT":lastState==="running"?"TOKEN_ACQUISITION_TIMEOUT":"PAGE_INITIALIZATION"));
 }catch(error){throw fixedFailure(eventFailure||runnerFailureCode(error,phase));}finally{
  if(pipe){try{await Promise.race([pipe.send("Browser.close").catch(()=>{}),sleep(2000)]);}catch{}pipe.stop();}
  if(child&&child.pid&&!browserExited(child)){await Promise.race([exit,sleep(5000)]);if(!browserExited(child)){child.kill();await Promise.race([exit,sleep(5000)]);}}
  if(child&&child.pid&&!browserExited(child))throw fixedFailure("BROWSER_CLEANUP");
  try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});}catch{throw fixedFailure("BROWSER_CLEANUP");}
 }
 return report;
}
async function cli(){
 if(process.versions.node.split(".")[0]!=="24")throw Error("Node 24 required");
 if(process.argv.length===4&&process.argv[2]==="--smoke"){const result=await runBrowser({browser:process.argv[3],smoke:true});console.log(JSON.stringify(result));console.log("PASS: disposable browser profile removed.");return;}
 if(process.argv.length!==4)throw Error("Two local paths required");
 const chunks=[];let n=0;
 for await(const c of process.stdin){const b=Buffer.from(c);if((n+=b.length)>100)throw Error("Access input too large");chunks.push(b);}
 const access=Buffer.concat(chunks).toString("utf8").trim();
 const report=await runBrowser({browser:process.argv[2],credential:process.argv[3],access});
 console.log(JSON.stringify(report));console.log("PASS: disposable browser profile removed.");
}
module.exports={browserArgs,cleanEnv,requestHeaders,checkResponse,validateReport,createPipe,browserExited,URL,runnerFailureCode,probeResultCode,pageFailureCode,diagnosticEvidence,providerEndpoint,providerHttp,createProviderObserver};
if(require.main===module)cli().catch(error=>{console.error("FAIL_CODE: "+runnerFailureCode(error));console.error("Do not bypass browser protections. No token or credential details displayed.");process.exitCode=1;});
