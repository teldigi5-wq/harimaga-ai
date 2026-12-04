"use strict";
// Private server-side cancellation composition. No public route, live SDK
// initialization, private keys, or bootstrap/privilege mutation interface.
const {createPublicKey,verify}=require("node:crypto");
const {isHostedUid}=require("./hostedCitizenAdmission.cjs");
const {createFirebaseStaffMaintenance}=require("./hostedStaffMaintenanceFirebase.cjs");
const PROJECT="harimaga-ai-2026";
const MAX_WINDOW_MS=900000,MAX_PROOF_MS=300000;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const fail=code=>{throw Object.assign(new Error(code),{code});};
const exact=(v,keys)=>!!v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable===true&&Object.hasOwn(d,"value");});
function validRequest(r){return (exact(r,["kind","uid"])&&r.kind==="staff"&&isHostedUid(r.uid))||(exact(r,["kind"])&&r.kind==="bootstrap");}
const proofFields=["schemaVersion","projectId","operatorUid","kind","targetUid","issuedAtMs","expiresAtMs","nonce"];
function maintenanceProofBytes(p){
 if(!exact(p,proofFields)||p.schemaVersion!==1||p.projectId!==PROJECT||!isHostedUid(p.operatorUid)||
    !(p.kind==="bootstrap"?p.targetUid===null:p.kind==="staff"&&isHostedUid(p.targetUid))||
    !positive(p.issuedAtMs)||!positive(p.expiresAtMs)||p.expiresAtMs<=p.issuedAtMs||p.expiresAtMs-p.issuedAtMs>MAX_PROOF_MS||
    typeof p.nonce!=="string"||!/^[a-f0-9]{64}$/.test(p.nonce))fail("invalid-argument");
 return Buffer.from(JSON.stringify(["HARIMAGA_MAINTENANCE_CANCEL_V1",p.schemaVersion,p.projectId,p.operatorUid,p.kind,p.targetUid,p.issuedAtMs,p.expiresAtMs,p.nonce]),"utf8");
}
function publicKey(pem){
 if(typeof pem!=="string"||pem.length>512||!/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\r?\n?$/.test(pem))throw new TypeError("Expected public SPKI PEM");
 const k=createPublicKey(pem);if(k.asymmetricKeyType!=="ed25519")throw new TypeError("Expected Ed25519 public key");return k;
}
function createTrustedMaintenance({auth,database,bootstrapPublicKeys,operators,window,clock=Date.now}){
 if(!["getUser","setCustomUserClaims","revokeRefreshTokens"].every(k=>typeof auth?.[k]==="function")||
    !["collection","runTransaction"].every(k=>typeof database?.[k]==="function")||typeof clock!=="function")throw new TypeError("Missing maintenance SDK dependency");
 if(!exact(window,["projectId","enabled","notBeforeMs","expiresAtMs"])||window.projectId!==PROJECT||typeof window.enabled!=="boolean"||
    !positive(window.notBeforeMs)||!positive(window.expiresAtMs)||window.expiresAtMs<=window.notBeforeMs||window.expiresAtMs-window.notBeforeMs>MAX_WINDOW_MS)throw new TypeError("Invalid maintenance window");
 const policy=Object.freeze({...window});
 if(!Array.isArray(bootstrapPublicKeys)||bootstrapPublicKeys.length!==2||!Array.isArray(operators)||operators.length<1||operators.length>8)throw new TypeError("Invalid trusted key configuration");
 const bootstrapPems=[...bootstrapPublicKeys], bootstrapKeys=bootstrapPems.map(publicKey);
 if(bootstrapKeys[0].equals(bootstrapKeys[1]))throw new TypeError("Duplicate bootstrap key");
 const trusted=new Map();
 for(const o of operators){
   if(!exact(o,["uid","publicKey"])||!isHostedUid(o.uid)||trusted.has(o.uid))throw new TypeError("Invalid maintenance operator");
   const k=publicKey(o.publicKey);
   if([...bootstrapKeys,...trusted.values()].some(other=>other.equals(k)))throw new TypeError("Maintenance keys must be independent");
   trusted.set(o.uid,k);
 }
 function current(){const n=clock();if(!policy.enabled||!positive(n)||n<policy.notBeforeMs||n>=policy.expiresAtMs)fail("failed-precondition");return n;}
 return Object.freeze({cancel:async(credential,input)=>{
   try{
     const initial=current();
     if(!validRequest(input))fail("invalid-argument");
     const request=Object.freeze({...input});
     if(!exact(credential,["proof","signature"]))fail("permission-denied");
     const bytes=maintenanceProofBytes(credential.proof), proof=Object.freeze({...credential.proof});
     const sig=credential.signature;
     const key=trusted.get(proof.operatorUid);
     if(!key||proof.kind!==request.kind||proof.targetUid!==(request.kind==="staff"?request.uid:null)||
        typeof sig!=="string"||!/^[A-Za-z0-9_-]{86}$/.test(sig))fail("permission-denied");
     const raw=Buffer.from(sig,"base64url");
     if(raw.length!==64||raw.toString("base64url")!==sig||!verify(null,bytes,key,raw))fail("permission-denied");
     const config=Object.freeze({projectId:PROJECT,expiresAtMs:policy.expiresAtMs});
     const context=Object.freeze({});
     function guard(c){
       const n=current();
       if(c!==config||n<initial||proof.issuedAtMs<policy.notBeforeMs||proof.issuedAtMs>n||n>=proof.expiresAtMs||proof.expiresAtMs>policy.expiresAtMs)fail("permission-denied");
     }
     guard(config);
     // The same signed request is checked again on transaction retries and
     // immediately before the recovery contract stages its cancellation writes.
     // Replays within the short window can only repeat the same fenced recovery.
     const adapter=createFirebaseStaffMaintenance({auth,database,publicKeys:bootstrapPems,clock,
       guardBootstrap:()=>fail("permission-denied"),guardMaintenance:guard,
       authorizeMaintenance:async(c,r,tx,cfg)=>{
         guard(cfg);
         if(c!==context||!tx||!validRequest(r)||r.kind!==request.kind||r.uid!==request.uid)fail("permission-denied");
         return proof.operatorUid;
       }});
     return await adapter.cancel(context,request,config);
   }catch(e){fail(["permission-denied","invalid-argument","failed-precondition","unauthenticated"].includes(e?.code)?e.code:"internal");}
 }});
}
module.exports={createTrustedMaintenance,maintenanceProofBytes};
