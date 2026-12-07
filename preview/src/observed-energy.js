/* Observational energy estimate; local and read-only. */
(function installEnergy(root){
  "use strict";
  // A deliberately conservative stable-weight intake proxy, not a metabolic
  // simulation, calorimetry, or a statistical confidence interval.
  const window=42,week=7;
  const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
  const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2;};
  const dayNumber=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)?Date.parse(s+"T00:00:00Z")/86400000:NaN;
  function datesValid(days){
    return Array.isArray(days)&&days.length===window&&days.every((d,i)=>{
      const t=dayNumber(d?.date);
      return Number.isFinite(t)&&new Date(t*86400000).toISOString().slice(0,10)===d.date&&(i===0||t===dayNumber(days[i-1].date)+1);
    });
  }
  function assess({profile,days}){
    const P=root.SytoPersonal,E=root.SytoEngine;
    const none=(code,extra={})=>({code,...extra});
    if(!profile||!P.macros(profile))return none("profile");
    if(!datesValid(days))return none("history");
    const complete=d=>d.complete===true&&finite(d.k,500,10000);
    const weighed=d=>finite(d.kg,25,400);
    const weeks=Array.from({length:6},(_,i)=>days.slice(i*week,(i+1)*week));
    const intakeDays=days.filter(complete).length,weightDays=days.filter(weighed).length;
    const coverage={intakeDays,weightDays,weeklyWeights:weeks.map(w=>w.filter(weighed).length),from:days[0].date,to:days.at(-1).date};
    if(intakeDays!==window||coverage.weeklyWeights.some(n=>n<5))return none("coverage",coverage);
    const intakes=weeks.map(w=>mean(w.map(d=>d.k)));
    const average=mean(intakes),weeklyIntakeLow=Math.min(...intakes),weeklyIntakeHigh=Math.max(...intakes);
    const weights=weeks.map((w,i)=>{
      const rows=w.map((d,j)=>({d,x:i*week+j})).filter(x=>weighed(x.d));
      return {x:median(rows.map(x=>x.x)),y:median(rows.map(x=>x.d.kg))};
    });
    const slopes=[];
    for(let i=0;i<weights.length;i++)for(let j=i+1;j<weights.length;j++)slopes.push((weights[j].y-weights[i].y)/(weights[j].x-weights[i].x));
    const rate=median(slopes)*7;
    const typicalWeight=median(weights.map(x=>x.y));
    const summary={...coverage,averageIntake:Math.round(average),weeklyIntakeLow:Math.round(weeklyIntakeLow),weeklyIntakeHigh:Math.round(weeklyIntakeHigh),weeklyWeightChange:rate,weeklyWeightsKg:weights.map(x=>x.y)};
    if(!finite(average,1000,6500)||weeklyIntakeHigh-weeklyIntakeLow>Math.max(250,average*.12))return none("intake",summary);
    if(days.some(d=>d.unmatched>0||d.trainingMarked&&!(d.sessions||[]).length||!Array.isArray(d.sessions)||d.sessions.some(s=>!Object.hasOwn(E.A,s.type||"")||s.type==="other"||!finite(s.minutes,1,1440)||!finite(s.net,0,30000))))return none("load",summary);
    const types=new Set(days.flatMap(d=>d.sessions.map(s=>s.type)));
    for(const type of types){
      const minutes=weeks.map(w=>w.reduce((a,d)=>a+d.sessions.filter(s=>s.type===type).reduce((b,s)=>b+s.minutes,0),0));
      const net=weeks.map(w=>w.reduce((a,d)=>a+d.sessions.filter(s=>s.type===type).reduce((b,s)=>b+s.net,0),0));
      if(Math.max(...minutes)-Math.min(...minutes)>Math.max(30,mean(minutes)*.25)||Math.max(...net)-Math.min(...net)>Math.max(150,mean(net)*.25))return none("load",summary);
    }
    const creatine=weeks.map(w=>w.filter(d=>d.creatine===true).length);
    if(days.some(d=>typeof d.creatine!=="boolean")||Math.max(...creatine)-Math.min(...creatine)>1||creatine.some(x=>x>0)&&creatine.some(x=>x===0))return none("supplements",summary);
    const span=Math.max(...weights.map(x=>x.y))-Math.min(...weights.map(x=>x.y));
    if(Math.abs(rate)>typicalWeight*.001||span>typicalWeight*.006)return none("changing",summary);
    // Round to 50 kcal to avoid false precision. Observed weekly intake range
    // describes variation in the diary only, never confidence in expenditure.
    const estimate=Math.round(average/50)*50;
    return {code:"observed",method:"stable-intake-v1",...summary,estimate};
  }
  root.SytoObservedEnergy={assess,window};
})(globalThis);
