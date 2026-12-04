"use strict";
// Hosted-only attestation policy. Never trust decoded, unverified JWT claims.
const APP_ID="1:264621065156:web:1c87e71e5b25a9246f9a91";
const MAX_TOKEN_LENGTH=16384;
const validToken=token=>typeof token==="string"&&token.length<=MAX_TOKEN_LENGTH&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
function readAppCheckToken(headers){
  const token=headers.get("x-firebase-appcheck");
  return validToken(token)?token:null;
}
async function verifyHostedAppCheck(token,verifyToken,clock=Date.now){
  if(!validToken(token)||typeof verifyToken!=="function")return false;
  try{
    const verified=await verifyToken(token);
    return verified?.appId===APP_ID&&verified.token?.sub===APP_ID&&
      Number.isSafeInteger(verified.token.exp)&&verified.token.exp>clock()/1000;
  }catch{return false;}
}
module.exports={APP_ID,readAppCheckToken,verifyHostedAppCheck};
