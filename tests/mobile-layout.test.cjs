const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/mobile-layout.js");
const M=SytoMobileLayout;
test("visual viewport shrink, offset, pinch zoom and fallback",()=>{
 assert.deepEqual(M.metrics({height:400,layoutHeight:844,editing:true}),{height:400,inset:444,compact:true,editing:true,zoomed:false});
 assert.equal(M.metrics({height:400,offsetTop:50,layoutHeight:844}).inset,394);
 assert.equal(M.metrics({height:550,layoutHeight:844,editing:true}).compact,true);
 assert.deepEqual(M.metrics({height:400,layoutHeight:844,scale:2,editing:true}),{height:400,inset:0,compact:false,editing:false,zoomed:true});
 assert.equal(M.metrics({layoutHeight:844}).height,844);
});
test("focus scrolling only changes a field outside usable bounds",()=>{
 const area={top:50,bottom:340};
 assert.equal(M.scrollDelta({top:320,bottom:365},area),37);
 assert.equal(M.scrollDelta({top:35,bottom:70},area),-27);
 assert.equal(M.scrollDelta({top:100,bottom:150},area),0);
 assert.equal(M.scrollDelta({top:70,bottom:400},area),0);
});
