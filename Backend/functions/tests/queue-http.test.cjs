"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const {postJson} = require("./helpers/queue-http.cjs");

async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    await run("http://127.0.0.1:" + server.address().port + "/test");
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}
const headers = {"Content-Type": "application/json"};
test("fresh connections preserve exact error status and JSON body", async () => {
  const sockets = new Set();
  await withServer((req,res)=>{
    sockets.add(req.socket);
    req.resume();
    res.writeHead(403, {"Content-Type":"application/json","Cache-Control":"no-store"});
    res.end(JSON.stringify({error:{status:"PERMISSION_DENIED"}}));
  }, async url=>{
    for (let i=0;i<2;i++) {
      const r=await postJson(url,{},headers,"denial",2000);
      assert.deepEqual(r,{status:403,cacheControl:"no-store",body:{error:{status:"PERMISSION_DENIED"}}});
    }
    assert.equal(sockets.size,2);
  });
});
test("deadline covers incomplete response body and does not retry",async()=>{
  let count=0;
  await withServer((req,res)=>{
    count++;req.resume();res.writeHead(200,{"Content-Type":"application/json"});
    res.write('{"result":');
  },async url=>{
    await assert.rejects(postJson(url,{},headers,"stalled-body",100),{message:"QUEUE_TEST stalled-body HTTP_DEADLINE"});
    assert.equal(count,1);
  });
});
test("deadline covers missing response headers",async()=>{
  await withServer(req=>req.resume(),async url=>{
    await assert.rejects(postJson(url,{},headers,"stalled-headers",100),{message:"QUEUE_TEST stalled-headers HTTP_DEADLINE"});
  });
});
test("redirect is rejected without following it",async()=>{
  let count=0;
  await withServer((req,res)=>{
    count++;req.resume();res.writeHead(302,{Location:"/other"});res.end();
  },async url=>{
    await assert.rejects(postJson(url,{},headers,"redirect",2000),{message:"QUEUE_TEST redirect REDIRECT_DENIED"});
    assert.equal(count,1);
  });
});
test("non-loopback transport rejected",()=>{
  assert.throws(()=>postJson("https://example.com/",{},headers,"external"),{message:"QUEUE_TEST_NONLOCAL_REQUEST"});
});
