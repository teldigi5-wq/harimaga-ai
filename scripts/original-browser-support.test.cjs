"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createInterceptionTracker}=require("./original-browser-support.cjs");
test("navigation waits for all in-flight commands and a quiet period",async()=>{
 let time=0,calls=0,release;
 const pending=new Promise(resolve=>release=resolve);
 const gate=createInterceptionTracker({clock:()=>time,sleep:async ms=>{time+=ms;if(++calls===2)release();await Promise.resolve();},quietMs:10,timeoutMs:100});
 gate.track(pending,true,"TEST");
 await gate.drain();assert.ok(calls>=3);gate.assertIntact();
});
for(const allowed of [true,false])test("failed "+(allowed?"allow":"deny")+" command remains fatal",async()=>{
 const gate=createInterceptionTracker({quietMs:1,timeoutMs:100});
 gate.track(Promise.reject(Error("BROWSER_COMMAND_FAILED")),allowed,"TEST");
 await assert.rejects(gate.drain(),{message:"interception TEST "+(allowed?"CONTINUE":"BLOCK")+" BROWSER_COMMAND_FAILED",code:"FIXED_ASSERTION"});
 assert.throws(()=>gate.assertIntact(),{code:"FIXED_ASSERTION"});
});
test("unknown error details are not emitted",async()=>{
 const gate=createInterceptionTracker({quietMs:1,timeoutMs:100});
 gate.track(Promise.reject(Error("private raw request data")),false,"TEST");
 await assert.rejects(gate.drain(),{message:"interception TEST BLOCK UNCLASSIFIED"});
});
test("pending command prevents navigation at deadline",async()=>{
 let time=0;
 const gate=createInterceptionTracker({clock:()=>time,sleep:async ms=>{time+=ms;},quietMs:10,timeoutMs:30});
 gate.track(new Promise(()=>{}),false,"TEST");
 await assert.rejects(gate.drain(),{message:"interception drain deadline"});
});

const {createNetworkTracker}=require("./original-browser-support.cjs");
test("network drain waits for allowed requests to finish and reach quiet state",async()=>{
 let time=0,calls=0;
 const network=createNetworkTracker({clock:()=>time,sleep:async ms=>{time+=ms;if(++calls===2)network.finish("one");},quietMs:10,timeoutMs:100});
 network.start("one",true);network.start("blocked",false);
 await network.drain();assert.ok(calls>=3);
});
test("network drain fails on unfinished allowed request",async()=>{
 let time=0;
 const network=createNetworkTracker({clock:()=>time,sleep:async ms=>{time+=ms;},quietMs:10,timeoutMs:30});
 network.start("one",true);await assert.rejects(network.drain(),{message:"network drain deadline"});
});
