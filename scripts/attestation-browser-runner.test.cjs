"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {PassThrough}=require("node:stream");
const {browserArgs,cleanEnv,requestHeaders,checkResponse,validateReport,createPipe,browserExited,URL}=require("./attestation-browser-runner.cjs");
const ACCESS="a".repeat(64),HEADER="x-harimaga-diagnostic-access";
const request=()=>({request:{url:URL,method:"GET",headers:{Accept:"text/html",Cookie:"synthetic",Authorization:"synthetic",[HEADER]:"old"}},resourceType:"Document"});
const response=()=>({request:{url:URL},responseStatusCode:200,responseHeaders:[{name:"Content-Type",value:"text/html; charset=utf-8"},{name:"Cache-Control",value:"private, no-store, max-age=0"},{name:"X-Robots-Tag",value:"noindex, nofollow"},{name:"Referrer-Policy",value:"strict-origin"},{name:"Content-Security-Policy",value:"default-src 'none'; script-src 'nonce-YWJj' https://www.gstatic.com/firebasejs/13.4.0/; frame-ancestors 'none'"}]});
test("browser uses private pipe, separate profile and no protection bypass flags",()=>{const args=browserArgs("synthetic-profile");assert.ok(args.includes("--remote-debugging-pipe"));assert.ok(args.includes("--user-data-dir=synthetic-profile"));assert.ok(!args.some(x=>/remote-debugging-port|no-sandbox|ignore-certificate|disable-web-security|safe-browsing-disable|disable-features/.test(x)));});
test("environment scrubs cloud credentials and diagnostic tracing",()=>{assert.deepEqual(cleanEnv({PATH:"x",HARIMAGA_KEY:"x",FIREBASE_TOKEN:"x",GOOGLE_APPLICATION_CREDENTIALS:"x",VERCEL_TOKEN:"x",NODE_OPTIONS:"x",NODE_DEBUG:"x",SSLKEYLOGFILE:"x",DEBUG:"x"}),{PATH:"x"});});
test("only exact document gets access header and other credential headers removed",()=>{assert.deepEqual(requestHeaders(request(),ACCESS),[{name:"Accept",value:"text/html"},{name:HEADER,value:ACCESS}]);});
for(const [label,mutate] of [["redirect",e=>e.redirectedRequestId="x"],["wrong origin",e=>e.request.url="https://example.test/api/attestation-diagnostic"],["query",e=>e.request.url=URL+"?x=1"],["wrong method",e=>e.request.method="POST"],["wrong resource",e=>e.resourceType="Fetch"]]){
 test("reject header injection for "+label,()=>{const e=request();mutate(e);assert.throws(()=>requestHeaders(e,ACCESS));});
}
test("response must be genuine exact document with reviewed protections",()=>{assert.doesNotThrow(()=>checkResponse(response()));for(const mutate of [e=>e.responseStatusCode=302,e=>e.request.url="https://example.test/",e=>e.responseHeaders.pop(),e=>e.responseHeaders.push({name:"Content-Security-Policy",value:"default-src *"}),e=>e.responseHeaders[4].value+=" 'unsafe-eval'",e=>e.responseHeaders[1].value="public"]){const e=response();mutate(e);assert.throws(()=>checkResponse(e));}});
test("only exact boolean report accepted",()=>{const good={status:"PASS",standardVerification:true,standardRepeat:true,limitedFirstUse:true,replayRejected:true,providerConfirmedConsumed:true};assert.deepEqual(validateReport(good),good);for(const v of [{...good,token:"synthetic"},{...good,providerConfirmedConsumed:false},null])assert.throws(()=>validateReport(v));});
test("pipe handles split frames and matching responses without logging",async()=>{const a=new PassThrough(),b=new PassThrough();const p=createPipe(a,b,1000);try{let sent; a.on("data",c=>sent=JSON.parse(c.toString().slice(0,-1)));const promise=p.send("Browser.getVersion");assert.equal(sent.method,"Browser.getVersion");const frame=JSON.stringify({id:sent.id,result:{ok:true}})+"\0";b.write(frame.slice(0,7));b.write(frame.slice(7));assert.deepEqual(await promise,{ok:true});}finally{p.stop();a.destroy();b.destroy();}});
test("pipe errors are sanitized and pending calls closed",async()=>{const a=new PassThrough(),b=new PassThrough(),p=createPipe(a,b,1000);try{const first=p.send("X");b.write(JSON.stringify({id:1,error:{message:"secret token detail"}})+"\0");await assert.rejects(first,{message:"Browser protocol command rejected"});const second=p.send("Y");b.write("invalid-json\0");await assert.rejects(second,{message:"Browser protocol closed"});}finally{p.stop();a.destroy();b.destroy();}});

test("cleanup recognizes both normal and signal exits",()=>{assert.equal(browserExited({exitCode:null,signalCode:null}),false);assert.equal(browserExited({exitCode:0,signalCode:null}),true);assert.equal(browserExited({exitCode:null,signalCode:"SIGTERM"}),true);});

