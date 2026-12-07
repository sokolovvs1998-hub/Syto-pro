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
  root.SytoBodySport={composition,change,training};
})(globalThis);
