const test = require('node:test');
const assert = require('node:assert/strict');
const { IDBFactory } = require('fake-indexeddb');
require('../preview/src/nutrition.js');
require('../preview/src/personalization.js');
require('../preview/src/storage.js');

const E = globalThis.SytoEngine;
const P = globalThis.SytoPersonal;
const St = globalThis.SytoStorage;
const profile = { ...E.emptyProfile(), sex:'m', age:35, height:184, weight:115, pal:'light', goal:'lose', trainFreq:3 };

test('Mifflin, high mass protein and net training snapshots', () => {
  assert.equal(P.estimate(profile).bmr, 2130);
  assert.ok(P.macros(profile).p < profile.weight * 1.4);
  const energy = E.energy('hockey', 115, 60, 2);
  assert.ok(energy.net < energy.gross && energy.low < energy.high);
  assert.equal(E.validEnergy(energy), true);
  assert.equal(E.validEnergy({...energy, net:energy.net+1}), false);
});

test('all goals, low mass, restricted and age boundaries', () => {
  for (const goal of Object.keys(E.G)) {
    const expected = !['habits','recovery','free'].includes(goal);
    assert.equal(Boolean(P.macros({...profile,goal})),expected,goal);
  }
  for(const [age,height,weight,trainFreq,goal] of [
    [30,162,63,0,'maintain'],[21,177,73,2,'recomp'],[32,180,92,5,'gain'],
    [35,184,115,3,'endurance'],[73,174,79,0,'maintain'],
  ]) assert.ok(P.macros({...profile,age,height,weight,trainFreq,goal}));
  for (const p of [{age:17},{age:79},{weight:52},{restricted:true}]) {
    assert.equal(P.macros({...profile,...p}),null);
  }
});

test('adaptive suggestions require four complete weeks of comparable evidence', () => {
  const targets=P.macros(profile);
  const days=Array.from({length:28},()=>({complete:true,k:targets.k,kg:115,goal:targets.k,minutes:20}));
  const context={profile,days,targets};
  assert.ok(P.adaptation(context).targets.k<targets.k);
  assert.equal(P.adaptation({...context,days:days.slice(1)}),null);
  assert.equal(P.adaptation({...context,supplementsChanged:true}),null);
  assert.equal(P.adaptation({...context,days:days.map((d,i)=>({...d,complete:i%7>2}))}),null);
  assert.equal(P.adaptation({...context,days:days.map((d,i)=>({...d,minutes:i>21?100:10}))}),null);
});

test('nutrition snapshots preserve missing measures', () => {
  const t=E.sum([{grams:125,product:{k:100,p:20,f:null,c:0,fib:null}}]);
  assert.deepEqual(t,{k:125,p:25,f:null,c:0,fib:null});
});

test('migration reads prior versions without modifying either key', () => {
  const map=new Map([[St.sources[0],'{"n":2}'],[St.sources[1],'{"n":1}']]);
  const storage={getItem:key=>map.get(key)??null};
  const valid=x=>x?.n===2;
  const migrate=x=>({...x,n:2});
  assert.deepEqual(St.legacySnapshot(storage,valid,migrate),{n:2});
  assert.equal(map.get(St.sources[1]),'{"n":1}');
  map.delete(St.sources[0]);
  assert.deepEqual(St.legacySnapshot(storage,valid,migrate),{n:2});
  map.set(St.sources[0],'{');
  assert.throws(()=>St.legacySnapshot(storage,valid,migrate));
});

test('IndexedDB serializes concurrent writers and retains the prior import', async () => {
  const factory=new IDBFactory();
  const a=await St.open(factory), b=await St.open(factory);
  await St.initialize(a,()=>({value:0}));
  const edits=await Promise.allSettled([St.put(a,1,{value:1}),St.put(b,1,{value:2})]);
  assert.deepEqual(edits.map(x=>x.status).sort(),['fulfilled','rejected']);
  assert.ok(edits.find(x=>x.status==='rejected').reason.name==='RevisionConflict');
  const current=await St.read(a);
  await St.put(b,2,{value:42},true);
  assert.deepEqual(await St.read(a,'previous'),current.data);
  assert.equal((await St.read(a)).data.value,42);
  a.close(); b.close();
});

test('backup checksum detects tampering and malformed legacy data', async () => {
  const valid=x=>x?.name==='Дневник';
  const migrate=x=>x;
  const copy=await St.encode({name:'Дневник'});
  assert.deepEqual(await St.decode(copy,valid,migrate),{name:'Дневник'});
  await assert.rejects(St.decode(copy.replace('Дневник','Подмена'),valid,migrate),/checksum/);
  await assert.rejects(St.decode('{"person":{}}',valid,migrate),/Invalid backup/);
});

for (const length of [1000,10000,50000]) {
  test(`save, reopen and back up ${length.toLocaleString('ru-RU')} records`,async()=>{
    const factory=new IDBFactory();
    const db=await St.open(factory);
    const data={food:Array.from({length},(_,i)=>({id:String(i),date:'2026-03-01',meal:'Обед',
      grams:120,product:{name:'Рис',k:130,p:2.7,f:.3,c:28.2,fib:null}}))};
    const initialized=await St.initialize(db,()=>({food:[]}));
    await St.put(db,initialized.revision,data);
    db.close();
    const reopened=await St.open(factory);
    const restored=(await St.read(reopened)).data;
    assert.equal(restored.food.length,length);
    assert.deepEqual(restored.food.at(-1),data.food.at(-1));
    const backup=await St.encode(restored);
    assert.equal((await St.decode(backup,x=>x.food?.length===length)).food.length,length);
    reopened.close();
  });
}
