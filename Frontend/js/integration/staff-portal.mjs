// Hosted-only staff workflow. The server remains the authority for every action.
import {pageMode} from './page-environment.mjs';
const departments=['immigration_emigration','registrar_general','motor_traffic'];
const operations=['inviteStaff','approveStaff','activateStaff','revokeStaff','revokeBootstrapAdministrator'];
const validUid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.exec(v)?.[0]===v&&!/^__.*__$/.test(v);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const roleOk=(role,dept)=>role==='admin'?dept===null:role==='officer'&&departments.includes(dept);
const validSession=s=>s?.authenticated===true&&validUid(s.uid)&&['citizen','admin'].includes(s.role)&&s.departmentId===null;
const same=(a,b)=>validSession(a)&&validSession(b)&&a.uid===b.uid&&a.role===b.role;
export function staffPayload(operation,uid,role,department,actor,confirmed){
    if(!validSession(actor)||confirmed!==true)throw Error('Action not confirmed.');
    if(operation==='acceptStaffInvitation'&&actor.role==='citizen')return {};
    if(actor.role!=='admin'||!operations.includes(operation)||!validUid(uid)||uid===actor.uid)throw Error('Invalid staff action.');
    if(operation==='inviteStaff'){
        const departmentId=role==='admin'?null:department;
        if(!roleOk(role,departmentId))throw Error('Invalid role or department.');
        return {applicantUid:uid,role,departmentId};
    }
    return {applicantUid:uid};
}
export function staffResult(operation,raw,payload){
    if(['inviteStaff','acceptStaffInvitation','approveStaff'].includes(operation)){
        const status={inviteStaff:'invited',acceptStaffInvitation:'accepted',approveStaff:'approved'}[operation];
        if(!exact(raw,['status','role','departmentId','expiresAtMs','privilegesGranted'])||raw.status!==status||!roleOk(raw.role,raw.departmentId)||!Number.isSafeInteger(raw.expiresAtMs)||raw.expiresAtMs<=0||raw.privilegesGranted!==false||(operation==='inviteStaff'&&(raw.role!==payload.role||raw.departmentId!==payload.departmentId)))throw Error('Invalid staff response.');
        const detail=raw.role==='officer'?' — '+raw.departmentId.replaceAll('_',' '):'';
        return `${status==='invited'?'Invitation recorded.':status==='accepted'?'Invitation accepted.':'Independent approval recorded.'} Proposed role: ${raw.role}${detail}. Privileges are not granted. ${status==='invited'?'Applicant must accept, then a different administrator must approve.':status==='accepted'?'A different administrator must approve and activate.':'The recorded approver must activate separately.'}`;
    }
    if(operation==='activateStaff'){
        if(!exact(raw,['status','role','departmentId','authorizationVersion','requiresFreshSignIn'])||raw.status!=='active'||!roleOk(raw.role,raw.role==='admin'?raw.departmentId:typeof raw.departmentId==='string'&&raw.departmentId.startsWith('department_')?raw.departmentId.slice(11):undefined)||raw.authorizationVersion!==1||raw.requiresFreshSignIn!==true)throw Error('Invalid staff response.');
        return 'Staff access activated by the server. The applicant must sign out and sign in again.';
    }
    if(['revokeStaff','revokeBootstrapAdministrator'].includes(operation)){
        if(!exact(raw,['status','authorizationVersion','tokenRevocationConfirmed'])||raw.status!=='revoked'||raw.authorizationVersion!==2||typeof raw.tokenRevocationConfirmed!=='boolean')throw Error('Invalid staff response.');
        return raw.tokenRevocationConfirmed?'Staff grant revoked; session revocation confirmed.':'Staff grant revoked; session revocation not confirmed. Contact the maintenance operator.';
    }
    throw Error('Invalid staff response.');
}
export async function mountStaffPortal({doc=document,origin=location.origin,loadClient=async()=>(await import('./page-bootstrap.mjs')).client,events=globalThis,navigate=url=>location.replace(url),reload=()=>location.reload()}={}){
    const ids=['staffStatus','staffAdmin','staffCitizen','staffUid','staffTarget','staffOperation','staffRole','staffDepartment','staffConfirm','staffExecute','staffConsent','staffAccept','staffLogout','staffBack','staffResult'];
    const n=Object.fromEntries(ids.map(id=>[id,doc.getElementById(id)]));
    if(ids.some(id=>!n[id]))return;
    let client,session=null,busy=true,disposed=false,locked=false;
    const active=()=>!disposed&&!locked&&same(session,client?.getSession());
    function render(){
        const ok=active(),admin=ok&&session.role==='admin',citizen=ok&&session.role==='citizen',invite=n.staffOperation.value==='inviteStaff';
        n.staffAdmin.hidden=!admin;n.staffCitizen.hidden=!citizen;n.staffUid.textContent=citizen?session.uid:'';
        for(const node of [n.staffTarget,n.staffOperation,n.staffConfirm])node.disabled=!admin||busy;
        n.staffRole.disabled=!admin||busy||!invite;n.staffDepartment.disabled=!admin||busy||!invite||n.staffRole.value!=='officer';
        n.staffExecute.disabled=!admin||busy||!n.staffConfirm.checked;
        n.staffConsent.disabled=!citizen||busy;n.staffAccept.disabled=!citizen||busy||!n.staffConsent.checked;
        n.staffLogout.disabled=!ok||busy;n.staffBack.hidden=ok;
    }
    function clear(){n.staffTarget.value='';n.staffConfirm.checked=false;n.staffConsent.checked=false;n.staffResult.textContent='';}
    function fence(message){locked=true;session=null;clear();n.staffStatus.textContent=message;render();}
    function changed(){n.staffConfirm.checked=false;n.staffResult.textContent='';render();}
    for(const node of [n.staffTarget,n.staffOperation,n.staffRole,n.staffDepartment]){node.addEventListener('input',changed);node.addEventListener('change',changed);}
    n.staffConfirm.addEventListener('change',render);n.staffConsent.addEventListener('change',render);
    async function execute(operation){
        if(busy||!active())return;
        let payload;
        try{payload=staffPayload(operation,n.staffTarget.value.trim(),n.staffRole.value,n.staffDepartment.value,session,operation==='acceptStaffInvitation'?n.staffConsent.checked:n.staffConfirm.checked);}
        catch{n.staffResult.textContent='Check the target, role, department and explicit confirmation.';return;}
        busy=true;n.staffConfirm.checked=false;n.staffConsent.checked=false;n.staffResult.textContent='Submitting confirmed action...';render();
        try{const raw=await client.call(operation,payload);if(!active())return fence('Session changed. Sign in again.');n.staffResult.textContent=staffResult(operation,raw,payload);}
        catch{if(!active())return fence('Session ended. Sign in again.');n.staffResult.textContent='Action not confirmed. Check with the administrator before attempting another action. No automatic retry.';}
        finally{busy=false;render();}
    }
    n.staffExecute.addEventListener('click',()=>execute(n.staffOperation.value));n.staffAccept.addEventListener('click',()=>execute('acceptStaffInvitation'));
    n.staffLogout.addEventListener('click',async()=>{if(busy||!active())return;busy=true;fence('Signing out...');try{await client.signOut();if(client.getSession())throw Error();if(!disposed)navigate('../authentication/signin.html');}catch{if(!disposed){fence('Sign-out not confirmed. Reload the page.');n.staffBack.hidden=true;}}});
    events.addEventListener?.('pagehide',()=>{disposed=true;fence('Session must be reverified.');});
    events.addEventListener?.('pageshow',e=>{if(e.persisted)reload();});
    clear();render();n.staffStatus.textContent='Checking hosted account...';
    try{if(pageMode(origin)!=='hosted')throw Error();client=await loadClient();const restored=await client.restoreSession();if(disposed)return;if(!same(restored,client.getSession()))throw Error();session=client.getSession();busy=false;n.staffStatus.textContent=session.role==='admin'?'Verified administrator session. Independent approval is mandatory.':'Verified citizen session. Invitation acceptance does not grant privileges.';render();}
    catch{if(!disposed)fence('Staff access unavailable. Sign in with an authorized hosted account.');}
}
if(typeof document!=='undefined'&&document.getElementById('staffStatus'))void mountStaffPortal();
