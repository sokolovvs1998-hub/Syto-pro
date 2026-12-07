/* 0.7 development: transparent evidence gate, not a medical model. */
(function installIntelligence(root){
  "use strict";
  const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
  const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  const basis=p=>JSON.stringify([p.sex,p.age,p.height,p.pal,p.goal,p.restricted,p.trainFreq]);
  function validDates(days,n){
    if(!Array.isArray(days)||days.length!==n)return false;
    const t=days.map(d=>Date.parse(d.date+"T00:00:00Z"));
    return t.every((v,i)=>Number.isFinite(v)&&new Date(v).toISOString().slice(0,10)===days[i].date&&(i===0||v-t[i-1]===86400000));
  }
  function weekly(days){
    if(!validDates(days,7))return null;
    const keys=["k","p","f","c","fib"];
    const nutrients=Object.fromEntries(keys.map(k=>{
      const known=days.filter(d=>d.complete&&finite(d.actual?.[k],0,1e6));
      const paired=known.filter(d=>finite(d.target?.[k],0.00001,1e6));
      return [k,{count:known.length,mean:mean(known.map(d=>d.actual[k])),paired:paired.length,actual:mean(paired.map(d=>d.actual[k])),target:mean(paired.map(d=>d.target[k]))}];
    }));
    const weight=days.filter(d=>finite(d.kg,25,400)).map(d=>d.kg);
    const sleep=days.filter(d=>finite(d.sleep,0,24)).map(d=>d.sleep);
    return {logged:days.filter(d=>d.actual!=null).length,complete:days.filter(d=>d.complete&&d.actual!=null).length,nutrients,weight:{count:weight.length,mean:weight.length>=3?mean(weight):null},sleep:{count:sleep.length,mean:sleep.length>=3?mean(sleep):null},sessions:days.reduce((a,d)=>a+(d.sessions?.length||0),0),minutes:days.reduce((a,d)=>a+(d.sessions||[]).reduce((s,w)=>s+(finite(w.minutes,0,1440)?w.minutes:0),0),0),scheduled:days.reduce((a,d)=>a+(d.planned||0),0),unmatched:days.reduce((a,d)=>a+(d.unmatched||0),0)};
  }
  function assess({profile,days,targets,entry,recentAdjustment,supplementsChanged}){
    const P=root.SytoPersonal;
    const result=(code,proposal=null)=>({code,proposal});
    if(!P.macros(profile))return result("profile");
    if(!["lose","cut","gain"].includes(profile.goal))return result("goal");
    if(!entry||!["estimated","adaptive"].includes(entry.source)||entry.basis!==basis(profile))return result("manual");
    if(!validDates(days,28))return result("history");
    if(recentAdjustment)return result("recent");
    if(supplementsChanged)return result("supplements");
    const weeks=Array.from({length:4},(_,i)=>days.slice(i*7,i*7+7));
    if(weeks.some(w=>w.filter(d=>d.complete&&finite(d.k,500,10000)).length<5||w.filter(d=>finite(d.kg,25,400)).length<3))return result("coverage");
    if(!finite(targets?.k,1000,6500))return result("manual");
    if(days.some(d=>d.goal!==targets.k))return result("variable");
    if(days.some(d=>d.unmatched>0))return result("planned");
    const types=new Set(days.flatMap(d=>(d.sessions||[]).map(s=>s.type)));
    if(types.has(null)||types.has(undefined)||days.some(d=>(d.sessions||[]).some(s=>!finite(s.minutes,1,1440))))return result("load");
    for(const type of types){
      const amounts=weeks.map(w=>w.reduce((s,d)=>s+(d.sessions||[]).filter(x=>x.type===type).reduce((a,x)=>a+x.minutes,0),0));
      if(Math.max(...amounts)-Math.min(...amounts)>Math.max(30,mean(amounts)*.35))return result("load");
    }
    const p=P.adaptation({profile,days,targets,recentAdjustment,supplementsChanged});
    return p?result("proposal",p):result("stable");
  }
  root.SytoIntelligence={basis,weekly,assess};
})(globalThis);
