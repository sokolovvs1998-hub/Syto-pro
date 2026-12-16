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
  // One observation per date. Manual and device measurements may describe
  // different things; a trend requires a consistent source across both periods.
  function sleepEvidence(days,minimum=3){
    const known=days.filter(d=>finite(d.sleep,0,24)&&d.sleepConflict!==true);
    const manual=known.filter(d=>d.sleepKind!=="device").length;
    const device=known.length-manual;
    const sources=new Set(known.map(d=>d.sleepKind==="device"?(d.sleepSourceKey||"device:unknown"):"manual"));
    return {count:known.length,mean:known.length>=minimum?mean(known.map(d=>d.sleep)):null,manual,device,mixed:sources.size>1,comparable:sources.size===1&&!sources.has("device:unknown"),source:sources.size===1?[...sources][0]:null};
  }
  function review(days, length){
    if (![7,30].includes(length) || !validDates(days,length)) return null;
    const minimum = length === 7 ? 3 : 12;
    const keys=["k","p","f","c","fib"];
    const nutrients=Object.fromEntries(keys.map(k=>{
      const known=days.filter(d=>d.complete&&finite(d.actual?.[k],0,1e6));
      const paired=known.filter(d=>finite(d.target?.[k],0.00001,1e6));
      return [k,{count:known.length,mean:mean(known.map(d=>d.actual[k])),paired:paired.length,actual:mean(paired.map(d=>d.actual[k])),target:mean(paired.map(d=>d.target[k]))}];
    }));
    const weight=days.filter(d=>finite(d.kg,25,400)).map(d=>d.kg);
    const sleep=sleepEvidence(days,minimum);
    return {minimum,logged:days.filter(d=>d.actual!=null).length,complete:days.filter(d=>d.complete&&d.actual!=null).length,nutrients,weight:{count:weight.length,mean:weight.length>=minimum?mean(weight):null},sleep,sessions:days.reduce((a,d)=>a+(d.sessions?.length||0),0),minutes:days.reduce((a,d)=>a+(d.sessions||[]).reduce((s,w)=>s+(finite(w.minutes,0,1440)?w.minutes:0),0),0),scheduled:days.reduce((a,d)=>a+(d.planned||0),0),unmatched:days.reduce((a,d)=>a+(d.unmatched||0),0)};
  }

  function foodHabits(days, length, mealNames) {
    if (![7, 30].includes(length) || !validDates(days, length)) return null;
    const C = root.SytoCatalog, Food = root.SytoFoodDetail;
    const confirmed = days.filter(day => day.complete && (day.food.length || day.supplements.length));
    const minimum = length === 7 ? 3 : 12;
    const keys = ["k", "p", "fib", ...Object.keys(Food.fields)];
    const nutrients = Object.fromEntries(keys.map(key => [key, { days: 0, total: 0, known: 0, entries: 0 }]));
    const products = new Map(), categories = new Map();
    const meals = Object.fromEntries(mealNames.map(meal => [meal, { k: [], p: [], recorded: 0 }]));
    const groups = { training: { days: 0, k: [], p: [] }, other: { days: 0, k: [], p: [] } };
    for (const day of confirmed) {
      const cover = Food.coverage(day.food, day.supplements);
      const group = groups[day.training ? "training" : "other"];
      group.days++;
      for (const key of keys) {
        const input = cover[key], output = nutrients[key];
        output.known += input.known;
        output.entries += input.count;
        if (input.complete) {
          output.days++;
          output.total += input.total;
          if (key === "k" || key === "p") group[key].push(input.total);
        }
      }
      const seen = new Set();
      for (const {product} of day.food) {
        const id = product.id || C.normalize(product.name);
        if (!seen.has(id)) {
          const row = products.get(id) || {name: product.name, days: 0};
          row.days++;
          products.set(id, row);
          seen.add(id);
        }
        const category = product.category23 || "unclassified";
        if (!categories.has(category)) categories.set(category, new Set());
        categories.get(category).add(day.date);
      }
      for (const meal of mealNames) {
        const lines = day.food.filter(item => item.meal === meal);
        const local = Food.coverage(lines);
        if (lines.length) meals[meal].recorded++;
        for (const key of ["k", "p"]) {
          if (cover[key].complete && cover[key].total > 0) meals[meal][key].push(lines.length ? local[key].total / cover[key].total : 0);
        }
      }
    }
    const result = row => ({ count: row.length, mean: row.length >= minimum ? mean(row) : null });
    return {
      days: confirmed.length, minimum, distinct: products.size,
      products: [...products.values()].sort((a, b) => b.days - a.days || a.name.localeCompare(b.name, "ru")).slice(0, 5),
      categories: [...categories].map(([key, dates]) => ({key, days: dates.size})).sort((a, b) => b.days - a.days),
      nutrients: Object.fromEntries(Object.entries(nutrients).map(([key, n]) => [key, {
        days: n.days, known: n.known, entries: n.entries,
        mean: n.days >= minimum ? n.total / n.days : null,
      }])),
      meals: mealNames.map(meal => ({meal, k: result(meals[meal].k), p: result(meals[meal].p), recorded: meals[meal].recorded})),
      groups: Object.fromEntries(Object.entries(groups).map(([key, g]) => [key, {days: g.days, k: result(g.k), p: result(g.p)}])),
    };
  }

  // Compact observations for the last seven finished calendar days.
  // Never infer a full diary, a missed workout or a zero measurement.
  function weekDigest(days,enabled){
    if(!validDates(days,7)||!Array.isArray(enabled))return null;
    const result={start:days[0].date,end:days[6].date,items:[]};
    const add=(module,key,value,count)=>result.items.push({module,key,value,count});
    if(enabled.includes("nutrition")){
      const logged=days.filter(d=>d.actual!=null).length;
      const full=days.filter(d=>d.complete&&finite(d.actual?.k,0,1e6));
      if(logged)add("nutrition","logged",logged,7);
      if(full.length>=3)add("nutrition","calories",mean(full.map(d=>d.actual.k)),full.length);
    }
    if(enabled.includes("athlete")){
      const sessions=days.flatMap(d=>d.sessions||[]);
      if(sessions.length)add("athlete","sessions",sessions.length,days.filter(d=>d.sessions?.length).length);
    }
    if(enabled.includes("recovery")){
      const sleep=sleepEvidence(days);
      if(sleep.mean!==null)add("recovery","sleep",sleep.mean,sleep.count);
      else if(sleep.count)add("recovery","sleepCount",sleep.count,7);
      if(sleep.count)result.sleep={manual:sleep.manual,device:sleep.device,mixed:sleep.mixed};
    }
    if(enabled.includes("body")){
      const weights=days.filter(d=>finite(d.kg,15,500));
      if(weights.length>=2)add("body","weightChange",weights.at(-1).kg-weights[0].kg,weights.length);
      else if(weights.length)add("body","weight",weights[0].kg,1);
    }
    return result;
  }
  // At most one optional observation, based on completed calendar days only.
  // Thresholds filter small fluctuations; they are not clinical cutoffs.
  function personalWeekInsight(days,enabled){
    if(!validDates(days,14)||!Array.isArray(enabled))return null;
    const previous=days.slice(0,7),current=days.slice(7);
    const compare=(key,min,max,threshold)=>{
      const a=previous.map(d=>d[key]).filter(v=>finite(v,min,max));
      const b=current.map(d=>d[key]).filter(v=>finite(v,min,max));
      if(a.length<4||b.length<4||Math.abs(a.length-b.length)>1)return null;
      const before=mean(a),after=mean(b),delta=after-before;
      return Math.abs(delta)>=threshold?{before,after,delta,previousCount:a.length,currentCount:b.length}:null;
    };
    if(enabled.includes("recovery")){
      const a=sleepEvidence(previous,4),b=sleepEvidence(current,4);
      if(a.comparable&&b.comparable&&a.source===b.source&&a.mean!==null&&b.mean!==null&&Math.abs(a.count-b.count)<=1&&Math.abs(b.mean-a.mean)>=.75)
        return {module:"recovery",key:"sleepChange",before:a.mean,after:b.mean,delta:b.mean-a.mean,previousCount:a.count,currentCount:b.count};
    }
    if(enabled.includes("body")){
      const weight=compare("kg",15,500,.5);
      if(weight)return {module:"body",key:"weightChange",...weight};
    }
    if(enabled.includes("nutrition")){
      const logged=current.filter(d=>d.actual!=null).length;
      const complete=current.filter(d=>d.complete&&finite(d.actual?.k,0,1e6)).length;
      if(logged>=5&&complete<=2)return {module:"nutrition",key:"coverage",logged,complete};
    }
    if(enabled.includes("athlete")){
      const count=rows=>rows.reduce((n,d)=>n+(d.sessions?.length||0),0);
      const before=count(previous),after=count(current);
      if(before>0&&after>0&&Math.abs(after-before)>=2)return {module:"athlete",key:"sessionChange",before,after,delta:after-before};
    }
    return null;
  }
  // Cross-module view of the selected training day. No diagnosis, readiness score,
  // calorie adjustment, or inferred completion. Missing observations stay missing.
  function trainingContext(input,enabled){
    if(!input||!Array.isArray(enabled)||!enabled.includes("athlete")||!enabled.some(k=>["nutrition","recovery","kitchen"].includes(k)))return null;
    const planned=Array.isArray(input.planned)?input.planned:[],sessions=Array.isArray(input.sessions)?input.sessions:[];
    if(!planned.length&&!sessions.length&&!input.trainingMarked&&!input.active)return null;
    const linked=new Set(sessions.map(s=>s?.athlete?.slot).filter(Boolean));
    const scheduledIds=new Set(planned.map(s=>s?.id).filter(Boolean));
    const linkedCount=[...scheduledIds].filter(id=>linked.has(id)).length;
    const result={training:{scheduled:scheduledIds.size,linked:linkedCount,sessions:sessions.length,active:input.active===true,marked:input.trainingMarked===true},future:input.future===true};
    if(enabled.includes("nutrition")){
      const actual=input.future?null:input.actual;
      const target=finite(input.target?.k,0.00001,1e6)?input.target.k:null;
      const k=finite(actual?.k,0,1e6)?actual.k:null;
      const p=finite(actual?.p,0,1e6)?actual.p:null;
      const proteinTarget=finite(input.target?.p,0.00001,1e6)?input.target.p:null;
      result.nutrition={k,target,p,proteinTarget,closed:!input.future&&input.closed===true,dayPlan:input.dayPlan===true,stale:input.dayPlan===true&&input.stale===true};
    }
    if(enabled.includes("recovery")){
      const sleep=!input.future&&finite(input.sleep?.value,0,24)&&!input.sleep?.conflict?input.sleep.value:null;
      result.recovery={sleep,source:sleep!==null&&["manual","device"].includes(input.sleep?.kind)?input.sleep.kind:null,conflict:!input.future&&input.sleep?.conflict===true};
    }
    if(enabled.includes("kitchen")){
      result.kitchen={plannedMeals:Array.isArray(input.meals)?input.meals.filter(s=>Array.isArray(s?.items)&&s.items.length>0).length:0};
    }
    return result;
  }
  // Short, actionable data-quality and workflow observations. No medical judgments,
  // inferred missed workouts, prescriptions or changes to targets.
  function assistantFocus(input,enabled){
    if(!input||!Array.isArray(enabled))return [];
    const items=[],has=key=>enabled.includes(key);
    const add=(module,key)=>items.push({module,key});
    if(has("athlete")&&input.today===true&&input.active===true)add("athlete","resumeWorkout");
    if(has("nutrition")&&input.dayPlanStale===true)add("nutrition","reviewDayGoal");
    if(has("recovery")&&input.future!==true&&input.sleepConflict===true)add("recovery","chooseSleepSource");
    if(has("nutrition")&&input.future!==true&&input.recorded===true&&!finite(input.actual?.k,0,1e6))add("nutrition","reviewNutrition");
    if(has("athlete")&&input.today===true&&Number.isInteger(input.scheduled)&&Number.isInteger(input.linked)&&input.scheduled>input.linked&&!input.active)add("athlete","viewSchedule");
    if(has("nutrition")&&input.past===true&&input.recorded===true&&input.closed!==true&&finite(input.actual?.k,0,1e6))add("nutrition","reviewDiary");
    return items.slice(0,3);
  }
  const weekly = days => review(days,7);

  // Compare only explicitly confirmed, modest day-plan additions on recorded training days.
  // This is an evidence gate, not a model that measures energy expenditure.
  function comparableDayGoals(days, baseline) {
    const extras=[];
    for(const d of days){
      if(d.baseGoal!==baseline || !finite(d.goal,1000,10000))return false;
      const extra=d.goal-baseline;
      if(!Number.isInteger(extra)||extra<0||extra>240)return false;
      if(extra>0 && (!d.planValid || !d.sessions?.length))return false;
      if(d.planValid===false)return false;
      extras.push(extra);
    }
    const weekly=Array.from({length:4},(_,i)=>extras.slice(i*7,i*7+7));
    for(let i=0;i<4;i++){
      const rows=days.slice(i*7,i*7+7), added=weekly[i];
      for(const training of [true,false]){
        if(added.some(e=>(e>0)===training)&&!rows.some((d,j)=>(added[j]>0)===training&&d.complete&&finite(d.k,500,10000)))return false;
      }
    }
    const averages=weekly.map(mean);
    return Math.max(...averages)-Math.min(...averages)<=Math.max(35,mean(averages)*.35);
  }

  // Same exercise ID, equipment/load mode, repetitions and two independent days
  // on each side. Compare median daily best working weight; no estimated 1RM.
  function strengthChanges(sessions, end){
    const t=Date.parse(end+"T00:00:00Z");
    if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==end)return [];
    const groups=new Map();
    for(const session of sessions){
      const date=Date.parse(session.date+"T00:00:00Z");
      const age=(t-date)/86400000;
      if(!Number.isInteger(age)||age<0||age>=28||session.athlete?.version!==1)continue;
      for(const exercise of session.exercises||[]){
        if(!exercise.exerciseId||exercise.unit!=="reps"||!["implement","added"].includes(exercise.mode))continue;
        for(const set of exercise.sets||[]){
          if(set.kind!=="work"||set.done!==true||!finite(set.load,0.01,1000)||!Number.isInteger(set.reps)||!finite(set.reps,1,30))continue;
          const key=JSON.stringify([exercise.exerciseId,exercise.mode,set.reps]);
          if(!groups.has(key))groups.set(key,{id:exercise.exerciseId,name:exercise.name,mode:exercise.mode,reps:set.reps,previous:new Map(),current:new Map()});
          const g=groups.get(key), dates=age<14?g.current:g.previous;
          dates.set(session.date,Math.max(dates.get(session.date)||0,set.load));
        }
      }
    }
    const median=a=>{a=[...a].sort((a,b)=>a-b);const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
    const pairs=[];
    for(const g of groups.values()){
      if(g.previous.size<2||g.current.size<2)continue;
      const previous=median(g.previous.values()),current=median(g.current.values());
      pairs.push({id:g.id,name:g.name,mode:g.mode,reps:g.reps,previous,current,delta:current-previous,previousDays:g.previous.size,currentDays:g.current.size});
    }
    pairs.sort((a,b)=>Math.min(b.previousDays,b.currentDays)-Math.min(a.previousDays,a.currentDays)||b.previousDays+b.currentDays-a.previousDays-a.currentDays||a.id.localeCompare(b.id)||a.mode.localeCompare(b.mode)||a.reps-b.reps);
    const used=new Set();
    return pairs.filter(p=>{const key=JSON.stringify([p.id,p.mode]);if(used.has(key))return false;used.add(key);return true;});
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
    if(!comparableDayGoals(days,targets.k))return result("variable");
    if(days.some(d=>d.unmatched>0))return result("planned");
    const types=new Set(days.flatMap(d=>(d.sessions||[]).map(s=>s.type)));
    if(types.has(null)||types.has(undefined)||days.some(d=>(d.sessions||[]).some(s=>!finite(s.minutes,1,1440))))return result("load");
    for(const type of types){
      const amounts=weeks.map(w=>w.reduce((s,d)=>s+(d.sessions||[]).filter(x=>x.type===type).reduce((a,x)=>a+x.minutes,0),0));
      if(Math.max(...amounts)-Math.min(...amounts)>Math.max(30,mean(amounts)*.35))return result("load");
    }
    const p=P.adaptation({profile,days,targets,recentAdjustment,supplementsChanged,allowDailyGoals:true});
    return p?result("proposal",p):result("stable");
  }
  root.SytoIntelligence={basis,weekly,review,weekDigest,personalWeekInsight,trainingContext,assistantFocus,sleepEvidence,foodHabits,assess,comparableDayGoals,strengthChanges};
})(globalThis);
