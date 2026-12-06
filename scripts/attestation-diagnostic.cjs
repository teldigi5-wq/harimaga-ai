"use strict";
const {createHash,randomBytes,timingSafeEqual}=require("node:crypto");
const ORIGIN="https://harimaga-ai-2026.vercel.app";
const ROUTE="/api/attestation-diagnostic";
const ACCESS_HEADER="x-harimaga-diagnostic-access";
const MAX_WINDOW_MS=30*60*1000;
const MAX_TOKEN_LENGTH=16384;
const validToken=t=>typeof t==="string"&&t.length<=MAX_TOKEN_LENGTH&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);
const hex=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const hash=s=>createHash("sha256").update(s,"utf8").digest("hex");
const BASE_HEADERS={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow, noarchive","Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=()","Cross-Origin-Resource-Policy":"same-origin"};
function denied(){return new Response("Not found.",{status:404,headers:{...BASE_HEADERS,"Content-Type":"text/plain; charset=utf-8","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"}});}
function csp(nonce){return "default-src 'none'; script-src 'nonce-"+nonce+"' https://www.gstatic.com/firebasejs/13.4.0/ https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; style-src 'unsafe-inline'; img-src data: https://www.gstatic.com/recaptcha/ https://www.google.com/recaptcha/; connect-src https://firebaseappcheck.googleapis.com https://content-firebaseappcheck.googleapis.com https://www.google.com/recaptcha/; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; worker-src 'none'";}
// Fixed diagnostic labels only. Never return an SDK error message, raw URL, request or response.
function classifySdkFailure(error){
  try{
    switch(error?.code){
      case "appCheck/recaptcha-error": return "SDK_RECAPTCHA";
      case "appCheck/recaptcha-initialization-error": return "SDK_RECAPTCHA_INITIALIZATION";
      case "appCheck/fetch-network-error": return "SDK_NETWORK";
      case "appCheck/fetch-parse-error": return "SDK_PARSE";
      case "appCheck/throttled": case "appCheck/initial-throttle": return "SDK_THROTTLED";
      case "appCheck/fetch-status-error": {
        const status=error.customData?.httpStatus;
        if(status===400)return "SDK_HTTP_BAD_REQUEST";
        if(status===401)return "SDK_HTTP_UNAUTHORIZED";
        if(status===403)return "SDK_HTTP_FORBIDDEN";
        if(status===404)return "SDK_HTTP_NOT_FOUND";
        if(status===429)return "SDK_HTTP_RATE_LIMIT";
        if(Number.isInteger(status)&&status>=500&&status<=599)return "SDK_HTTP_SERVER_ERROR";
        return "SDK_HTTP_OTHER";
      }
      default:return "SDK_UNCLASSIFIED";
    }
  }catch{return "SDK_UNCLASSIFIED";}
}
function classifyCspViolation(event){
  try{
    if(event?.disposition!=="enforce")return null;
    const directive=event.effectiveDirective;
    let origin=null;try{origin=new URL(event.blockedURI).origin;}catch{}
    const appCheck=origin==="https://content-firebaseappcheck.googleapis.com"||origin==="https://firebaseappcheck.googleapis.com";
    const recaptcha=["https://www.google.com","https://www.gstatic.com","https://recaptcha.google.com","https://www.recaptcha.net"].includes(origin);
    if(directive==="connect-src"&&appCheck)return "CSP_CONNECT_APPCHECK";
    if(directive==="connect-src"&&recaptcha)return "CSP_CONNECT_RECAPTCHA";
    if((directive==="script-src"||directive==="script-src-elem")&&recaptcha)return "CSP_SCRIPT_RECAPTCHA_OR_GSTATIC";
    if((directive==="frame-src"||directive==="child-src")&&recaptcha)return "CSP_FRAME_RECAPTCHA";
    return "CSP_OTHER";
  }catch{return "CSP_OTHER";}
}
// Shared with browser. No transport or persistence supplied by this code.
function createSession(sdk,config,expiresAtMs,clock=Date.now){
  let started=false,closed=false,pair=null,state="ready",stage="DEBUG_PROVIDER",failure=null,detail=null;
  const shape=t=>typeof t==="string"&&t.length<=16384&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);
  const live=()=>!closed&&clock()<expiresAtMs;
  async function start(){
    if(started||!live())return false;
    started=true;state="running";
    try{
      if(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN!==undefined&&globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN!==false)throw Error();
      stage="SDK_INITIALIZATION";
      const app=sdk.initializeApp(config.firebaseConfig,"harimaga-attestation-diagnostic");
      const checker=sdk.initializeAppCheck(app,{provider:new sdk.ReCaptchaEnterpriseProvider(config.appCheckSiteKey),isTokenAutoRefreshEnabled:false});
      stage="STANDARD_TOKEN_ACQUISITION";
      const standardToken=(await sdk.getToken(checker,false))?.token;
      if(!live()){detail="SDK_EXPIRED";throw Error();}
      if(!shape(standardToken)){detail="SDK_TOKEN_INVALID";throw Error();}
      stage="LIMITED_TOKEN_ACQUISITION";
      const limitedToken=(await sdk.getLimitedUseToken(checker))?.token;
      if(!live()){detail="SDK_EXPIRED";throw Error();}
      if(!shape(limitedToken)){detail="SDK_TOKEN_INVALID";throw Error();}
      if(standardToken===limitedToken){detail="SDK_TOKEN_IDENTICAL";throw Error();}
      pair={standardToken,limitedToken};state="complete";return true;
    }catch(error){pair=null;if(!closed){state="failed";failure=stage;detail=detail||classifySdkFailure(error);}return false;}
  }
  function take(){if(!live()){pair=null;if(!closed)state="expired";return null;}const value=pair;pair=null;if(value)state="transferred";return value;}
  function clear(){closed=true;started=true;pair=null;state="closed";}
  return Object.freeze({start,take,clear,status:()=>state,failure:()=>state==="failed"?failure:null,detail:()=>state==="failed"?detail:null});
}
function render(config,expiresAtMs,nonce){
  const data=JSON.stringify(config).replace(/</g,"\\u003c");
  const source=[
    'import {initializeApp} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";',
    'import {initializeAppCheck,ReCaptchaEnterpriseProvider,getToken,getLimitedUseToken} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js";',
    classifySdkFailure.toString(),
    classifyCspViolation.toString(),
    createSession.toString(),
    'const config='+data+';',
    'const session=createSession({initializeApp,initializeAppCheck,ReCaptchaEnterpriseProvider,getToken,getLimitedUseToken},config,'+expiresAtMs+');',
    'const button=document.getElementById("run"), status=document.getElementById("status");',
    'Object.defineProperty(window,"harimagaDiagnosticTake",{value:()=>session.take(),writable:false,configurable:false});',
    'Object.defineProperty(window,"harimagaDiagnosticStatus",{value:()=>session.status(),writable:false,configurable:false});',
    'Object.defineProperty(window,"harimagaDiagnosticFailure",{value:()=>session.failure(),writable:false,configurable:false});',
    'const cspEvidence=new Set();',
    'window.addEventListener("securitypolicyviolation",event=>{const code=classifyCspViolation(event);if(code)cspEvidence.add(code);});',
    'Object.defineProperty(window,"harimagaDiagnosticEvidence",{value:()=>session.status()==="failed"?{detail:session.detail(),csp:Array.from(cspEvidence).sort()}:null,writable:false,configurable:false});',
    'window.addEventListener("pagehide",()=>session.clear(),{once:true});',
    'button.disabled=false;',
    'button.addEventListener("click",async event=>{if(!event.isTrusted)return;button.disabled=true;status.textContent="Running one attestation check.";const ok=await session.start();status.textContent=ok?"Tokens ready for the local operator verifier.":"Attestation unavailable. Close this page.";});'
  ].join("\n");
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>HARIMAGA — App Check diagnostic</title></head><body><main><h1>HARIMAGA AI — security diagnostic</h1><p>Independent student prototype. Not a government service.</p><p>Operator-only test of application attestation. No sign-in, identity details, documents or payments are requested. Google Fraud Defense will assess this browser interaction.</p><button type="button" id="run" disabled>Run one attestation check</button><p id="status" role="status">Initializing the diagnostic.</p></main><script type="module" nonce="'+nonce+'">'+source+'</script></body></html>';
}
function validateSettings(settings,validatePublicConfig){
  if(!settings||Object.getPrototypeOf(settings)!==Object.prototype||Object.keys(settings).length!==3||
    !hex(settings.accessDigest)||!Number.isSafeInteger(settings.expiresAtMs)||typeof validatePublicConfig!=="function")throw Error("Invalid diagnostic settings");
  const config=validatePublicConfig(settings.publicConfig,ORIGIN);
  return Object.freeze({accessDigest:settings.accessDigest,expiresAtMs:settings.expiresAtMs,config});
}
function createDiagnosticHandler(settings,validatePublicConfig,clock=Date.now){
  const {accessDigest,expiresAtMs,config}=validateSettings(settings,validatePublicConfig);
  return async request=>{
    try{
      if(!(request instanceof Request)||request.method!=="GET"||request.url!==ORIGIN+ROUTE||request.body||request.signal.aborted)return denied();
      const now=clock();
      if(!Number.isSafeInteger(now)||expiresAtMs<=now||expiresAtMs-now>MAX_WINDOW_MS)return denied();
      const access=request.headers.get(ACCESS_HEADER);
      if(!hex(access)||!timingSafeEqual(Buffer.from(hash(access),"hex"),Buffer.from(accessDigest,"hex")))return denied();
      const nonce=randomBytes(24).toString("base64");
      return new Response(render(config,expiresAtMs,nonce),{status:200,headers:{...BASE_HEADERS,"Referrer-Policy":"strict-origin","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":csp(nonce)}});
    }catch{return denied();}
  };
}
module.exports={ORIGIN,ROUTE,ACCESS_HEADER,MAX_WINDOW_MS,createDiagnosticHandler,createSession,validateSettings,hash,classifySdkFailure,classifyCspViolation};
