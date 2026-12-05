"use strict";
// Review-only output, never linked to a Vercel project or deployment directory.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createHash}=require("node:crypto");
const {validatePublicConfig}=require("../Frontend/js/integration/page-environment.mjs");
const {validateSettings,MAX_WINDOW_MS,ROUTE}=require("./attestation-diagnostic.cjs");
const BASELINE="dpl_E2ihpnRNG6ZxZYPAij55CnTmrYng";
const VERIFY="googlea7e27f9bd4436667.html";
// Byte-exact public remediation content retrieved from BASELINE.
// Actual original bytes (kept separate from the routing policy).
const ORIGINAL_HOME=Buffer.from("PCFkb2N0eXBlIGh0bWw+CjxodG1sIGxhbmc9ImVuIj48aGVhZD48bWV0YSBjaGFyc2V0PSJ1dGYtOCI+PG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xIj48dGl0bGU+SEFSSU1BR0EgQUkgLSBJbmRlcGVuZGVudCBTdHVkZW50IFByb3RvdHlwZTwvdGl0bGU+PC9oZWFkPjxib2R5PjxtYWluPjxoMT5IQVJJTUFHQSBBSTwvaDE+PGgyPkluZGVwZW5kZW50IHN0dWRlbnQgY29tcGV0aXRpb24gcHJvdG90eXBlPC9oMj48cD5UaGlzIGlzIGFuIGVkdWNhdGlvbmFsIHByb2plY3QgZGVtb25zdHJhdGluZyBzaW11bGF0ZWQgZ292ZXJubWVudC1zZXJ2aWNlIHdvcmtmbG93cy4gSXQgaXMgbm90IGFuIG9mZmljaWFsIEdvdmVybm1lbnQgb2YgU3JpIExhbmthIHdlYnNpdGUgYW5kIGlzIG5vdCBhZmZpbGlhdGVkIHdpdGggYW55IGdvdmVybm1lbnQgZGVwYXJ0bWVudC48L3A+PGgyPlB1YmxpYyBhY2Nlc3MgdGVtcG9yYXJpbHkgc3VzcGVuZGVkPC9oMj48cD5XZSBoYXZlIHN1c3BlbmRlZCB0aGUgcHVibGljIGFwcGxpY2F0aW9uIHdoaWxlIHJldmlld2luZyBpdHMgc2VjdXJpdHkgYW5kIHRyYW5zcGFyZW5jeS4gVGhpcyB0ZW1wb3JhcnkgcGFnZSBkb2VzIG5vdCBwcm92aWRlIHJlZ2lzdHJhdGlvbiwgc2lnbi1pbiwgaWRlbnRpdHktZG9jdW1lbnQgdXBsb2FkcywgcGF5bWVudCBwcm9jZXNzaW5nIG9yIG9mZmljaWFsIGdvdmVybm1lbnQgdHJhbnNhY3Rpb25zLjwvcD48cD5EbyBub3Qgc3VibWl0IHBhc3N3b3JkcywgaWRlbnRpdHkgbnVtYmVycywgZmluYW5jaWFsIGluZm9ybWF0aW9uIG9yIHBlcnNvbmFsIGRvY3VtZW50cyB0byB0aGlzIHByb2plY3QuIE5vIGluZm9ybWF0aW9uIGlzIHJlcXVlc3RlZCBvbiB0aGlzIHBhZ2UuPC9wPjwvbWFpbj48L2JvZHk+PC9odG1sPgo=","base64");
const VERIFY_BYTES=Buffer.from("google-site-verification: "+VERIFY);
const BASE_HEADERS={"Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=()"};
function put(root,name,bytes){const p=path.join(root,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,bytes,{flag:"wx",mode:0o600});}
const json=o=>JSON.stringify(o,null,2)+"\n";
const sha=b=>createHash("sha256").update(b).digest("hex");
function buildDiagnosticReview(settings,clock=Date.now){
  const validated=validateSettings(settings,validatePublicConfig);
  const now=clock();if(!Number.isSafeInteger(now)||validated.expiresAtMs<=now||validated.expiresAtMs-now>MAX_WINDOW_MS)throw Error("Invalid diagnostic expiry");
  const root=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),"harimaga-diagnostic-review-"));
  try{
    const output=path.join(root,"review-output"),fn=path.join(output,"functions","api","attestation-diagnostic.func");
    put(output,"static/index.html",ORIGINAL_HOME);
    put(output,"static/"+VERIFY,VERIFY_BYTES);
    put(output,"config.json",json({version:3,routes:[
      {src:"^/(?:index\\.html|googlea7e27f9bd4436667\\.html)?$",headers:BASE_HEADERS,continue:true},
      {src:"^/$",dest:"/index.html"},
      {src:"^"+ROUTE+"$",dest:ROUTE},
      {handle:"filesystem"},
      {src:"^/.*$",status:404}
    ]}));
    put(fn,".vc-config.json",json({handler:"entry.mjs",runtime:"nodejs24.x",architecture:"x86_64",maxDuration:10,environment:{},launcherType:"Nodejs",shouldAddHelpers:true}));
    put(fn,"attestation-diagnostic.cjs",fs.readFileSync(path.join(__dirname,"attestation-diagnostic.cjs")));
    put(fn,"page-environment.mjs",fs.readFileSync(path.join(__dirname,"../Frontend/js/integration/page-environment.mjs")));
    put(fn,"settings.json",json({accessDigest:validated.accessDigest,expiresAtMs:validated.expiresAtMs,publicConfig:{schemaVersion:2,origin:settings.publicConfig.origin,...validated.config}}));
    put(fn,"entry.mjs",'import fs from "node:fs";\nimport diag from "./attestation-diagnostic.cjs";\nimport {validatePublicConfig} from "./page-environment.mjs";\nconst settings=JSON.parse(fs.readFileSync(new URL("./settings.json",import.meta.url),"utf8"));\nexport default diag.createDiagnosticHandler(settings,validatePublicConfig);\n');
    put(root,"review-manifest.json",json({scope:"review only; not deployment authorization",baseline:BASELINE,homepageSha256:sha(ORIGINAL_HOME),verificationSha256:sha(VERIFY_BYTES),expiresAtMs:validated.expiresAtMs,staticFiles:2,functions:1}));
    return {root,output,fn};
  }catch(e){fs.rmSync(root,{recursive:true,force:true});throw e;}
}
module.exports={buildDiagnosticReview,BASELINE,BASE_HEADERS,ORIGINAL_HOME,VERIFY,VERIFY_BYTES};
