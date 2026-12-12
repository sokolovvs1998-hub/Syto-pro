const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/athlete.js");
test("schedule status never starts completed or future sessions and never replaces active draft",()=>{
 const slot={id:"s",template:"t",date:"2026-12-12"},templates=[{id:"t"}],now="2026-12-12",status=(s=slot,w=[],d=null,ts=templates)=>SytoAthlete.slotStatus(s,ts,w,d,now);
 assert.equal(status(),"ready");assert.equal(status({...slot,date:"2026-12-13"}),"future");
 assert.equal(status(slot,[{athlete:{slot:"s"}}]),"completed");
 assert.equal(status(slot,[],{slot:"s"}),"active");
 assert.equal(status(slot,[],{slot:"other"}),"blocked");
 assert.equal(status(slot,[],null,[]),"missing");
 assert.equal(status(null),"missing");
});
