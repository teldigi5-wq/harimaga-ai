"use strict";
const assert=require('node:assert/strict');
const http=require('node:http');
const {once}=require('node:events');
const {createHash}=require('node:crypto');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {createCompetitionDemoServer,FILES,MIME}=require('./competition-demo-server.cjs');
(async()=>{
  let n=0; const check=(ok,label)=>{assert.ok(ok,label);n++;};
  const root=path.resolve(__dirname,'../Frontend');
  const server=createCompetitionDemoServer(root); server.listen(0,'127.0.0.1');await once(server,'listening');
  const port=server.address().port, host='127.0.0.1:'+port;
  const req=(url,method='GET',headers={},body)=>new Promise((resolve,reject)=>{
    const r=http.request({host:'127.0.0.1',port,path:url,method,headers:{Host:host,...headers},timeout:10000},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));res.on('error',reject);});r.on('timeout',()=>r.destroy(Error('timeout')));r.on('error',reject);r.end(body);
  });
  const sha=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  try {
    for(const [name,digest] of Object.entries(FILES)){
      const url='/'+name;const a=await req(url),b=await req(url,'HEAD');
      check(a.code===200&&sha(a.body)===digest&&a.headers['content-type']===MIME[path.extname(name)]&&a.headers['cache-control']==='no-store'&&a.headers['x-content-type-options']==='nosniff'&&a.headers['content-security-policy'].includes("default-src 'none'"),'GET: '+name);
      check(b.code===200&&b.body.length===0&&b.headers['content-length']===a.headers['content-length']&&b.headers['content-type']===a.headers['content-type'],'HEAD: '+name);
    }
    const home=await req('/');check(home.code===200&&sha(home.body)===FILES['index.html'],'Root maps to candidate index');
    const html=home.body.toString('utf8');
    check(html.includes('Independent student prototype — not an official government website.'),'prototype disclosure');
    check(html.includes('Fictional records only.'),'synthetic-only disclosure');
    check(html.includes('name="robots" content="noindex, nofollow"'),'noindex retained');
    check(html.includes('Quick project access')&&html.includes('Explore LifePath AI'),'candidate layout present');
    for(const match of html.matchAll(/href="(pages\/[^"#?]+)"/g))check(Object.hasOwn(FILES,match[1]),'known local route: '+match[1]);
    const signin=(await req('/pages/authentication/signin.html')).body.toString('utf8');
    const register=(await req('/pages/authentication/register.html')).body.toString('utf8');
    const authControlIds=['loginIdentity','loginPassword','loginSubmit','registerEmail','registerPassword','confirmPassword','registerConsent','registerSubmit','loginResendVerification','loginSignOut'];
    for(const id of authControlIds){
      const tag=signin.match(new RegExp('<(?:input|button)\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0];
      check(Boolean(tag&&/\bdisabled\b/.test(tag)),'auth control initially disabled: '+id);
    }
    for(const id of ['loginForm','registerForm','loginFeedback','registerFeedback','loginContinue','loginStaffInvitation','loginRecovery'])check(signin.includes('id="'+id+'"'),'preserved auth contract: '+id);
    for(const page of [signin,register]){
      check(page.includes('Independent student prototype.')&&page.includes('never enter government, banking or other service credentials'),'auth disclosure');
      check(page.includes('name="robots" content="noindex, nofollow"'),'auth noindex');
      check(!/<input\b[^>]*(?:id|name)="(?:regNic|regPhone|authMfaCode|authEmailOrNic|recCode)"/i.test(page),'no incoming sensitive input controls');
      check(page.includes('class="hm-account-steps"'),'registration guidance present');
    }
    check(register.includes('href="signin.html#create-account"'),'shared registration route');
    check(!/<form\b/i.test(register),'registration remains single shared form');
    const citizenPages = [
      ['services', ['registryLoad'], ['registryStatus','svcCatalogGrid']],
      ['dashboard', ['portalSignOut'], ['portalStatus','portalContent']],
      ['applications', ['portalSignOut','trackingLoad','trackingNext','trackingSelect','trackingDetail','trackingLanguage','trackingNotify'], ['portalStatus','portalContent','trackingStatus','trackingResult','trackingNotices']],
      ['appointments', ['portalSignOut','smartLoad','smartRead','smartApplications','smartNext','smartSlots','smartAck','smartReserve','smartCancelAck','smartCancel','smartQueue'], ['portalStatus','portalContent','smartBooking','smartQueueResult','smartStatus']]
    ];
    for(const [page,ids,statusIds] of citizenPages){
      const content=(await req('/pages/'+page+'/index.html')).body.toString('utf8');
      check(content.includes('name="robots" content="noindex, nofollow"'),'workflow noindex: '+page);
      check(content.includes('Not an official government website or transaction service.'),'workflow disclosure: '+page);
      for(const id of ids){
        const tag=content.match(new RegExp('<(?:input|button|select)\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0];
        check(Boolean(tag&&/\bdisabled\b/.test(tag)),'initially disabled workflow control: '+id);
      }
      for(const id of statusIds)check(content.includes('id="'+id+'"'),'preserved workflow contract: '+id);
      if(page!=='services')check(/<section\b[^>]*id="portalContent"[^>]*data-role="citizen"[^>]*\bhidden\b/.test(content),'citizen section initially hidden: '+page);
      check(!/(?:apptRescheduleForm|appResubmitForm|appAppealForm|appCancelForm)/.test(content),'unsupported incoming transactions excluded: '+page);
    }
    const life=(await req('/pages/ai-assistance/index.html')).body.toString('utf8');
    check(life.includes('name="robots" content="noindex, nofollow"'),'LifePath noindex');
    check(life.includes('Independent student prototype, not an official government website.'),'LifePath disclosure');
    check(/<div\b[^>]*id="portalContent"[^>]*data-role="citizen"[^>]*\bhidden\b/.test(life),'LifePath citizen section initially hidden');
    for(const id of ['portalSignOut','lifePathLanguage','lifePathText','lifePathAck','lifePathSend']){
      const tag=life.match(new RegExp('<(?:input|button|select|textarea)\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0];
      check(Boolean(tag&&/\bdisabled\b/.test(tag)),'LifePath initially disabled: '+id);
    }
    for(const id of ['portalStatus','portalLogin','lifePathStatus','lifePathResult'])check(life.includes('id="'+id+'"'),'LifePath contract: '+id);
    check(life.includes('No simulated answer is substituted')&&life.includes('No browser conversation history is stored'),'LifePath honest mode and privacy');
    check(life.includes('I confirm the scenario is fictional, contains no personal data, and consent to processing by Gemini when enabled.'),'LifePath consent retained');
    check(life.includes('How planning works')&&life.includes('id="lifeOutputHeading"'),'LifePath presentation');
    check(!/<input\b[^>]*type="file"|<video\b|<audio\b/i.test(life),'LifePath no media controls');
    const oldLife=(await req('/ai-assistance/ai-assistance.html')).body.toString('utf8');
    check(oldLife.includes('The old AI interface has been retired.')&&oldLife.includes('../pages/ai-assistance/index.html'),'retired AI route remains guarded');
    const privilegedPages=[
      ['officer',['portalSignOut','reviewLoad','reviewNext','reviewSelect','reviewClaim','reviewDocument','reviewRead','reviewOutcome','reviewAck','reviewComplete','counterSchedule','counterSlot','counterRead','counterAck','counterAdvance'],['portalStatus','portalLogin','portalContent','reviewPreview','reviewStatus','reviewResult','counterResult','counterStatus']],
      ['staff',['staffLogout','staffConsent','staffAccept','staffTarget','staffOperation','staffRole','staffDepartment','staffConfirm','staffExecute'],['staffStatus','staffBack','staffCitizen','staffAdmin','staffUid','staffResult']]
    ];
    for(const [page,ids,statusIds] of privilegedPages){
      const html=(await req('/pages/portal/'+page+'.html')).body.toString('utf8');
      check(html.includes('name="robots" content="noindex, nofollow"'),'privileged noindex: '+page);
      check(html.includes('Not an official government website or transaction service.'),'privileged disclosure: '+page);
      for(const id of ids){
        const tag=html.match(new RegExp('<(?:input|button|select)\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0];
        check(Boolean(tag&&/\bdisabled\b/.test(tag)),'privileged initially disabled: '+id);
      }
      for(const id of statusIds)check(html.includes('id="'+id+'"'),'privileged contract: '+id);
      if(page==='officer'){
        const tag=html.match(/<section\b[^>]*id="portalContent"[^>]*>/)?.[0];
        check(Boolean(tag&&/\bhidden\b/.test(tag)&&tag.includes('data-role="officer"')),'officer role content initially hidden');
        check(html.includes('Review leases last five minutes')&&html.includes('No official approval or document authentication is granted.'),'review restrictions retained');
      }else{
        for(const id of ['staffCitizen','staffAdmin']){
          const tag=html.match(new RegExp('<section\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0];
          check(Boolean(tag&&/\bhidden\b/.test(tag)),'staff section initially hidden: '+id);
        }
        check(html.includes('Staff access is not available in local mode.')&&html.includes('A citizen account cannot grant itself staff privileges.'),'staff hosted-only scope');
        check(html.includes('a different administrator must approve, and that approver must activate')&&html.includes('Never approve your own invitation or target your own account.'),'independent approval requirement');
        for(const operation of ['inviteStaff','approveStaff','activateStaff','revokeStaff','revokeBootstrapAdministrator'])check(html.includes('value="'+operation+'"'),'original staff operation: '+operation);
      }
    }
    for(const p of ['/../Backend/firestore.rules','/%2e%2e/Backend/firestore.rules','/index.html?x=1','//index.html','/./index.html','/INDEX.HTML','/Backend/functions/package.json','/.git/config','/.env','/api/gateway','/demo/lifepath.html','/tests/service-catalog.test.mjs','/assets/images/logo/header.jpeg']) check((await req(p)).code===404,'deny '+p);
    check((await req('/index.html','GET',{Host:'localhost:'+port})).code===403,'noncanonical Host');
    check((await req('/index.html','GET',{Origin:'https://invalid.example'})).code===403,'foreign Origin');
    check((await req('/index.html','GET',{Origin:'http://'+host})).code===200,'same Origin');
    check((await req('/index.html','POST',{'Content-Length':'0'})).code===405,'POST denied');
    check((await req('/index.html','GET',{'Content-Length':'1'},'x')).code===400,'request body denied');
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'harimaga-server-test-'));
    try{assert.throws(()=>createCompetitionDemoServer(temp));n++;const first=Object.keys(FILES)[0];const dest=path.join(temp,first);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,'modified content');assert.throws(()=>createCompetitionDemoServer(temp),/integrity mismatch/);n++;}finally{fs.rmSync(temp,{recursive:true,force:true});}
    console.log(JSON.stringify({status:'PASS',checks:n,files:Object.keys(FILES).length,scope:'Competition candidate HTTP boundaries only; no browser, Firebase, hosted or production acceptance'}));
  }finally{await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
