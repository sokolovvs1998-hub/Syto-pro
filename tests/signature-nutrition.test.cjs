const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/catalog-search.js");
const Search=SytoSearch;
test("recent products follow actual diary dates, not insertion order or future entries",()=>{
  const product=id=>({id,name:id,source:"USDA SR28"});
  const [a,b,c]=["a","b","c"].map(product);
  const entries=[{date:"2026-03-03",product:b},{date:"2026-03-02",product:c},{date:"2026-03-01",product:a},{date:"2026-03-06",product:c}];
  const recent=Search.recentEntries(entries,"2026-03-03");
  assert.deepEqual([...recent],[["a",1],["c",2],["b",3]]);
  const catalog=Search.index([a,b,c],()=>"all");
  assert.deepEqual(Search.search(catalog,"",{recent,mode:"recent"}).map(x=>x.id),["b","c","a"]);
  assert.deepEqual([...Search.recentEntries(entries,"2026-03-03",2)],[["c",1],["b",2]]);
});
