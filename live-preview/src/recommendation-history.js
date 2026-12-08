/* Local record of explicit recommendation decisions and observed outcomes. */
(function installMemory(root){
  "use strict";
  const keys=["k","p","f","c","fib","water"], limit=1000;
  const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  function dateNumber(s){
    if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;
    const t=Date.parse(s+"T00:00:00Z");
    return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t/86400000:NaN;
  }
  const add=(date,n)=>new Date((dateNumber(date)+n)*86400000).toISOString().slice(0,10);
  const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
  const text=(x,max)=>typeof x==="string"&&x.length>0&&x.length<=max;
  const targets=x=>x&&keys.every(k=>finite(x[k],k==="k"?1000:0,k==="k"?6500:k==="water"?10000:1000));
  const snapshot=t=>Object.fromEntries(keys.map(k=>[k,t[k]]));
  const same=(a,b)=>a&&b&&keys.every(k=>a[k]===b[k]);
  function validRecord(r){
    return r&&r.version===1&&text(r.id,120)&&["accepted","declined"].includes(r.decision)&&
      Number.isFinite(dateNumber(r.date))&&Number.isFinite(dateNumber(r.from))&&dateNumber(r.from)-dateNumber(r.date)>=0&&dateNumber(r.from)-dateNumber(r.date)<=1&&
      text(r.basis,300)&&targets(r.before)&&targets(r.after)&&Math.abs(r.after.k-r.before.k)>0&&Math.abs(r.after.k-r.before.k)<=100&&
      r.evidence&&Number.isInteger(r.evidence.days)&&finite(r.evidence.days,20,28)&&finite(r.evidence.weeklyChange,-1,5)&&
      finite(r.evidence.meanActual,500,10000)&&finite(r.evidence.meanGoal,1000,10000)&&finite(r.evidence.weight,25,400);
  }
  function valid(history){
    return history===undefined||(Array.isArray(history)&&history.length<=limit&&history.every(validRecord)&&new Set(history.map(x=>x.id)).size===history.length);
  }
  function create({id,date,from,basis,before,after,proposal,days,decision}){
    const weights=days.slice(-7).filter(d=>finite(d.kg,25,400)).map(d=>d.kg);
    if(weights.length<3)return null;
    const record={version:1,id,date,from,basis,before:snapshot(before),after:snapshot(after),decision,evidence:{
      days:proposal.observedDays,weeklyChange:proposal.weeklyChange,meanActual:proposal.meanActual,meanGoal:proposal.meanGoal,weight:mean(weights)
    }};
    return validRecord(record)?record:null;
  }
  function suppressed(history,{date,basis,before,after}){
    return (history||[]).some(r=>r.decision==="declined"&&r.basis===basis&&same(r.before,before)&&Math.sign(r.after.k-r.before.k)===Math.sign(after.k-before.k)&&dateNumber(date)-dateNumber(r.date)>=0&&dateNumber(date)-dateNumber(r.date)<14);
  }
  function append(history,record){
    const records=history||[];
    if(!valid(records)||records.length>=limit||!validRecord(record)||records.some(r=>r.id===record.id||(r.date===record.date&&r.basis===record.basis&&same(r.before,record.before)&&same(r.after,record.after))))return null;
    return [...records,record];
  }
  function outcome(record,history,rows,asOf){
    if(record.decision!=="accepted")return {code:"declined"};
    const from=record.from,end=add(from,27);
    const current=(history||[]).filter(x=>x.from<=from).sort((a,b)=>a.from.localeCompare(b.from)).at(-1);
    if(!current||current.from!==from||current.recommendationId!==record.id||current.source!=="adaptive"||!same(current.targets,record.after)||
      history.some(x=>x.from>from&&x.from<=end&&x.from<=asOf))return {code:"superseded"};
    if(asOf<=end)return {code:"waiting",end};
    if(!Array.isArray(rows)||rows.length!==28||rows.some((d,i)=>d.date!==add(from,i)||d.baseGoal!==record.after.k))return {code:"insufficient",end};
    const weeks=Array.from({length:4},(_,i)=>rows.slice(i*7,i*7+7));
    const known=d=>d.complete&&finite(d.k,500,10000)&&finite(d.goal,1000,10000);
    if(weeks.some(w=>w.filter(known).length<5||w.filter(d=>finite(d.kg,25,400)).length<3))return {code:"insufficient",end};
    const food=rows.filter(known),last=weeks[3].filter(d=>finite(d.kg,25,400)).map(d=>d.kg);
    const weight=mean(last);
    return {code:"observed",end,days:food.length,weight,delta:weight-record.evidence.weight,meanActual:mean(food.map(d=>d.k)),meanGoal:mean(food.map(d=>d.goal))};
  }
  root.SytoRecommendation={valid,create,append,suppressed,outcome,limit};
})(globalThis);
