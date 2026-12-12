/* 0.8 paired composition and classified training summaries. */
(function installBodySport(root){
  "use strict";
  const n=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
  function composition(weight,fat){
    if(!n(weight,15,500)||!n(fat,3,70))return {fatMass:null,leanMass:null};
    const fatMass=weight*fat/100;
    return {fatMass,leanMass:weight-fatMass};
  }
  function change(rows,key){
    const valid=rows.filter(x=>n(x.values[key],0,500)).sort((a,b)=>a.date.localeCompare(b.date));
    const first=valid[0],last=valid.at(-1);
    return {count:valid.length,first:first?{date:first.date,value:first.values[key]}:null,last:last?{date:last.date,value:last.values[key]}:null,delta:valid.length>=2?last.values[key]-first.values[key]:null};
  }
  // Daily measurements remain untouched. Median windows use actual dated records
  // only; fat and lean mass require same-day weight and fat percentage.
  function bodyTrend(rows,{end,days=28,target=null}={}){
    const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
    if(!validDate(end)||!Number.isInteger(days)||days<1||days>366)return null;
    const offset=(d,k)=>new Date(Date.parse(d+"T00:00:00Z")+k*86400000).toISOString().slice(0,10);
    const start=offset(end,1-days),priorStart=offset(start,-days),priorEnd=offset(start,-1);
    const fields={weight:[15,500],fat:[3,70],waist:[10,300],hips:[10,300],chest:[10,300],arm:[10,300]};
    const earliest=[offset(priorStart,-6),offset(end,-13)].sort()[0];
    const map=new Map();
    for(const row of rows||[]){
      if(!validDate(row?.date)||row.date>end||row.date<earliest)continue;
      const values=Object.fromEntries(Object.entries(fields).map(([k,[lo,hi]])=>[k,n(row.values?.[k],lo,hi)?row.values[k]:null]));
      Object.assign(values,composition(values.weight,values.fat));
      map.set(row.date,{date:row.date,values});
    }
    const list=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
    const median=values=>{const v=[...values].sort((a,b)=>a-b),i=Math.floor(v.length/2);return v.length%2?v[i]:(v[i-1]+v[i])/2;};
    const summarize=(lo,hi,key)=>{
      const data=list.filter(r=>r.date>=lo&&r.date<=hi&&Number.isFinite(r.values[key]));
      return {count:data.length,median:data.length>=3?median(data.map(r=>r.values[key])):null,last:data.length?{date:data.at(-1).date,value:data.at(-1).values[key]}:null};
    };
    const metrics=Object.fromEntries([...Object.keys(fields),"fatMass","leanMass"].map(key=>{
      const current=summarize(start,end,key),previous=summarize(priorStart,priorEnd,key);
      return [key,{current,previous,delta:current.median!==null&&previous.median!==null?current.median-previous.median:null,measured:change(list.filter(r=>r.date>=start&&r.date<=end),key)}];
    }));
    const timeline=Array.from({length:days},(_,i)=>{
      const date=offset(start,i),window=summarize(offset(date,-6),date,"weight");
      return {date,weight:map.get(date)?.values.weight??null,median:window.median,count:window.count};
    });
    const paired=list.filter(r=>r.date>=start&&r.date<=end&&Number.isFinite(r.values.fatMass)&&Number.isFinite(r.values.leanMass)).at(-1);
    const pairedComposition=paired?{date:paired.date,weight:paired.values.weight,fat:paired.values.fat,fatMass:paired.values.fatMass,leanMass:paired.values.leanMass}:null;
    // Each delta compares two actual observations of the same metric within the period.
    const previousValues=new Map();
    const history=list.filter(r=>r.date>=start&&r.date<=end).flatMap(r=>{
      const values=Object.fromEntries(Object.entries(r.values).filter(([,v])=>Number.isFinite(v)));
      if(!Object.keys(values).length)return [];
      const changes=Object.fromEntries(Object.entries(values).map(([k,v])=>{
        const prior=previousValues.get(k);
        previousValues.set(k,{date:r.date,value:v});
        return [k,prior?{date:prior.date,delta:v-prior.value}:null];
      }));
      return [{date:r.date,values,changes}];
    }).reverse();
    const latest=timeline.at(-1),targetWeight=n(target,25,400)?target:null;
    const baseline=summarize(offset(end,-13),offset(end,-7),"weight");
    const goalGap=targetWeight!==null&&latest.median!==null?latest.median-targetWeight:null;
    const lastWeight=metrics.weight.current.last;
    return {start,end,days,priorStart,priorEnd,metrics,timeline,history,pairedComposition,weekly:{current:{count:latest.count,median:latest.median},previous:baseline,delta:latest.median!==null&&baseline.median!==null?latest.median-baseline.median:null},target:{weight:targetWeight,gap:goalGap,lastGap:targetWeight!==null&&lastWeight?lastWeight.value-targetWeight:null,lastWeight}};
  }
  function training(sessions){
    const muscles=new Map(),exercises=new Map(),disciplines=new Map();
    const out={workSets:0,implementVolume:0,addedVolume:0,repSets:0,timedSets:0,classified:0,legacy:0,rpeSessions:0,rpeLoad:0,hasImplement:false,hasAdded:false,hasSets:false};
    for(const w of sessions){
      const type=w.details?.type||w.energy?.type||(w.athlete?.version===1?"strength":"unknown");
      if(!disciplines.has(type))disciplines.set(type,{type,count:0,minutes:0,distance:0,distanceCount:0,distanceMinutes:0,ice:0,iceCount:0});
      const d=disciplines.get(type);
      d.count++;
      if(n(w.minutes,1,1440))d.minutes+=w.minutes;
      if(n(w.details?.distance,.01,1000)&&n(w.minutes,1,1440)){d.distance+=w.details.distance;d.distanceMinutes+=w.minutes;d.distanceCount++;}
      if(type==="hockey"&&n(w.details?.ice,1,w.minutes)){d.ice+=w.details.ice;d.iceCount++;}
      const rpe=w.athlete?.rpe??w.details?.rpe;
      if(n(rpe,1,10)&&n(w.minutes,1,1440)){out.rpeSessions++;out.rpeLoad+=rpe*w.minutes;}
      if(w.athlete?.version!==1){if(w.exercises?.length||w.sets>0)out.legacy++;continue;}
      out.classified++;
      for(const ex of w.exercises||[]){
        if(!ex.exerciseId||!["implement","added","body","assist"].includes(ex.mode)||!["reps","seconds"].includes(ex.unit))continue;
        const key=JSON.stringify([ex.exerciseId,ex.mode,ex.unit]);
        if(!exercises.has(key))exercises.set(key,{key,id:ex.exerciseId,name:ex.name,mode:ex.mode,unit:ex.unit,sets:0,volume:0,hasVolume:false,best:null,days:new Set()});
        const e=exercises.get(key);
        for(const s of ex.sets||[]){
          if(s.done!==true||!["work","failure","light","drop"].includes(s.kind)||!n(s.reps,1,1000)||!n(s.load,0,1000))continue;
          out.hasSets=true;out.workSets++;e.sets++;e.days.add(w.date);
          const muscle=ex.muscle?.trim()||"Не указана";
          muscles.set(muscle,(muscles.get(muscle)||0)+1);
          if(ex.unit==="seconds"){out.timedSets++;continue;}
          out.repSets++;
          if(ex.mode!=="implement"&&ex.mode!=="added")continue;
          const v=s.load*s.reps;
          if(ex.mode==="implement"){out.implementVolume+=v;out.hasImplement=true;}
          else {out.addedVolume+=v;out.hasAdded=true;}
          e.volume+=v;e.hasVolume=true;
          if(e.best===null||s.load>e.best.load||s.load===e.best.load&&s.reps>e.best.reps)e.best={load:s.load,reps:s.reps,date:w.date};
        }
      }
    }
    return {...out,workSets:out.hasSets?out.workSets:null,implementVolume:out.hasImplement?out.implementVolume:null,addedVolume:out.hasAdded?out.addedVolume:null,rpeLoad:out.rpeSessions?out.rpeLoad:null,
      muscles:[...muscles].map(([name,sets])=>({name,sets})).sort((a,b)=>b.sets-a.sets||a.name.localeCompare(b.name)),
      exercises:[...exercises.values()].filter(e=>e.sets>0).map(e=>({...e,days:e.days.size,volume:e.hasVolume?e.volume:null})).sort((a,b)=>b.sets-a.sets||a.name.localeCompare(b.name)),
      disciplines:[...disciplines.values()].map(d=>({...d,distance:d.distanceCount?d.distance:null,pace:d.distanceCount?d.distanceMinutes/d.distance:null,ice:d.iceCount?d.ice:null})).sort((a,b)=>b.minutes-a.minutes)};
  }
  root.SytoBodySport={composition,change,training,bodyTrend};
})(globalThis);
