/* Conditional weight trend; read-only and local. Not a physiological model or probability interval. */
(function installForecast(root){
  "use strict";
  const window=28,horizon=12;
  const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2;};
  const dayNumber=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)?Date.parse(s+"T00:00:00Z")/86400000:NaN;
  function assess({profile,days}){
    const none=(code,extra={})=>({code,...extra});
    if(!profile||!root.SytoPersonal.macros(profile)||!["lose","cut","gain"].includes(profile.goal))return none("profile");
    const goal=profile.targetWeight;
    if(!finite(goal,25,400))return none("target");
    if(!finite(goal/(profile.height/100)**2,20,60))return none("targetRange");
    if(!Array.isArray(days)||days.length!==window||!days.every((d,i)=>{
      const t=dayNumber(d?.date);
      return Number.isFinite(t)&&new Date(t*86400000).toISOString().slice(0,10)===d.date&&(i===0||t===dayNumber(days[i-1].date)+1);
    }))return none("history");
    const weeks=Array.from({length:4},(_,i)=>days.slice(i*7,i*7+7)),weighed=d=>finite(d.kg,25,400);
    const coverage={from:days[0].date,to:days.at(-1).date,count:days.filter(weighed).length,weeklyCounts:weeks.map(w=>w.filter(weighed).length)};
    if(coverage.weeklyCounts.some(n=>n<4)||!days.slice(-3).some(weighed))return none("coverage",coverage);
    const points=weeks.map((w,i)=>{
      const rows=w.map((d,j)=>({d,x:i*7+j})).filter(x=>weighed(x.d));
      return {x:median(rows.map(x=>x.x)),y:median(rows.map(x=>x.d.kg))};
    });
    const current=points.at(-1).y,direction=profile.goal==="gain"?1:-1,distance=(goal-current)*direction,tolerance=Math.max(.5,current*.005);
    const summary={...coverage,current,goal,direction,weeklyWeights:points.map(p=>p.y)};
    if(Math.abs(distance)<=tolerance)return none("near",summary);
    if(distance<0)return none("past",summary);
    const slopes=[];
    for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)slopes.push((points[j].y-points[i].y)*7/(points[j].x-points[i].x));
    const rate=median(slopes),trend={...summary,rate};
    const creatine=weeks.map(w=>w.filter(d=>d.creatine===true).length);
    if(days.some(d=>typeof d.creatine!=="boolean")||Math.max(...creatine)-Math.min(...creatine)>1||creatine.some(x=>x===0)&&creatine.some(x=>x>0))return none("supplements",trend);
    const oriented=slopes.map(s=>s*direction),speed=rate*direction;
    if(speed<=0)return none("direction",trend);
    if(speed<current*.0015)return none("flat",trend);
    const limit=current*(direction<0?.01:.005);
    if(Math.max(...oriented)>limit)return none("rapid",trend);
    if(Math.min(...oriented)<=0||Math.max(...oriented)-Math.min(...oriented)>speed*.8)return none("variable",trend);
    const fast=Math.min(limit,Math.max(...oriented)*1.25),slow=Math.min(...oriented)*.75;
    const elapsed=(27-points.at(-1).x)/7;
    const earliest=Math.max(0,Math.floor(distance/fast-elapsed)),latest=Math.ceil(distance/slow-elapsed);
    if(latest>horizon)return none("horizon",trend);
    return {code:"scenario",method:"bounded-weight-trend-v1",...trend,earliest,latest};
  }
  root.SytoForecast={assess,window,horizon};
})(globalThis);
