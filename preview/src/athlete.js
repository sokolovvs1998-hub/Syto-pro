(function (root) {
  "use strict";
  const setKinds = {
    work: "Рабочий",
    warmup: "Разминочный",
    failure: "Отказной",
    light: "Облегчённый",
    drop: "Дроп-сет",
  };
  const loadModes = {
    implement: "Вес снаряда",
    body: "Вес тела",
    added: "Доп. вес",
    assist: "Помощь тренажёра",
  };
  const planKinds = {
    full: "Всё тело",
    upper: "Верх / низ",
    ppl: "Жим / тяга / ноги",
    split: "Сплит",
    home: "Домашняя",
    sport: "Спортивная подготовка",
    custom: "Своя программа",
  };
  const text = (value, limit = 120) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= limit;
  const n = (value, min, max) =>
    Number.isFinite(value) && value >= min && value <= max;
  const optional = (value, min, max) => value == null || n(value, min, max);
  const arrays = (a, max, check) =>
    Array.isArray(a) && a.length <= max && a.every(check);
  const distinct = (a, key = "id") =>
    new Set(a.map((x) => x[key])).size === a.length;
  const blankSet = () => ({
    reps: 10,
    load: 0,
    rest: 90,
    rir: null,
    rpe: null,
    kind: "work",
    done: false,
  });

  function exerciseRow(exercise) {
    return {
      exerciseId: exercise.id,
      name: exercise.name,
      muscle: root.SytoExercises.muscles[exercise.primary] || "",
      unit: exercise.unit,
      mode: exercise.loadMode,
      group: "",
      sets: [blankSet()],
    };
  }
  function validSet(s, draft = false) {
    return (
      s &&
      ((draft && s.reps === null) ||
        (Number.isInteger(s.reps) && n(s.reps, 1, 1000))) &&
      ((draft && s.load === null) || n(s.load, 0, 1000)) &&
      optional(s.rest, 0, 3600) &&
      optional(s.rir, 0, 10) &&
      optional(s.rpe, 1, 10) &&
      Object.hasOwn(setKinds, s.kind) &&
      typeof s.done === "boolean"
    );
  }
  const validRepRange=r=>r&&Number.isInteger(r.min)&&Number.isInteger(r.max)&&r.min>=1&&r.max>=r.min&&r.max<=100;
  const validCycle=c=>c&&Array.isArray(c.lightWeeks)&&c.lightWeeks.length<=52&&new Set(c.lightWeeks).size===c.lightWeeks.length&&c.lightWeeks.every(w=>Number.isInteger(w)&&w>=1&&w<=52)&&[50,60,70,80].includes(c.volume);
  function cycleWeek(program,date){
    const days=(Date.parse(date+"T00:00:00Z")-Date.parse(program.start+"T00:00:00Z"))/86400000;
    return Number.isInteger(days)&&days>=0&&days<program.weeks*7?Math.floor(days/7)+1:null;
  }
  function plannedRows(rows,slot,program){
    const copy=rows.map(rowFromLegacy);
    const week=slot?.cycleWeek??(program&&slot?cycleWeek(program,slot.date):null);
    if(!program||!validCycle(program.cycle)||!program.cycle.lightWeeks.includes(week))return {rows:copy,light:false,week};
    for(const row of copy){
      const work=row.sets.filter(s=>s.kind==="work");
      const count=work.length?Math.max(1,Math.floor(work.length*program.cycle.volume/100)):0;
      let used=0;
      row.sets=row.sets.filter(s=>s.kind==="warmup"||(s.kind==="work"&&used++<count))
        .map(s=>({...s,done:false,kind:s.kind==="work"?"light":s.kind,rir:null,rpe:null}));
      if(!row.sets.length)row.sets=[{...blankSet(),kind:"light",reps:row.unit==="seconds"?20:8}];
    }
    return {rows:copy,light:true,week};
  }
  function repRange(row){return row.unit==="reps"&&validRepRange(row.repRange)?{...row.repRange}:{min:8,max:12};}
  function setRepRange(row,min,max){
    const range={min,max};
    if(row?.unit!=="reps"||!validRepRange(range))return false;
    row.repRange=range;return true;
  }
  // A new attempt may inherit planned repetitions and load, never observed effort.
  function freshSet(set){return {...blankSet(),...set,rir:null,rpe:null,done:false};}
  function templateSetEdit(row,index,field,value){
    if(!row||!Number.isInteger(index)||!row.sets[index]||!["reps","load","rest","kind"].includes(field))return false;
    const next=freshSet({...row.sets[index],[field]:value});
    if(row.mode==="body")next.load=0;
    if(!validSet(next))return false;
    row.sets[index]=next;return true;
  }
  function templateResize(row,count){
    if(!row?.sets?.length||!Number.isInteger(count)||count<1||count>100)return false;
    const previous=row.sets;
    row.sets=Array.from({length:count},(_,i)=>freshSet(previous[i]||previous.at(-1)));
    return true;
  }
  function templateMove(rows,index,delta){
    const next=index+delta;
    if(!Array.isArray(rows)||!Number.isInteger(index)||![-1,1].includes(delta)||index<0||index>=rows.length||next<0||next>=rows.length)return false;
    [rows[index],rows[next]]=[rows[next],rows[index]];return true;
  }
  function progressionEvidence(sessions,{asOf,mode="implement",unit="reps",min=8,max=12}={}){
    const days=new Map();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf||"")||!Number.isFinite(Date.parse(asOf))||!Object.hasOwn(loadModes,mode)||!["reps","seconds"].includes(unit)||!validRepRange({min,max}))return [];
    for(const row of sessions){
      if(typeof row.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.date))||row.date>asOf||!Array.isArray(row.sets))continue;
      const sets=row.sets.filter(s=>s?.done===true&&s.kind==="work"&&validSet(s));
      if(sets.length){if(!days.has(row.date))days.set(row.date,[]);days.get(row.date).push(...sets);}
    }
    return [...days.keys()].sort().reverse().slice(0,2).map(date=>{
      const sets=days.get(date),loads=sets.map(s=>s.load),effort=sets.filter(s=>s.rir!=null||s.rpe!=null);
      return {date,count:sets.length,total:sets.reduce((n,s)=>n+s.reps,0),loadMin:mode==="body"?null:Math.min(...loads),loadMax:mode==="body"?null:Math.max(...loads),effort:effort.length,hard:effort.filter(s=>(s.rir!=null&&s.rir<=1)||(s.rpe!=null&&s.rpe>=9)).length,atTarget:unit==="reps"?sets.filter(s=>s.reps>=max).length:null};
    });
  }
  function validRow(e, draft = false) {
    return (
      e &&
      text(e.name) &&
      text(e.exerciseId, 160) &&
      typeof e.muscle === "string" &&
      e.muscle.length <= 80 &&
      ["seconds", "reps"].includes(e.unit) &&
      (e.repRange===undefined||(e.unit==="reps"&&validRepRange(e.repRange))) &&
      Object.hasOwn(loadModes, e.mode) &&
      ["", "A", "B", "C", "D"].includes(e.group) &&
      arrays(e.sets, 100, (s) => validSet(s, draft)) &&
      e.sets.length > 0
    );
  }
  function validSession(w) {
    return (
      w.athlete === undefined ||
      (w.athlete?.version === 1 &&
        optional(w.athlete.rpe, 1, 10) &&
        (w.athlete.slot == null || text(w.athlete.slot)) &&
        arrays(w.exercises, 50, (e) => validRow(e)) &&
        w.exercises.length > 0 &&
        w.exercises.every((e) => e.sets.every((s) => s.done)))
    );
  }
  // A target is one observed set, not a combination of unrelated personal records.
  function validExerciseGoal(g){
    return !!g&&text(g.exerciseId,160)&&text(g.name)&&Object.hasOwn(loadModes,g.mode)&&["reps","seconds"].includes(g.unit)&&Number.isInteger(g.reps)&&n(g.reps,1,1000)&&(g.mode==="body"?g.load===null:n(g.load,0,1000));
  }
  const exerciseGoalKey=g=>JSON.stringify([g.exerciseId,g.mode,g.unit]);
  function exerciseGoals(data){return state(data).exerciseGoals||[];}
  function putExerciseGoal(data,goal){
    if(!validExerciseGoal(goal))return false;
    const existing=exerciseGoals(data),key=exerciseGoalKey(goal);
    const next=existing.filter(g=>exerciseGoalKey(g)!==key);
    if(next.length>=500)return false;
    writable(data).exerciseGoals=[...next,{exerciseId:goal.exerciseId,name:goal.name,mode:goal.mode,unit:goal.unit,reps:goal.reps,load:goal.load}];
    return true;
  }
  function removeExerciseGoal(data,goal){
    const key=exerciseGoalKey(goal),existing=exerciseGoals(data),next=existing.filter(g=>exerciseGoalKey(g)!==key);
    if(next.length===existing.length)return false;
    writable(data).exerciseGoals=next;return true;
  }
  function exerciseGoalProgress(goal,sport,asOf){
    if(!validExerciseGoal(goal)||typeof asOf!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(asOf)||!Number.isFinite(Date.parse(asOf)))return null;
    let achieved=null,bestReps=null,bestLoad=null,observations=0;
    const loadMatches=s=>goal.mode==="body"||(goal.mode==="assist"?s.load<=goal.load:s.load>=goal.load);
    for(const row of history(sport,goal.exerciseId,goal.mode,goal.unit)){
      if(!row.date||row.date>asOf||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.date)))continue;
      for(const s of row.sets||[]){
        if(s?.done!==true||s.kind!=="work"||!validSet(s))continue;
        observations++;
        const record={date:row.date,reps:s.reps,load:goal.mode==="body"?null:s.load};
        if(loadMatches(s)){
          if(!bestReps||s.reps>bestReps.reps||s.reps===bestReps.reps&&row.date>bestReps.date)bestReps=record;
          if(s.reps>=goal.reps&&(!achieved||row.date<achieved.date))achieved=record;
        }
        if(goal.mode!=="body"&&s.reps>=goal.reps&&(!bestLoad||(goal.mode==="assist"?s.load<bestLoad.load:s.load>bestLoad.load)||s.load===bestLoad.load&&row.date>bestLoad.date))bestLoad=record;
      }
    }
    return {achieved,bestReps,bestLoad,observations,ratio:bestReps?Math.min(1,bestReps.reps/goal.reps):null};
  }
  function validState(data, validDate) {
    const a = data.athlete;
    if (a === undefined) return true;
    return (
      a?.version === 1 &&
      arrays(
        a.custom,
        500,
        (e) =>
          e &&
          text(e.id) &&
          e.id.startsWith("custom-") &&
          text(e.name) &&
          arrays(e.aliases, 10, (x) => text(x)) &&
          Object.hasOwn(root.SytoExercises.equipment, e.gear) &&
          Object.hasOwn(root.SytoExercises.muscles, e.primary) &&
          arrays(e.secondary, 10, (x) =>
            Object.hasOwn(root.SytoExercises.muscles, x),
          ) &&
          ["reps", "seconds"].includes(e.unit) &&
          Object.hasOwn(loadModes, e.loadMode) &&
          ["strength", "functional"].includes(e.type) &&
          typeof e.technique === "string" &&
          e.technique.length <= 500,
      ) &&
      distinct(a.custom) &&
      arrays(a.favorites, 600, (e) => text(e)) &&
      new Set(a.favorites).size === a.favorites.length &&
      arrays(
        a.templates,
        500,
        (t) =>
          t &&
          text(t.id) &&
          text(t.name) &&
          arrays(t.exercises, 50, (e) => validRow(e)) &&
          t.exercises.length > 0,
      ) &&
      distinct(a.templates) &&
      arrays(
        a.programs,
        100,
        (p) =>
          p &&
          text(p.id) &&
          text(p.name) &&
          Object.hasOwn(planKinds, p.kind) &&
          Number.isInteger(p.weeks) &&
          n(p.weeks, 1, 52) &&
          (p.cycle===undefined||(validCycle(p.cycle)&&p.cycle.lightWeeks.every(w=>w<=p.weeks))) &&
          validDate(p.start) &&
          Array.isArray(p.days) &&
          p.days.length === 7 &&
          p.days.every((x) => x === null || text(x)),
      ) &&
      distinct(a.programs) &&
      arrays(
        a.schedule,
        5000,
        (s) =>
          s &&
          text(s.id) &&
          text(s.program) &&
          validDate(s.date) &&
          (s.template === null || text(s.template)) &&
          (s.cycleWeek===undefined||(Number.isInteger(s.cycleWeek)&&n(s.cycleWeek,1,52))) &&
          (s.time === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)),
      ) &&
      distinct(a.schedule) &&
      arrays(
        a.recovery,
        20000,
        (r) =>
          r &&
          validDate(r.date) &&
          optional(r.sleep, 0, 24) &&
          optional(r.pulse, 25, 220) &&
          [
            "quality",
            "feeling",
            "fatigue",
            "soreness",
            "stress",
            "readiness",
          ].every((k) => optional(r[k], 1, 5)),
      ) &&
      distinct(a.recovery, "date") &&
      arrays(
        a.supplementPlan,
        500,
        (t) =>
          t &&
          text(t.id) &&
          text(t.name) &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time) &&
          (t.source === null || text(t.source)),
      ) &&
      distinct(a.supplementPlan) &&
      arrays(
        a.supplementChecks,
        30000,
        (t) =>
          t &&
          text(t.id) &&
          validDate(t.date) &&
          text(t.plan) &&
          (t.record === null || text(t.record)),
      ) &&
      distinct(a.supplementChecks) &&
      (a.exerciseGoals===undefined||(arrays(a.exerciseGoals,500,validExerciseGoal)&&new Set(a.exerciseGoals.map(exerciseGoalKey)).size===a.exerciseGoals.length))
    );
  }
  function state(s) {
    return (
      s.athlete ?? {
        version: 1,
        custom: [],
        favorites: [],
        templates: [],
        programs: [],
        schedule: [],
        recovery: [],
        supplementPlan: [],
        supplementChecks: [],
      }
    );
  }
  function writable(s) {
    return (s.athlete ??= state(s));
  }
  // Starter programs are reusable definitions, never automatic prescriptions.
  // Each import creates independent templates, program and calendar slots.
  const programPresets=[
    {id:"full-3",name:"Всё тело · 3 дня",kind:"full",level:"Начальный",equipment:"Тренажёрный зал",weeks:4,days:[0,null,1,null,0,null,null],sessions:[
      {name:"Всё тело A",rows:[["leg-press",2,10,120],["db-bench",2,10,120],["seated-row",2,10,120],["leg-curl-seated",2,12,90],["plank",2,20,60]]},
      {name:"Всё тело B",rows:[["db-goblet",2,10,120],["lat-pulldown",2,10,120],["machine-chest",2,10,120],["db-rdl",2,10,120],["dead-bug",2,8,60]]}]},
    {id:"upper-lower-4",name:"Верх / низ · 4 дня",kind:"upper",level:"Средний",equipment:"Тренажёрный зал",weeks:6,days:[0,1,null,2,3,null,null],sessions:[
      {name:"Верх A",rows:[["bench-press",3,8,150],["seated-row",3,10,120],["lat-pulldown",2,10,120],["lateral-raise",2,12,90],["pushdown",2,12,90]]},
      {name:"Низ A",rows:[["back-squat",3,8,150],["rdl",3,8,150],["leg-extension",2,12,90],["calf-standing",2,12,90],["plank",2,30,60]]},
      {name:"Верх B",rows:[["db-incline",3,10,120],["machine-row",3,10,120],["db-seated-press",2,10,120],["face-pull",2,12,90],["db-curl",2,12,90]]},
      {name:"Низ B",rows:[["leg-press",3,10,150],["hip-thrust",3,10,120],["leg-curl-seated",2,12,90],["calf-seated",2,12,90],["dead-bug",2,10,60]]}]},
    {id:"ppl-3",name:"Жим / тяга / ноги · 3 дня",kind:"ppl",level:"Средний",equipment:"Тренажёрный зал",weeks:6,days:[0,null,1,null,2,null,null],sessions:[
      {name:"Жим",rows:[["bench-press",3,8,150],["db-incline",3,10,120],["db-overhead",2,10,120],["lateral-raise",2,12,90],["pushdown",2,12,90]]},
      {name:"Тяга",rows:[["lat-pulldown",3,10,120],["barbell-row",3,8,150],["face-pull",2,12,90],["db-curl",2,12,90],["hammer-curl",2,12,90]]},
      {name:"Ноги",rows:[["back-squat",3,8,150],["rdl",3,8,150],["leg-press",2,10,120],["leg-curl-seated",2,12,90],["calf-standing",2,12,90]]}]},
    {id:"home-db-3",name:"Дома с гантелями · 3 дня",kind:"home",level:"Начальный / средний",equipment:"Гантели, коврик",weeks:4,days:[0,null,1,null,0,null,null],sessions:[
      {name:"Дом A",rows:[["db-goblet",2,10,120],["db-floor-press",2,10,120],["db-row",2,10,120],["db-rdl",2,10,120],["dead-bug",2,8,60]]},
      {name:"Дом B",rows:[["db-reverse-lunge",2,8,120],["db-overhead",2,10,120],["db-row",2,10,120],["glute-bridge",2,12,90],["side-plank",2,20,60]]}]},
    {id:"home-body-2",name:"Дома без отягощений · 2 дня",kind:"home",level:"Начальный",equipment:"Коврик, устойчивая опора",weeks:4,days:[0,null,null,1,null,null,null],sessions:[
      {name:"Дом без веса A",rows:[["air-squat",2,10,90],["push-up-knee",2,6,90],["glute-bridge",2,10,90],["bird-dog",2,8,60]]},
      {name:"Дом без веса B",rows:[["sit-to-stand",2,10,90],["push-up-incline",2,8,90],["body-calf-raise",2,12,90],["dead-bug",2,8,60]]}]},
    {id:"machines-2",name:"Тренажёры · 2 дня",kind:"full",level:"Начальный",equipment:"Тренажёрный зал",weeks:4,days:[0,null,null,1,null,null,null],sessions:[
      {name:"Тренажёры A",rows:[["leg-press",2,10,120],["machine-chest",2,10,120],["machine-row",2,10,120],["leg-curl-seated",2,12,90]]},
      {name:"Тренажёры B",rows:[["leg-press",2,10,120],["lat-pulldown",2,10,120],["machine-overhead",2,10,120],["leg-curl-lying",2,12,90],["calf-seated",2,12,90]]}]}
  ];
  // Original templates. Each list specifies the training days and the actual blocks.
  // In the diary, the user supplies all working loads and can edit or replace every block.
  const editorialPrograms = [
    ["start-body-one","ОФП с собственным весом · 1 день","home","Начальный","Коврик, устойчивая опора",3,[0],[
      ["Освоение опоры",["sit-to-stand",2,8,90],["push-up-incline",2,6,90],["bird-dog",2,6,60],["body-calf-raise",2,10,60]]]],
    ["compact-gym-one","Базовые движения в зале · 1 день","full","Начальный","Тренажёры и гантели",4,[0],[
      ["Присед, жим и тяга",["db-goblet",2,8,120],["machine-chest",2,8,120],["lat-pulldown",2,10,90],["glute-bridge",2,10,60]]]],
    ["bands-two","Домашняя ОФП с петлёй · 2 дня","home","Начальный","Резиновая петля, коврик",4,[0,3],[
      ["Корпус и опора",["air-squat",2,10,75],["push-up-knee",2,8,90],["band-dorsiflexion",2,10,60],["dead-bug",2,8,60]],
      ["Таз и плечи",["glute-bridge",2,10,75],["band-external-rotation",2,10,60],["bird-dog",2,8,60],["side-plank",2,15,60]]]],
    ["dumbbell-full-two","Всё тело с гантелями · 2 дня","home","Начальный","Гантели, коврик",4,[0,3],[
      ["Присед и горизонтальный жим",["db-goblet",2,8,120],["db-floor-press",2,8,120],["db-row",2,10,90]],
      ["Выпад и вертикальный жим",["db-reverse-lunge",2,8,120],["db-overhead",2,8,90],["db-rdl",2,10,120]]]],
    ["free-weights-two","База со свободными весами · 2 дня","full","Начальный / средний","Штанга, гантели, рама",5,[0,3],[
      ["Присед и тяга гантели",["back-squat",3,6,150],["db-bench",2,8,120],["db-row",3,8,120]],
      ["Наклон и жим",["rdl",3,6,150],["bench-press",3,6,150],["db-reverse-lunge",2,8,120]]]],
    ["kettlebell-fundamentals","Гиря: базовые движения · 2 дня","full","Начальный","Одна гиря",4,[0,3],[
      ["Присед и опора",["kb-rack-squat-one",2,8,120],["kb-overhead-press",2,5,120],["side-plank",2,15,60]],
      ["Стойка и контроль",["kb-rack-hold",2,15,90],["glute-bridge",2,10,75],["bird-dog",2,8,60]]]],
    ["strength-powerlift-three","Силовое троеборье: техника · 3 дня","full","Средний","Штанга, скамья и рама",5,[0,2,4],[
      ["Присед",["back-squat",3,5,180],["leg-curl-seated",2,10,90],["side-plank",2,20,60]],
      ["Жим лёжа",["bench-press",3,5,180],["seated-row",3,8,120],["pushdown",2,10,90]],
      ["Тяговой день",["rdl",3,5,180],["db-reverse-lunge",2,8,120],["dead-bug",2,8,60]]]],
    ["pullup-prep-two","Подготовка к подтягиванию · 2 дня","home","Начальный / средний","Турник, гантели",4,[0,3],[
      ["Тяга и контроль корпуса",["db-row",3,8,120],["regional-mobility-scap-push",2,8,60],["dead-bug",2,8,60]],
      ["Подтягивание и удержание",["pull-up",2,3,150],["hanging-knee-oblique",2,6,90],["db-curl",2,8,90]]]],
    ["upper-emphasis-three","Тренажёрный зал с акцентом на верх · 3 дня","upper","Средний","Тренажёры, гантели, штанга",4,[0,2,4],[
      ["Жим и плечи",["bench-press",3,8,150],["db-overhead",2,10,120],["lateral-raise",2,12,90]],
      ["Ноги и корпус",["leg-press",3,10,120],["leg-curl-seated",3,10,90],["plank",2,20,60]],
      ["Тяга и руки",["lat-pulldown",3,8,120],["machine-row",3,8,120],["hammer-curl",2,10,90]]]],
    ["balance-mobility-two","Мобильность кистей, таза и стоп · 2 дня","home","Начальный","Коврик и опора",3,[0,3],[
      ["Кисти и плечевой пояс",["regional-mobility-wrist",2,8,60],["regional-mobility-scap-push",2,8,60],["wall-slide",2,8,60]],
      ["Таз и стопа",["regional-mobility-hip-rot",2,6,60],["ankle-rock",2,8,60],["regional-mobility-toes",2,15,60]]]],
    ["support-run-one","Силовое дополнение к бегу · 1 день","full","Начальный","Гантели, коврик",4,[0],[
      ["Стопа и устойчивость",["db-reverse-lunge",2,8,120],["db-rdl",2,8,120],["body-calf-raise",2,12,60],["side-plank",2,20,60]]]],
    ["run-technique-two","Беговая азбука · 2 дня","full","Начальный / средний","Разметки, ровная площадка",3,[0,3],[
      ["Ведение шага",["regional-run-march",2,20,60],["regional-run-wicket",2,15,75],["ankle-rock",2,8,60]],
      ["Ритм и ускорение",["regional-run-stride",3,12,90],["regional-track-line-hop",2,8,75],["body-calf-raise",2,10,60]]]],
    ["hockey-ice-one","Хоккей: техника на льду · 1 день","full","Начальный / средний","Лёд, коньки и клюшка",3,[0],[
      ["Ребро, остановка, шайба",["regional-hockey-edge-glide",2,15,60],["regional-hockey-stop",2,6,75],["regional-hockey-stickhandling",3,20,60],["regional-hockey-pass-wall",2,8,60]]]],
    ["hockey-dry-two","Хоккей: сухая подготовка · 2 дня","full","Начальный / средний","Гантели, площадка",4,[0,3],[
      ["Ноги и боковой шаг",["hockey-lateral-shuffle",2,15,60],["db-goblet",2,8,120],["side-plank",2,20,60]],
      ["Перекрёст и торможение корпуса",["hockey-crossover-step",2,15,60],["db-reverse-lunge",2,8,120],["regional-mobility-hip-rot",2,6,60]]]],
    ["football-control-two","Футбол: работа с мячом · 2 дня","full","Начальный","Мяч, стена, площадка",3,[0,3],[
      ["Короткий пас",["regional-ball-insides",3,20,60],["regional-ball-wall-pass",3,10,60],["regional-ball-sole-stop",2,8,60]],
      ["Первое касание",["regional-ball-first-touch",3,8,60],["regional-run-march",2,20,60],["regional-track-line-hop",2,8,75]]]],
    ["boxing-footwork-two","Бокс: работа ног и дистанция · 2 дня","full","Начальный","Зал, мешок и перчатки",4,[0,3],[
      ["Дистанция и уклон",["regional-box-step-pivot",2,8,60],["regional-box-slip-line",3,20,60],["regional-box-shadow",3,30,60]],
      ["Возврат в стойку",["regional-box-bag-jab",3,8,75],["regional-box-shadow",3,25,60],["side-plank",2,20,60]]]],
    ["wrestling-ground-two","Борьба и самбо: перемещения на ковре · 2 дня","full","Начальный","Ковёр",3,[0,3],[
      ["Уход тазом",["regional-grapple-shrimp",3,6,75],["regional-grapple-level",2,8,75],["glute-bridge",2,10,60]],
      ["Возвращение в стойку",["regional-grapple-hip-switch",2,6,75],["regional-grapple-stand",2,6,75],["bird-dog",2,8,60]]]],
    ["swim-technique-one","Плавание: опора и работа ног · 1 день","full","Начальный","Бассейн, доска",3,[0],[
      ["Техника в спокойном темпе",["regional-swim-scull",3,20,60],["regional-swim-kick-board",4,20,75]]]],
    ["ski-indoor-two","Лыжи: имитация отталкивания · 2 дня","full","Начальный / средний","Петля, устойчивая опора",4,[0,3],[
      ["Попеременная работа",["regional-ski-diagonal-band",3,20,75],["db-reverse-lunge",2,8,120],["bird-dog",2,8,60]],
      ["Двойное отталкивание",["regional-ski-double-band",3,20,75],["air-squat",2,10,75],["plank",2,20,60]]]],
    ["bike-cadence-one","Велотренажёр: техника каденса · 1 день","full","Начальный","Велотренажёр",4,[0],[
      ["Ровное педалирование",["regional-bike-cadence",4,25,90],["regional-mobility-hip-rot",2,6,60],["ankle-rock",2,8,60]]]],
    ["gymnastics-floor-two","Гимнастическая ОФП на ковре · 2 дня","home","Начальный / средний","Коврик и низкие брусья",4,[0,3],[
      ["Перекаты и контроль корпуса",["regional-gym-log-roll",2,8,60],["regional-gym-dish-rock",2,8,75],["dead-bug",2,8,60]],
      ["Упор и лопатки",["regional-gym-support-tuck",2,12,90],["regional-mobility-scap-push",2,8,60],["regional-mobility-wrist",2,8,60]]]],
  ].map(([id,name,kind,level,equipment,weeks,weekdays,blocks])=>({
    id,name,kind,level,equipment,weeks,
    days:Array.from({length:7},(_,day)=>weekdays.includes(day)?weekdays.indexOf(day):null),
    sessions:blocks.map(([name,...rows])=>({name,rows})),
  }));
  programPresets.push(...editorialPrograms);
  function presetPreview(key){
    const p=programPresets.find(x=>x.id===key);
    return p?structuredClone(p):null;
  }
  function instantiatePreset(key,{start,weeks,makeId,shiftDate,cycle}){
    const p=presetPreview(key);
    if(!p||typeof makeId!=="function"||typeof shiftDate!=="function"||
       typeof start!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(start)||
       !Number.isInteger(weeks)||weeks<1||weeks>52)return null;
    if(cycle!==undefined&&(!validCycle(cycle)||cycle.lightWeeks.some(w=>w>weeks)))return null;
    const catalog=new Map(root.SytoExercises.exercises.map(e=>[e.id,e]));
    const templates=p.sessions.map(t=>({
      id:makeId(),name:t.name,exercises:t.rows.map(([key,count,reps,rest])=>{
        const e=catalog.get(key);
        if(!e)throw Error("Unknown preset exercise: "+key);
        const row=exerciseRow(e);
        row.sets=Array.from({length:count},()=>({...blankSet(),reps,rest}));
        if(e.unit==="reps")row.repRange={min:reps,max:Math.min(100,reps+2)};
        return row;
      })
    }));
    const program={id:makeId(),name:p.name,kind:p.kind,start,weeks,days:p.days.map(i=>i===null?null:templates[i].id),...(cycle?{cycle:structuredClone(cycle)}:{})};
    const schedule=Array.from({length:weeks*7},(_,offset)=>({id:makeId(),date:shiftDate(start,offset),program:program.id,template:program.days[offset%7],time:"",cycleWeek:Math.floor(offset/7)+1}));
    return {program,templates,schedule};
  }
  function addPreset(data,plan,validDate){
    if(!plan||!plan.program||!Array.isArray(plan.templates)||!Array.isArray(plan.schedule))return false;
    const a=state(data);
    const next={...a,templates:[...a.templates,...plan.templates],programs:[...a.programs,plan.program],schedule:[...a.schedule,...plan.schedule]};
    if(!validState({athlete:next},validDate))return false;
    data.athlete=next;return true;
  }

  function rowFromLegacy(e) {
    return {
      ...e,
      exerciseId: e.exerciseId || "legacy:" + e.name,
      unit: e.unit || "reps",
      mode: e.mode || "implement",
      group: e.group || "",
      sets: e.sets.map(freshSet),
    };
  }
  function makeDraft(id, date, name, rows, now, slot = null) {
    return {
      version: 1,
      id,
      date,
      name,
      slot,
      rev: 0,
      started: now,
      paused: null,
      pausedMs: 0,
      restUntil: null,
      restStartedAt: null,
      exercises: rows.map(rowFromLegacy),
    };
  }
  function validDraft(d, dateCheck) {
    return (
      d?.version === 1 &&
      text(d.id) &&
      dateCheck(d.date) &&
      typeof d.name === "string" &&
      d.name.length <= 120 &&
      Number.isSafeInteger(d.rev) &&
      d.rev >= 0 &&
      n(d.started, 0, 8.64e15) &&
      n(d.pausedMs, 0, 8.64e15) &&
      optional(d.paused, 0, 8.64e15) &&
      optional(d.restUntil, 0, 8.64e15) &&
      (d.restStartedAt == null || (n(d.restStartedAt,0,8.64e15) && d.restUntil!==null && d.restStartedAt<=d.restUntil)) &&
      (d.slot === null || text(d.slot)) &&
      arrays(d.exercises, 50, (e) => validRow(e, true))
    );
  }
  function elapsed(draft, now) {
    return Math.max(0, (draft.paused ?? now) - draft.started - draft.pausedMs);
  }
  function togglePause(draft, now) {
    if (draft.paused === null) draft.paused = now;
    else {
      draft.pausedMs += Math.max(0, now - draft.paused);
      draft.paused = null;
    }
  }
  function toggleSet(draft, i, j, now) {
    const set = draft.exercises[i].sets[j];
    if (!validSet(set)) return false;
    set.done = !set.done;
    if (!set.done) draft.restUntil = null;
    else {
      const row = draft.exercises[i];
      const pairedPending =
        row.group &&
        draft.exercises.some(
          (e, k) =>
            i !== k && e.group === row.group && e.sets[j] && !e.sets[j].done,
        );
      draft.restUntil =
        !pairedPending && set.rest > 0
          ? now + Math.round(set.rest * 1000)
          : null;
    }
    draft.restStartedAt=draft.restUntil===null?null:now;
    return true;
  }
  function slotStatus(slot,templates,sport,draft,now){
    if(!slot||!slot.template)return "missing";
    if(sport.some(w=>w.athlete?.slot===slot.id))return "completed";
    if(draft?.slot===slot.id)return "active";
    if(!templates.some(t=>t.id===slot.template))return "missing";
    if(slot.date>now)return "future";
    return draft?"blocked":"ready";
  }
  // Group by original cycle week; moving a session changes its date, not its phase.
  function programProgress(program,schedule,sport,templates,asOf,active=null){
    if(!program||!Number.isInteger(program.weeks)||program.weeks<1||program.weeks>52)return null;
    const names=new Set(templates.map(t=>t.id)),finished=new Set(sport.filter(w=>w.date<=asOf).map(w=>w.athlete?.slot).filter(Boolean));
    const empty=()=>({planned:0,completed:0,overdue:0,today:0,future:0,unavailable:0,active:0});
    const weeks=Array.from({length:program.weeks},(_,i)=>({week:i+1,light:!!program.cycle?.lightWeeks.includes(i+1),...empty()}));
    const outside=empty(),total=empty(),seen=new Set();
    let next=null;
    for(const slot of schedule){
      if(slot.program!==program.id||!slot.template||seen.has(slot.id))continue;
      seen.add(slot.id);
      const week=slot.cycleWeek??cycleWeek(program,slot.date),bucket=weeks[week-1]||outside;
      const status=finished.has(slot.id)?"completed":active?.slot===slot.id?"active":!names.has(slot.template)?"unavailable":slot.date<asOf?"overdue":slot.date===asOf?"today":"future";
      for(const target of [bucket,total]){target.planned++;target[status]++;}
      if(["today","future","overdue"].includes(status)&&(!next||slot.date<next.date||slot.date===next.date&&slot.time<next.time))next={id:slot.id,date:slot.date,time:slot.time,template:slot.template,status};
    }
    return {weeks,outside,total,currentWeek:cycleWeek(program,asOf),next};
  }
  function completed(draft) {
    return draft.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
      .filter((e) => e.sets.length > 0);
  }
  function history(sport, key, mode, unit) {
    return sport
      .flatMap((w) =>
        (w.exercises || [])
          .filter(
            (e) =>
              (e.exerciseId || "legacy:" + e.name) === key &&
              (e.mode || "implement") === mode &&
              (e.unit || "reps") === unit,
          )
          .map((e) => ({ date: w.date, sets: e.sets })),
      )
      .reverse()
      .sort((a, b) => b.date.localeCompare(a.date));
  }
  // Records are observed completed sets, not template defaults, warmups or estimates.
  function strengthRecords(sessions,mode,unit,asOf){
    const external=mode==="implement"||mode==="added";
    const dated=new Map();
    let bestLoad=null,bestReps=null,sets=0;
    const best=(record,value,date)=>!record||value>record.value||(value===record.value&&date>record.date)?{value,date}:record;
    for(const row of sessions){
      if(!row.date||row.date>asOf)continue;
      for(const s of row.sets||[]){
        if(s?.done!==true||s.kind==="warmup"||!validSet(s))continue;
        sets++;
        bestReps=best(bestReps,s.reps,row.date);
        if(external)bestLoad=best(bestLoad,s.load,row.date);
        const value=external?s.load:s.reps;
        dated.set(row.date,Math.max(dated.get(row.date)??0,value));
      }
    }
    const daily=[...dated].sort(([a],[b])=>a.localeCompare(b)).slice(-10).map(([date,value])=>({date,value}));
    return {bestLoad,bestReps,sets,daily,metric:external?"kg":unit==="seconds"?"seconds":"reps"};
  }
  function stats(sessions, mode, unit) {
    const sets = sessions
      .flatMap((e) => e.sets)
      .filter((s) => s.kind !== "warmup");
    const external = mode === "implement" || mode === "added";
    return {
      sessions: sessions.length,
      sets: sets.length,
      volume:
        external && unit === "reps"
          ? sets.reduce((sum, s) => sum + s.reps * s.load, 0)
          : null,
      load:
        external && sets.length
          ? sets.reduce((max, s) => Math.max(max, s.load), 0)
          : null,
      reps: sets.reduce((max, s) => Math.max(max, s.reps), 0),
      estimate:
        mode === "implement" && unit === "reps"
          ? sets.reduce(
              (max, s) =>
                s.reps <= 10
                  ? Math.max(max, s.load * (s.reps === 1 ? 1 : 1 + s.reps / 30))
                  : max,
              0,
            )
          : null,
    };
  }
  // Historical primary muscle is the recorded label. Secondary involvement is
  // a catalog estimate, never counted as extra direct sets or training tonnage.
  function muscleAnalytics(sport,{end,days=7,custom=[],recovery=[]}={}){
    const iso=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
    if(!iso(end)||![7,14,28].includes(days))return null;
    const offset=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
    const start=offset(end,1-days),priorStart=offset(start,-days);
    const catalog=new Map(root.SytoExercises.search("",{custom}).map(e=>[e.id,e]));
    const labels=new Set(Object.values(root.SytoExercises.muscles));
    const fresh=()=>({sets:0,light:0,timedSets:0,seconds:0,reps:0,tonnage:0,weightedSets:0,secondary:0,dates:new Set(),secondaryDates:new Set(),effortSets:0,hardSets:0,unknown:0});
    const current=new Map(),previous=new Map(),daily=new Map();
    const get=(map,key)=>{if(!map.has(key))map.set(key,fresh());return map.get(key);};
    const totals=fresh(),priorTotals=fresh();
    let sessions=0,priorSessions=0,skipped=0;
    for(const w of sport||[]){
      if(!iso(w.date)||w.date<priorStart||w.date>end||!Array.isArray(w.exercises))continue;
      const inPeriod=w.date>=start;
      const target=inPeriod?current:previous,all=inPeriod?totals:priorTotals;
      let included=false;
      for(const e of w.exercises){
        if(!Array.isArray(e.sets))continue;
        const entry=catalog.get(e.exerciseId);
        const label=labels.has(e.muscle)?e.muscle:"Не классифицировано";
        const secondary=entry&&root.SytoExercises.muscles[entry.primary]===label?[...new Set(entry.secondary.map(m=>root.SytoExercises.muscles[m]).filter(m=>m&&m!==label))]:[];
        for(const s of e.sets){
          if(s?.kind==="warmup")continue;
          if(s?.done!==true||!Number.isInteger(s.reps)||s.reps<1||s.reps>1000||!["reps","seconds"].includes(e.unit)||!Object.hasOwn(loadModes,e.mode)){if(inPeriod)skipped++;continue;}
          included=true;
          const muscle=get(target,label),day=inPeriod?get(daily,w.date):null;
          const isTimed=e.unit==="seconds",isLight=s.kind==="light";
          for(const rec of [muscle,all,...(day?[day]:[])]){
            if(isTimed){rec.timedSets++;rec.seconds+=s.reps;}
            else {
              rec.sets++;rec.reps+=s.reps;if(isLight)rec.light++;
              if(["implement","added"].includes(e.mode)&&Number.isFinite(s.load)&&s.load>0&&s.load<=1000){rec.tonnage+=s.load*s.reps;rec.weightedSets++;}
              if(s.kind==="work"&&(Number.isFinite(s.rir)||Number.isFinite(s.rpe))){
                rec.effortSets++;if((Number.isFinite(s.rir)&&s.rir<=1)||(Number.isFinite(s.rpe)&&s.rpe>=9))rec.hardSets++;
              }
            }
            rec.dates.add(w.date);
            if(label==="Не классифицировано")rec.unknown++;
          }
          if(!isTimed)for(const name of secondary){const rec=get(target,name);rec.secondary++;rec.secondaryDates.add(w.date);}
        }
      }
      if(included){if(inPeriod)sessions++;else priorSessions++;}
    }
    const serialize=({dates,secondaryDates,...rec})=>({...rec,tonnage:Math.round(rec.tonnage*10)/10,frequency:dates.size,secondaryFrequency:secondaryDates.size});
    const groups=[...new Set([...current.keys(),...previous.keys()])].map(name=>({name,...serialize(current.get(name)||fresh()),previous:serialize(previous.get(name)||fresh())})).sort((a,b)=>b.sets-a.sets||b.timedSets-a.timedSets||b.secondary-a.secondary||a.name.localeCompare(b.name,"ru"));
    const observed=new Map(recovery.filter(r=>iso(r.date)&&r.date>=start&&r.date<=end).map(r=>[r.date,r]));
    const timeline=Array.from({length:days},(_,i)=>{const date=offset(start,i),r=observed.get(date);return {date,...serialize(daily.get(date)||fresh()),sleep:Number.isFinite(r?.sleep)?r.sleep:null,readiness:Number.isFinite(r?.readiness)?r.readiness:null,fatigue:Number.isFinite(r?.fatigue)?r.fatigue:null};});
    return {start,end,priorStart,priorEnd:offset(start,-1),days,groups,totals:serialize(totals),previous:serialize(priorTotals),sessions,priorSessions,skipped,timeline};
  }
  // Descriptive recovery report: unknowns remain null, comparisons use observed
  // days only. No readiness score or medical inference is generated.
  function recoveryAnalytics(rows,{end,days=7}={}){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(end||"")||!Number.isFinite(Date.parse(end))||![7,14,28].includes(days))return null;
    if(new Date(end+"T00:00:00Z").toISOString().slice(0,10)!==end)return null;
    const offset=(n)=>new Date(Date.parse(end+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
    const input=new Map((rows||[]).filter(r=>r&&typeof r.date==="string").map(r=>[r.date,r]));
    const scalar=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max?x:null;
    const series=Array.from({length:days*2},(_,i)=>{
      const date=offset(i-days*2+1),r=input.get(date)||{};
      const o={date,sleep:r.sleepConflict?null:scalar(r.sleep,0,24),pulse:r.pulseConflict?null:scalar(r.pulse,25,220)};
      for(const key of ["sleep","pulse"]){
        o[key+"Kind"]=o[key]===null?"missing":r[key+"Kind"]==="device"?"device":"manual";
        o[key+"SourceKey"]=o[key+"Kind"]==="device"?r[key+"SourceKey"]??null:null;
      }
      for(const k of ["quality","feeling","fatigue","soreness","stress","readiness"])o[k]=scalar(r[k],1,5);
      o.sessions=Number.isInteger(r.sessions)&&r.sessions>=0?r.sessions:null;
      o.minutes=scalar(r.minutes,0,1440);
      o.sets=Number.isInteger(r.sets)&&r.sets>=0?r.sets:null;
      o.timedSets=Number.isInteger(r.timedSets)&&r.timedSets>=0?r.timedSets:null;
      o.nutrition={};
      for(const k of ["k","p","c"]){
        const actual=r.nutrition?.[k];
        const goal=r.goals?.[k];
        o.nutrition[k]={actual:r.closed===true&&actual?.complete===true&&Number.isFinite(actual.total)&&actual.total>=0?actual.total:null,goal:Number.isFinite(goal)&&goal>0?goal:null};
      }
      return o;
    });
    const current=series.slice(days),previous=series.slice(0,days),today=current.at(-1);
    const measure=(list,key)=>{
      const values=list.map(r=>r[key]).filter(Number.isFinite);
      return {count:values.length,mean:values.length>=3?values.reduce((a,b)=>a+b,0)/values.length:null};
    };
    const metrics={};
    for(const key of ["sleep","pulse","quality","feeling","fatigue","soreness","stress","readiness"]){
      const now=measure(current,key),prior=measure(previous,key);
      const sourceInfo=list=>{
        const known=list.filter(r=>Number.isFinite(r[key]));
        const manual=known.filter(r=>r[key+"Kind"]==="manual").length;
        const ids=new Set(known.map(r=>r[key+"Kind"]==="device"?r[key+"SourceKey"]?"device:"+r[key+"SourceKey"]:"device:unknown":"manual"));
        return {manual,device:known.length-manual,mixed:ids.size>1,identity:ids.size===1&&!ids.has("device:unknown")?[...ids][0]:null};
      };
      const measured=key==="sleep"||key==="pulse";
      const sources=measured?sourceInfo(current):null,priorSources=measured?sourceInfo(previous):null;
      const comparable=!measured||sources.identity!==null&&sources.identity===priorSources.identity;
      metrics[key]={...now,previous:prior,delta:comparable&&now.mean!==null&&prior.mean!==null?now.mean-prior.mean:null,
        ...(measured?{sources,priorSources,sourceChanged:!comparable&&now.mean!==null&&prior.mean!==null}:{})};
    }
    const nutrition={};
    for(const key of ["k","p","c"]){
      const known=current.filter(r=>r.nutrition[key].actual!==null);
      const paired=known.filter(r=>r.nutrition[key].goal!==null);
      nutrition[key]={count:known.length,mean:known.length>=3?known.reduce((n,r)=>n+r.nutrition[key].actual,0)/known.length:null,
        paired:paired.length,belowGoal:paired.filter(r=>r.nutrition[key].actual<r.nutrition[key].goal).length};
    }
    const signals=[];
    // User-entered 1–5 scales; flags are not diagnoses or a training clearance.
    if(today.readiness!==null&&today.readiness<=2)signals.push({key:"readiness",text:"Низкая отмеченная готовность"});
    if(today.feeling!==null&&today.feeling<=2)signals.push({key:"feeling",text:"Низкая оценка самочувствия"});
    if(today.fatigue!==null&&today.fatigue>=4)signals.push({key:"fatigue",text:"Высокая отмеченная усталость"});
    if(today.soreness!==null&&today.soreness>=4)signals.push({key:"soreness",text:"Выраженная болезненность мышц"});
    if(today.stress!==null&&today.stress>=4)signals.push({key:"stress",text:"Высокая оценка стресса"});
    if(today.sleep!==null&&today.sleep<6)signals.push({key:"sleep",text:today.sleepKind==="device"?"Сон менее 6 часов по данным устройства":"Сон менее 6 часов по записи"});
    const selfCount=["sleep","readiness","fatigue","soreness","feeling"].filter(k=>today[k]!==null).length;
    const sum=(key)=>{const values=current.map(r=>r[key]).filter(Number.isFinite);return {days:values.length,total:values.length?values.reduce((a,b)=>a+b,0):null};};
    return {start:current[0].date,end,days,priorStart:previous[0].date,priorEnd:previous.at(-1).date,today,metrics,nutrition,signals,selfCount,
      status:signals.length?"caution":selfCount<3?"insufficient":"observed",
      training:{sessions:sum("sessions"),minutes:sum("minutes"),sets:sum("sets"),timedSets:sum("timedSets")},timeline:current};
  }
  // Read-only double-progression heuristic. No calculated weights are applied.
  // Only completed normal working sets, same exercise/mode/unit, distinct dates.
  function progression(sessions,{mode="implement",unit="reps",asOf,recovery=[],min=8,max=12}={}){
    const answer=(status,title,reason,extra={})=>({status,title,reason,...extra});
    if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf||"")||!Number.isFinite(Date.parse(asOf))||
       !Object.hasOwn(loadModes,mode)||!["reps","seconds"].includes(unit)||
       !Number.isInteger(min)||!Number.isInteger(max)||min<1||max<min||max>1000)
      return answer("insufficient","Недостаточно данных","Не задан корректный период или диапазон повторений.");
    const days=new Map();
    for(const row of sessions){
      if(!row.date||row.date>asOf||!Array.isArray(row.sets))continue;
      const sets=row.sets.filter(s=>s.done===true&&s.kind==="work"&&validSet(s));
      if(!sets.length)continue;
      if(!days.has(row.date))days.set(row.date,[]);
      days.get(row.date).push(...sets);
    }
    const dates=[...days.keys()].sort().reverse();
    const result=(status,title,reason,extra={})=>answer(status,title,reason,{dates:dates.length,lastDate:dates[0]||null,min,max,...extra});
    if(!dates.length)return result("insufficient","Нет рабочих подходов","Отметьте выполненные рабочие подходы. Разминка, отказные и дроп-сеты не участвуют в расчёте.");
    const age=(d)=>(Date.parse(asOf)-Date.parse(d))/86400000;
    const latest=days.get(dates[0]);
    const recentRecovery=recovery.filter(r=>r.date<=asOf&&age(r.date)>=0&&age(r.date)<=2).sort((a,b)=>b.date.localeCompare(a.date))[0];
    const hard=s=>(s.rir!=null&&s.rir<=1)||(s.rpe!=null&&s.rpe>=9);
    const easy=s=>(s.rir!=null||s.rpe!=null)&&(s.rir==null||s.rir>=2)&&(s.rpe==null||s.rpe<=8);
    if(recentRecovery&&((recentRecovery.readiness!=null&&recentRecovery.readiness<=2)||(recentRecovery.fatigue!=null&&recentRecovery.fatigue>=4)||(recentRecovery.soreness!=null&&recentRecovery.soreness>=4)||(recentRecovery.sleep!=null&&recentRecovery.sleep<6)))
      return result("recovery","Сначала восстановление","Свежая запись о сне, усталости, болезненности или готовности указывает на осторожность. Не повышайте нагрузку по этому расчёту.");
    if(age(dates[0])>21)return result("stale","Возвращайтесь постепенно","Последняя сопоставимая тренировка была более 21 дня назад. Проверьте актуальную нагрузку.");
    if(latest.some(hard))return result("hold","Не повышать нагрузку","В последней тренировке отмечены RIR 0–1 или RPE 9–10. Сохраните или уменьшите нагрузку по самочувствию.");
    if(dates.length<2)return result("insufficient","Нужна ещё тренировка","Для рекомендации нужны рабочие подходы как минимум за две разные даты.");
    const previous=days.get(dates[1]);
    const sameLoad=sets=>mode==="body"||sets.every(s=>s.load===latest[0].load);
    const comparable=sets=>sets.length===latest.length&&sameLoad(sets);
    if(!comparable(latest)||!comparable(previous)||age(dates[1])>21)
      return result("hold","Сравнение пока ограничено","Число подходов, вес или давность отличаются. Не увеличивайте нагрузку автоматически.");
    if(![...latest,...previous].every(easy))
      return result("effort","Уточните усилие","Запишите RIR или RPE в каждом рабочем подходе двух сопоставимых тренировок. Без этого повышение не предлагается.");
    const total=sets=>sets.reduce((n,s)=>n+s.reps,0);
    const lastFour=dates.slice(0,4).map(d=>days.get(d));
    const stalled=lastFour.length===4&&age(dates[3])<=42&&lastFour.every(comparable)&&lastFour.every(s=>total(s)===total(latest));
    if(unit==="seconds"||mode==="assist")
      return result(stalled?"review":"hold",stalled?"Проверьте прогресс":"Сохраните текущую нагрузку","Для удержаний по времени и тренажёров с противовесом автоматическая рекомендация по весу не рассчитывается.");
    if(total(latest)<total(previous))return result("hold","Результат снизился","При одинаковом числе подходов и весе выполнено меньше повторений. Проверьте отдых и технику.");
    if(latest.every(s=>s.reps>=max)&&previous.every(s=>s.reps>=max)&&mode!=="body"&&latest[0].load>0)
      return result("load","Можно рассмотреть малый шаг веса","Две тренировки достигли верхней границы повторений с запасом. Если техника стабильна и самочувствие хорошее, рассмотрите минимальный доступный шаг (не более 5%); иначе оставьте вес.",{load:latest[0].load,sets:latest.length});
    if(stalled)return result("review","Четыре одинаковых результата","При одинаковом весе и числе подходов сумма повторений не изменилась за четыре даты. Это не диагноз застоя: проверьте технику, восстановление и цель цикла.");
    if(latest.every(s=>s.reps>=min)&&latest.some(s=>s.reps<max))
      return result("reps","Можно добавить одно повторение","При сохранении техники и запаса попробуйте добавить одно повторение к одному рабочему подходу, не меняя вес.",{load:mode==="body"?null:latest[0].load,sets:latest.length});
    return result("hold","Сохраните текущий вариант","Продолжайте посильную нагрузку. Диапазон повторений является ориентиром, не обязательной нормой.");
  }
  // Controls deliberately leave workout pause state and elapsed time untouched.
  function adjustRest(draft, seconds, now) {
    if (!n(now,0,8.64e15) || !Number.isInteger(seconds) || seconds<0 || seconds>3600 || draft.restUntil===null) return false;
    draft.restUntil=seconds===0?null:Math.min(now+3600000,Math.max(now,draft.restUntil)+seconds*1000);
    draft.restStartedAt=seconds===0?null:now;
    return true;
  }
  function progress(draft) {
    let total=0,done=0,exercises=0,next=null;
    for(const [i,row] of draft.exercises.entries()){
      if(row.sets.some(s=>s.done))exercises++;
      for(const [j,set] of row.sets.entries()){
        total++;
        if(set.done)done++;
        else if(next===null)next={i,j};
      }
    }
    return {total,done,exercises,next};
  }
  // Completed sets retain their original exercise and load semantics.
  // Never transfer kilograms or reps to a different movement automatically.
  function replaceExercise(draft,index,exercise){
    const old=draft.exercises[index];
    if(!old||!exercise||old.exerciseId===exercise.id)return false;
    const finished=old.sets.filter(s=>s.done);
    if(finished.length&&draft.exercises.length>=50)return false;
    const next=exerciseRow(exercise);
    const count=Math.max(1,old.sets.length-finished.length);
    next.sets=Array.from({length:count},()=>blankSet());
    if(finished.length){
      draft.exercises.splice(index,1,{...old,sets:finished},next);
    }else draft.exercises.splice(index,1,next);
    return true;
  }
  root.SytoAthlete = {
    replaceExercise,
    adjustRest,
    progress,
    setKinds,
    loadModes,
    planKinds,
    programPresets:()=>programPresets.map(p=>structuredClone(p)),
    presetPreview,
    instantiatePreset,
    addPreset,
    blankSet,
    exerciseRow,
    validSet,
    validRow,
    validSession,
    validState,
    validExerciseGoal,
    exerciseGoalKey,
    exerciseGoals,
    putExerciseGoal,
    removeExerciseGoal,
    exerciseGoalProgress,
    state,
    writable,
    rowFromLegacy,
    makeDraft,
    validDraft,
    elapsed,
    togglePause,
    toggleSet,
    completed,
    slotStatus,
    programProgress,
    history,
    progression,
    muscleAnalytics,
    recoveryAnalytics,
    validRepRange,
    repRange,
    setRepRange,
    freshSet,
    templateSetEdit,
    templateResize,
    templateMove,
    progressionEvidence,
    validCycle,
    cycleWeek,
    plannedRows,
    stats,
    strengthRecords,
  };
})(globalThis);
