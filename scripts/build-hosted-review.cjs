"use strict";

// Offline-to-hosting build layout review. This is NOT a deploy command.
// Only Linux x64 (same platform as the proposed Vercel Node runtime).
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const {createHash}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const {FILES}=require("./original-frontend-server.cjs");
const ROOT=path.resolve(__dirname,"..");
const ORIGIN="https://harimaga-ai-2026.vercel.app";
const VERIFY_FILE="googlea7e27f9bd4436667.html";
const VERIFY_BYTES="google-site-verification: "+VERIFY_FILE;
const APP_ID="1:264621065156:web:1c87e71e5b25a9246f9a91";
// Candidate policy: validate actual hosted browser behavior before activation.
const CSP="default-src 'none'; script-src 'self' https://www.gstatic.com/firebasejs/13.4.0/ https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/ https://cdn.jsdelivr.net/npm/three@0.180.0/; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/; img-src 'self' data: blob: https://www.gstatic.com/recaptcha/; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebaseappcheck.googleapis.com https://content-firebaseappcheck.googleapis.com https://www.google.com/recaptcha/; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/; media-src 'none'; object-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const sha=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const json=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+"\n");
function readRegular(root,relative){
  if(path.isAbsolute(relative)||relative.split(/[\\/]/).some(s=>!s||s===".."||s==="."))throw Error("Invalid source path");
  const full=path.join(root,relative);
  const real=fs.realpathSync(full);
  if(real!==full||!fs.lstatSync(full).isFile())throw Error("Nonregular source path: "+relative);
  return fs.readFileSync(full);
}
function put(root,name,bytes){const full=path.join(root,name);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,bytes,{flag:"wx"});}
function copyRegularTree(src,dst,accept){
  for(const item of fs.readdirSync(src,{withFileTypes:true})){
    const a=path.join(src,item.name),b=path.join(dst,item.name);
    if(item.isSymbolicLink())throw Error("Unexpected symlink: "+item.name);
    if(item.isDirectory()){fs.mkdirSync(b,{recursive:true});copyRegularTree(a,b,accept);}
    else if(item.isFile()&&accept(item.name)){fs.mkdirSync(dst,{recursive:true});fs.copyFileSync(a,b,fs.constants.COPYFILE_EXCL);}
    else if(!item.isFile())throw Error("Unexpected source type");
  }
}
function buildReview(){
  if(process.platform!=="linux"||process.arch!=="x64"||process.versions.node.split(".")[0]!=="24")throw Error("Linux x64 Node 24 required");
  const root=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),"harimaga-hosted-layout-"));
  try{
    fs.chmodSync(root,0o700);
    // Deliberately not .vercel/output: cannot be mistaken for a linked deployment.
    const output=path.join(root,"review-output");
    const staticRoot=path.join(output,"static");
    const fn=path.join(output,"functions","api","gateway.func");
    const backend=path.join(fn,"Backend","functions");
    fs.mkdirSync(staticRoot,{recursive:true});fs.mkdirSync(backend,{recursive:true});
    if(Object.keys(FILES).length!==147)throw Error("Unexpected frontend inventory");
    const inlineHashes=new Set();
    let total=0;
    for(const [name,digest] of Object.entries(FILES)){
      const bytes=readRegular(path.join(ROOT,"Frontend"),name);
      if(bytes.length<1||bytes.length>32*1024*1024||(total+=bytes.length)>128*1024*1024||sha(bytes)!==digest)throw Error("Frontend integrity mismatch: "+name);
      if(name.endsWith(".html")){
        for(const match of bytes.toString("utf8").matchAll(/<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/g))inlineHashes.add("'sha256-"+createHash("sha256").update(match[1]).digest("base64")+"'");
      }
      put(staticRoot,name,bytes);
    }
    put(staticRoot,VERIFY_FILE,VERIFY_BYTES);
    // No actual public configuration until the real provider is registered.
    // No dummy credentials or site key are written into the build output.
    const policy=inlineHashes.size?CSP.replace("script-src 'self'","script-src 'self' "+[...inlineHashes].sort().join(" ")):CSP;
    const headers={"X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":policy,"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=()","Cache-Control":"no-store","Cross-Origin-Resource-Policy":"same-origin"};
    json(path.join(output,"config.json"),{version:3,routes:[{src:"^/.*$",headers,continue:true},{src:"^/$",dest:"/index.html"},{handle:"filesystem"},{src:"^/api(?:/.*)?$",status:404},{src:"^/.*$",status:404}]});
    json(path.join(fn,".vc-config.json"),{handler:"api/gateway.mjs",runtime:"nodejs24.x",architecture:"x86_64",maxDuration:60,environment:{},shouldDisableAutomaticFetchInstrumentation:false,launcherType:"Nodejs",shouldAddHelpers:true,shouldAddSourcemapSupport:false,awsLambdaHandler:""});
    put(fn,"api/gateway.mjs",'import entry from "../Backend/functions/hosted/hostedServerEntry.cjs";\nexport default {fetch:entry.fetch};\n');
    for(const name of ["package.json","package-lock.json"])put(backend,name,readRegular(path.join(ROOT,"Backend","functions"),name));
    const source=path.join(ROOT,"Backend","functions");
    copyRegularTree(path.join(source,"hosted"),path.join(backend,"hosted"),n=>n.endsWith(".cjs"));
    copyRegularTree(path.join(source,"lib"),path.join(backend,"lib"),n=>n.endsWith(".js")||n.endsWith(".json"));
    // Install production dependencies from the pinned lock into the isolated
    // Linux function directory. No production environment or CLI authentication.
    const env={...process.env};
    for(const k of Object.keys(env))if(/^(?:HARIMAGA_|FIREBASE_|GOOGLE_|GCLOUD_|GEMINI_|VERCEL_|NODE_OPTIONS$)/i.test(k))delete env[k];
    const result=spawnSync("npm",["ci","--omit=dev","--no-audit","--no-fund"],{cwd:backend,env,stdio:"inherit"});
    if(result.error||result.status!==0)throw Error("Isolated production dependency install failed");
    return {root,output,staticRoot,fn,backend,policy};
  }catch(e){fs.rmSync(root,{recursive:true,force:true});throw e;}
}
module.exports={buildReview,ORIGIN,VERIFY_FILE,VERIFY_BYTES,APP_ID,CSP};
if(require.main===module){
  try{const result=buildReview();console.log("REVIEW OUTPUT: "+result.output);console.log("Not deployable: provider config and hosted acceptance pending.");}
  catch(e){console.error(e.message);process.exitCode=1;}
}
