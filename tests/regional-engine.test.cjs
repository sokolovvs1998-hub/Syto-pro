const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {indexedDB,IDBKeyRange}=require('fake-indexeddb');
global.indexedDB=indexedDB;global.IDBKeyRange=IDBKeyRange;
require('../preview/src/catalog-data.js');require('../preview/src/catalog.js');require('../preview/src/scan.js');require('../preview/src/food-detail.js');require('../preview/src/catalog-brands.js');require('../preview/src/catalog-search.js');require('../preview/src/regional-catalog.js');
const R=global.SytoRegional,root=path.join(__dirname,'../preview/catalog/regional-v2');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))),downloads=[];
const data=new Map(fs.readdirSync(root).filter(n=>n.endsWith('.json')).map(n=>[n,fs.readFileSync(path.join(root,n))]));
global.fetch=async url=>{const file=url.split('/').at(-1);downloads.push(file);if(!data.has(file))return new Response('',{status:404});return new Response(data.get(file));};
const samples=manifest.packages.flatMap(p=>JSON.parse(data.get(p.file))),sample=samples.find(p=>/творог/i.test(p.name))||samples[0];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function pack(rows,key='fixture') {const bytes=Buffer.from(JSON.stringify(rows)),hash=sha(bytes),file='pack-'+hash+'.json';data.set(file,bytes);return {key,file,sha256:hash,count:rows.length,bytes:bytes.length};}
const stable=v=>JSON.stringify(v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(stable(v[k]))])):Array.isArray(v)?v.map(x=>JSON.parse(stable(x))):v);
function version(packages){const {version,...body}=manifest;const next={...body,count:packages.reduce((a,p)=>a+p.count,0),packages};return {...next,version:sha(stable(next))};}
test('regional catalog lifecycle, search, safety and offline operation',async t=>{
 await t.test('installs actual package automatically; all identities resolve without loading catalog into UI',async()=>{
  const m=await R.load();assert.equal(m.count,856);assert.equal(R.status().cached,0);
  const p=await R.lookup(sample.barcode);assert.equal(p.id,sample.id);assert.equal(R.cached(p.id).k,p.k);
  assert.equal((await R.get(p.id)).unit,p.unit);
  const result=await R.search(sample.name,{limit:40});assert.ok(result.items.some(x=>x.id===sample.id));
  assert.ok(R.status().cached<=500);
 });
 await t.test('all shipped cards pass application nutrient and portion validators',()=>{
  for(const p of samples){const a=R.adapt(p);assert.ok(SytoFoodDetail.validExtras(a.extras));assert.ok(SytoFoodDetail.validMeasures(a.portions));}
 });
 await t.test('favorites, explicit percentage and exact barcode are respected',async()=>{
  assert.deepEqual((await R.search('',{mode:'fav',favorite:new Set([sample.id])})).items.map(p=>p.id),[sample.id]);
  assert.equal((await R.search(sample.barcode)).items[0].id,sample.id);
  assert.equal((await R.search(sample.barcode,{exclude:sample.id})).items.length,0);
  const found=await R.search('творог 5%');for(const p of found.items)assert.match(p.name,/(?:^|\D)5\s*%/);
 });
 await t.test('restart works offline and retains original ids',async()=>{
  const fetch=global.fetch;R.close();global.fetch=async()=>{throw Error('offline');};
  assert.equal((await R.lookup(sample.barcode)).id,sample.id);global.fetch=fetch;
 });
 await t.test('bad package cannot change active version',async()=>{
  const p=pack([{...sample,id:'fixture-corrupt'}]);data.set(p.file,Buffer.from('[]'));
  await assert.rejects(R.install(version([p])),/checksum/);assert.equal(R.status().version,manifest.version);
 });
 await t.test('cross-package identity collisions cannot activate',async()=>{
  const a=pack([{...sample,id:'collision-a'}],'a'),b=pack([{...sample,id:'collision-b'}],'b');
  await assert.rejects(R.install(version([a,b])),/duplicate/);assert.equal(R.status().version,manifest.version);
 });
 await t.test('broad search bounds inspected rows and requests a narrower query',async()=>{
  const rows=Array.from({length:500},(_,i)=>({...sample,id:'bounded-'+i,name:'Творог позиция '+i,barcode:null}));
  const p=pack(rows,'bounded');await R.install(version([p]));
  const found=await R.search('творог',{limit:40});
  assert.ok(found.scanned<=400&&found.scanned>=40);assert.equal(found.truncated,true);assert.equal(found.items.length,40);
  await R.rollback();
 });
 await t.test('incremental update reuses unchanged packs, rollback restores old cards',async()=>{
  const modified={...sample,k:sample.k+1},owner=manifest.packages.find(p=>JSON.parse(data.get(p.file)).some(r=>r.id===sample.id));
  const rows=JSON.parse(data.get(owner.file)).map(p=>p.id===sample.id?modified:p),changed=pack(rows,owner.key);
  const next=version(manifest.packages.map(p=>p===owner?changed:p));downloads.length=0;
  await R.install(next);assert.deepEqual(downloads,[changed.file]);assert.equal((await R.lookup(sample.barcode)).k,modified.k);
  assert.equal((await R.search(sample.name,{limit:40})).items.find(x=>x.id===sample.id)?.k,modified.k);
  await R.rollback();assert.equal((await R.lookup(sample.barcode)).k,sample.k);
 });
 await t.test('no changes to the old reference pack or diary database',()=>{
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'../off-ru.json'))).foods.length,11385);
  assert.ok(!fs.readFileSync(path.join(__dirname,'../preview/src/regional-catalog.js'),'utf8').includes('localStorage'));
 });
 R.close();
});
