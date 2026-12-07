"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {parseRemoteInput:parse,advanceRemoteRequest:advance,validateRemoteRecord:validate,remoteServices,isRemoteListRequest}=require("../lib/remote/remoteRequestModel.js");
for(const service of remoteServices)test(service+" lifecycle",()=>{
 const single={"police-clearance":"clearance","tin-registration":"tax_registration","vehicle-revenue-licence":"revenue_renewal"}[service];
 const input={service,action:"submit",kind:single||(service==="land-deed-copy"?"extract":"certificate"),copies:single?1:2,ack:true};
 if(single)assert.throws(()=>parse({...input,copies:2}));
 const first=advance(parse(input),null);
 assert.equal(first.prototype,true);assert.equal(first.status,"received");
 assert.equal(advance(parse(input),first),first);
 assert.equal(validate(first,service),first);
 const done=advance(parse({service,action:"complete_demo"}),first);
 assert.equal(done.status,"demo_completed");
 assert.equal(advance(parse({service,action:"status"}),done),done);
 assert.throws(()=>advance(parse({service,action:"cancel"}),done));
 assert.equal(advance(parse({service,action:"cancel"}),first).status,"cancelled");
 assert.throws(()=>parse({...input,ownerUid:"another"}));
 assert.throws(()=>parse({...input,ack:false}));
 assert.throws(()=>parse({...input,copies:4}));
 assert.throws(()=>parse({...input,kind:"passport"}));
 assert.throws(()=>parse({service,action:"official_issue"}));
});
test("unknown service and foreign receipt rejected",()=>{
 assert.throws(()=>parse({service:"passport",action:"status"}));
 assert.throws(()=>parse({service:"birth-certificate",action:"status",reference:"foreign"}));
 assert.throws(()=>advance(parse({service:"birth-certificate",action:"complete_demo"}),null));
});

test("list requests cannot specify a different citizen",()=>{
 assert.equal(isRemoteListRequest({action:"list"}),true);
 for(const v of [{action:"list",ownerUid:"another"},{action:"list",service:"birth-certificate"},null,[],{action:"status"}])assert.equal(isRemoteListRequest(v),false);
 assert.throws(()=>parse({action:"list",ownerUid:"another"}));
});


test("remote UI translations have identical nonempty key sets",()=>{
 const data=require("../../../Frontend/data/services.json");
 const keys=Object.keys(data.remoteUi.en).sort();
 assert.ok(keys.length>=35);
 for(const lang of ["en","si","ta"]){
  assert.deepEqual(Object.keys(data.remoteUi[lang]).sort(),keys);
  for(const key of keys)assert.ok(typeof data.remoteUi[lang][key]==="string"&&data.remoteUi[lang][key].trim());
  assert.ok(data.remoteUi[lang].dashCount.includes("{n}")&&data.remoteUi[lang].dashCount.includes("{pending}"));
 }
});
