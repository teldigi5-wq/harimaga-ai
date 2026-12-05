"use strict";

// Generate the public schema-v2 configuration outside the repository.
// No server secrets, deployment, provider registration or cloud access.
const fs=require("node:fs");
const path=require("node:path");
const {validatePublicConfig}=require("../Frontend/js/integration/page-environment.mjs");
const ORIGIN="https://harimaga-ai-2026.vercel.app";
const APP_ID="1:264621065156:web:1c87e71e5b25a9246f9a91";
const PROJECT="harimaga-ai-2026";
const FILE="harimaga-public-config.json";
const MAX_BYTES=4096;
function createPublicConfig(input){
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||
    Reflect.ownKeys(input).length!==2||
    !["apiKey","appCheckSiteKey"].every(k=>Object.hasOwn(input,k)&&typeof Object.getOwnPropertyDescriptor(input,k).value==="string"))throw Error("Invalid public configuration inputs");
  const raw={schemaVersion:2,origin:ORIGIN,firebaseConfig:{apiKey:input.apiKey,projectId:PROJECT,authDomain:PROJECT+".firebaseapp.com",appId:APP_ID},appCheckSiteKey:input.appCheckSiteKey};
  const checked=validatePublicConfig(raw,ORIGIN);
  return Object.freeze({schemaVersion:2,origin:ORIGIN,...checked});
}
function serializePublicConfig(input){
  const bytes=Buffer.from(JSON.stringify(createPublicConfig(input),null,2)+"\n","utf8");
  if(bytes.length>MAX_BYTES)throw Error("Public configuration too large");
  return bytes;
}
function writePublicConfig(input,directory,repo=path.resolve(__dirname,"..")){
  const parent=fs.realpathSync(directory),root=fs.realpathSync(repo);
  const rel=path.relative(root,parent);
  if(rel===""||(!rel.startsWith(".."+path.sep)&&rel!==".."&&!path.isAbsolute(rel)))throw Error("Output must be outside repository");
  if(!fs.statSync(parent).isDirectory())throw Error("Output directory required");
  const bytes=serializePublicConfig(input);
  const dest=path.join(parent,FILE);
  fs.writeFileSync(dest,bytes,{flag:"wx",mode:0o600});
  return dest;
}
function parseInput(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>MAX_BYTES)throw Error("Invalid input size");
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
module.exports={createPublicConfig,serializePublicConfig,writePublicConfig,parseInput,ORIGIN,APP_ID,PROJECT,FILE};
if(require.main===module){
  try{
    if(process.argv.length!==3)throw Error("Expected an existing output directory");
    // Input via stdin, never command-line arguments or environment dumps.
    const chunks=[];let size=0;const buffer=Buffer.alloc(1024);
    for(;;){const n=fs.readSync(0,buffer,0,buffer.length,null);if(!n)break;if((size+=n)>MAX_BYTES)throw Error("Input too large");chunks.push(Buffer.from(buffer.subarray(0,n)));}
    writePublicConfig(parseInput(Buffer.concat(chunks,size)),process.argv[2]);
    console.log("PASS: public configuration generated and validated locally. No deployment performed.");
  }catch{console.error("Public configuration preparation rejected. Check input shape, key format and output directory.");process.exitCode=1;}
}
