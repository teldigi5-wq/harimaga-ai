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

const {PassThrough}=require("node:stream");
const {createPipe}=require("./original-browser-support.cjs");
test("browser handshake has a separate startup deadline and normal commands still fail closed",async()=>{
 const input=new PassThrough(),output=new PassThrough();
 const pipe=createPipe(input,output,{commandTimeoutMs:20,startupTimeoutMs:1000});
 try{
  let message;
  input.once("data",chunk=>{message=JSON.parse(chunk.toString().slice(0,-1));});
  const handshake=pipe.send("Browser.getVersion");
  await new Promise(resolve=>setTimeout(resolve,40));
  output.write(JSON.stringify({id:message.id,result:{product:"Test Browser"}})+"\0");
  assert.deepEqual(await handshake,{product:"Test Browser"});
  await assert.rejects(pipe.send("Target.createTarget"),{message:"BROWSER_PIPE_TIMEOUT"});
 }finally{pipe.stop();input.destroy();output.destroy();}
});
test("browser protocol failures preserve sanitized diagnostics",async()=>{
 const input=new PassThrough(),output=new PassThrough(),pipe=createPipe(input,output);
 try{
  input.once("data",chunk=>{const {id}=JSON.parse(chunk.toString().slice(0,-1));output.write(JSON.stringify({id,error:{message:"private browser data"}})+"\0");});
  await assert.rejects(pipe.send("Browser.getVersion"),{message:"BROWSER_COMMAND_FAILED"});
 }finally{pipe.stop();input.destroy();output.destroy();}
});
