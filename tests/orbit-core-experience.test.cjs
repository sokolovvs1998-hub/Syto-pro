"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function home(date) {
  const now = "2026-12-11";
  const context = vm.createContext({
    day:date, today:()=>now,
    shift:(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);},
    dateLabel:d=>d, esc:String, num:String, adaptiveFocus:"fuel",
    S:{profile:{}}, recorded:()=>false, totals:()=>null, goalsAt:()=>({}),
    recoveryDay:()=>({}), atelierHealthObservation:()=>({value:null,label:""}),
    adaptiveWeek:picker=>'<div id="test-calendar" data-picker="'+picker+'"></div>',
    showWidget:()=>false, icon:()=>"", adaptiveMetrics:()=>"", dayWorkspace:()=>"",
    document:{addEventListener:()=>{}}, localStorage:{getItem:()=>null}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/src/orbit.js"),"utf8"),context);
  return vm.runInContext("orbitHome()",context);
}

test("Orbit home puts a single date picker before the hero and exposes capture shortcuts",()=>{
  const html=home("2026-12-11");
  assert.match(html,/<strong>Сегодня<\/strong>/);
  assert.equal((html.match(/id="test-calendar"/g)||[]).length,1);
  assert.ok(html.indexOf('id="test-calendar"')<html.indexOf('class="orbit-hero"'));
  assert.match(html,/data-picker="true"/);
  assert.doesNotMatch(html,/data-action="today"/);
  assert.match(html,/data-action="addfood"/);
  assert.match(html,/data-action="scan-direct"/);
  assert.match(html,/data-action="athlete-start"/);
});

test("Orbit date heading clearly marks past and future dates with a return to today",()=>{
  for(const [date,label] of [["2026-12-10","Вчера"],["2026-12-12","Завтра"],["2026-11-30","2026-11-30"]]){
    const html=home(date);
    assert.ok(html.includes("<strong>"+label+"</strong>"));
    assert.match(html,/data-action="today">К сегодня/);
  }
});
