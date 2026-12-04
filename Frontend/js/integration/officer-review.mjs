// Local synthetic review UI. Server-side leases and permissions are authoritative.
import {validatePage} from './application-tracking.mjs';
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const check=ok=>{if(!ok)throw new Error('Invalid review response');};
const outcomes=['review_completed','correction_requested'];
const disclaimer='Internal prototype review only. Not government approval.';
const canClaim=row=>row&&!row.boundEvidenceExpired&&['available','assigned_to_you'].includes(row.leaseAvailability);
export function validateOfficerPage(v,cursor){
    check(exact(v,['schemaVersion','items','nextCursor','prototype'])&&Array.isArray(v.items)&&v.items.length<=10);
    const items=v.items.map(item=>{
        check(item&&typeof item==='object'&&!Array.isArray(item));
        const {leaseAvailability,boundEvidenceExpired,...summary}=item;
        check(typeof boundEvidenceExpired==='boolean'&&['available','assigned_to_you','locked','closed'].includes(leaseAvailability));
        check(summary.status==='submitted_for_review'?leaseAvailability==='available':summary.status==='under_review'?leaseAvailability!=='closed':leaseAvailability==='closed');
        return summary;
    });
    validatePage({...v,items},cursor);
    return v;
}
export function validateReview(v,row,previous=null,outcome=null,now=Date.now()){
    check(exact(v,['schemaVersion','applicationId','status','lockId','lockExpiresAtMs','revision','updatedAtMs','prototype','manualVerificationRequired','disclaimer'])&&v.schemaVersion===1&&v.applicationId===row.applicationId&&positive(v.revision)&&positive(v.updatedAtMs)&&v.updatedAtMs>=row.updatedAtMs&&v.revision>=row.reviewRevision&&v.prototype===true&&v.manualVerificationRequired===true&&v.disclaimer===disclaimer);
    if(previous){
        check(outcomes.includes(outcome)&&v.status===outcome&&v.lockId===null&&v.lockExpiresAtMs===null&&v.revision===previous.revision+1&&v.updatedAtMs>=previous.updatedAtMs);
    }else{
        check(v.status==='under_review'&&uuid(v.lockId)&&positive(v.lockExpiresAtMs)&&v.lockExpiresAtMs===v.updatedAtMs+300000&&v.lockExpiresAtMs>now&&v.revision>=1);
        check(row.status!=='submitted_for_review'||v.revision>=1);
    }
    return v;
}
export function evidenceBlob(raw,row,docRef,now=Date.now()){
    check(exact(raw,['applicationId','metadata','contentBase64','prototype','manualVerificationRequired'])&&raw.applicationId===row.applicationId&&raw.prototype===true&&raw.manualVerificationRequired===true);
    const m=raw.metadata;
    check(exact(m,['serviceId','categoryId','documentTypeId','declaredDocumentType','configurationVersion','documentId','version','mimeType','sizeBytes','width','height','readyAtMs','expiresAtMs','manualVerificationRequired'])&&m.serviceId===row.serviceId&&m.categoryId===row.categoryId&&m.configurationVersion===row.configurationVersion&&m.documentId===docRef.documentId&&m.version===docRef.version&&m.documentTypeId===docRef.documentTypeId&&m.declaredDocumentType===docRef.documentTypeId&&m.mimeType==='image/jpeg'&&m.manualVerificationRequired===true);
    check([m.sizeBytes,m.width,m.height,m.readyAtMs,m.expiresAtMs].every(positive)&&m.sizeBytes>=5&&m.sizeBytes<=5*1024*1024&&m.width<=6000&&m.height<=6000&&m.width*m.height<=16000000&&m.readyAtMs<=m.expiresAtMs&&m.expiresAtMs>now);
    const encoded=raw.contentBase64;
    check(typeof encoded==='string'&&encoded.length===Math.ceil(m.sizeBytes/3)*4);
    const binary=atob(encoded);
    check(binary.length===m.sizeBytes&&btoa(binary)===encoded);
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    check(bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217);
    return {blob:new Blob([bytes],{type:'image/jpeg'}),width:m.width,height:m.height};
}
export function mountOfficerReview({doc,client,isActive,clock=Date.now,urls=URL,schedule=setTimeout,cancel=clearTimeout}){
    const ids=['reviewLoad','reviewNext','reviewSelect','reviewClaim','reviewDocument','reviewRead','reviewPreview','reviewOutcome','reviewAck','reviewComplete','reviewStatus','reviewResult'];
    const nodes=ids.map(id=>doc.getElementById(id));
    if(nodes.some(n=>!n))return ()=>{};
    const [load,next,select,claim,documentSelect,read,preview,outcome,ack,complete,status,result]=nodes;
    let rows=[],cursor=null,lease=null,busy=false,stopped=false,seen=new Set(),url=null,timer=null,epoch=0;
    const active=()=>!stopped&&isActive();
    const selected=()=>rows.find(r=>r.applicationId===select.value);
    const bound=()=>selected()?.documents.find(d=>d.documentId===documentSelect.value);
    const validLease=()=>lease&&selected()?.applicationId===lease.applicationId&&clock()<lease.lockExpiresAtMs;
    function clearPreview(){preview.replaceChildren();if(url!==null){urls.revokeObjectURL(url);url=null;}}
    function optionList(node,items,placeholder){node.replaceChildren();for(const [value,label] of [['',placeholder],...items]){const o=doc.createElement('option');o.value=value;o.textContent=label;node.append(o);}node.value='';}
    function clearLease(){epoch++;if(timer!==null)cancel(timer);timer=null;lease=null;seen.clear();ack.checked=false;outcome.value='';clearPreview();optionList(documentSelect,[],'Select evidence');result.textContent='';}
    function clearAll(){clearLease();rows=[];cursor=null;optionList(select,[],'Select application');}
    function render(){const locked=!active()||busy;load.disabled=locked;next.disabled=locked||cursor===null;select.disabled=locked||!rows.length;claim.disabled=locked||!canClaim(selected())||Boolean(validLease());documentSelect.disabled=locked||!validLease();read.disabled=locked||!validLease()||!bound();outcome.disabled=locked||!validLease()||seen.size!==2;ack.disabled=outcome.disabled;complete.disabled=locked||!validLease()||seen.size!==2||!outcomes.includes(outcome.value)||!ack.checked;}
    function stop(){stopped=true;clearAll();status.textContent='Session ended.';render();}
    function expire(){clearAll();status.textContent='Review lease expired. Reload the queue before continuing.';render();}
    async function perform(action){if(!active())return stop();if(busy)return;busy=true;render();try{await action();}catch{if(active()){clearAll();status.textContent='Review request not confirmed. Reload the queue to reconcile server state. No automatic retry.';}}finally{busy=false;if(!active())stop();else render();}}
    async function list(boundary){clearAll();status.textContent='Loading department applications...';const raw=await client.call('listDepartmentApplications',{limit:10,cursor:boundary});if(!active())return;const page=validateOfficerPage(raw,boundary);rows=page.items;cursor=page.nextCursor;optionList(select,rows.map(r=>[r.applicationId,r.applicationId+' — '+r.status+' — '+r.leaseAvailability+(r.boundEvidenceExpired?' — expired evidence':'')]),'Select application');status.textContent=rows.length?'Select an available application. Internal prototype only.':'No department applications on this page.';}
    load.addEventListener('click',()=>perform(()=>list(null)));
    next.addEventListener('click',()=>{if(cursor!==null)return perform(()=>list(cursor));});
    select.addEventListener('change',()=>{if(!active())return stop();if(busy)return;clearLease();render();});
    claim.addEventListener('click',()=>perform(async()=>{const row=selected();if(!canClaim(row)||validLease())return;clearLease();const generation=epoch;status.textContent='Claiming review...';const raw=await client.call('claimApplicationReview',{applicationId:row.applicationId});if(!active()||epoch!==generation||selected()!==row)return;lease=validateReview(raw,row,null,null,clock());optionList(documentSelect,row.documents.map(d=>[d.documentId,d.documentTypeId+' — version '+d.version]),'Select evidence');timer=schedule(expire,Math.max(0,lease.lockExpiresAtMs-clock()));timer?.unref?.();status.textContent='Review claimed. Inspect both bound evidence versions before recording an outcome.';result.textContent=disclaimer;}));
    documentSelect.addEventListener('change',()=>{if(!active())return stop();if(busy)return;clearPreview();ack.checked=false;render();});
    read.addEventListener('click',()=>perform(async()=>{const row=selected(),ref=bound(),current=lease,generation=epoch;if(!validLease()||!ref)return;clearPreview();ack.checked=false;status.textContent='Loading bound evidence...';const raw=await client.call('getApplicationReviewEvidence',{applicationId:row.applicationId,lockId:current.lockId,documentId:ref.documentId});if(!active()||epoch!==generation||lease!==current||!validLease()||bound()!==ref)return;const data=evidenceBlob(raw,row,ref,clock());const image=doc.createElement('img');image.alt='Synthetic '+ref.documentTypeId+' version '+ref.version;image.style.maxWidth='100%';image.style.height='auto';const created=urls.createObjectURL(data.blob);url=created;image.src=created;await image.decode();if(!active()||epoch!==generation||lease!==current||!validLease()||url!==created||bound()!==ref)return;check(image.naturalWidth===data.width&&image.naturalHeight===data.height);preview.append(image);seen.add(ref.documentId);status.textContent='Bound evidence displayed: '+seen.size+'/2. Manual inspection required.';}));
    outcome.addEventListener('change',()=>{if(!active())return stop();ack.checked=false;render();});
    ack.addEventListener('change',()=>{if(!active())return stop();render();});
    complete.addEventListener('click',()=>perform(async()=>{const row=selected(),current=lease,chosen=outcome.value,generation=epoch;if(!validLease()||seen.size!==2||!ack.checked||!outcomes.includes(chosen))return;clearPreview();status.textContent='Recording internal review outcome...';const raw=await client.call('completeApplicationReview',{applicationId:row.applicationId,lockId:current.lockId,outcome:chosen});if(!active()||epoch!==generation||lease!==current)return;const receipt=validateReview(raw,row,current,chosen,clock());clearAll();result.textContent=(receipt.status==='review_completed'?'Internal review completed':'Correction requested')+'. Application ID: '+receipt.applicationId+'. '+disclaimer;status.textContent='Server review outcome recorded. Reload department applications.';}));
    clearAll();render();return stop;
}
