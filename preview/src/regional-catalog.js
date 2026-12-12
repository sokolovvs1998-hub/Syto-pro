(function(root){
  'use strict';
  // Separate database: never migrate, clear or write user diary/storage databases.
  const DB='syto-regional-nutrition-v2', BASE='./catalog/regional-v2/';
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const finished=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('catalog transaction aborted'));t.onerror=()=>{};});
  const checksum=async bytes=>Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  const stable=value=>JSON.stringify(value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(stable(value[k]))])):Array.isArray(value)?value.map(x=>JSON.parse(stable(x))):value);
  const canonical=s=>root.SytoScan.canonical(s)?.padStart(14,'0');
  let database,opening,loading,active,lastError=null;
  const visible=new Map();
  function remember(p){
    if(!p)return p;
    visible.delete(p.id);visible.set(p.id,p);
    while(visible.size>500)visible.delete(visible.keys().next().value);
    return p;
  }
  async function open(){
    if(database)return database;
    opening??=new Promise((resolve,reject)=>{
      const r=root.indexedDB.open(DB,1);
      r.onupgradeneeded=()=>{
        const d=r.result,rows=d.createObjectStore('rows',{keyPath:['pack','id']});
        rows.createIndex('pack','pack');rows.createIndex('id','id');rows.createIndex('barcode','barcode');rows.createIndex('token','tokens',{multiEntry:true});
        d.createObjectStore('packages',{keyPath:'sha256'});d.createObjectStore('manifests',{keyPath:'version'});d.createObjectStore('control');
      };
      r.onsuccess=()=>{database=r.result;database.onversionchange=()=>{database.close();database=null;opening=null;};resolve(database);};
      r.onerror=()=>reject(r.error);
    }).catch(e=>{opening=null;throw e;});
    return opening;
  }
  async function read(store,key){const d=await open();return request(d.transaction(store).objectStore(store).get(key));}
  function validateManifest(m){
    if(m?.schema!==2||!/^[a-f0-9]{64}$/.test(m.version)||!Number.isSafeInteger(m.count)||m.count<0||m.count>1000000||!Array.isArray(m.packages)||m.packages.length>4096||!Array.isArray(m.sources))throw Error('catalog manifest');
    const names=new Set(),keys=new Set();let total=0;
    for(const p of m.packages){
      if(!/^[a-f0-9]{64}$/.test(p.sha256)||p.file!=='pack-'+p.sha256+'.json'||!Number.isInteger(p.count)||p.count<1||p.count>1000||!Number.isInteger(p.bytes)||p.bytes<2||p.bytes>8000000||names.has(p.file)||keys.has(p.key))throw Error('catalog package descriptor');
      names.add(p.file);keys.add(p.key);total+=p.count;
    }
    if(total!==m.count)throw Error('catalog total');
    return m;
  }
  function adapt(p){
    if(!p||typeof p.id!=='string'||p.id.length>150||!p.id||typeof p.name!=='string'||!p.name.trim()||p.name.length>120||typeof p.brand!=='string'||!['g','ml'].includes(p.unit)||!Array.isArray(p.market)||!p.market.length||!p.sourceUrl?.startsWith('https://')||!p.license||!p.sourceKey||!p.permissionEvidence)throw Error('catalog identity');
    if(!['k','p','f','c'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=(k==='k'?1000:100))||p.fib!==null&&(!Number.isFinite(p.fib)||p.fib<0||p.fib>100)||!root.SytoFoodDetail.validExtras(p.extras)||!root.SytoFoodDetail.validMeasures(p.portions))throw Error('catalog nutrition');
    if(p.unit==='g'&&p.p+p.f+p.c>100.5||Math.abs(p.k-4*p.p-9*p.f-4*p.c-2*(p.fib||0))>Math.max(25,p.k*.2))throw Error('catalog consistency');
    if(p.barcode&&canonical(p.barcode)!==p.barcode)throw Error('catalog barcode');
    return {...p,category23:p.category23==='unclassified'?root.SytoBrands.classify(p.name,p.brand,p.categoryTags):p.category23,
      syn:root.SytoBrands.brandAliases(p.brand)+' '+p.brand+' '+(p.barcode||'')};
  }
  async function downloadPackage(p){
    const existing=await read('packages',p.sha256);
    if(existing?.count===p.count)return;
    const response=await fetch(BASE+p.file);
    if(!response.ok)throw Error('catalog package unavailable');
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==p.bytes||await checksum(bytes)!==p.sha256)throw Error('catalog checksum');
    const rows=JSON.parse(new TextDecoder().decode(bytes));
    if(!Array.isArray(rows)||rows.length!==p.count)throw Error('catalog package count');
    const ids=new Set(),codes=new Set();
    const records=rows.map(raw=>{
      const product=adapt(raw);
      if(ids.has(product.id)||(product.barcode&&codes.has(product.barcode)))throw Error('catalog duplicate');
      ids.add(product.id);codes.add(product.barcode);
      return {pack:p.sha256,id:product.id,barcode:product.barcode||undefined,
        tokens:[...new Set(normalize(product.name+' '+product.brand+' '+product.syn).split(' ').filter(Boolean))],product};
    });
    const d=await open(),t=d.transaction(['rows','packages'],'readwrite'),done=finished(t);
    for(const row of records)t.objectStore('rows').put(row);
    t.objectStore('packages').put({sha256:p.sha256,count:p.count});await done;
  }
  // Verify identities across shards on disk. Bounded cursor memory; no 300k Map.
  async function verifyIdentities(m){
    const d=await open(),allowed=new Set(m.packages.map(p=>p.sha256));
    for(const index of ['id','barcode']){
      await new Promise((resolve,reject)=>{
        const t=d.transaction('rows'),r=t.objectStore('rows').index(index).openKeyCursor();
        let previous;
        r.onerror=()=>reject(r.error);
        r.onsuccess=()=>{
          const c=r.result;if(!c){resolve();return;}
          if(allowed.has(c.primaryKey[0])){
            if(c.key===previous){reject(Error('cross-package duplicate '+index));return;}
            previous=c.key;
          }
          c.continue();
        };
      });
    }
  }
  async function activate(m){
    const d=await open(),t=d.transaction(['manifests','control'],'readwrite'),done=finished(t),control=t.objectStore('control');
    const r=control.get('active');
    r.onsuccess=()=>{
      if(r.result&&r.result!==m.version)control.put(r.result,'previous');
      t.objectStore('manifests').put(m);control.put(m.version,'active');
    };
    await done;active=m;visible.clear();
  }
  async function collectGarbage(){
    const previous=await read('control','previous'),prior=previous?await read('manifests',previous):null;
    const keep=new Set([...(active?.packages||[]),...(prior?.packages||[])].map(p=>p.sha256));
    const d=await open(),t=d.transaction(['rows','packages'],'readwrite'),done=finished(t);
    const r=t.objectStore('packages').openCursor();
    r.onsuccess=()=>{
      const c=r.result;if(!c)return;
      if(!keep.has(c.key)){
        const rows=t.objectStore('rows').index('pack').openKeyCursor(root.IDBKeyRange.only(c.key));
        rows.onsuccess=()=>{const item=rows.result;if(item){t.objectStore('rows').delete(item.primaryKey);item.continue();}};
        c.delete();
      }
      c.continue();
    };
    await done;
  }
  async function install(m){
    validateManifest(m);
    const {version,...body}=m;
    if(await checksum(new TextEncoder().encode(stable(body)))!==version)throw Error('catalog manifest checksum');
    let completed=0;
    for(const p of m.packages){
      await downloadPackage(p);completed+=p.count;
      if(root.CustomEvent&&root.dispatchEvent)root.dispatchEvent(new CustomEvent('syto-catalog-progress',{detail:{completed,total:m.count}}));
    }
    await verifyIdentities(m);
    await activate(m);
    // Cleanup failure must not invalidate an already committed activation.
    try{await collectGarbage();}catch(error){lastError=error.message;}
    return m;
  }
  async function load(){
    if(active){
      const version=await read('control','active');
      if(version!==active.version){active=await read('manifests',version);visible.clear();}
      return active;
    }
    loading??=(async()=>{
      const old=await read('control','active');
      const previous=old?await read('manifests',old):null;
      try{
        const response=await fetch(BASE+'manifest.json');
        if(!response.ok)throw Error('catalog manifest unavailable');
        const m=validateManifest(await response.json());
        if(previous&&(m.version===previous.version||m.version===await read('control','declined'))){active=previous;return active;}
        const update=()=>install(m);
        // Serializes installers in multiple windows without touching user storage.
        return await (root.navigator?.locks?root.navigator.locks.request(DB,update):update());
      }catch(error){lastError=error.message;if(previous){active=previous;return active;}throw error;}
    })().catch(e=>{loading=null;throw e;});
    return loading;
  }
  async function rollback(){
    const previous=await read('control','previous'),m=previous?await read('manifests',previous):null;
    if(!m)throw Error('no previous catalog');
    const current=await read('control','active');
    await activate(m);
    const d=await open(),t=d.transaction('control','readwrite'),done=finished(t);t.objectStore('control').put(current,'declined');await done;
    return m;
  }
  async function lookupIndex(index,key){
    const m=await load(),allowed=new Set(m.packages.map(p=>p.sha256)),d=await open();
    return new Promise((resolve,reject)=>{
      const r=d.transaction('rows').objectStore('rows').index(index).openCursor(root.IDBKeyRange.only(key));
      r.onerror=()=>reject(r.error);r.onsuccess=()=>{
        const c=r.result;if(!c){resolve(undefined);return;}
        if(allowed.has(c.value.pack)){resolve(remember(c.value.product));return;}c.continue();
      };
    });
  }
  async function lookup(code){const key=canonical(code);return key?lookupIndex('barcode',key):undefined;}
  async function get(id){return lookupIndex('id',id);}
  const percent=s=>[...String(s).matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map(m=>Number(m[1].replace(',','.')));
  async function search(query,options={}){
    const m=await load(),allowed=new Set(m.packages.map(p=>p.sha256)),d=await open();
    const q=normalize(query).slice(0,120),code=/^\d{8,14}$/.test(q)?canonical(q):null;
    const limit=Math.min(100,Math.max(1,options.limit||40)),favorite=options.favorite||new Set(),recent=options.recent||new Map(),frequency=options.frequency||new Map();
    const percentages=percent(query),tokens=normalize(percentages.length?String(query).replace(/\d+(?:[.,]\d+)?\s*%/g,' '):query).slice(0,120).split(' ').filter(Boolean);
    const expansions=tokens.map(t=>root.SytoSearch?.variants(t)||[t]);
    const hits=[];let scanned=0,truncated=false;
    const maxCandidates=400;
    const accept=p=>{
      if(options.exclude===p.id||options.category&&options.category!=='all'&&options.category!==p.category23||options.mode==='fav'&&!favorite.has(p.id)||options.mode==='recent'&&!recent.has(p.id)||options.mode==='frequent'&&!frequency.has(p.id))return;
      if(percentages.length&&!percentages.every(n=>percent(p.name).includes(n)))return;
      const name=normalize(p.name),words=normalize(p.name+' '+p.brand+' '+p.syn).split(' ');
      if(!code&&!expansions.every(group=>group.some(token=>words.some(w=>w.startsWith(token)))))return;
      const score=(name===q?160:name.startsWith(q)?50:0)+(p.market.includes('en:russia')?16:12)+(favorite.has(p.id)?8:0)+Math.min(7,frequency.get(p.id)||0)+(recent.has(p.id)?3:0);
      hits.push({p,score});hits.sort((a,b)=>b.score-a.score||a.p.name.localeCompare(b.p.name,'ru')||a.p.id.localeCompare(b.p.id));
      if(hits.length>limit)hits.pop();
    };
    if(code){const p=await lookup(code);if(p)accept(p);}
    else if(options.mode&&options.mode!=='all'){
      const ids=options.mode==='fav'?[...favorite]:options.mode==='recent'?[...recent.keys()]:[...frequency.keys()];
      for(const id of ids){const p=await get(id);if(p)accept(p);}
    }else{
      let ranges=[];
      if(tokens.length){
        // Counting every match scans a large IndexedDB range on common words.
        // Prefer the most specific typed token; intersect the rest in memory.
        const groups=expansions.map((group,i)=>{
          const unique=[...new Set(group)].filter((s,i,a)=>!a.some((p,j)=>i!==j&&s.startsWith(p)));
          const bounds=unique.map(t=>root.IDBKeyRange.bound(t,t+'\uffff'));
          return {bounds,length:tokens[i].length};
        });
        ranges=groups.sort((a,b)=>b.length-a.length)[0].bounds;
      }else ranges=[null];
      const seen=new Set();
      const consider=row=>{
        if(!allowed.has(row.pack)||seen.has(row.id))return;
        seen.add(row.id);scanned++;accept(row.product);
      };
      for(const range of ranges){
        if(truncated||!q&&hits.length>=limit)break;
        const budget=Math.min(maxCandidates-scanned,q?maxCandidates:limit);
        if(budget<=0){truncated=true;break;}
        const store=d.transaction('rows').objectStore('rows');
        const rows=await request(range?store.index('token').getAll(range,budget):store.getAll(undefined,budget));
        const before=scanned;
        for(const row of rows)consider(row);
        // Old versions remain on disk for rollback. If a whole batch belongs
        // to an old pack, advance a cursor until current-version rows appear.
        if(rows.length===budget&&scanned===before){
          await new Promise((resolve,reject)=>{
            let raw=0;
            const cursorStore=d.transaction('rows').objectStore('rows');
            const r=range?cursorStore.index('token').openCursor(range):cursorStore.openCursor();
            r.onerror=()=>reject(r.error);
            r.onsuccess=()=>{
              const cursor=r.result;
              if(!cursor||scanned>=maxCandidates||raw++>=10000||!q&&hits.length>=limit){resolve();return;}
              consider(cursor.value);cursor.continue();
            };
          });
        }
        if(rows.length===budget&&q)truncated=true;
      }
    }
    return {items:hits.map(h=>remember(h.p)),approximate:false,scanned,truncated};
  }
  root.SytoRegional={load,install,search,lookup,get,rollback,validateManifest,adapt,
    cached:id=>visible.get(id),status:()=>({version:active?.version,count:active?.count||0,error:lastError,cached:visible.size}),
    close(){database?.close();database=null;opening=null;loading=null;active=null;visible.clear();}};
})(globalThis);
