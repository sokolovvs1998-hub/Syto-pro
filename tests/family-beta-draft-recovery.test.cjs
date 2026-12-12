const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/draft-ui.js"),"utf8");
const select=new Function(s.slice(s.indexOf("const draftForms ="),s.indexOf("function loadScanDraft()"))+";return selectScanDraft;")();
const now=1000000000,valid=(saved=now)=>({version:1,mode:"batchForm",saved,fields:{meal:"Обед"},meal:{items:[{grams:123}]}});
const raw=v=>JSON.stringify(v);
test("recover newest valid draft independently of corrupt, stale and inaccessible copies",()=>{
 const recent=valid(),older=valid(now-1000);
 assert.deepEqual(select(["{broken",raw(recent)],now),recent);
 assert.deepEqual(select([raw(older),raw(recent)],now),recent);
 assert.deepEqual(select([raw(recent),raw(older)],now),recent);
 assert.deepEqual(select([null,raw(recent)],now),recent);
 assert.equal(select([raw(valid(now-7*86400000)),null],now),null);
 assert.equal(select([raw({...recent,meal:null}),raw({...recent,fields:[]})],now),null);
 assert.equal(select([raw({...recent,mode:"recipeForm",recipe:null})],now),null);
 assert.equal(select([raw({...recent,saved:"bad"})],now),null);
});
