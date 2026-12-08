"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {parseRemoteInput:parse,advanceRemoteRequest:advance,validateRemoteRecord:validate,remoteServices,isRemoteListRequest,remoteDepartments,parseOfficerRemoteInput,completeRemoteReview,remoteReviewChecks,transitionRemoteReview}=require("../lib/remote/remoteRequestModel.js");
const {demoRecordChoices,demoDeliveryChoices}=require("../lib/remote/remoteRequestModel.js");
const details=service=>({sampleRecord:demoRecordChoices(service)[0],delivery:demoDeliveryChoices(service)[0]});
for(const service of remoteServices)test(service+" lifecycle",()=>{
 const single={"police-clearance":"clearance","tin-registration":"tax_registration","vehicle-revenue-licence":"revenue_renewal","income-certificate":"income_precheck","trade-licence":"trade_precheck","national-id":"attendance_precheck","driving-licence":"attendance_precheck","birth-registration":"attendance_precheck","vehicle-transfer":"attendance_precheck","land-transfer":"attendance_precheck","statutory-declarations":"attendance_precheck","residence-certificate":"attendance_precheck","business-name-registration":"attendance_precheck","nic-endorsement":"attendance_precheck","street-building-line":"attendance_precheck","building-plan-approval":"attendance_precheck","certificate-of-conformity":"attendance_precheck","disability-assistance":"attendance_precheck","educational-assistance":"attendance_precheck","cemetery-permission":"attendance_precheck","lost-passport":"attendance_precheck","passport-amendment":"attendance_precheck","driving-licence-duplicate":"attendance_precheck","marriage-registration":"attendance_precheck","marriage-certificate-correction":"attendance_precheck","medical-appointments":"appointment_request","civic-maintenance-report":"maintenance_report"}[service];
 const input={service,action:"submit",kind:single||(service==="land-deed-copy"?"extract":"certificate"),copies:single?1:2,ack:true,...details(service)};
 if(single)assert.throws(()=>parse({...input,copies:2}));
 const first=advance(parse(input),null);
 assert.equal(first.sampleRecord,input.sampleRecord);assert.equal(first.delivery,input.delivery);
 assert.throws(()=>parse({...input,sampleRecord:"REAL-RECORD"}));
 assert.throws(()=>parse({...input,delivery:"home-address"}));
 assert.throws(()=>advance(parse({...input,sampleRecord:demoRecordChoices(service)[1]}),first));
 assert.equal(first.prototype,true);assert.equal(first.status,"received");
 assert.equal(advance(parse(input),first),first);
 assert.equal(validate(first,service),first);
 assert.throws(()=>parse({service,action:"complete_demo"}));
 const checks=remoteReviewChecks[service];
 assert.equal(first.revision,0);
 assert.throws(()=>completeRemoteReview(first,remoteDepartments[service],checks,0));
 const reviewing=transitionRemoteReview(first,remoteDepartments[service],0,"officer_start");
 assert.equal(reviewing.status,"in_review");assert.equal(reviewing.revision,1);
 assert.throws(()=>transitionRemoteReview(reviewing,remoteDepartments[service],0,"officer_correct"));
 assert.throws(()=>transitionRemoteReview(first,"department_other",0,"officer_start"));
 const correction=transitionRemoteReview(reviewing,remoteDepartments[service],1,"officer_correct");
 assert.equal(correction.status,"correction_requested");assert.equal(correction.revision,2);
 assert.throws(()=>advance(parse({...input,action:"resubmit",revision:1}),correction));
 const again=advance(parse({...input,action:"resubmit",revision:2,sampleRecord:demoRecordChoices(service)[1]}),correction);
 assert.equal(again.sampleRecord,demoRecordChoices(service)[1]);
 assert.equal(again.reference,first.reference);assert.equal(again.status,"received");assert.equal(again.revision,3);
 const nextReview=transitionRemoteReview(again,remoteDepartments[service],3,"officer_start");
 assert.throws(()=>completeRemoteReview(nextReview,remoteDepartments[service],checks,1));
 assert.equal(validate(nextReview,service),nextReview);
 assert.ok(Object.isFrozen(checks));assert.equal(checks.length,3);
 for(const invalid of [undefined,[],checks.slice(0,2),[checks[0],checks[0],checks[2]],[...checks].reverse(),["forged",checks[1],checks[2]]])assert.throws(()=>completeRemoteReview(reviewing,remoteDepartments[service],invalid,1));
 const done=completeRemoteReview(nextReview,remoteDepartments[service],checks,4);
 assert.throws(()=>completeRemoteReview(reviewing,"department_other",checks,1));
 assert.throws(()=>completeRemoteReview(done,remoteDepartments[service],checks,5));
 const {hasDemoFee,completeRemotePayment,demoPaymentBill,settleDemoPayment,validateDemoPayment}=require("../lib/remote/remoteRequestModel.js");
 assert.equal(done.status,hasDemoFee(service)?"awaiting_payment":"demo_completed");
 if(hasDemoFee(service)){
  assert.throws(()=>demoPaymentBill(service,first));
  const quote=demoPaymentBill(service,done);
  assert.equal(quote.bill,done.reference);
  assert.equal(quote.status,"unpaid");
  const payment=settleDemoPayment(service,null,"DEMO-CARD-APPROVE",done);
  const completed=completeRemotePayment(done);
  assert.equal(completed.status,"demo_completed");
  assert.equal(completed.revision,done.revision+1);
  assert.equal(validateDemoPayment(payment,service,completed),payment);
  assert.throws(()=>validateDemoPayment({...payment,amount:1},service,done));
  assert.throws(()=>completeRemotePayment(first));
  assert.throws(()=>completeRemotePayment(completed));
 }else assert.throws(()=>completeRemotePayment(done));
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

test("officer operations are explicit and cannot select owner or department",()=>{
 assert.deepEqual(parseOfficerRemoteInput({action:"officer_list"}),{action:"officer_list"});
 const reference="DEMO-12345678-1234-1234-1234-123456789abc";
 const checks=remoteReviewChecks["birth-certificate"];
 assert.deepEqual(parseOfficerRemoteInput({action:"officer_complete",reference,ack:true,checks,revision:1}),{action:"officer_complete",reference,checks,revision:1});
 for(const action of ["officer_start","officer_correct"]){assert.deepEqual(parseOfficerRemoteInput({action,reference,ack:true,revision:0}),{action,reference,revision:0});assert.throws(()=>parseOfficerRemoteInput({action,reference,ack:true,revision:-1}));}
 assert.throws(()=>parseOfficerRemoteInput({action:"officer_complete",reference,ack:true}));
 for(const invalid of [[],[1,2,3],Array(3),["a","b",""],[...checks,"extra"]])assert.throws(()=>parseOfficerRemoteInput({action:"officer_complete",reference,ack:true,revision:1,checks:invalid}));
 for(const payload of [{action:"officer_list",department:"other"},{action:"officer_complete",reference,ack:false},{action:"officer_complete",reference,ack:true,ownerUid:"other"}])assert.throws(()=>parseOfficerRemoteInput(payload));
});

test("department review checkpoints are unique and service bound",()=>{
 assert.ok(Object.isFrozen(remoteReviewChecks));
 assert.deepEqual(Object.keys(remoteReviewChecks).sort(),[...remoteServices].sort());
 assert.equal(new Set(Object.values(remoteReviewChecks).map(x=>JSON.stringify(x))).size,remoteServices.length);
 const first=advance(parse({service:"birth-certificate",action:"submit",kind:"certificate",copies:1,ack:true,...details("birth-certificate")}),null);
 const reviewing=transitionRemoteReview(first,remoteDepartments[first.service],0,"officer_start");
 assert.throws(()=>completeRemoteReview(reviewing,remoteDepartments[first.service],remoteReviewChecks["marriage-certificate"],1));
});

test("correction preserves reference, permits validated edits and rejects stale requests",()=>{
 const service="land-deed-copy",department=remoteDepartments[service];
 const first=advance(parse({service,action:"submit",kind:"deed",copies:1,ack:true,...details(service)}),null);
 const reviewing=transitionRemoteReview(first,department,0,"officer_start");
 const correction=transitionRemoteReview(reviewing,department,1,"officer_correct");
 const updated=advance(parse({service,action:"resubmit",kind:"extract",copies:3,ack:true,revision:2,...details(service),sampleRecord:demoRecordChoices(service)[1],delivery:"collect"}),correction);
 assert.equal(updated.reference,first.reference);assert.equal(updated.kind,"extract");assert.equal(updated.copies,3);assert.equal(updated.sampleRecord,demoRecordChoices(service)[1]);assert.equal(updated.delivery,"collect");
 assert.throws(()=>advance(parse({service,action:"resubmit",kind:"extract",copies:3,ack:true,revision:2,...details(service),sampleRecord:demoRecordChoices(service)[1],delivery:"collect"}),updated));
 assert.equal(advance(parse({service,action:"cancel"}),correction).status,"cancelled");
 assert.equal(advance(parse({service,action:"cancel"}),reviewing).status,"cancelled");
 assert.throws(()=>transitionRemoteReview(correction,department,2,"officer_start"));
 assert.throws(()=>validate({...updated,revision:-1},service));
});

test("synthetic payments use fixed server bills and immutable receipts",()=>{
 const {parseDemoPaymentInput:parsePayment,demoPaymentServices,demoPaymentBill,validateDemoPayment,settleDemoPayment}=require("../lib/remote/remoteRequestModel.js");
 assert.deepEqual(parsePayment({action:"payment_list"}),{action:"payment_list"});
 assert.equal(parsePayment({action:"status"}),null);
 for(const service of demoPaymentServices){
  const bill=demoPaymentBill(service);
  const input={action:"payment_confirm",service,bill:bill.bill,ack:true,card:"DEMO-CARD-APPROVE"};
  assert.equal(parsePayment(input).bill,bill.bill);
  for(const bad of [{...input,amount:1},{...input,ownerUid:"other"},{...input,bill:"REAL-001"},{...input,ack:false},{...input,service:"passport"},{action:"payment_list",ownerUid:"other"}])assert.throws(()=>parsePayment(bad));
  assert.equal(bill.status,"unpaid");assert.equal(bill.receipt,null);
  assert.equal(settleDemoPayment(service,null,"DEMO-CARD-DECLINE"),null);
  const paid=settleDemoPayment(service,null,"DEMO-CARD-APPROVE");
  assert.match(paid.authorization,/^DEMO-AUTH-[a-f0-9-]{36}$/);
  assert.equal(paid.amount,bill.amount);assert.equal(paid.currency,"LKR");assert.equal(paid.prototype,true);assert.equal(paid.status,"demo_paid");assert.match(paid.receipt,/^DEMO-PAY-/);
  assert.equal(settleDemoPayment(service,paid,"DEMO-CARD-APPROVE"),paid);
  assert.throws(()=>settleDemoPayment(service,null,"REAL-CARD"));
  for(const bad of [{...paid,amount:1},{...paid,receipt:"REAL-001"},{...paid,authorization:"REAL-AUTH"},{...paid,status:"unpaid"},{...paid,paidAtMs:0}])assert.throws(()=>validateDemoPayment(bad,service));
 }
});

test("application fee references cannot be replaced with arbitrary bills",()=>{
 const {parseDemoPaymentInput,hasDemoFee,demoFeeServices}=require("../lib/remote/remoteRequestModel.js");
 assert.equal(demoFeeServices.length,6);
 assert.equal(hasDemoFee("tin-registration"),false);
 for(const service of demoFeeServices){
  const payload={action:"payment_confirm",service,bill:"DEMO-12345678-1234-1234-1234-123456789abc",ack:true,card:"DEMO-CARD-APPROVE"};
  assert.equal(parseDemoPaymentInput(payload).service,service);
  assert.throws(()=>parseDemoPaymentInput({...payload,bill:"SAMPLE-FINE-001"}));
  assert.throws(()=>parseDemoPaymentInput({...payload,amount:1}));
 }
});

test("only fictional gateway tokens authorize; real card fields rejected",()=>{
 const {demoCards,authorizeSandboxCard,parseDemoPaymentInput}=require("../lib/remote/remoteRequestModel.js");
 assert.deepEqual([...demoCards],["DEMO-CARD-APPROVE","DEMO-CARD-DECLINE"]);
 assert.equal(authorizeSandboxCard("DEMO-CARD-DECLINE"),null);
 assert.match(authorizeSandboxCard("DEMO-CARD-APPROVE"),/^DEMO-AUTH-[a-f0-9-]{36}$/);
 const payload={action:"payment_confirm",service:"traffic-fines",bill:"SAMPLE-FINE-001",ack:true,card:"DEMO-CARD-APPROVE"};
 for(const bad of [undefined,null,1234,"REAL-CARD","",{}]){
  assert.throws(()=>authorizeSandboxCard(bad));
  assert.throws(()=>parseDemoPaymentInput({...payload,card:bad}));
 }
 for(const extra of [{cardNumber:"not-a-token"},{cvv:"000"},{expiry:"00/00"},{authorization:"forged"}])assert.throws(()=>parseDemoPaymentInput({...payload,...extra}));
 const {card,...missing}=payload;assert.throws(()=>parseDemoPaymentInput(missing));
 assert.equal(parseDemoPaymentInput({...payload,card:"DEMO-CARD-DECLINE"}).card,"DEMO-CARD-DECLINE");
});

test("each sample record is service-bound; no arbitrary identifiers or delivery data",()=>{
 for(const service of remoteServices){
  const choices=demoRecordChoices(service),delivery=demoDeliveryChoices(service)[0];
  const single={"police-clearance":"clearance","tin-registration":"tax_registration","vehicle-revenue-licence":"revenue_renewal","income-certificate":"income_precheck","trade-licence":"trade_precheck","national-id":"attendance_precheck","driving-licence":"attendance_precheck","birth-registration":"attendance_precheck","vehicle-transfer":"attendance_precheck","land-transfer":"attendance_precheck","statutory-declarations":"attendance_precheck","residence-certificate":"attendance_precheck","business-name-registration":"attendance_precheck","nic-endorsement":"attendance_precheck","street-building-line":"attendance_precheck","building-plan-approval":"attendance_precheck","certificate-of-conformity":"attendance_precheck","disability-assistance":"attendance_precheck","educational-assistance":"attendance_precheck","cemetery-permission":"attendance_precheck","lost-passport":"attendance_precheck","passport-amendment":"attendance_precheck","driving-licence-duplicate":"attendance_precheck","marriage-registration":"attendance_precheck","marriage-certificate-correction":"attendance_precheck","medical-appointments":"appointment_request","civic-maintenance-report":"maintenance_report"}[service];
  const input={service,action:"submit",kind:single||(service==="land-deed-copy"?"deed":"certificate"),copies:1,ack:true,sampleRecord:choices[0],delivery};
  for(const other of remoteServices.filter(x=>x!==service))assert.throws(()=>parse({...input,sampleRecord:demoRecordChoices(other)[0]}));
  for(const invalid of [{...input,sampleRecord:""},{...input,address:"fictional street"},{...input,delivery:"other"}])assert.throws(()=>parse(invalid));
  const {sampleRecord,...missing}=input;assert.throws(()=>parse(missing));
 }
});

test("evidence bundle is bound to the selected synthetic record",()=>{
 const {demoEvidenceIds}=require("../lib/remote/remoteRequestModel.js");
 for(const service of remoteServices){
  const sampleRecord=demoRecordChoices(service)[1];
  assert.deepEqual(demoEvidenceIds({service,sampleRecord}),[sampleRecord+"-A",sampleRecord+"-B"]);
  assert.throws(()=>demoEvidenceIds({service,sampleRecord:"REAL-RECORD"}));
 }
});

test("all remaining hybrid services stay preparation-only",()=>{
 const {hybridPreparationServices,hasDemoFee}=require("../lib/remote/remoteRequestModel.js");
 const data=require("../../../Frontend/data/services.json");
 const expected=data.services.filter(s=>s.guidance.mode==="hybrid"&&!["passport","income-certificate","trade-licence"].includes(s.id)).map(s=>s.id).sort();
 assert.deepEqual([...hybridPreparationServices].sort(),expected);
 assert.equal(remoteServices.length,31);
 for(const service of hybridPreparationServices){
  assert.equal(data.services.find(s=>s.id===service).guidance.remoteRoute,false);
  assert.equal(hasDemoFee(service),false);
  assert.deepEqual(demoDeliveryChoices(service),["authority_followup"]);
  assert.throws(()=>parse({service,action:"submit",kind:"attendance_precheck",copies:1,ack:true,sampleRecord:demoRecordChoices(service)[0],delivery:"post"}));
 }
 for(const lang of ["en","si","ta"])assert.deepEqual(Object.keys(data.remoteEvidence[lang]).sort(),[...remoteServices].sort());
});

test("health and civic requests have no real booking, dispatch or fee",()=>{
 const {hasDemoFee}=require("../lib/remote/remoteRequestModel.js");
 for(const [service,kind,department] of [["medical-appointments","appointment_request","department_health"],["civic-maintenance-report","maintenance_report","department_local_government"]]){
  assert.equal(remoteDepartments[service],department);
  assert.equal(hasDemoFee(service),false);
  const input={service,kind,action:"submit",copies:1,ack:true,...details(service)};
  for(const extra of [{medicalHistory:"not allowed"},{address:"not allowed"},{slotId:"real"},{phone:"not allowed"}])assert.throws(()=>parse({...input,...extra}));
  const first=advance(parse(input),null);
  const reviewing=transitionRemoteReview(first,department,0,"officer_start");
  assert.equal(completeRemoteReview(reviewing,department,remoteReviewChecks[service],1).status,"demo_completed");
 }
 assert.throws(()=>parse({service:"waste-collection",action:"submit"}));
});

test("hybrid sample visit is linked to completed preparation and supports cancel",()=>{
 const {parseDemoVisitInput:parseVisit,demoVisitSlots,advanceDemoVisit,validateDemoVisit,hybridPreparationServices}=require("../lib/remote/remoteRequestModel.js");
 const now=Date.UTC(2026,11,8,4),slots=demoVisitSlots(now);
 assert.equal(slots.length,6);
 for(const ms of slots){const local=new Date(ms+19800000);assert.ok(ms>now);assert.ok([1,2,3,4,5].includes(local.getUTCDay()));assert.ok([9,14].includes(local.getUTCHours()));}
 for(const service of hybridPreparationServices){
  const first=advance(parse({service,action:"submit",kind:"attendance_precheck",copies:1,ack:true,...details(service)}),null);
  const record=completeRemoteReview(transitionRemoteReview(first,remoteDepartments[service],0,"officer_start"),remoteDepartments[service],remoteReviewChecks[service],1);
  const raw={action:"visit_schedule",service,startsAtMs:slots[0],requestReference:record.reference,ack:true};
  const input=parseVisit(raw);
  assert.throws(()=>advanceDemoVisit(input,first,null,now));
  assert.throws(()=>parseVisit({...raw,ownerUid:"other"}));
  assert.throws(()=>advanceDemoVisit(parseVisit({...raw,startsAtMs:now}),record,null,now));
  const visit=advanceDemoVisit(input,record,null,now);
  assert.equal(validateDemoVisit(visit,record),visit);
  assert.equal(advanceDemoVisit(input,record,visit,now),visit);
  assert.throws(()=>advanceDemoVisit(parseVisit({...raw,startsAtMs:slots[1]}),record,visit,now));
  assert.throws(()=>validateDemoVisit({...visit,requestReference:"foreign"},record));
  const cancel=parseVisit({action:"visit_cancel",service,reference:visit.reference,ack:true});
  const cancelled=advanceDemoVisit(cancel,record,visit,now);
  assert.equal(cancelled.status,"cancelled");
  assert.equal(advanceDemoVisit(cancel,record,cancelled,now),cancelled);
  const again=advanceDemoVisit(parseVisit({...raw,startsAtMs:slots[1]}),record,cancelled,now);
  assert.notEqual(again.reference,visit.reference);
  assert.throws(()=>advanceDemoVisit(cancel,record,again,now));
 }
 assert.throws(()=>parseVisit({action:"visit_status",service:"passport"}));
});
