const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/workspace-modules.js"),"utf8");
const {normalize,page,section}=new Function("localStorage",s.slice(0,s.indexOf("function familyModuleSettings("))+";return {normalize:familyNormalizeModules,page:familyModulePageAllowed,section:familyModuleSectionAllowed};")({getItem:()=>null});
test("module selection is backward compatible and independent",()=>{
 const all=["nutrition","kitchen","athlete","recovery","body"];
 assert.deepEqual(normalize(null),all);assert.deepEqual(normalize([]),all);
 assert.deepEqual(normalize(["body","body"]),["body"]);assert.deepEqual(normalize(["unknown"]),all);
 for(const id of all)assert.deepEqual(normalize([id]),[id]);
 assert.equal(page("food",["nutrition"]),true);assert.equal(page("food",["kitchen"]),true);assert.equal(page("food",["athlete"]),false);
 assert.equal(page("progress",["kitchen"]),false);assert.equal(page("progress",["body"]),true);
 assert.equal(page("sport",["athlete"]),true);assert.equal(page("sport",["nutrition"]),false);
 assert.equal(section("food-recipes",["kitchen"]),true);assert.equal(section("food-journal",["kitchen"]),false);
 assert.equal(section("progress-body",["body"]),true);assert.equal(section("progress-comparison",["body"]),false);assert.equal(section("progress-comparison",all),true);
});
