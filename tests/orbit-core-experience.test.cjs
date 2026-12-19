"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function home(date, actual=null, goals={},theme="orbit") {
  const now = "2026-12-11";
  const context = vm.createContext({
    MEALS:["Завтрак","Обед","Ужин","Перекус"], dayFood:()=>[], day:date, today:()=>now,
    shift:(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);},
    dateLabel:d=>d, esc:String, num:String, adaptiveFocus:"fuel",
    S:{profile:{},water:{}}, daySport:()=>[],readLive:()=>null,scheduledTraining:()=>[], recorded:()=>actual!==null, totals:()=>actual, goalsAt:()=>goals,
    recoveryDay:()=>({}), atelierHealthObservation:()=>({value:null,label:""}),
    adaptiveWeek:picker=>'<div id="test-calendar" data-picker="'+picker+'"></div>',
    showWidget:()=>false, icon:()=>"", adaptiveMetrics:()=>"", dayWorkspace:()=>"", familyWeekDigest:()=>"", familyTrainingContext:()=>"",
    document:{addEventListener:()=>{}}, localStorage:{getItem:()=>JSON.stringify({theme})}
  });
  const dashboard=fs.readFileSync(path.join(__dirname,"../preview/src/dashboard.js"),"utf8");
  vm.runInContext(dashboard.slice(dashboard.indexOf("function everydayWater("),dashboard.indexOf("function adaptiveMetrics(")),context);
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

test("Family Beta energy card uses only recorded nutrition and goals",()=>{
  const empty=home("2026-12-11",null,{k:2200,p:150,f:70,c:250});
  assert.match(empty,/Нет записей питания/);
  assert.match(empty,/<strong>—<\/strong>/);
  const html=home("2026-12-11",{k:1782,p:112,f:56,c:198},{k:2200,p:150,f:70,c:250});
  assert.match(html,/<strong>1782<\/strong>/);
  assert.match(html,/из 2200/);
  for(const label of ["Белки","Жиры","Углеводы"])assert.ok(html.includes(label));
  assert.match(html,/112 \/ 150 г/);
  assert.match(html,/data-section="food-recipes"/);
  assert.match(html,/data-action="orbit-favorites"/);
  assert.doesNotMatch(html,/Нет записей питания/);
});
test("Family Beta clamps macro tracks while retaining actual values",()=>{
  const html=home("2026-12-11",{k:3000,p:200,f:null,c:0},{k:2200,p:150,f:70,c:250});
  assert.match(html,/200 \/ 150 г/);
  assert.match(html,/width:100%/);
  assert.match(html,/— \/ 70 г/);
  assert.match(html,/0 \/ 250 г/);
  assert.doesNotMatch(html,/NaN/);
});

test("Organic home uses real nutrition, retains capture and leaves missing energy unknown",()=>{
 const empty=home("2026-12-11",null,{k:2500,p:180,f:80,c:250},"organic");
 assert.match(empty,/Пока нет записей/);assert.match(empty,/Цель на день · 2500 ккал/);
 assert.doesNotMatch(empty,/organic-energy-number|organic-ticks|family-macro|NaN/);
 const incomplete=home("2026-12-11",{k:null,p:11},{k:2500},"organic");
 assert.match(incomplete,/Калорийность не уточнена/);assert.doesNotMatch(incomplete,/organic-energy-number|organic-ticks/);
 const html=home("2026-12-11",{k:1846,p:128,f:62,c:194},{k:2500,p:180,f:80,c:250},"organic");
 assert.match(html,/organic-energy-number">654/);assert.match(html,/1846/);assert.match(html,/128 \/ 180 г/);
 assert.equal((html.match(/--filled:/g)||[]).length,30);
 assert.match(html,/data-action="scan-direct"/);assert.match(html,/data-action="orbit-favorites"/);
 assert.doesNotMatch(html,/NaN/);
 const over=home("2026-12-12",{k:2600},{k:2500},"organic");assert.match(over,/Сверх дневной цели/);assert.match(over,/К сегодня/);
});
