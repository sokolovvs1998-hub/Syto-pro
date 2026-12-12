/* Synthetic capacity benchmark in real Chromium. Never writes food fixtures to repository. */
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const stable=v=>JSON.stringify(v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(stable(v[k]))])):Array.isArray(v)?v.map(x=>JSON.parse(stable(x))):v);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function product(i){
 const base=String(490000000000+i),check=(-[...base].reverse().reduce((sum,v,n)=>sum+Number(v)*(n%2?1:3),0))%10;
 const barcode=(base+String((check+10)%10)).padStart(14,'0');
 return {id:'benchmark-'+i,name:'Тестовый молочный продукт 2,5% позиция'+i,brand:'Марка'+(i%100),source:'Synthetic benchmark only',sourceKey:'benchmark',sourceId:String(i),sourceUrl:'https://example.org/benchmark/'+i,permissionEvidence:'Synthetic test; not a real food',license:'test-only',market:['en:russia'],unit:'g',k:52,p:3,f:2.5,c:4.5,fib:null,extras:{},portions:[],category23:'dairy',barcode};
}
function bytes(start,count){return Buffer.from(JSON.stringify(Array.from({length:count},(_,i)=>product(start+i))));}
(async()=>{
 let manifest;const packs=new Map();
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'||url.pathname==='/index.html'){res.setHeader('content-type','text/html; charset=utf-8');return res.end('<!doctype html><title>Regional capacity benchmark</title>');}
  if(url.pathname.endsWith('/manifest.json')){res.setHeader('content-type','application/json');return res.end(JSON.stringify(manifest));}
  const key=url.pathname.split('/').at(-1);
  if(packs.has(key)){const p=packs.get(key);if(p.start%10000===0)console.log('package',p.start);res.setHeader('content-type','application/json');return res.end(bytes(p.start,p.count));}
  if(/^\/src\/[a-z-]+\.js$/.test(url.pathname)){res.setHeader('content-type','application/javascript; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,'../preview',url.pathname)));}
  res.writeHead(404);res.end();
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({...(process.env.SYTO_CHROMIUM?{executablePath:process.env.SYTO_CHROMIUM}:{}),args:['--no-sandbox','--no-proxy-server','--enable-precise-memory-info','--js-flags=--expose-gc']});
 const output={synthetic:true,browser:await browser.version(),platform:process.platform,results:[]};
 try{
  for(const count of (process.env.SYTO_BENCH_COUNTS||"100000,300000").split(",").map(Number)){
   const descriptors=[];
   for(let start=0;start<count;start+=1000){const body=bytes(start,1000),digest=sha(body),file='pack-'+digest+'.json';packs.set(file,{start,count:1000});descriptors.push({key:String(start),file,sha256:digest,count:1000,bytes:body.length});}
   manifest={schema:2,count,packages:descriptors,sources:[]};manifest.version=sha(stable(manifest));
   const context=await browser.newContext();const page=await context.newPage();page.on('pageerror',error=>console.error(error.message));page.on('console',message=>console.log('browser',message.text()));
   await page.goto('http://127.0.0.1:'+server.address().port+'/');
   for(const file of ['catalog-data','catalog','scan','food-detail','catalog-brands','catalog-search','regional-catalog'])await page.addScriptTag({url:'/src/'+file+'.js'});
   const baseline=await page.evaluate(async({count,fn})=>{
    const product=eval('('+fn+')'),now=()=>performance.now(),heap=()=>performance.memory.usedJSHeapSize;gc();const base=heap(),t=now();
    let rows=Array.from({length:count},(_,i)=>product(i)),index=SytoSearch.index(rows,p=>p.category23);const build=now()-t;gc();const memory=heap()-base;
    const results={};for(const [name,q] of Object.entries({exact:'позиция'+(count-1),broad:'молочный',barcode:product(count-1).barcode})){
     const times=[];for(let i=0;i<5;i++){const begin=now();const found=SytoSearch.search(index,q,{limit:40});if(!found.length)throw Error('baseline missing');times.push(now()-begin);}
     times.sort((a,b)=>a-b);results[name]={p50:times[2],p95:times[4]};
    }
    rows=null;index=null;gc();return {indexMs:build,retainedHeapBytes:memory,searchMs:results};
   },{count,fn:product.toString()});
   console.log(JSON.stringify({count,baseline}));
   const indexed=await page.evaluate(async count=>{
    gc();const base=performance.memory.usedJSHeapSize,t=performance.now();await SytoRegional.load();const install=performance.now()-t;gc();const memory=performance.memory.usedJSHeapSize-base;
    const results={};for(const [name,q] of Object.entries({exact:'позиция'+(count-1),broad:'молочный',barcode:(await SytoRegional.get('benchmark-'+(count-1))).barcode})){
     const times=[];let checked;for(let i=0;i<5;i++){const begin=performance.now();checked=await SytoRegional.search(q,{limit:40});if(!checked.items.length)throw Error('indexed missing '+name);times.push(performance.now()-begin);}
     times.sort((a,b)=>a-b);results[name]={p50:times[2],p95:times[4],scanned:checked.scanned,truncated:checked.truncated};
    }
    const storage=await navigator.storage.estimate();return {installMs:install,retainedHeapBytes:memory,searchMs:results,diskUsageBytes:storage.usage,cached:SytoRegional.status().cached};
   },count);
   console.log(JSON.stringify({count,indexed}));output.results.push({count,baseline,indexed});await context.close();
  }
  const file=process.argv[2]||'test-results/regional-benchmark.json';fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(output,null,2)+'\n');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