const {runnerFailureCode,probeResultCode,pageFailureCode}=require("./attestation-browser-runner.cjs");
test("diagnostic output uses only allowlisted labels, suppressing arbitrary messages",()=>{assert.equal(runnerFailureCode(Error("secret detail"),"DOCUMENT_RESPONSE"),"DOCUMENT_RESPONSE");assert.equal(runnerFailureCode(Error("secret detail"),"raw detail"),"PREFLIGHT");assert.equal(pageFailureCode("LIMITED_TOKEN_ACQUISITION"),"LIMITED_TOKEN_ACQUISITION");assert.equal(pageFailureCode("secret detail"),"PAGE_ACQUISITION");assert.equal(probeResultCode("FAIL_CODE: PROBE_LIMITED_FIRST_USE"),"PROBE_LIMITED_FIRST_USE");for(const value of ["secret detail","FAIL_CODE: UNKNOWN","FAIL_CODE: PROBE_LIMITED_FIRST_USE\nsecret detail"])assert.equal(probeResultCode(value),"LOCAL_VERIFICATION");});

const {diagnosticEvidence}=require("./attestation-browser-runner.cjs");
test("browser runner accepts only fixed evidence labels and bounds CSP observations",()=>{assert.deepEqual(diagnosticEvidence({detail:"SDK_HTTP_FORBIDDEN",csp:["CSP_CONNECT_APPCHECK","CSP_CONNECT_APPCHECK","private URL"]}),["SDK_HTTP_FORBIDDEN","CSP_CONNECT_APPCHECK"]);assert.deepEqual(diagnosticEvidence({detail:"private error",csp:["private token"]}),["SDK_UNCLASSIFIED"]);assert.deepEqual(diagnosticEvidence({detail:"SDK_NETWORK",csp:Array(6).fill("CSP_OTHER")}),["SDK_NETWORK"]);assert.deepEqual(diagnosticEvidence(null),[]);});

const {providerEndpoint,providerHttp,createProviderObserver}=require("./attestation-browser-runner.cjs");
test("network endpoint classification uses exact origins and fixed path categories",()=>{
 assert.equal(providerEndpoint("https://www.google.com/recaptcha/enterprise/clr?k=private"),"RECAPTCHA_CLR");
 assert.equal(providerEndpoint("https://www.google.com/recaptcha/enterprise/reload"),"RECAPTCHA_RELOAD");
 assert.equal(providerEndpoint("https://content-firebaseappcheck.googleapis.com/v1/projects/p/apps/a:exchangeRecaptchaEnterpriseToken?key=private"),"APPCHECK_EXCHANGE");
 for(const url of ["https://www.google.com.evil.test/recaptcha/enterprise/clr","http://www.google.com/recaptcha/enterprise/clr","https://u:p@www.google.com/recaptcha/enterprise/clr","https://www.google.com:444/recaptcha/enterprise/clr","https://www.google.com/search?q=private"])assert.equal(providerEndpoint(url),null);
});
test("network observer reports status and frame failures without retaining sensitive fields",()=>{
 const o=createProviderObserver(),url="https://www.google.com/recaptcha/enterprise/clr?k=private";
 const event=(method,params,sessionId="frame")=>o.observe({method,params,sessionId});
 event("Network.requestWillBeSent",{requestId:"1",request:{url,headers:{authorization:"private"},postData:"private"}});
 event("Network.responseReceived",{requestId:"1",response:{url,status:400,headers:{cookie:"private"}}});
 event("Network.loadingFailed",{requestId:"1",blockedReason:"csp",errorText:"private"});
 event("Network.requestWillBeSent",{requestId:"1",request:{url:"https://www.google.com/recaptcha/enterprise/reload"}});
 event("Network.loadingFailed",{requestId:"1",errorText:"private"},"other");
 assert.deepEqual(o.summary(),["RECAPTCHA_CLR_BLOCKED_CSP","RECAPTCHA_CLR_HTTP_400","RECAPTCHA_CLR_REQUEST","RECAPTCHA_RELOAD_REQUEST","APPCHECK_EXCHANGE_NOT_OBSERVED"]);
 event("Network.responseReceived",{requestId:"2",response:{url:"https://firebaseappcheck.googleapis.com/v1/projects/p/apps/a:exchangeRecaptchaEnterpriseToken",status:200}});
 assert.ok(o.summary().includes("APPCHECK_EXCHANGE_OBSERVED"));
 assert.ok(!JSON.stringify(o.summary()).includes("private"));
});
test("network status and observation cardinality remain bounded",()=>{
 assert.equal(providerHttp(418),"HTTP_OTHER_4XX");assert.equal(providerHttp(503),"HTTP_5XX");assert.equal(providerHttp("400"),null);
 const o=createProviderObserver();for(let i=0;i<300;i++)o.observe({method:"Network.requestWillBeSent",sessionId:"frame",params:{requestId:String(i),request:{url:"https://www.google.com/recaptcha/enterprise/anchor"}}});
 assert.ok(o.summary().includes("NETWORK_OBSERVATION_LIMIT"));
});

test("browser runner requires exactly one strict-origin policy on authorized diagnostic response",()=>{
 assert.doesNotThrow(()=>checkResponse(response()));
 for(const policy of ["no-referrer","unsafe-url","strict-origin-when-cross-origin","strict-origin, no-referrer"]){
  const e=response();e.responseHeaders.find(x=>x.name==="Referrer-Policy").value=policy;assert.throws(()=>checkResponse(e));
 }
 const missing=response();missing.responseHeaders=missing.responseHeaders.filter(x=>x.name!=="Referrer-Policy");assert.throws(()=>checkResponse(missing));
 const duplicate=response();duplicate.responseHeaders.push({name:"referrer-policy",value:"strict-origin"});assert.throws(()=>checkResponse(duplicate));
});
