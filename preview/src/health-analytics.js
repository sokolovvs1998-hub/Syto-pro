/* 0.8 local analytics: aligned dates, explicit coverage. */
(function installAnalytics(root){
  "use strict";
  const core={k:["Калории","ккал"],p:["Белок","г"],f:["Жиры","г"],c:["Углеводы","г"],fib:["Клетчатка","г"]};
  const metrics={};
  for(const [id,[label,unit]] of Object.entries({...core,...root.SytoFoodDetail.fields}))metrics[id]={label,unit,kind:"mean",nutrition:true,goal:Object.hasOwn(core,id)};
  Object.assign(metrics,{
    weight:{label:"Масса тела",unit:"кг",kind:"mean"},
    fat:{label:"Доля жира",unit:"%",kind:"mean"},
    waist:{label:"Талия",unit:"см",kind:"mean"},
    hips:{label:"Бёдра",unit:"см",kind:"mean"},
    chest:{label:"Грудь",unit:"см",kind:"mean"},
    arm:{label:"Рука",unit:"см",kind:"mean"},
    fatMass:{label:"Жировая масса (оценка)",unit:"кг",kind:"mean"},
    leanMass:{label:"Безжировая масса (оценка)",unit:"кг",kind:"mean"},
    workSets:{label:"Выполненные подходы без разминки",unit:"подх.",kind:"sum"},
    implementVolume:{label:"Объём с весом снаряда",unit:"кг·повт.",kind:"sum"},
    addedVolume:{label:"Объём с дополнительным весом",unit:"кг·повт.",kind:"sum"},
    rpeLoad:{label:"Субъективная нагрузка (мин × RPE)",unit:"усл. ед.",kind:"sum"},
    minutes:{label:"Длительность занятий",unit:"мин",kind:"sum"},
    activeEnergy:{label:"Активные калории (оценка)",unit:"ккал",kind:"sum"},
    sessions:{label:"Записанные занятия",unit:"зан.",kind:"sum"},
    sleep:{label:"Сон",unit:"ч",kind:"mean"},
    quality:{label:"Качество сна",unit:"/5",kind:"mean"},
    feeling:{label:"Самочувствие",unit:"/5",kind:"mean"},
    energy:{label:"Бодрость",unit:"/5",kind:"mean"},
    readiness:{label:"Готовность к занятию",unit:"/5",kind:"mean"},
    fatigue:{label:"Усталость",unit:"/5",kind:"mean"},
    soreness:{label:"Болезненность мышц",unit:"/5",kind:"mean"},
    stress:{label:"Стресс",unit:"/5",kind:"mean"},
    pulse:{label:"Пульс покоя",unit:"уд/мин",kind:"mean"}
  });
  for (const [type,[label,unit,reducer]] of Object.entries(root.SytoHealthData?.metrics || {})) {
    metrics["imported_"+type]={label:label+" · импорт",unit,kind:reducer==="sum"?"sum":"mean",imported:type};
  }
  const known=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
  const total=a=>a.reduce((s,n)=>s+n,0);
  const mean=a=>a.length?total(a)/a.length:null;
  function rows(dates,source){
    if(!Array.isArray(dates)||dates.length>366)throw Error("Invalid period");
    return dates.map(date=>{
      const food=source.food(date),supp=source.supp(date),nut=root.SytoFoodDetail.coverage(food,supp);
      const closed=source.closed(date)===true,goal=source.goal(date)||{},workouts=source.workouts(date),r=source.recovery(date)||{},m=source.measure(date)||{};
      const values={},targets={},partial={};
      for(const [k,metric] of Object.entries(metrics)){
        if(!metric.nutrition)continue;
        const n=nut[k];
        values[k]=closed&&n.complete&&known(n.total)?n.total:null;
        partial[k]=n.count>0&&(!closed||!n.complete);
        if(metric.goal&&known(goal[k])&&goal[k]>0)targets[k]=goal[k];
      }
      const net=workouts.map(w=>w.energy?.net),mins=workouts.map(w=>w.minutes);
      const weight=source.weight(date),body=root.SytoBodySport.composition(weight,m.bodyFat),sport=root.SytoBodySport.training(workouts);
      Object.assign(values,{weight,fat:m.bodyFat,waist:m.waist,hips:m.hips,chest:m.chest,arm:m.arm,...body,
        workSets:sport.legacy?null:sport.workSets,implementVolume:sport.legacy?null:sport.implementVolume,addedVolume:sport.legacy?null:sport.addedVolume,rpeLoad:sport.rpeSessions===workouts.length?sport.rpeLoad:null,
        minutes:workouts.length&&mins.every(known)?total(mins):null,
        activeEnergy:workouts.length&&net.every(known)?total(net):null,
        sessions:workouts.length||null,sleep:r.sleep,quality:r.quality,feeling:r.feeling,energy:r.energy,readiness:r.readiness,fatigue:r.fatigue,soreness:r.soreness,stress:r.stress,pulse:r.pulse});
      partial.activeEnergy=workouts.length>0&&net.some(x=>!known(x));
      for(const k of ["workSets","implementVolume","addedVolume"])partial[k]=sport.legacy>0;
      partial.rpeLoad=workouts.length>0&&sport.rpeSessions!==workouts.length;
      for (const [key, metric] of Object.entries(metrics)) {
        if (metric.imported) values[key]=source.imported?.(metric.imported,date);
        if (!known(values[key])) values[key]=null;
      }
      return {date,values,targets,partial};
    });
  }
  function summarize(data,key){
    const metric=metrics[key];if(!metric)throw Error("Unknown metric");
    const values=data.filter(d=>known(d.values[key]));
    const paired=metric.goal?values.filter(d=>known(d.targets[key])&&d.targets[key]>0):[];
    const a=values.map(d=>d.values[key]);
    return {days:data.length,count:a.length,partial:data.filter(d=>d.partial[key]).length,value:a.length?(metric.kind==="sum"?total(a):mean(a)):null,
      paired:paired.length,actual:mean(paired.map(d=>d.values[key])),target:mean(paired.map(d=>d.targets[key]))};
  }
  function buckets(data,size){
    if(![1,7,30].includes(size))throw Error("Invalid bucket size");
    const result=[];
    for(let i=0;i<data.length;i+=size){
      const days=data.slice(i,i+size);
      result.push({from:days[0].date,to:days.at(-1).date,days:days.length,metrics:Object.fromEntries(Object.keys(metrics).map(k=>[k,summarize(days,k)]))});
    }
    return result;
  }
  function compare(a,b,key){
    const current=summarize(a,key),previous=summarize(b,key);
    // Compare means only with reasonable and similar coverage; for totals,
    // a missing day is not automatically a confirmed rest day. Show totals
    // side by side, never a misleading percent change or rate.
    const delta=metrics[key].kind==="mean"&&current.days===previous.days&&current.count>=Math.min(3,current.days)&&previous.count>=Math.min(3,previous.days)&&current.count/current.days>=.5&&previous.count/previous.days>=.5&&Math.abs(current.count-previous.count)<=Math.max(1,current.days*.2)?current.value-previous.value:null;
    return {current,previous,delta};
  }
  // Same-day paired observations. Unknown values never become zero.
  // Descriptive only: no causality, no predicted health outcomes.
  function pairedObservations(data,a,b){
    if(!metrics[a]||!metrics[b]||a===b||!Array.isArray(data))return null;
    const pairs=data.filter(d=>known(d.values?.[a])&&known(d.values?.[b])&&!d.partial?.[a]&&!d.partial?.[b]).map(d=>({date:d.date,a:d.values[a],b:d.values[b]}));
    const aCount=data.filter(d=>known(d.values?.[a])&&!d.partial?.[a]).length,bCount=data.filter(d=>known(d.values?.[b])&&!d.partial?.[b]).length;
    return {days:data.length,count:pairs.length,aCount,bCount,pairs,meanA:mean(pairs.map(p=>p.a)),meanB:mean(pairs.map(p=>p.b))};
  }
  function trainingContext(data,key){
    if(!metrics[key]||metrics[key].kind!=="mean"||!Array.isArray(data))return null;
    const training=data.filter(d=>known(d.values?.sessions)&&d.values.sessions>0);
    const other=data.filter(d=>!known(d.values?.sessions)||d.values.sessions===0);
    const group=rows=>{
      const values=rows.filter(d=>known(d.values?.[key])&&!d.partial?.[key]).map(d=>d.values[key]);
      return {days:rows.length,count:values.length,mean:values.length>=3?mean(values):null};
    };
    const a=group(training),b=group(other);
    return {training:a,other:b,difference:a.mean!==null&&b.mean!==null?a.mean-b.mean:null};
  }
  root.SytoHealthAnalytics={metrics,rows,summarize,buckets,compare,pairedObservations,trainingContext};
})(globalThis);
