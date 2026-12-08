/* Local menu draft generator. */
(function installMenu(root){
  "use strict";
  const mealNames=["Завтрак","Обед","Ужин","Перекус"], keys=["k","p","f","c","fib"];
  const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  // Curated combinations of ready-to-eat USDA entries. Gram ranges are UI design
  // constraints, not dietary prescriptions. No archive entries with unknown diets.
  const pools=[
    [["08121","01287","09040","12061"],["08121","01015","09003","12155"],["01129","08121","09037","09050"],["08121","16427","09040","12061"],["08121","16427","09050","12155"]],
    [["05064","20445","11091","09037"],["05664","20010","11125","09037"],["13364","20041","11053","09037"],["16057","20137","11091","09037"],["16427","20041","11305","12061"],["16050","20010","11125","12155"]],
    [["15237","11674","11053","09037"],["15016","20137","11478","12061"],["05065","20029","11081","12155"],["16070","20041","11091","09037"],["16427","20137","11305","12155"],["16015","11674","11125","09037"]],
    [["01287","09040","12061"],["01015","09003","12155"],["01116","09302","12087"],["16427","09040","12155"],["09037","09040","12061"],["16427","09003","12087"]]
  ];
  const substitutions = [
    [["09040","09003","09050"],["01287","01116"],["12061","12155","12087"]],
    [["05064","05664"],["20445","20041","20010","20137"],["11091","11125","11081","11305"]],
    [["15237","15209","15016"],["11674","20029","20137"],["11053","11478","11091"]],
    [["09040","09003","09302"],["12061","12155","12087"],["01287","01116"]]
  ];
  function templatesFor(meal) {
    return [...new Map(pools[meal].flatMap(template => [
      template, ...template.flatMap((id,index) => (substitutions[meal].find(set => set.includes(id)) || [])
        .filter(replacement => replacement !== id)
        .map(replacement => template.map((original,j) => j === index ? replacement : original)))
    ]).map(template => [template.join(","),template])).values()];
  }
  const recipes = pools.map((_, meal) => templatesFor(meal));
  function generate({profile,target,catalog,favoriteIds=[],recent=[],variant=0,training=false,exclude=[],priorMeals=[]}){
    const C=root.SytoCatalog,E=root.SytoEngine;
    if(!profile||profile.restricted||profile.allergies?.trim()||profile.prefs?.trim()||!root.SytoPersonal.macros(profile))return {code:"restricted"};
    if(!target||!finite(target.k,1400,4000)||!["p","f","c","fib"].every(k=>finite(target[k],1,1000)))return {code:"target"};
    const excluded = exclude.map(value => C.normalize(value)).filter(Boolean);
    const retained = x => !excluded.some(term => C.normalize(x.name).includes(term));
    const preferred = new Set(favoriteIds);
    const previous = priorMeals.map(meal => new Set(meal.items.map(item => item.product.id)));
    const map=new Map(catalog.filter(x=>retained(x)&&x.source==="USDA SR28"&&x.unit==="g"&&["vegan","vegetarian","animal"].includes(x.diet)&&C.saferDiet(x,profile.preference)&&finite(x.portion,20,250)&&keys.every(k=>finite(x[k],0,k==="k"?1000:100))).map(x=>[x.sourceId,x]));
    const counts=C.frequent(recent);
    const shares=training?[.25,.33,.28,.14]:[.25,.32,.28,.15];
    const candidates=recipes.map((templates,i)=>{
      const list=[];
      for(let j=0;j<templates.length;j++){
        const products=templates[j].map(id=>map.get(id));
        if(products.some(p=>!p))continue;
        const priorCost = previous[i] ? products.filter(p => previous[i].has(p.id)).length * .045 : 0;
        const familiarity=products.reduce((s,p)=>s+(preferred.has(p.id)?1:0)+Math.min(3,counts.get(p.id)||0)*.25,0);
        // A small bounded grid; ready portions can be scaled independently.
        for(const a of [.75,1,1.25,1.5,1.75,2]){
          for(const b of [.75,1,1.25,1.5,2]){
            for(const f of [.75,1.25,1.75]){
              const items=products.map((product,k)=>({product,grams:Math.max(5,Math.round(Math.min(product.category23==="nuts"?40:product.sourceId==="01129"?150:350,product.portion*(k===0?a:k===products.length-1?f:b))/5)*5)}));
              const t=E.sum(items), ratio=t.k/(target.k*shares[i]);
              if(ratio<.65||ratio>1.4)continue;
              const cost=keys.reduce((s,k)=>s+Math.abs(t[k]-target[k]*shares[i])/target[k]*(k==="k"?5:k==="p"?2:1),0)-familiarity*.025+priorCost;
              list.push({meal:mealNames[i],items,t,cost,j});
            }
          }
        }
      }
      // Preserve diversity across recipe templates, deterministic variant rotation.
      return templates.flatMap((_,j)=>list.filter(x=>x.j===j).sort((a,b)=>a.cost-b.cost).slice(0,4)).sort((a,b)=>a.cost-b.cost).slice(0,60);
    });
    if(candidates.some(a=>!a.length))return {code:"unavailable"};
    let beam=[{meals:[],t:{k:0,p:0,f:0,c:0,fib:0},score:0}];
    for(let i=0;i<4;i++){
      const share=shares.slice(0,i+1).reduce((a,b)=>a+b,0);
      const next=[];
      for(const row of beam)for(const meal of candidates[i]){
        const t=Object.fromEntries(keys.map(k=>[k,row.t[k]+meal.t[k]]));
        const repeat=meal.items.filter(x=>row.meals.some(m=>m.items.some(y=>y.product.id===x.product.id))).length;
        const score=keys.reduce((s,k)=>s+Math.abs(t[k]-target[k]*share)/target[k]*(k==="k"?6:k==="p"?2:1),0)+row.meals.reduce((s,m)=>s+m.cost*.07,0)+meal.cost*.07+repeat*.035+((meal.j+variant)%recipes[i].length)*.002 + (previous[i] ? meal.items.filter(item=>previous[i].has(item.product.id)).length*.03 : 0);
        next.push({meals:[...row.meals,meal],t,score});
      }
      next.sort((a,b)=>a.score-b.score);
      beam=next.slice(0,50);
    }
    const ok=beam.filter(x=>x.t.k>=target.k*.9&&x.t.k<=target.k*1.05);
    if(!ok.length)return {code:"unavailable"};
    const chosen=ok[Math.abs(Math.trunc(variant))%Math.min(5,ok.length)];
    return {code:"ok",t:chosen.t,meals:chosen.meals.map(m=>({meal:m.meal,items:m.items.map(x=>({product:C.snapshot(x.product),grams:x.grams}))}))};
  }
  root.SytoMenu={generate};
})(globalThis);
