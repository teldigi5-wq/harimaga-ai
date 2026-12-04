"use strict";
const assert=require('node:assert/strict');
const http=require('node:http');
const {once}=require('node:events');
const {createHash}=require('node:crypto');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {createAcceptedDemoServer,FILES,MIME}=require('./accepted-demo-server.cjs');
(async()=>{
  let n=0; const check=(ok,label)=>{assert.ok(ok,label);n++;};
  const root=path.resolve(__dirname,'../Frontend');
  const server=createAcceptedDemoServer(root); server.listen(0,'127.0.0.1');await once(server,'listening');
  const port=server.address().port, host='127.0.0.1:'+port;
  const req=(url,method='GET',headers={},body)=>new Promise((resolve,reject)=>{
    const r=http.request({host:'127.0.0.1',port,path:url,method,headers:{Host:host,...headers},timeout:10000},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));res.on('error',reject);});r.on('timeout',()=>r.destroy(Error('timeout')));r.on('error',reject);r.end(body);
  });
  const sha=b=>createHash('sha256').update(b).digest('hex');
  try {
    for(const [name,digest] of Object.entries(FILES)){
      const url='/'+name;const a=await req(url),b=await req(url,'HEAD');
      check(a.code===200&&sha(a.body)===digest&&a.headers['content-type']===MIME[path.extname(name)]&&a.headers['cache-control']==='no-store'&&a.headers['x-content-type-options']==='nosniff'&&a.headers['content-security-policy'].includes("default-src 'none'"),'GET: '+name);
      check(b.code===200&&b.body.length===0&&b.headers['content-length']===a.headers['content-length']&&b.headers['content-type']===a.headers['content-type'],'HEAD: '+name);
    }
    const home=await req('/');check(home.code===200&&sha(home.body)===FILES['index.html'],'Root maps to accepted index');
    for(const p of ['/../Backend/firestore.rules','/%2e%2e/Backend/firestore.rules','/index.html?x=1','//index.html','/./index.html','/INDEX.HTML','/Backend/functions/package.json','/.git/config','/.env','/api/gateway','/demo/lifepath.html','/tests/service-catalog.test.mjs','/assets/images/logo/header.jpeg']) check((await req(p)).code===404,'deny '+p);
    check((await req('/index.html','GET',{Host:'localhost:'+port})).code===403,'noncanonical Host');
    check((await req('/index.html','GET',{Origin:'https://invalid.example'})).code===403,'foreign Origin');
    check((await req('/index.html','GET',{Origin:'http://'+host})).code===200,'same Origin');
    check((await req('/index.html','POST',{'Content-Length':'0'})).code===405,'POST denied');
    check((await req('/index.html','GET',{'Content-Length':'1'},'x')).code===400,'request body denied');
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'harimaga-server-test-'));
    try{assert.throws(()=>createAcceptedDemoServer(temp));n++;const first=Object.keys(FILES)[0];const dest=path.join(temp,first);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,'modified content');assert.throws(()=>createAcceptedDemoServer(temp),/integrity mismatch/);n++;}finally{fs.rmSync(temp,{recursive:true,force:true});}
    console.log(JSON.stringify({status:'PASS',checks:n,files:Object.keys(FILES).length,scope:'New local HTTP boundary only; no browser, Firebase, hosted or production acceptance'}));
  }finally{await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
