"use strict";
// Server-side Firebase SDK persistence adapter. No route, CLI, live SDK initialization,
// signing-key configuration or maintenance credential policy is supplied here.
const {createStaffBootstrap}=require("./hostedStaffBootstrap.cjs");
const {createStaffRecovery}=require("./hostedStaffRecovery.cjs");
const {isHostedUid}=require("./hostedCitizenAdmission.cjs");
const {COLLECTIONS}=require("./hostedStaffFirebase.cjs");
const PROJECT="harimaga-ai-2026";
const BOOTSTRAP_COLLECTION="hostedStaffBootstrap";
const BOOTSTRAP_ID="initial";
const fail=code=>{throw Object.assign(new Error(code),{code});};
function createFirebaseStaffMaintenance({auth,database,guardBootstrap,guardMaintenance,authorizeMaintenance,publicKeys,clock=Date.now}){
  if (!["getUser","setCustomUserClaims","revokeRefreshTokens"].every(k=>typeof auth?.[k]==="function")||
      !["collection","runTransaction"].every(k=>typeof database?.[k]==="function")||
      ![guardBootstrap,guardMaintenance,authorizeMaintenance,clock].every(f=>typeof f==="function"))throw new TypeError("Missing maintenance SDK dependency");
  function guarded(guard,config){
    if(config?.projectId!==PROJECT)fail("failed-precondition");
    guard(config);
  }
  function ref(kind,uid){
    if(!isHostedUid(uid)||!Object.hasOwn(COLLECTIONS,kind))fail("invalid-argument");
    return database.collection(COLLECTIONS[kind]).doc(uid);
  }
  const bootstrapRef=()=>database.collection(BOOTSTRAP_COLLECTION).doc(BOOTSTRAP_ID);
  // Do not fall back to out-of-transaction reads. Each SDK transaction retry
  // receives a new transaction; all snapshots and writes use that transaction.
  function transaction(tx){
    if(!tx||!["get","getAll","create","set"].every(k=>typeof tx[k]==="function"))fail("internal");
    return tx;
  }
  function value(s){
    if(s?.exists===false)return null;
    if(s?.exists!==true||typeof s.data!=="function")fail("internal");
    const v=s.data();if(!v||Object.getPrototypeOf(v)!==Object.prototype)fail("internal");return v;
  }
  async function readMany(uid,kinds,tx){
    const refs=kinds.map(k=>ref(k,uid));
    const snapshots=await transaction(tx).getAll(...refs);
    if(!Array.isArray(snapshots)||snapshots.length!==refs.length)fail("internal");
    return Object.fromEntries(kinds.map((k,i)=>[k,value(snapshots[i])]));
  }
  const readBootstrap=async tx=>value(await transaction(tx).get(bootstrapRef()));
  const readApproval=async(uid,tx)=>(await readMany(uid,["approval"],tx)).approval;
  const readActivation=async(uid,tx)=>(await readMany(uid,["activation"],tx)).activation;
  const readAccountState=(uid,tx)=>readMany(uid,["admin","officer","competition"],tx);
  const readBootstrapAccount=(uid,tx)=>readMany(uid,["admin","officer","competition","approval","activation"],tx);
  async function readAnyAdministrator(tx){
    const snapshot=await transaction(tx).get(database.collection(COLLECTIONS.admin).limit(1));
    if(!Array.isArray(snapshot?.docs)||snapshot.docs.length>1||snapshot.empty!==(snapshot.docs.length===0))fail("internal");
    return !snapshot.empty;
  }
  function pair(ids,grant,journal,tx,create){
    const t=transaction(tx), method=create?"create":"set";
    if(!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2||grant.role!=="admin")fail("internal");
    const refs=ids.map(id=>ref("admin",id));
    for(const r of refs)t[method](r,grant);
    t[method](bootstrapRef(),journal);
  }
  const common={clock,runTransaction:fn=>database.runTransaction(tx=>fn(transaction(tx))),readBootstrap,
    revokeRefreshTokens:uid=>auth.revokeRefreshTokens(uid)};
  const bootstrap=createStaffBootstrap({...common,guard:c=>guarded(guardBootstrap,c),publicKeys,
    readUser:uid=>auth.getUser(uid),readAnyAdministrator,readAccountState:readBootstrapAccount,
    createPending:(ids,g,j,tx)=>pair(ids,g,j,tx,true),finalizePair:(ids,g,j,tx)=>pair(ids,g,j,tx,false),
    setCustomClaims:(uid,claims)=>auth.setCustomUserClaims(uid,claims)});
  const recovery=createStaffRecovery({...common,guardMaintenance:c=>guarded(guardMaintenance,c),authorizeMaintenance,
    readAccountState,readApproval,readActivation,
    writeGrant:(uid,grant,tx)=>transaction(tx).set(ref(grant.role,uid),grant),
    writeActivation:(uid,journal,tx)=>transaction(tx).set(ref("activation",uid),journal),
    writeBootstrap:(journal,tx)=>transaction(tx).set(bootstrapRef(),journal)});
  return Object.freeze({bootstrap:bootstrap.bootstrap,cancel:recovery.cancel});
}
module.exports={createFirebaseStaffMaintenance,BOOTSTRAP_COLLECTION,BOOTSTRAP_ID};
