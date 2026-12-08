"use strict";
// Hosted-only attestation policy. Never trust decoded, unverified JWT claims.
const APP_ID="1:264621065156:web:1c87e71e5b25a9246f9a91";
const MAX_TOKEN_LENGTH=16384;
// Only routine citizen discovery and context reads use reusable tokens.
const REUSABLE_PATHS = new Set(["/api/call/verifyBackendAccess","/api/call/getAccessContext","/api/call/listServices","/api/call/getServiceCategories","/api/call/getServiceRequirements","/api/call/listAppointmentSlots"]);
function requiresLimitedUseToken(path){return !REUSABLE_PATHS.has(path);}

const validToken=token=>typeof token==="string"&&token.length<=MAX_TOKEN_LENGTH&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
function readAppCheckToken(headers){
  const token=headers.get("x-firebase-appcheck");
  return validToken(token)?token:null;
}
async function verifyHostedAppCheck(token,verifyToken,clock=Date.now,consume=false){
  if(!validToken(token)||typeof verifyToken!=="function"||typeof consume!=="boolean")return false;
  try{
    const verified=await verifyToken(token,consume?{consume:true}:undefined);
    // SDK documents an unset or false alreadyConsumed value for first use.
    if(consume&&verified?.alreadyConsumed!==undefined&&verified.alreadyConsumed!==false)return false;
    return verified?.appId===APP_ID&&verified.token?.sub===APP_ID&&
      Number.isSafeInteger(verified.token.exp)&&verified.token.exp>clock()/1000;
  }catch{return false;}
}
module.exports={APP_ID,readAppCheckToken,verifyHostedAppCheck,requiresLimitedUseToken};
