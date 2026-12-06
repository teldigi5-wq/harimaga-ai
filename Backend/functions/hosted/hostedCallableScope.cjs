"use strict";

// Server-only bridge. Call run exclusively after an authorized gateway reserves
// quota. No HTTP routes, Firebase initialization or role writes in this module.
const {AsyncLocalStorage}=require("node:async_hooks");
const {ENDPOINTS:CITIZEN_ENDPOINTS}=require("./hostedPublicCitizenGateway.cjs");
const {OFFICER_ENDPOINTS,createStaffIdentityAuthorizer}=require("./hostedPrivilegedStaffGateway.cjs");
const {isHostedUid,createVerifiedCitizenAdmission}=require("./hostedCitizenAdmission.cjs");
const scope=new AsyncLocalStorage();
const fail=code=>{throw Object.assign(new Error(code),{code});};
const equalConfig=(a,b)=>!!a&&!!b&&a.projectId===b.projectId&&a.origin===b.origin&&a.expiresAtMs===b.expiresAtMs;
const allowedRole=endpoint=>CITIZEN_ENDPOINTS.includes(endpoint)?"citizen":OFFICER_ENDPOINTS.includes(endpoint)?"officer":null;
function identityFacts(a,role){
  if(!a||!isHostedUid(a.uid)||!a.token||a.token.uid!==a.uid)fail("permission-denied");
  if(role==="citizen"){
    if(a.role!==undefined&&a.role!=="citizen")fail("permission-denied");
    if(a.token.role!==undefined&&a.token.role!=="citizen"||a.token.authorizationVersion!==undefined)fail("permission-denied");
  }else if(a.role!=="officer"||a.token.role!=="officer"||a.authorizationVersion!==1||a.token.authorizationVersion!==1||typeof a.departmentId!=="string")fail("permission-denied");
  return Object.freeze({uid:a.uid,role,departmentId:role==="citizen"?null:a.departmentId,authorizationVersion:role==="citizen"?null:1,
    claimedRole:a.token.role,claimedVersion:a.token.authorizationVersion,email:a.token.email,authTime:a.token.auth_time,exp:a.token.exp});
}
function same(a,b){if(Object.keys(a).some(k=>a[k]!==b[k]))fail("permission-denied");}
function current(config){const s=scope.getStore();if(!s||!s.active||!equalConfig(s.config,config))fail("permission-denied");return s;}
async function recheck(s,reader){if(!s.active)fail("permission-denied");const result=await s.authorize(reader);if(!s.active)fail("permission-denied");same(s.expected,result);return result;}
async function verifyScopedIdentity(uid,header,origin,config){
  const s=current(config);
  if(uid!==s.expected.uid||header!==s.header||origin!==s.config.origin)fail("permission-denied");
  const a=await recheck(s);
  return {uid:a.uid,claimedRole:a.claimedRole,claimedVersion:a.claimedVersion};
}
async function readScopedGrant(uid,role,version,config,transaction){
  const s=current(config);
  if(uid!==s.expected.uid||role!==s.expected.claimedRole||version!==s.expected.claimedVersion)fail("permission-denied");
  if(transaction!==undefined&&typeof transaction?.getAll!=="function")fail("internal");
  const a=await recheck(s,transaction);
  return {role:a.role,departmentId:a.departmentId,authorizationVersion:a.authorizationVersion};
}
function createHostedCallableScope({configuration,guard,auth,database,publicKeys,clock=Date.now}){
  if(![configuration,guard,auth?.verifyIdToken,auth?.getUser,database?.collection,database?.getAll,clock].every(fn=>typeof fn==="function"))throw new TypeError("Missing callable scope dependency");
  const staff=publicKeys===undefined?null:createStaffIdentityAuthorizer({guard,auth,database,publicKeys,clock});
  function check(config){guard(config);if(!equalConfig(config,configuration())||config.projectId!=="harimaga-ai-2026"||!Number.isSafeInteger(config.expiresAtMs)||config.expiresAtMs<=clock())fail("failed-precondition");}
  async function admitCitizen(raw,config,reader){
    return createVerifiedCitizenAdmission({guard:check,clock,verifyToken:(t,r)=>auth.verifyIdToken(t,r),readUser:u=>auth.getUser(u),async readAccountState(uid){
      const refs=["officers","administrators","competitionAccounts"].map(c=>database.collection(c).doc(uid));
      const snaps=await reader.getAll(...refs);if(!Array.isArray(snaps)||snaps.length!==3)fail("internal");
      const [officer,admin,competition]=snaps.map(s=>{if(s?.exists===false)return null;if(s?.exists!==true||typeof s.data!=="function")fail("internal");const v=s.data();if(!v||Object.getPrototypeOf(v)!==Object.prototype)fail("internal");return v;});
      return {officer,admin,competition};
    }})(raw,config);
  }
  return Object.freeze({async run(endpoint,context,operation){
    const role=allowedRole(endpoint);if(!role||typeof operation!=="function"||scope.getStore()||role==="officer"&&!staff)fail("permission-denied");
    const config=Object.freeze({...configuration()});check(config);
    const header=context?.authorization;
    if(typeof header!=="string"||header.length>16384||context.origin!==config.origin)fail("permission-denied");
    const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
    if(!token||token[0]!==header)fail("unauthenticated");
    const expected=identityFacts(context.auth,role);
    const authorize=async(reader=database)=>{
      check(config);
      const a=role==="citizen"?await admitCitizen(token[1],config,reader):await staff.staff(token[1],config,reader);
      check(config);return identityFacts(a,role);
    };
    same(expected,await authorize());
    const s={active:true,config,header,expected,authorize};
    try{return await scope.run(s,async()=>{const result=await operation();await recheck(s);return result;});}
    finally{s.active=false;}
  }});
}
module.exports={createHostedCallableScope,verifyScopedIdentity,readScopedGrant};
