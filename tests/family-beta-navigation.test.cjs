const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"../preview/src",f),"utf8");
const d=read("dashboard.js"),s=read("signature-ui.js");
const swipe=new Function(d.slice(d.indexOf("function familyCalendarSwipe("),d.indexOf("function familyCalendarShift("))+";return familyCalendarSwipe;")();
const modules=read("workspace-modules.js");
const route=new Function("localStorage",modules.slice(0,modules.indexOf("function familyModuleSettings("))+s.slice(s.indexOf("const familyNavigationSections="),s.indexOf("function atelierMotion("))+";return familySectionRoute;")({getItem:()=>null});
test("calendar recognizes only intentional horizontal swipes",()=>{
 assert.equal(swipe(-80,8),7);assert.equal(swipe(80,8),-7);
 for(const [x,y] of [[10,1],[80,80],[0,100],[NaN,0],[Infinity,0]])assert.equal(swipe(x,y),0);
});
test("direct routes accept only sections belonging to the target page",()=>{
 assert.equal(route("settings","settings-profile"),"settings-profile");
 assert.equal(route("progress","progress-body"),"progress-body");
 assert.equal(route("food","food-recipes"),"food-recipes");
 assert.equal(route("sport","sport-plans"),"sport-plans");
 for(const [p,s] of [["settings","food-recipes"],["food",null],["constructor","x"],["home","settings-profile"]])assert.equal(route(p,s),null);
});
