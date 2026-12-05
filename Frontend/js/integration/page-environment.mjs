// Select the environment by exact origin, never by query, storage or role.
const HOSTED_ORIGIN = 'https://harimaga-ai-2026.vercel.app';
export function pageMode(origin) {
    let u; try { u = new URL(origin); } catch { return null; }
    if (u.origin !== origin || u.username || u.password) return null;
    if (u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname)) return 'local';
    if (origin === HOSTED_ORIGIN) return 'hosted';
    return null;
}
const exact = (v,keys) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype && Object.keys(v).length === keys.length && keys.every(k=>Object.hasOwn(v,k));
export function validatePublicConfig(raw, origin) {
    if (pageMode(origin)!=='hosted' || !exact(raw,['schemaVersion','origin','firebaseConfig','appCheckSiteKey']) || raw.schemaVersion!==2 || raw.origin!==origin) throw Error('Hosted configuration unavailable.');
    const c=raw.firebaseConfig;
    if(!exact(c,['apiKey','projectId','authDomain','appId']) || c.projectId!=='harimaga-ai-2026' || c.authDomain!=='harimaga-ai-2026.firebaseapp.com' || typeof c.apiKey!=='string' || !/^[A-Za-z0-9_-]{20,200}$/.test(c.apiKey) || c.appId!=='1:264621065156:web:1c87e71e5b25a9246f9a91' || typeof raw.appCheckSiteKey!=='string' || !/^[A-Za-z0-9_-]{20,200}$/.test(raw.appCheckSiteKey)) throw Error('Hosted configuration unavailable.');
    return Object.freeze({firebaseConfig:Object.freeze({...c}),appCheckSiteKey:raw.appCheckSiteKey});
}
export async function readPublicConfig(origin, fetchImpl=globalThis.fetch) {
    if(pageMode(origin)!=='hosted') throw Error('Hosted configuration unavailable.');
    const target=origin+'/harimaga-public-config.json';
    const controller=new AbortController(); let timer,reader;
    try {
        const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Hosted configuration unavailable.'));},5000);});
        const operation=(async()=>{
            const r=await fetchImpl(target,{method:'GET',mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});
            if(r.status!==200||r.redirected||(r.url&&r.url!==target)||!/^application\/json(?:;\s*charset=utf-8)?$/i.test(r.headers.get('content-type')??'')||!r.body) throw Error();
            reader=r.body.getReader(); let size=0,count=0;const chunks=[];
            for(;;){const v=await reader.read();if(v.done)break;if(!(v.value instanceof Uint8Array)||++count>128||(size+=v.value.length)>4096)throw Error();chunks.push(v.value);}
            const b=new Uint8Array(size);let offset=0;for(const chunk of chunks){b.set(chunk,offset);offset+=chunk.length;}
            return validatePublicConfig(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b)),origin);
        })();
        return await Promise.race([operation,deadline]);
    }catch{throw Error('Hosted configuration unavailable.');}
    finally{clearTimeout(timer);controller.abort();try{if(reader)void reader.cancel().catch(()=>{});}catch{}try{reader?.releaseLock();}catch{}}
}
