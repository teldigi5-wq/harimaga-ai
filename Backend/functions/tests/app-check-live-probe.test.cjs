"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {runProbe,checkInput}=require("../tools/app-check-live-probe.cjs");
const {APP_ID}=require("../hosted/hostedAppCheck.cjs");
const NOW=1700000000000,clock=()=>NOW;
const input={standardToken:"standard.mock.token",limitedToken:"limited.mock.token"};
const good=()=>({appId:APP_ID,token:{sub:APP_ID,exp:NOW/1000+60}});
function verifier(){let consumed=false;const calls=[];return {calls,verify:async(t,o)=>{calls.push([t,o]);if(o?.consume){const result={...good(),alreadyConsumed:consumed};consumed=true;return result;}return good();}};}
test("probe verifies ordinary token twice and consumes limited token twice",async()=>{const f=verifier();const result=await runProbe(input,f.verify,clock);assert.deepEqual(result,{status:"PASS",standardVerification:true,standardRepeat:true,limitedFirstUse:true,replayRejected:true,providerConfirmedConsumed:true});assert.deepEqual(f.calls,[[input.standardToken,undefined],[input.standardToken,undefined],[input.limitedToken,{consume:true}],[input.limitedToken,{consume:true}]]);assert.ok(!JSON.stringify(result).includes(".mock."));});
test("identical tokens rejected without verifier",async()=>{let calls=0;await assert.rejects(runProbe({...input,limitedToken:input.standardToken},async()=>{calls++;return good();},clock));assert.equal(calls,0);});
test("reject malformed, missing, accessor and extra token fields",()=>{for(const v of [null,{}, {...input,limitedToken:"bad"},{...input,debug:true},{...input,get standardToken(){throw Error("unexpected access");}}])assert.throws(()=>checkInput(v));});
test("wrong application fails",async()=>assert.rejects(runProbe(input,async()=>({...good(),appId:"other"}),clock)));
test("expired token fails",async()=>assert.rejects(runProbe(input,async()=>({...good(),token:{sub:APP_ID,exp:NOW/1000}}),clock)));
test("no replay signal fails even if all responses verify",async()=>assert.rejects(runProbe(input,async()=>good(),clock)));
test("provider outage during replay cannot count as rejection",async()=>{let n=0;await assert.rejects(runProbe(input,async()=>{if(++n===4)throw Error("unavailable");return good();},clock));});
test("already consumed first use fails",async()=>assert.rejects(runProbe(input,async(t,o)=>({...good(),...(o?.consume?{alreadyConsumed:true}:{})}),clock)));

test("probe failure labels are fixed and suppress arbitrary details",()=>{const {probeFailureCode}=require("../tools/app-check-live-probe.cjs");assert.equal(probeFailureCode(Error("Limited first use failed")),"PROBE_LIMITED_FIRST_USE");assert.equal(probeFailureCode(Error("Replay not independently confirmed")),"PROBE_REPLAY_NOT_CONFIRMED");assert.equal(probeFailureCode(Error("private provider detail")),"PROBE_SETUP_OR_CLEANUP");});
