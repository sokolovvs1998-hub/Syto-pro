const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const src=path.join(__dirname,"../preview/src");
function engine(){
 const sandbox=vm.createContext({SytoFoodDetail:{validExtras:()=>true}});
 for(const name of ["scan.js","catalog-brands.js"])
  vm.runInContext(fs.readFileSync(path.join(src,name),"utf8"),sandbox,{filename:name});
 return sandbox.SytoBrands;
}
function code(prefix){
 const n=prefix+"123456789";
 return n+(10-[...n].reverse().reduce((s,v,i)=>s+Number(v)*(i%2?1:3),0)%10)%10;
}
function row(prefix="460",name="Хлопья &quot;Овсяные&quot;",market=[],tags=["en:oats"]){
 const gtin=code(prefix);
 return [gtin.padStart(14,"0"),gtin,name,"","g",[360,12,6,64,null],{},market,tags];
}
const pack=foods=>({version:1,source:"Open Food Facts · ODbL",foods});
test("brandless recovery accepted without inventing market or changing barcode",()=>{
 const raw=row();
 const product=engine().parse(pack([raw]))[0];
 assert.equal(product.name,'Хлопья "Овсяные"');
 assert.equal(product.brand,"");
 assert.equal(product.market.length,0);
 assert.equal(product.id,"off-"+raw[0]);
 assert.equal(product.barcode,raw[1]);
 assert.equal(raw[2],"Хлопья &quot;Овсяные&quot;");
});
test("insufficient evidence is rejected",()=>{
 const B=engine();
 for(const r of [row("400"),row("460","Хлопья"),row("460","Хлопья овсяные",[],[])])
  assert.throws(()=>B.parse(pack([r])),/OFF fields/);
});
test("whole current OFF pack parses without losing rows",()=>{
 const p=JSON.parse(fs.readFileSync(path.join(__dirname,"../preview/catalog/off-ru.json"),"utf8"));
 const parsed=engine().parse(p);
 assert.equal(parsed.length,p.foods.length);
 assert.equal(new Set(parsed.map(r=>r.id)).size,p.foods.length);
});

test("specific Russian product names recover useful categories without source taxonomy",()=>{
 const B=engine();
 for(const [name,expected] of [
  ["Творожное зерно в сливках","dairy"],["Филе грудки индейки","meat"],
  ["Филе тунца в собственном соку","fish"],["Паста арахисовая","nuts"],
  ["Паста томатная с чесноком","condiments"],["Паста карбонара","dishes"],
  ["Пшеничный хлебец","bread"],["Рисовая каша с яблоком","groats"],
  ["Паста шоколадно-ореховая","sweets"],["Пюре из кабачков","veg"],
  ["Пюре фруктовое с орехами","fruit"],["Энергетик","drinks"],
  ["Протеиновый пудинг","sport"]
 ]) assert.equal(B.classify(name,"",[]),expected,name);
 for(const name of ["Паста","Филе","Смесь","Продукт"])assert.equal(B.classify(name,"",[]),"unclassified",name);
});
