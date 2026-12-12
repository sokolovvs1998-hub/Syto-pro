/* Descriptive recovery observations; no readiness score or diagnosis. */
(function installRecovery(root){
  "use strict";
  const fields={sleep:["Сон","ч",0,24],quality:["Качество сна","из 5",1,5],feeling:["Самочувствие","из 5",1,5],energy:["Бодрость","из 5",1,5],fatigue:["Усталость","из 5",1,5],soreness:["Болезненность мышц","из 5",1,5],stress:["Стресс","из 5",1,5],readiness:["Субъективная готовность","из 5",1,5],pulse:["Пульс покоя","уд/мин",25,220]};
  const known=(key,v)=>typeof v==="number"&&Number.isFinite(v)&&v>=fields[key][2]&&v<=fields[key][3];
  const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
  const median=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2;};
  const dayNum=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)?Date.parse(s+"T00:00:00Z")/86400000:NaN;
  function rows(dates,source,previousDate){
    if(!Array.isArray(dates)||dates.length<1||dates.length>366)throw Error("Invalid recovery period");
    if(!dates.every((d,i)=>Number.isFinite(dayNum(d))&&new Date(dayNum(d)*86400000).toISOString().slice(0,10)===d&&(i===0||dayNum(d)===dayNum(dates[i-1])+1))||dayNum(previousDate)!==dayNum(dates[0])-1)throw Error("Invalid recovery dates");
    return dates.map((date,i)=>{
      const r=source.recovery(date)||{},prior=i?dates[i-1]:previousDate,workouts=source.workouts(prior);
      return {date,prior,recordedTraining:workouts.length>0,minutes:workouts.length?workouts.reduce((s,w)=>s+(Number.isFinite(w.minutes)?w.minutes:0),0):null,
        values:Object.fromEntries(Object.keys(fields).map(k=>[k,known(k,r[k])?r[k]:null]))};
    });
  }
  function summary(data){
    return Object.fromEntries(Object.keys(fields).map(k=>{
      const all=data.filter(x=>known(k,x.values[k]));
      const a=all.filter(x=>x.recordedTraining).map(x=>x.values[k]),b=all.filter(x=>!x.recordedTraining).map(x=>x.values[k]);
      const stat=values=>({count:values.length,median:values.length>=3?median(values):null,mean:values.length>=3?mean(values):null});
      return [k,{all:stat(all.map(x=>x.values[k])),after:stat(a),unrecorded:stat(b)}];
    }));
  }
  function reference(current,previous,key){
    if(!Object.hasOwn(fields,key))throw Error("Unknown recovery field");
    // No thresholds implying illness, overtraining or fitness to exercise.
    const a=current.filter(d=>known(key,d.values[key])).map(d=>d.values[key]);
    const b=previous.filter(d=>known(key,d.values[key])).map(d=>d.values[key]);
    return {currentCount:a.length,previousCount:b.length,currentMedian:a.length>=3?median(a):null,previousMedian:b.length>=3?median(b):null,
      difference:current.length===previous.length&&a.length>=Math.max(3,Math.ceil(current.length*.5))&&b.length>=Math.max(3,Math.ceil(previous.length*.5))&&Math.abs(a.length-b.length)<=Math.max(1,current.length*.2)?median(a)-median(b):null};
  }
  // Coverage is descriptive: a missing day is never a zero or a poor health score.
  function journal(data,asOf){
    if(!Number.isFinite(dayNum(asOf))||new Date(dayNum(asOf)*86400000).toISOString().slice(0,10)!==asOf)throw Error("Invalid journal date");
    const observed=data.filter(d=>d.date<=asOf).map(d=>{
      const values=Object.fromEntries(Object.keys(fields).filter(k=>known(k,d.values[k])).map(k=>[k,d.values[k]]));
      return {date:d.date,values,count:Object.keys(values).length};
    });
    const recorded=observed.filter(d=>d.count>0);
    let streak=0;
    for(let i=observed.length-1;i>=0&&observed[i].count>0;i--)streak++;
    return {days:observed.length,recorded:recorded.length,missing:observed.length-recorded.length,
      streak,last:recorded.at(-1)?.date??null,counts:Object.fromEntries(Object.keys(fields).map(k=>[k,recorded.filter(d=>Object.hasOwn(d.values,k)).length])),
      recent:observed.slice(-14).reverse()};
  }
  root.SytoRecoveryAnalytics={fields,rows,summary,reference,journal};
})(globalThis);
