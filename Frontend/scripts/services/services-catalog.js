// Read-only service discovery using the existing verified HARIMAGA client.
// No static government dataset, credentials, or official transaction claims.
const idOK = v => typeof v === 'string' && /^[a-z][a-z0-9_]{0,127}$/.test(v);
const localized = v => { const s=v?.en; if(typeof s!=='string'||!s.trim()||s.length>8000) throw Error('Invalid registry text'); return s; };
export function decodeServices(raw) {
    if(!Array.isArray(raw?.services)||raw.services.length>100) throw Error('Invalid registry response');
    const seen=new Set();
    return raw.services.map(s=>{
        if(!idOK(s?.serviceId)||seen.has(s.serviceId)||typeof s.configurationVersion!=='string'||!s.configurationVersion.trim()||s.configurationVersion.length>256||s.verificationStatus!=='unverified_prototype'||!['prototype_available','pending_scope_confirmation'].includes(s.availability)) throw Error('Invalid registry entry');
        seen.add(s.serviceId);
        return {id:s.serviceId,title:localized(s.title),description:localized(s.description),disclaimer:localized(s.disclaimer),available:s.availability==='prototype_available'};
    });
}
const citizen = s => s?.authenticated===true && typeof s.uid==='string' && Boolean(s.uid.trim()) && s.role==='citizen';
const same = (a,b) => citizen(a)&&citizen(b)&&a.uid===b.uid&&a.departmentId===b.departmentId;
export async function readCatalogue(client, active=()=>true) {
    const restored=await client.restoreSession();
    if(!active()||!same(restored,client.getSession())) throw Error('Verified citizen session required');
    const result=await client.call('listServices',{});
    if(!active()||!same(restored,client.getSession())) throw Error('Session ended');
    return decodeServices(result);
}
export function mountServiceDiscovery(doc=document, events=globalThis, loadClient=async()=> (await import('../../js/integration/page-bootstrap.mjs')).client) {
    const button=doc.getElementById('registryLoad'), grid=doc.getElementById('svcCatalogGrid'), status=doc.getElementById('registryStatus');
    if(!button||!grid||!status) return;
    let disposed=false,busy=false,used=false;
    const clear=()=>grid.replaceChildren();
    events.addEventListener?.('pagehide',()=>{disposed=true;clear();button.disabled=true;status.textContent='Session must be verified again.';});
    events.addEventListener?.('pageshow',e=>{if(e.persisted) events.location?.reload();});
    const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
    button.disabled=false;
    button.addEventListener('click',async()=>{
        if(disposed||busy||used) return;
        busy=true;used=true;button.disabled=true;clear();status.textContent='Checking verified citizen session and loading prototype registry…';
        try {
            const client=await loadClient();
            if(disposed)return;
            const entries=await readCatalogue(client,()=>!disposed);
            if(disposed)return;
            for(const entry of entries){
                const card=element('article','svc-card'); const body=element('div','svc-card-body');
                body.append(element('h3','',entry.title),element('p','',entry.description),element('p','',entry.disclaimer),element('p','',entry.available?'Prototype available':'Pending scope confirmation'));
                if(entry.available){const a=element('a','btn btn-primary btn-sm','Open citizen workspace');a.href=button.dataset.portal;body.append(a);}
                card.append(body);grid.append(card);
            }
            status.textContent=entries.length?`${entries.length} services returned by the prototype registry. Select the service in the citizen workspace to continue.`:'No services returned.';
        } catch {if(!disposed){clear();status.textContent='Registry unavailable or verified citizen session required. Sign in or reload this page. No services have been invented.';}}
        finally{busy=false;}
    });
}
if(typeof document!=='undefined') mountServiceDiscovery();
