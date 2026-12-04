// Local prototype, read-only citizen tracking. No client-side authority.
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const int = v => Number.isSafeInteger(v) && v > 0;
const exact = (v, keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const statuses = ['submitted_for_review','under_review','review_completed','correction_requested'];
const labels = ['Submitted for internal review','Under internal review','Internal review completed','Correction requested'];
const label = v => labels[statuses.indexOf(v)];
const languages = ['en','si','ta'];
const disclaimer = 'Internal prototype status only. Not government approval.';
const notices = {en:'Prototype notifications only. Not government approval.',si:'ආදර්ශ දැනුම්දීම් පමණි. නිල රජයේ අනුමැතියක් නොවේ.',ta:'மாதிரி அறிவிப்புகள் மட்டுமே. அரசாங்க ஒப்புதல் அல்ல.'};
const keys = ['schemaVersion','applicationId','serviceId','categoryId','configurationVersion','verificationStatus','status','submittedAtMs','updatedAtMs','reviewRevision','documents','prototype','manualVerificationRequired','disclaimer'];
function requireValid(ok) { if (!ok) throw new Error('Invalid tracking response'); }
function summary(v, detail = false) {
    requireValid(exact(v, detail ? [...keys,'milestones'] : keys) && v.schemaVersion === 1 && uuid(v.applicationId) && v.serviceId === 'passport_service' && v.categoryId === 'new_passport' && typeof v.configurationVersion === 'string' && /^prototype-v[1-9][0-9]{0,8}$/.test(v.configurationVersion) && v.verificationStatus === 'unverified_prototype' && statuses.includes(v.status) && int(v.submittedAtMs) && int(v.updatedAtMs) && v.updatedAtMs >= v.submittedAtMs && v.prototype === true && v.manualVerificationRequired === true && v.disclaimer === disclaimer && Array.isArray(v.documents) && v.documents.length === 2);
    requireValid(Number.isSafeInteger(v.reviewRevision) && (v.status === statuses[0] ? v.reviewRevision === 0 && v.updatedAtMs === v.submittedAtMs : v.status === statuses[1] ? v.reviewRevision >= 1 : v.reviewRevision >= 2));
    for (const [i,d] of v.documents.entries()) requireValid(exact(d,['documentId','version','documentTypeId']) && uuid(d.documentId) && int(d.version) && d.documentTypeId === ['national_identity_card','birth_certificate'][i]);
    requireValid(v.documents[0].documentId !== v.documents[1].documentId);
    if (detail) {
        const expected = v.status === statuses[0] ? [statuses[0]] : v.status === statuses[1] ? statuses.slice(0,2) : [statuses[0],statuses[1],v.status];
        requireValid(Array.isArray(v.milestones) && v.milestones.length === expected.length);
        let time = v.submittedAtMs;
        for (const [i,m] of v.milestones.entries()) { requireValid(exact(m,['status','occurredAtMs']) && m.status === expected[i] && int(m.occurredAtMs) && m.occurredAtMs >= time && (i !== 0 || m.occurredAtMs === v.submittedAtMs)); time = m.occurredAtMs; }
        // A reclaimed under-review lease updates the record, not its first public milestone.
        requireValid(v.status === statuses[1] && v.reviewRevision > 1 ? time <= v.updatedAtMs : time === v.updatedAtMs);
    }
    return v;
}
export function validatePage(v, cursor) {
    requireValid(exact(v,['schemaVersion','items','nextCursor','prototype']) && v.schemaVersion === 1 && v.prototype === true && Array.isArray(v.items) && v.items.length <= 10);
    let previous = cursor;
    for (const item of v.items) { summary(item); requireValid(previous === null || item.applicationId > previous); previous = item.applicationId; }
    requireValid(v.nextCursor === null || (v.items.length === 10 && v.nextCursor === previous && uuid(v.nextCursor)));
    return v;
}
export function validateDetail(v,id) { summary(v,true); requireValid(v.applicationId === id); return v; }
export function validateNotices(v, detail, language) {
    requireValid(exact(v,['schemaVersion','applicationId','language','items','prototype','manualVerificationRequired','disclaimer']) && v.schemaVersion === 1 && v.applicationId === detail.applicationId && v.language === language && languages.includes(language) && v.prototype === true && v.manualVerificationRequired === true && v.disclaimer === notices[language] && Array.isArray(v.items) && v.items.length === detail.milestones.length);
    for (const [i,n] of v.items.entries()) { const m = detail.milestones[i]; requireValid(exact(n,['notificationId','applicationId','status','occurredAtMs','title','message']) && n.applicationId === detail.applicationId && n.notificationId === detail.applicationId + ':' + m.status && n.status === m.status && n.occurredAtMs === m.occurredAtMs && typeof n.title === 'string' && n.title.trim().length > 0 && n.title.length <= 200 && typeof n.message === 'string' && n.message.trim().length > 0 && n.message.length <= 500); }
    return v;
}
export function mountTracking({doc,client,isActive}) {
    const ids = ['trackingLoad','trackingNext','trackingSelect','trackingDetail','trackingLanguage','trackingNotify','trackingStatus','trackingResult','trackingNotices'];
    const nodes = ids.map(id => doc.getElementById(id));
    if (nodes.some(n=>!n)) return () => {};
    const [load,next,select,read,language,notify,status,result,messages] = nodes;
    let busy = false, stopped = false, rows = [], cursor = null, detail = null;
    const active = () => !stopped && isActive();
    const selected = () => rows.find(r => r.applicationId === select.value);
    function clearDetail() { detail = null; result.textContent = ''; messages.textContent = ''; }
    function options() { select.replaceChildren(); const placeholder = doc.createElement('option'); placeholder.value = ''; placeholder.textContent = 'Select application'; select.append(placeholder); for (const r of rows) { const o = doc.createElement('option'); o.value = r.applicationId; o.textContent = r.applicationId + ' — ' + label(r.status); select.append(o); } select.value = ''; }
    function clear() { rows = []; cursor = null; clearDetail(); options(); }
    function render() { const locked = !active() || busy; load.disabled = locked; next.disabled = locked || cursor === null; select.disabled = locked || !rows.length; read.disabled = locked || !selected(); language.disabled = locked || !detail; notify.disabled = locked || !detail || detail.applicationId !== select.value || !languages.includes(language.value); }
    function stop() { stopped = true; clear(); status.textContent = 'Session ended.'; render(); }
    async function perform(action) { if (!active()) { stop(); return; } if (busy) return; busy = true; render(); try { await action(); } catch { if (active()) { clear(); status.textContent = 'Tracking request not confirmed. Reload applications to try again.'; } } finally { busy = false; if (!active()) stop(); else render(); } }
    async function list(boundary) { clear(); status.textContent = 'Loading applications...'; const response = await client.call('listMyApplications',{limit:10,cursor:boundary}); if (!active()) return; const page = validatePage(response,boundary); rows = page.items; cursor = page.nextCursor; options(); status.textContent = rows.length ? 'Choose an application to view current status. Internal prototype only.' : 'No applications on this page.'; }
    load.addEventListener('click',()=>perform(()=>list(null)));
    next.addEventListener('click',()=>{if(cursor!==null) return perform(()=>list(cursor));});
    select.addEventListener('change',()=>{if(!active()) return stop(); clearDetail(); render();});
    language.addEventListener('change',()=>{if(!active()) return stop(); messages.textContent = ''; render();});
    read.addEventListener('click',()=>perform(async()=>{const row = selected(); clearDetail(); if(!row) return; const id = row.applicationId; status.textContent = 'Loading application status...'; const raw = await client.call('getMyApplicationStatus',{applicationId:id}); if(!active() || select.value!==id) return; detail=validateDetail(raw,id); requireValid(detail.submittedAtMs===row.submittedAtMs && JSON.stringify(detail.documents.map(d=>[d.documentId,d.version,d.documentTypeId]))===JSON.stringify(row.documents.map(d=>[d.documentId,d.version,d.documentTypeId]))); result.textContent = label(detail.status) + '. Application ID: ' + id + '. NIC version ' + detail.documents[0].version + '; birth certificate version ' + detail.documents[1].version + '. Milestones: ' + detail.milestones.map(m=>label(m.status)).join(' → ') + '. Manual verification required. ' + disclaimer; status.textContent = 'Server application status returned.'; }));
    notify.addEventListener('click',()=>perform(async()=>{messages.textContent=''; const current=detail, lang=language.value; if(!current || current.applicationId!==select.value || !languages.includes(lang)) return; status.textContent='Loading milestone notifications...'; const raw=await client.call('getMyApplicationNotifications',{applicationId:current.applicationId,language:lang}); if(!active() || detail!==current || select.value!==current.applicationId || language.value!==lang) return; const value=validateNotices(raw,current,lang); messages.textContent=value.items.map(n=>n.title+': '+n.message).join('\n')+'\n'+value.disclaimer; status.textContent='Server notifications returned.'; }));
    clear(); render(); return stop;
}
