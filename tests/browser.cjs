const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { chromium, webkit, devices } = require("playwright");

const screens = path.resolve("test-results/screens");
const localDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Moscow",
}).format(new Date());
const olderDate = "2025-11-06";
const legacy = {
  version: 1,
  profile: {
    name: "Тестовый профиль",
    k: 2300,
    p: 130,
    f: 70,
    c: 280,
    fib: 30,
    water: 2000,
  },
  water: { [olderDate]: 750 },
  sport: [],
  weights: [{ date: olderDate, kg: 83 }],
  custom: [],
  food: [
    {
      id: "legacy-rice",
      date: olderDate,
      meal: "Обед",
      grams: 130,
      product: {
        name: "Рис из старого дневника",
        k: 130,
        p: 3,
        f: 1,
        c: 29,
        fib: 1,
      },
    },
  ],
};
const person = {
  sex: "m",
  age: 35,
  height: 184,
  weight: 115,
  pal: "light",
  goal: "lose",
  trainFreq: 3,
  restricted: false,
  sports: "Хоккей",
  prefs: "",
  allergies: "",
  targetWeight: 100,
};
const stale = {
  ...legacy,
  person,
  goalHistory: [{ from: olderDate, targets: { ...legacy.profile } }],
  supps: [],
  favorites: [],
  templates: [],
};

function serve() {
  const root = path.resolve("dist");
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript",
    ".css": "text/css",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".txt": "text/plain",
    ".wasm": "application/wasm",
  };
  let updateFixture = false;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const filename = path.resolve(
        root,
        "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
      );
      if (!filename.startsWith(root + path.sep))
        throw new Error("Invalid path");
      let contents = await fs.readFile(filename);
      if (updateFixture && url.pathname === "/preview/sw.js")
        contents = Buffer.from(
          contents
            .toString()
            .replace(
              /syto-pro-v03-[a-f0-9]{16}/,
              "syto-pro-v03-browser-update-fixture",
            ),
        );

      res.writeHead(200, {
        "Content-Type":
          types[path.extname(filename)] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(contents);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  server.updateFixture = () => {
    updateFixture = true;
  };
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(server)),
  );
}

async function start(page, url) {
  await page.goto(url);
  await page.getByRole("heading", { name: "Сегодня", exact: true }).waitFor();
}
const screen = (page, name) =>
  page.screenshot({
    path: path.join(screens, name + ".png"),
    animations: "disabled",
    style: "#toast { display:none !important }",
  });
const click = (page, action) =>
  page.locator(`[data-action="${action}"]`).first().click();
const fill = async (page, form, values) => {
  for (const [field, value] of Object.entries(values))
    await page.locator(`#${form} [name=${field}]`).fill(String(value));
};
const formSubmit = (page, form) =>
  form==="batchForm"?page.locator("#cartQuickSave").click():page
    .locator(`#${form} button`)
    .filter({ hasText: /^(Сохранить|Показать|Записать)/ })
    .first()
    .click();
const stable = (page) => page.locator("dialog").waitFor({ state: "hidden" });

function eanImage(code) {
  const left = [
    "0001101",
    "0011001",
    "0010011",
    "0111101",
    "0100011",
    "0110001",
    "0101111",
    "0111011",
    "0110111",
    "0001011",
  ];
  const odd = [
    "0100111",
    "0110011",
    "0011011",
    "0100001",
    "0011101",
    "0111001",
    "0000101",
    "0010001",
    "0001001",
    "0010111",
  ];
  const parity = [
    "LLLLLL",
    "LLGLGG",
    "LLGGLG",
    "LLGGGL",
    "LGLLGG",
    "LGGLLG",
    "LGGGLL",
    "LGLGLG",
    "LGLGGL",
    "LGGLGL",
  ];
  const recipe = parity[Number(code[0])];
  const front = [...code.slice(1, 7)]
    .map((digit, i) => (recipe[i] === "L" ? left : odd)[Number(digit)])
    .join("");
  const back = [...code.slice(7)]
    .map((digit) =>
      left[Number(digit)].replace(/[01]/g, (bit) => (bit === "0" ? "1" : "0")),
    )
    .join("");
  const bits = "101" + front + "01010" + back + "101";
  const lines = [...bits]
    .map((bit, i) =>
      bit === "1"
        ? `<rect x="${36 + i * 3}" y="15" width="3" height="100"/>`
        : "",
    )
    .join("");
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="130"><rect width="360" height="130" fill="white"/>${lines}</svg>`,
  );
}

test("preview browser integration", { timeout: 240000 }, async (t) => {
  const server = await serve();
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/preview/`;
  const engine = process.env.SYTO_BROWSER === "webkit" ? webkit : chromium;
  const executablePath = process.env.SYTO_CHROMIUM;
  const browser = await engine.launch(
    executablePath
      ? { executablePath, args: ["--no-proxy-server", "--no-sandbox"] }
      : undefined,
  );
  t.after(() => browser.close());
  await fs.mkdir(screens, { recursive: true });
  const platform =
    process.env.SYTO_BROWSER === "webkit" ? "webkit" : "chromium";

  await t.test("Family Beta: emerald home, shortcuts and navigation at mobile widths",async()=>{
    for(const width of [320,390,430]){
      const context=await browser.newContext({viewport:{width,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow",colorScheme:"dark"});
      try{
        const page=await context.newPage(),errors=[];
        page.on("pageerror",e=>errors.push(String(e)));
        await start(page,url);
        await page.locator(".family-energy-card").waitFor();
        assert.equal(await page.locator("html").getAttribute("data-orbit-accent"),"green");
        assert.equal(await page.locator(".family-quick button").count(),4);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
        await screen(page,"family-beta-home-"+platform+"-"+width);
        await page.locator('.family-quick [data-section="food-recipes"]').click();
        await page.locator("#food-recipes").waitFor({state:"visible"});
        await page.locator('#nav [data-page="home"]').click();
        await page.locator('.family-quick [data-action="orbit-favorites"]').click();
        await page.locator("#batchForm").waitFor();
        assert.equal(await page.locator('#batchForm [data-action="favfilter"]').getAttribute("aria-pressed"),"true");
        await click(page,"close");await stable(page);
        await page.locator('.family-quick [data-action="scan-direct"]').click();
        await page.locator("#scanForm").waitFor();
        assert.equal(await page.locator("#scanVideo").isVisible(),false);
        await click(page,"close");await stable(page);
        assert.deepEqual(errors,[]);
      }finally{await context.close();}
    }
  });

  await t.test("Nutrition Intelligence: weekly plan controls and confirmed food habits", async () => {
    const context = await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try {
      const page=await context.newPage(), errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      await page.evaluate(async person=>{
        await change(s=>{
          s.person=person;
          s.goalHistory=[{from:shift(day,-7),targets:{k:2200,p:110,f:73,c:275,fib:31,water:2000}}];
          for(let i=1;i<=4;i++){
            const date=shift(day,-i);
            s.food.push({id:"habit-"+i,date,meal:"Завтрак",grams:110,product:{id:"habit-oats",name:"Каша из дневника",category23:"groats",k:100,p:8,f:4,c:16,fib:3}});
          }
        });
        await change(s=>{s.completedDays=[1,2,3].map(i=>({date:shift(day,-i)}));});
        render();
      },{...person,goal:"maintain",weight:85});
      await page.getByText("Персональный отчёт за 7 дней",{exact:true}).click();
      await page.getByText("Структура рациона и полнота данных",{exact:true}).click();
      await page.getByText("Каша из дневника · 3 дн.",{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      await click(page,"open-planner");
      await click(page,"menu-week");
      const draft=page.locator("#menuReview");
      await draft.locator('[name="exclude"]').fill("йогурт");
      await click(page,"menu-exclude");
      assert.equal(await draft.getByText(/йогурт.+г$/i).count(),0);
      const first=draft.locator("[data-menu-portion]").first();
      await first.fill("412");
      const before=await page.evaluate(()=>JSON.stringify(S.food));
      await click(page,"menu-confirm");
      await page.getByText("Рацион добавлен в план",{exact:true}).waitFor();
      const after=await page.evaluate(()=>({food:JSON.stringify(S.food),slots:S.nutritionPlan.slots}));
      assert.equal(after.food,before);
      assert.ok(after.slots.length>=4);
      assert.equal(after.slots[0].items[0].grams,412);
      assert.ok(after.slots.every(slot=>!slot.logged && slot.date>=localDate));
      await click(page,"show-shopping");
      await page.getByRole("heading",{name:"Список покупок"}).waitFor();
      assert.ok(await page.locator("[data-shopping]").count()>0);
      assert.deepEqual(errors,[]);
    } finally {await context.close();}
  });

  await t.test("Nutrition Intelligence: real USDA barcode and product search from bundled data", async () => {
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try {
      const page=await context.newPage(), errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      const manifest=require("../preview/catalog/usda-branded.json");
      const {gunzipSync}=require("node:zlib");
      const shard=await fs.readFile(path.resolve("preview/catalog",manifest.files[0].name));
      const [id,barcode,fdc,name]=JSON.parse(gunzipSync(shard))[0];
      if(platform==="chromium"){
        await page.waitForFunction(()=>navigator.serviceWorker.controller);
        await context.setOffline(true);
      }
      await click(page,"scan-direct");
      await page.locator("#scanForm [name=code]").fill(barcode);
      await page.locator("#scanForm button[type=submit]").click();
      await page.getByText(/Найден в офлайн-библиотеке USDA Branded/).waitFor();
      assert.equal(await page.evaluate(()=>SytoBrands.usdaReady()),false);
      await click(page,"close");
      await page.getByRole("button",{name:"Записать еду",exact:true}).click();
      await page.locator("#foodSearch").fill(barcode);
      await page.locator('[data-action="cartadd"][data-id="usda-branded-'+id+'"]').click();
      await formSubmit(page,"batchForm");await stable(page);
      assert.deepEqual(await page.evaluate(()=>[S.food[0].product.sourceId,S.food[0].product.name]),[fdc,name]);
      assert.deepEqual(errors,[]);
    } finally {await context.close();}
  });

  await t.test("Nutrition Intelligence: new regional OFF label is searchable and loggable offline", async () => {
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try {
      const page=await context.newPage(), errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      const barcode="4600338010984";
      if(platform==="chromium"){
        await page.waitForFunction(()=>navigator.serviceWorker.controller);
        await context.setOffline(true);
      }
      await click(page,"scan-direct");
      await page.locator("#scanForm [name=code]").fill(barcode);
      await page.locator("#scanForm button[type=submit]").click();
      await page.getByText(/Найден в офлайн-библиотеке Open Food Facts/).waitFor();
      await click(page,"close");
      await page.getByRole("button",{name:"Записать еду",exact:true}).click();
      await page.locator("#foodSearch").fill("пюре из груш фруто няня");
      const product=page.locator('[data-action="cartadd"][data-id="off-'+barcode.padStart(14,"0")+'"]');
      await product.click();
      await formSubmit(page,"batchForm");await stable(page);
      const saved=await page.evaluate(()=>S.food[0].product);
      assert.equal(saved.barcode,barcode);
      assert.equal(saved.source,"Open Food Facts · ODbL");
      assert.equal(saved.fib,null);
      assert.deepEqual(errors,[]);
    } finally {await context.close();}
  });

  await t.test("Nutrition Intelligence: recipe starter, scaling, plan and recurring meal",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try {
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      await page.evaluate(async()=>{
        await change(s=>{
          for(const [n,ids] of [[4,["oats","pear"]],[3,["oats","pear"]],[1,["apple"]]])for(const key of ids){
            s.food.push({id:"recurring-"+n+key,date:shift(day,-n),meal:"Завтрак",grams:120,product:{id:key,name:key,k:95,p:2,f:1,c:20,fib:null}});
          }
        });render();
      });
      await page.locator('.evo-meals [data-action="addfood"][data-meal="Завтрак"]').last().click();
      await click(page,"repeat-combination");
      assert.equal(await page.locator("#cartRows input[type=number]").count(),2);
      await click(page,"close");
      await page.locator('#nav [data-page="food"]').click();
      await page.getByText(/^Заготовки рецептов · \d+$/).click();
      const starterSearch=page.locator("#recipeStarterSearch");
      await starterSearch.fill("свежая выпечка");
      await page.getByText("Подходящих заготовок нет.").waitFor();
      await starterSearch.fill("рис перец");
      await page.getByRole("button",{name:/Перец, фаршированный говядиной и рисом/}).click();
      await page.locator("#recipeForm").waitFor();
      assert.equal(await page.locator("#recipeRows input[type=number]").count(),5);
      assert.match(await page.locator("#recipeRows").innerText(),/Перец сладкий красный сырой/);
      assert.equal(await page.locator("#recipeForm [name=cooked]").inputValue(),"");
      await click(page,"close");
      await starterSearch.clear();
      await page.getByText(/^Завтрак · \d+$/).click();
      await page.getByRole("button",{name:"Овсянка с бананом и миндалём",exact:true}).click();
      assert.equal(await page.locator("#recipeRows input[type=number]").count(),3);
      assert.equal(await page.locator("#recipeForm [name=cooked]").inputValue(),"");
      await fill(page,"recipeForm",{cooked:275,servings:1});
      await page.getByText("Пересчитать на другое число порций",{exact:true}).click();
      await fill(page,"recipeForm",{batchServings:2});
      await click(page,"recipe-scale");
      assert.equal(await page.locator("#recipeForm [name=cooked]").inputValue(),"550");
      assert.equal(await page.locator("#recipeRows input[type=number]").first().inputValue(),"360");
      await formSubmit(page,"recipeForm");await stable(page);
      await page.locator("#recipeLibrarySearch").fill("банан");
      await click(page,"recipe-star");
      await click(page,"recipe-stars-only");
      assert.match(await page.locator("#recipeLibraryCards").innerText(),/Овсянка/);
      await click(page,"recipe-plan");
      await page.locator("#recipePlanForm button[type=submit], #recipePlanForm button:not([type])").click();
      await page.locator("#cartRows").getByText("Овсянка с бананом и миндалём",{exact:true}).waitFor();
      await formSubmit(page,"batchForm");await stable(page);
      const snapshot=await page.evaluate(()=>S.nutritionPlan.slots[0].items[0]);
      assert.equal(snapshot.grams,275);
      assert.deepEqual(snapshot.ingredients.map(item=>item.grams),[180,80,15]);
      assert.deepEqual(errors,[]);
    } finally {await context.close();}
  });

  if(process.env.SYTO_NUTRITION_ONLY==="1")return;

  await t.test("Evolution: repeat a meal without changing its history, then search with a typo", async () => {
    const context = await browser.newContext({ viewport: { width: 320, height: 740 }, colorScheme: "dark", locale: "ru-RU", timezoneId: "Europe/Moscow" });
    try {
      const page = await context.newPage(), errors = [];
      page.on("pageerror", error => errors.push(String(error)));
      await start(page, url);
      await page.evaluate(async () => {
        await change(s => {
          s.food.push({ id: "evolution-source", date: shift(day, -1), meal: "Завтрак", grams: 135,
            product: { name: "Овсяная каша", k: 88, p: 2.7, f: 1.8, c: 15.2, fib: null } });
        });
        render();
      });
      await page.locator('.evo-meals [data-action="addfood"][data-meal="Завтрак"]').last().click();
      await page.locator("#repeatMealShortcut").getByText(/позиций: 1/).waitFor();
      await click(page, "repeat-meal");
      assert.equal(await page.locator("#cartRows input[type=number]").inputValue(), "135");
      assert.equal(await page.evaluate(() => S.food.length), 1);
      await page.locator("#foodSearch").fill("авоокадо");
      await page.waitForFunction(()=>SytoBrands.usdaReady());
      await page.getByText(/^Возможные совпадения:/).waitFor();
      const firstResult=page.locator("#foodList details").first();
      await firstResult.locator("summary").click();
      await firstResult.getByText(/Тире означает/).waitFor();
      await page.locator("#foodSearch").fill("авокадо");
      await page.getByText(/^Показано продуктов:/).waitFor();
      await formSubmit(page, "batchForm");
      await stable(page);
      const entries = await page.evaluate(() => S.food.map(row => ({ id: row.id, date: row.date, grams: row.grams, name: row.product.name, fib: row.product.fib ?? null })));
      assert.equal(entries.length, 2);
      assert.equal(entries[0].id, "evolution-source");
      assert.notEqual(entries[1].id, entries[0].id);
      assert.notEqual(entries[1].date, entries[0].date);
      assert.equal(entries[1].grams, 135);
      assert.equal(entries[1].name, entries[0].name);
      assert.equal(entries[1].fib, null);
      await page.reload();
      await page.getByRole("heading", { name: "Сегодня", exact: true }).waitFor();
      assert.equal(await page.evaluate(() => S.food.length), 2);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  });

  await t.test("Evolution: quick set confirmation and 7/30-day coverage at 320px", async () => {
    const context = await browser.newContext({ viewport: { width: 320, height: 740 }, locale: "ru-RU", timezoneId: "Europe/Moscow" });
    try {
      const page = await context.newPage(), errors = [];
      page.on("pageerror", error => errors.push(String(error)));
      await start(page, url);
      await page.getByText("Персональный отчёт за 7 дней", { exact: true }).click();
      await page.getByRole("button", { name: "30 дней", exact: true }).click();
      await page.getByText("Персональный отчёт за 30 дней", { exact: true }).waitFor();
      await page.getByText("Подтверждённое питание:", { exact: false }).filter({ hasText: "0/30" }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      await page.getByRole("button", { name: "7 дней", exact: true }).click();
      await page.getByText("Персональный отчёт за 7 дней", { exact: true }).waitFor();
      await page.locator('#nav [data-page="sport"]').click();
      await click(page, "athlete-start");
      await click(page, "athlete-add");
      await page.locator("#athlete-search").fill("жим лёжа");
      await page.locator('[data-action="athlete-pick"][data-id="bench-press"]').click();
      const quick = page.locator('[data-action="athlete-check-next"]');
      const first = page.locator('[data-set-index="0"]');
      await first.getByLabel("Повторы", { exact: true }).fill("1001");
      await quick.click();
      assert.equal(await page.locator("#athlete-progress").innerText(), "Подходы: 0 / 1");
      await first.getByLabel("Повторы", { exact: true }).fill("8");
      await first.getByLabel("Кг", { exact: true }).fill("60");
      await click(page, "athlete-set-add");
      await quick.evaluate(button => { button.click(); button.click(); });
      assert.equal(await page.locator("#athlete-progress").innerText(), "Подходы: 1 / 2");
      assert.match(await page.locator("#athlete-next-label").innerText(), /Подход 2/);
      const getDraft = () => page.evaluate(() => JSON.parse(localStorage.getItem("syto-active-workout-v1")));
      const before = await getDraft();
      assert.ok(before.restUntil);
      await click(page, "athlete-pause");
      assert.equal(await quick.isDisabled(), true);
      await click(page, "athlete-pause");
      const afterResume = await getDraft();
      await page.reload();
      await page.locator('#nav [data-page="sport"]').click();
      await page.getByRole("button", { name: "Продолжить тренировку", exact: false }).first().click();
      assert.equal(await page.locator("#athlete-progress").innerText(), "Подходы: 1 / 2");
      assert.equal((await getDraft()).restUntil, afterResume.restUntil);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  });

  await t.test("Evolution: calendar transfer preserves snapshots and recipe replacement keeps history",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},colorScheme:"dark",locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try{
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      const dates=await page.evaluate(async()=>{
        const date=today(),next=shift(date,1),later=shift(date,2);
        const r={id:"evo-recipe",name:"Тестовый рецепт",cooked:200,servings:2,items:[{product:C.snapshot(C.products.find(p=>p.id==="sr28-20445")),grams:150},{product:C.snapshot(C.products.find(p=>p.id!== "sr28-20445"&&p.unit==="g")),grams:50}]};
        const product={id:r.id,...recipeCalc(r).product};
        const item={product,grams:100,ingredients:Plan.ingredientSnapshot({product,grams:100},r)};
        const ok=await change(s=>{
          (s.recipes??=[]).push(r);s.custom.push(product);
          s.food.push({id:"evo-history",date,meal:"Завтрак",product,grams:100});
          writablePlan(s).slots.push({date,meal:"Обед",id:Plan.slotId(date,"Обед"),logged:false,items:[item]});
          writablePlan(s).slots.push({date:next,meal:"Обед",id:Plan.slotId(next,"Обед"),logged:false,items:[item]});
        });
        if(!ok)throw Error("fixture");
        render();return {date,next,later,old:JSON.stringify(item),history:JSON.stringify(S.food)};
      });
      await click(page,"open-planner");
      await page.locator('[data-action="plan-transfer"][data-date="'+dates.date+'"][data-meal="Обед"]').click();
      const form=page.locator("#planTransferForm");
      assert.equal(await form.locator('button[type="submit"]').isDisabled(),true);
      await form.locator('[name="meal"]').selectOption("Завтрак");
      assert.equal(await form.locator('button[type="submit"]').isDisabled(),false);
      await formSubmit(page,"planTransferForm");await stable(page);
      assert.equal(await page.evaluate(()=>planState().slots.length),3);
      assert.equal(await page.evaluate(d=>JSON.stringify(planState().slots.find(x=>x.date===d&&x.meal==="Завтрак").items[0]),dates.next),dates.old);
      await page.locator("#planJumpDate").fill(dates.date);
      await page.locator('[data-action="plan-transfer"][data-date="'+dates.date+'"][data-meal="Обед"]').click();
      await form.locator('[name="mode"]').selectOption("move");
      await form.locator('[name="destination"]').fill(dates.later);
      await form.locator('[name="meal"]').selectOption("Ужин");
      await form.locator('button[type="submit"]').click();await stable(page);
      assert.equal(await page.evaluate(d=>planState().slots.some(x=>x.date===d&&x.meal==="Обед"),dates.date),false);
      assert.equal(await page.evaluate(d=>JSON.stringify(planState().slots.find(x=>x.date===d&&x.meal==="Ужин").items[0]),dates.later),dates.old);
      await page.locator('#nav [data-page="food"]').click();
      await page.locator('[data-action="recipe-edit"][data-id="evo-recipe"]').click();
      await page.locator('[data-action="recipe-replace"][data-id="0"]').click();
      await page.locator("#recipeSearch").fill("авокадо");
      await page.locator("#recipeResults [data-action=recipe-add]").first().click();
      assert.equal(await page.locator("#recipeRows .food-edit-row").count(),2);
      assert.equal(await page.locator("#recipeRows input[type=number]").first().inputValue(),"150");
      await formSubmit(page,"recipeForm");await stable(page);
      assert.equal(await page.evaluate(()=>S.recipes.find(r=>r.id==="evo-recipe").items[0].product.id==="sr28-20445"),false);
      assert.equal(await page.evaluate(()=>JSON.stringify(S.food)),dates.history);
      assert.equal(await page.evaluate(d=>JSON.stringify(planState().slots.find(x=>x.date===d&&x.meal==="Ужин").items[0]),dates.later),dates.old);
      // WebKit's CI runner fails offline top-level navigation with an internal
      // browser error. Match existing suite coverage: offline navigation in
      // Chromium; persistent online reload in WebKit. Physical Safari pending.
      await page.waitForFunction(()=>navigator.serviceWorker.controller);
      if(platform==="chromium")await context.setOffline(true);
      await page.reload();
      await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>planState().slots.length),3);
      assert.equal(await page.evaluate(()=>JSON.stringify(S.food)),dates.history);
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  });

  await t.test("Evolution: automatic archive search, localized name and original composition",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try{
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      await page.getByRole("button",{name:"Записать еду",exact:true}).click();
      await page.locator("#foodSearch").fill("хурма восточная сушёная");
      const item=page.locator('[data-action="cartadd"][data-id="sr28-09264"]');
      await item.waitFor();
      assert.match(await item.innerText(),/Хурма восточная сушёная/);
      await item.locator("xpath=../..").locator("summary").click();
      await page.getByText(/Исходное название USDA: PERSIMMONS,JAPANESE,DRIED/).waitFor();
      await item.click();
      await page.locator("#cartRows input[type=number]").fill("30");
      await formSubmit(page,"batchForm");await stable(page);
      assert.equal(await page.evaluate(()=>S.food[0].product.id),"sr28-09264");
      assert.equal(await page.evaluate(()=>S.food[0].grams),30);
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  });

  await t.test("Evolution: replacing exercise retains completed work and filters comparable movements",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try{
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      await page.locator('#nav [data-page="sport"]').click();
      await click(page,"athlete-start");await click(page,"athlete-add");
      await page.locator("#athlete-search").fill("жим лёжа");
      await page.locator('[data-action="athlete-pick"][data-id="bench-press"]').click();
      const first=page.locator('[data-ex-index="0"] [data-set-index="0"]');
      await first.getByLabel("Повторы",{exact:true}).fill("8");
      await first.getByLabel("Кг",{exact:true}).fill("60");
      await first.locator('[data-action="athlete-check"]').click();
      await click(page,"athlete-set-add");
      const old=await page.evaluate(()=>JSON.stringify(Athlete.completed(liveWorkout)));
      page.once("dialog",d=>d.accept());
      await click(page,"athlete-replace");
      await page.locator("#athlete-gear").selectOption("dumbbell");
      await page.locator('[data-action="athlete-pick"][data-id="db-floor-press"]').click();
      assert.equal(await page.evaluate(()=>JSON.stringify(Athlete.completed(liveWorkout))),old);
      assert.equal(await page.locator("[data-ex-index]").count(),2);
      assert.equal(await page.evaluate(()=>liveWorkout.exercises[1].exerciseId),"db-floor-press");
      assert.equal(await page.evaluate(()=>liveWorkout.exercises[1].sets[0].done),false);
      assert.equal(await page.evaluate(()=>liveWorkout.exercises[1].sets[0].load),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  });

  await t.test("Evolution: imported FNDDS food lookup and diary snapshot",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    try{
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      await page.getByRole("button",{name:"Записать еду",exact:true}).click();
      await page.waitForFunction(()=>SytoArchive.current().length===8620&&SytoFoodPacks.ready()&&SytoBrands.ready());
      const info=await page.evaluate(()=>{
        const pack=SytoFoodPacks.current();
        if(pack.length!==5413)throw Error("Expected real imported FNDDS pack");
        const p=pack.find(x=>/chicken/i.test(x.name)&&/soup/i.test(x.name))||pack[0];
        return {id:p.id,name:p.name,source:p.source,k:p.k,p:p.p,f:p.f,c:p.c,fib:p.fib};
      });
      await page.locator("#foodSearch").fill(info.id);
      await page.locator('[data-action="cartadd"][data-id="'+info.id+'"]').click();
      await page.locator("#cartRows input[type=number]").fill("175");
      await formSubmit(page,"batchForm");await stable(page);
      const stored=await page.evaluate(()=>({product:S.food[0].product,grams:S.food[0].grams}));
      assert.equal(stored.grams,175);
      for(const key of ["id","name","source","k","p","f","c","fib"])assert.equal(stored.product[key],info[key]);
      await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>S.food[0].product.id),info.id);
      assert.equal(await page.evaluate(()=>S.food[0].grams),175);
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  });

  if (process.env.SYTO_EVOLUTION_ONLY === "1") return;

  await t.test("Health import: permission, preview, correction, export and deletion at 320px", async () => {
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow",acceptDownloads:true});
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror",error=>console.error(error));
    await page.addInitScript(()=>{
      let granted=[], count=0;
      const plugin={
        status:async()=>({available:true,types:["steps","heart"],granted}),
        requestPermission:async({types})=>{granted=types.filter(k=>k==="steps");return plugin.status();},
        read:async({from,types})=>{
          count++;
          if (count===1) throw Object.assign(new Error("revoked"),{code:"permissions"});
          if(count===2) await new Promise(resolve=>setTimeout(resolve,300));
          return {skipped:types.filter(k=>!granted.includes(k)),records:[
            {type:"steps",sourceId:"id-1",origin:"example.device",method:"sample",start:from+3600000,end:from+7200000,offset:180,value:987}
          ]};
        },
      };
      window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",isPluginAvailable:name=>name==="SytoHealthConnect",Plugins:{SytoHealthConnect:plugin}};
    });
    await start(page,url);
    await click(page,"settings");
    await click(page,"health-open");
    const panel=page.locator("#healthImport");
    await panel.getByLabel("Шаги",{exact:true}).check();
    await panel.getByLabel("Пульс",{exact:true}).check();
    await click(page,"health-permission");
    await panel.getByText("Разрешено типов: 1 из 10",{exact:true}).waitFor();
    await panel.getByRole("button",{name:"Предпросмотр импорта"}).click();
    await panel.getByText("Разрешения изменились. Проверьте доступ и повторите.",{exact:true}).waitFor();
    await panel.getByRole("button",{name:"Предпросмотр импорта"}).click();
    await click(page,"close");
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(()=>SytoHealthData.state(S).records.length),0);
    await click(page,"health-open");
    await panel.getByRole("button",{name:"Предпросмотр импорта"}).click();
    await page.getByText("Новых: 1 · обновлений: 0 · без изменений: 0.",{exact:true}).waitFor();
    await screen(page,platform+"-health-import");
    await click(page,"health-commit");
    await page.getByText("Данные здоровья сохранены",{exact:true}).waitFor();
    await click(page,"health-open");
    await panel.getByRole("button",{name:"Предпросмотр импорта"}).click();
    await page.getByText("Новых: 0 · обновлений: 0 · без изменений: 1.",{exact:true}).waitFor();
    assert.equal(await page.locator("[data-action=health-commit]").count(),0);
    await click(page,"close");
    await click(page,"health-records");
    await click(page,"health-edit");
    await page.locator("#healthCorrection [name=value]").fill("1010");
    await page.locator("#healthCorrection button").click();
    await page.getByText("Исправление сохранено",{exact:true}).waitFor();
    const snapshot=await page.evaluate(async()=>{
      const backup=await SytoStorage.encode(S);
      const restored=await SytoStorage.decode(backup,valid,migrate);
      return restored.healthData.records[0];
    });
    assert.equal(snapshot.value,987);
    assert.equal(snapshot.correction.value,1010);
    await click(page,"close");
    await page.locator('#nav [data-page="progress"]').click();
    await page.locator("#healthMetricA").selectOption("imported_steps");
    await page.getByText("Health Connect · example.device · измерение",{exact:false}).first().waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    await click(page,"health-report-open");
    const report=page.locator("#healthReportForm");
    assert.equal(await report.getByRole("checkbox").isChecked(), false);
    await report.getByRole("checkbox").check();
    for(const format of ["CSV","PDF"]){
      const promised=page.waitForEvent("download");
      await report.getByRole("button",{name:"Скачать "+format}).click();
      const download=await promised;
      const buffer=await fs.readFile(await download.path());
      if (format==="CSV") assert.match(buffer.toString("utf8"),/Шаги · импорт.*1010/);
      else assert.equal(buffer.subarray(0,5).toString(),"%PDF-");
      await report.getByText("Файл подготовлен.",{exact:true}).waitFor();
    }
    await screen(page,platform+"-health-report");
    await click(page,"close");
    await click(page,"settings");
    page.once("dialog", dialog=>dialog.accept());
    await click(page,"health-delete");
    await page.getByText("Импортированные данные удалены",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>SytoHealthData.state(S).records.length),0);
    await context.close();
  });
  if (process.env.SYTO_HEALTH_ONLY==="1") return;

  await t.test(
    "Athlete: restore active workout, save, repeat and schedule a template",
    async () => {
      const context = await browser.newContext({
        ...devices[platform === "webkit" ? "iPhone 13" : "Galaxy S9+"],
        timezoneId: "Europe/Moscow",
        locale: "ru-RU",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      const sports = () =>
        page
          .getByRole("navigation")
          .getByRole("button", { name: "Спорт", exact: true })
          .click();
      await start(page, url);
      await sports();
      await click(page, "athlete-start");
      await page.locator("#athlete-name").fill("Тест зала");
      for (const [query, key] of [
        ["жим лёжа", "bench-press"],
        ["гоблет", "goblet-squat"],
      ]) {
        await click(page, "athlete-add");
        await page.locator("#athlete-search").fill(query);
        await page
          .locator(
            `#athlete-exercises [data-action=athlete-pick][data-id="${key}"]`,
          )
          .click();
      }
      const first = page
        .locator("[data-ex-index='0']")
        .locator("[data-set-index='0']");
      await first.getByLabel("Повторы", { exact: true }).fill("5");
      await first.getByLabel("Кг", { exact: true }).fill("60");
      await first.getByRole("button", { name: "Отметить подход 1" }).click();
      await page
        .locator("#athlete-rest")
        .filter({ hasText: "Отдых" })
        .waitFor();
      await screen(page, platform + "-athlete-live");
      const deadline = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("syto-active-workout-v1")).restUntil,
      );
      await click(page, "athlete-pause");
      await page.reload();
      await sports();
      await click(page, "athlete-start");
      await page
        .locator("#athlete-clock")
        .filter({ hasText: "Пауза" })
        .waitFor();
      assert.equal(
        await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("syto-active-workout-v1"))
              .restUntil,
        ),
        deadline,
      );
      await click(page, "athlete-pause");
      await page
        .locator("[data-ex-index='1']")
        .getByRole("button", { name: "Отметить подход 1" })
        .click();
      await click(page, "athlete-review");
      await page.locator("#athleteFinish [name=template]").fill("Силовая А");
      await page
        .locator(
          "#athleteFinish button[type=submit], #athleteFinish button.full",
        )
        .click();
      await page.getByText("Тренировка сохранена", { exact: true }).waitFor();
      await click(page, "athlete-repeat");
      await page
        .locator("#athlete-rows")
        .getByText("Прошлый раз", { exact: false })
        .first()
        .waitFor();
      assert.equal(
        await page.locator("#athlete-rows [aria-pressed=true]").count(),
        0,
      );
      page.once("dialog", (dialog) => dialog.accept());
      await click(page, "athlete-discard");
      await click(page, "athlete-program-new");
      await page.locator("#athleteProgram [name=name]").fill("Тест программы");
      await page.locator("#athleteProgram [name=kind]").selectOption("full");
      await page
        .locator("#athleteProgram [name=day-0]")
        .selectOption({ label: "Силовая А" });
      await page.locator("#athleteProgram button.full").click();
      await page.getByText("Программа сохранена", { exact: true }).waitFor();
      await screen(page, platform + "-athlete-calendar");
      const roundtrip = await page.evaluate(async () => {
        const restored = await SytoStorage.decode(
          await SytoStorage.encode(S),
          valid,
          migrate,
        );
        return {
          workouts: restored.sport.length,
          programs: restored.athlete.programs.length,
          slots: restored.athlete.schedule.length,
          templates: restored.athlete.templates.length,
        };
      });
      assert.deepEqual(roundtrip, {
        workouts: 1,
        programs: 1,
        slots: 28,
        templates: 1,
      });
      await page.locator("#nav [data-page=food]").click();
      await click(page, "open-planner");
      await page
        .getByText("по программе: 1", { exact: false })
        .first()
        .waitFor();
      await page.locator("#nav [data-page=sport]").click();
      await click(page, "editsport");
      await page.locator("#athleteHistory [name=reps-0-0]").fill("6");
      await formSubmit(page, "athleteHistory");
      await page.getByText("Подходы сохранены", { exact: true }).waitFor();
      assert.equal(
        await page.evaluate(() => S.sport[0].exercises[0].sets[0].reps),
        6,
      );
      await click(page, "athlete-library");
      await page.locator("#athlete-search").fill("жим лежа");
      await page
        .locator(
          '#athlete-exercises [data-action=athlete-ex-history][data-id="bench-press"]',
        )
        .click();
      await page
        .getByText("Максимальный рабочий вес · 60 кг", { exact: true })
        .waitFor();
      assert.deepEqual(errors, []);
      await context.close();
    },
  );

  await t.test(
    "Athlete: five sports, recovery and sport nutrition without duplicate entries",
    async () => {
      const context = await browser.newContext({
        ...devices[platform === "webkit" ? "iPhone 13" : "Galaxy S9+"],
        timezoneId: "Europe/Moscow",
        locale: "ru-RU",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      page.on("pageerror", (error) => console.error(error));
      await start(page, url);
      await page.locator("#nav [data-page=sport]").click();
      for (const [type, inputs] of [
        ["hockey", { ice: 29, goals: 2 }],
        ["run", { distance: 5, intervals: 4, pulse: 142 }],
        ["bike", { distance: 14, power: 130 }],
        ["swim", { distance: 1, pool: 25, lengths: 40 }],
        ["walk", { distance: 3, ascent: 20 }],
      ]) {
        await click(page, "addsport");
        await page.locator("#sportType").selectOption(type);
        await fill(page, "sportForm", {
          name: "Спорт " + type,
          minutes: 45,
          kg: 83,
          ...inputs,
        });
        await formSubmit(page, "sportForm");
        await page.getByText("Активность сохранена", { exact: true }).waitFor();
      }
      await page.getByText("отрезков: 40", { exact: false }).first().waitFor();
      await page.getByText("130 Вт", { exact: false }).first().waitFor();
      await click(page, "athlete-recovery");
      await fill(page, "athleteRecovery", { sleep: 7.5, pulse: 58 });
      await page.locator("#athleteRecovery [name=readiness]").selectOption("4");
      await formSubmit(page, "athleteRecovery");
      await page
        .getByText("Данные восстановления сохранены", { exact: true })
        .waitFor();
      await screen(page, platform + "-athlete-recovery");
      await page.locator("#nav [data-page=food]").click();
      await click(page, "suppnew");
      await fill(page, "suppForm", {
        name: "Добавка проверка",
        amount: 25,
        k: 100,
        p: 20,
        caffeine: 0,
      });
      await formSubmit(page, "suppForm");
      await page.getByText("Добавка проверка", { exact: true }).waitFor();
      await click(page, "athlete-supp-plan");
      await fill(page, "athleteSuppPlan", { name: "По расписанию" });
      await page
        .locator("#athleteSuppPlan [name=source]")
        .selectOption({ index: 1 });
      await formSubmit(page, "athleteSuppPlan");
      await page.getByText("Расписание сохранено", { exact: true }).waitFor();
      await page.locator("[data-action=athlete-supp-check]").evaluate((b) => {
        b.click();
        b.click();
      });
      await page.getByText("Приём записан", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => S.supps.length), 2);
      const snapshot = await page.evaluate(() => S.athlete);
      assert.equal(
        await page.evaluate(
          () => S.wellbeing.find((w) => w.date === day)?.sleep,
        ),
        7.5,
      );
      assert.equal(snapshot.supplementChecks.length, 1);
      await context.close();
    },
  );

  if (process.env.SYTO_ATHLETE_ONLY === "1") return;

  await t.test("Product Quality: stale meal plan draft cannot overwrite newer plan",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await click(page,"open-planner");
    await page.locator('[data-action="plan-meal"][data-date="'+localDate+'"][data-meal="Обед"]').click();
    await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
    await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
    const result=await page.evaluate(async()=>{
      rememberScanDraft();
      const saved=loadScanDraft(),item=storedFoodItem(cart[0]),date=cartDay;
      closeSheet();
      const newer={...item,grams:250};
      const ok=await change(s=>{
        writablePlan(s).slots.push({id:Plan.slotId(date,"Обед"),date,meal:"Обед",logged:false,items:[newer]});
      });
      render();
      resumeScanDraft();
      const original=planState().slots.find(s=>s.id===Plan.slotId(date,"Обед"));
      return {ok,hasDraft:!!saved,grams:original.items[0].grams,diary:S.food.length,open:document.querySelector("#sheet").open,message:document.querySelector("#toast").textContent};
    });
    assert.equal(result.ok,true);assert.equal(result.hasDraft,true);
    assert.equal(result.grams,250);assert.equal(result.diary,0);assert.equal(result.open,false);
    assert.match(result.message,/План изменился/);
    await page.locator('[data-action="plan-meal"][data-date="'+localDate+'"][data-meal="Обед"]').click();
    await page.locator("#cartRows input[type=number]").fill("275");
    await formSubmit(page,"batchForm");await stable(page);
    assert.equal(await page.evaluate(()=>planState().slots.find(s=>s.id===Plan.slotId(today(),"Обед")).items[0].grams),275);
    assert.equal(await page.evaluate(()=>S.food.length),0);
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test("Signature Mobile: reduced viewport, visible inputs, modal feedback and focus",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.locator('.signature-quick [data-action="weight"]').click();
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),"close");
    await page.locator("#weightForm [name=kg]").fill("90.5");
    await page.setViewportSize({width:390,height:390});
    await page.waitForFunction(()=>document.documentElement.dataset.shortViewport==="true");
    assert.equal(await page.locator("#weightForm [name=kg]").inputValue(),"90.5");
    await page.evaluate(()=>notify("Проверка уведомления"));
    assert.equal(await page.locator("#sheet > #toast").innerText(),"Проверка уведомления");
    await click(page,"close");
    await page.waitForFunction(()=>document.activeElement.dataset.action==="weight");
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.documentElement.dataset.shortViewport==="false");
    await page.getByRole("button",{name:"Записать еду",exact:true}).click();
    await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
    await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
    assert.equal(await page.locator("#batchForm button[type=submit]").count(),1);
    assert.equal(await page.locator("#cartQuickSave").isDisabled(),false);
    assert.equal(await page.locator("#batchForm .meal-save").evaluate(e=>getComputedStyle(e).position),"sticky");
    const bar=await page.locator("#batchForm .meal-save").evaluate(e=>{
      const sheet=document.querySelector("#sheetbody"),rect=sheet.getBoundingClientRect(),bar=e.getBoundingClientRect();
      return {visible:bar.top>=rect.top-1&&bar.bottom<=rect.bottom+1,position:sheet.scrollTop};
    });
    assert.equal(bar.visible,true,JSON.stringify(bar));
    await click(page,"cart-review");
    await page.locator("#cartRows input[type=number]").fill("185");
    await page.setViewportSize({width:390,height:390});
    await page.waitForFunction(()=>document.documentElement.dataset.shortViewport==="true");
    assert.equal(await page.locator(".meal-save").evaluate(e=>getComputedStyle(e).position),"static");
    assert.equal(await page.locator("#cartRows input[type=number]").inputValue(),"185");
    await screen(page,"signature-mobile-short");
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.documentElement.dataset.shortViewport==="false");
    await page.locator("#cartQuickSave").click();
    await stable(page);
    assert.equal(await page.evaluate(()=>S.food[0].grams),185);
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test("Adaptive Performance: real context, theme and mobile layout",async()=>{
    for(const width of [320,390,430]){
      const context=await browser.newContext({viewport:{width,height:844},colorScheme:"dark",locale:"ru-RU",timezoneId:"Europe/Moscow"});
      const p=await context.newPage(),errors=[];
      p.on("pageerror",e=>errors.push(String(e)));
      await start(p,url);
      assert.equal(await p.locator('[data-adaptive-focus="fuel"]').getAttribute("aria-pressed"),"true");
      assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().toUpperCase()),"#0F1B20");
      for(const [focus,title] of [["train","Нагрузка за день"],["recover","Восстановление"]]){
        await p.locator('[data-adaptive-focus="'+focus+'"]').click();
        assert.equal(await p.locator('[data-adaptive-focus="'+focus+'"]').getAttribute("aria-pressed"),"true");
        await p.locator('.adaptive-summary').getByRole("heading",{name:title,exact:true}).waitFor();
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      }
      await p.locator('[data-adaptive-focus="fuel"]').click();
      assert.equal(await p.locator('.adaptive-summary').count(),0);
      assert.equal(await p.locator('.adaptive-metric-grid').count(),1);
      await screen(p,"adaptive-home-"+width);
      await p.getByRole("button",{name:"Записать еду",exact:true}).click();
      await p.locator("#batchForm").waitFor();
      assert.deepEqual(errors,[]);
      await context.close();
    }
  });

  await t.test("Personal home: week selection, local photo, presets, accent and reset",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:"dark",locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const p=await context.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(String(e)));
    await start(p,url);
    const dates=p.locator("[data-home-day]");
    assert.equal(await dates.count(),7);
    const current=await p.locator('[data-home-day][aria-current="date"]').getAttribute("data-home-day");
    const previous=await dates.nth(4).getAttribute("data-home-day");
    const tomorrow=await dates.nth(6).getAttribute("data-home-day");
    await dates.nth(4).click();
    assert.equal(await p.locator("#dateInput").inputValue(),previous);
    await p.locator('[data-adaptive-focus="train"]').click();
    assert.equal(await p.locator("#dateInput").inputValue(),previous);
    await p.locator('[data-adaptive-focus="fuel"]').click();
    await p.locator('[data-home-day="'+tomorrow+'"]').click();
    assert.equal(await p.locator("#dateInput").inputValue(),tomorrow);
    await p.locator('[data-home-week="-7"]').click();
    assert.notEqual(await p.locator("#dateInput").inputValue(),tomorrow);
    await p.locator('[data-home-week="7"]').click();
    assert.equal(await p.locator("#dateInput").inputValue(),tomorrow);
    await p.locator('[data-home-day="'+current+'"]').click();
    await p.getByRole("button",{name:"Настроить фон карточки"}).click();
    await p.locator('[data-home-preset="forest"]').click();
    assert.equal(await p.locator("#homeStylePreview .home-backdrop").getAttribute("data-preset"),"forest");
    await p.locator('[data-home-color="teal"]').click();
    await p.locator('#homeStyleForm [name="dim"]').fill("80");
    const png=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=100;c.height=80;const x=c.getContext("2d");x.fillStyle="#557777";x.fillRect(0,0,100,80);return c.toDataURL("image/png").split(",")[1];});
    await p.locator("#homeStylePhoto").setInputFiles({name:"sample.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
    await p.locator('#homeStylePreview .home-backdrop[data-preset="photo"] img').waitFor({state:"attached"});
    await p.getByRole("button",{name:"Сохранить стиль",exact:true}).click();
    assert.equal(await p.locator(".home-main-hero .home-backdrop img").count(),1);
    assert.equal(await p.locator("html").getAttribute("data-home-accent"),"teal");
    await p.reload();await p.locator(".home-main-hero .home-backdrop img").waitFor({state:"attached"});
    assert.equal(await p.locator("html").getAttribute("data-home-accent"),"teal");
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await screen(p,"personal-home-photo");
    await p.getByRole("button",{name:"Настроить фон карточки"}).click();
    await p.locator("[data-home-reset]").click();
    await p.getByRole("button",{name:"Сохранить стиль",exact:true}).click();
    assert.equal(await p.locator(".home-main-hero .home-backdrop").getAttribute("data-preset"),"plain");
    assert.equal(await p.locator("html").getAttribute("data-home-accent"),"sage");
    assert.deepEqual(errors,[]);
    await context.close();
  });

  await t.test("Signature Design: explicit themes override OS and essential contrast holds",async()=>{
    for(const [width,os,theme] of [[320,"dark","light"],[390,"light","dark"],[430,"light","system"]]){
      const context=await browser.newContext({viewport:{width,height:844},colorScheme:os,locale:"ru-RU",timezoneId:"Europe/Moscow"});
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      await click(page,"settings");
      await page.locator("#viewForm [name=theme]").selectOption(theme);
      await formSubmit(page,"viewForm");
      await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
      const expected=theme==="system"?os:theme;
      const palette=await page.evaluate(()=>{
        const style=getComputedStyle(document.documentElement);
        const c=k=>style.getPropertyValue("--"+k).trim();
        const lum=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
        const contrast=(a,b)=>{const x=lum(c(a)),y=lum(c(b));return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
        const pairs=[["ink","card"],["muted","card"],["muted","bg"],["accent","soft"],["accent","card"],["on-primary","primary"],["danger-ink","danger-bg"],["hero-text","hero"],["hero-muted","hero"],["hero-action-ink","hero-action"],["muted","nav"]];
        return {scheme:style.colorScheme,bg:c("bg"),meta:document.querySelector('meta[name="theme-color"]').content,min:Math.min(...pairs.map(([a,b])=>contrast(a,b))),control:contrast("control","card"),focus:contrast("focus","card"),font:parseFloat(getComputedStyle(document.querySelector("#personForm input[name=name]")).fontSize)};
      });
      assert.equal(palette.scheme,expected);assert.equal(palette.bg,palette.meta);
      assert.ok(palette.min>=4.5,JSON.stringify(palette));
      assert.ok(palette.control>=3&&palette.focus>=3,JSON.stringify(palette));
      assert.ok(palette.font>=16);
      for(const route of ["home","food","sport","progress"]){
        await page.locator('#nav [data-page="'+route+'"]').click();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,route+" at "+width);
        assert.equal(await page.locator('#nav [aria-current="page"]').count(),1);
      }
      await page.locator('#nav [data-page="home"]').click();
      await screen(page,"signature-design-"+width+"-"+expected);
      await page.getByRole("button",{name:"Записать еду",exact:true}).click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      const emptySave=page.locator("#batchForm .meal-save button[type=submit]");
      assert.equal(await emptySave.isDisabled(),true);
      assert.equal(await page.locator("#batchForm .meal-save").evaluate(e=>getComputedStyle(e).position),"static");
      const buttonLines=await page.locator("#batchForm .signature-filters button").evaluateAll(buttons=>buttons.map(b=>{
        const r=document.createRange();r.selectNodeContents(b);
        return {label:b.textContent,lines:r.getClientRects().length};
      }));
      assert.ok(buttonLines.every(b=>b.lines===1),JSON.stringify(buttonLines));
      await screen(page,"signature-design-composer-"+width+"-"+expected);
      await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
      await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
      assert.equal(await emptySave.isDisabled(),false);
      await click(page,"close");
      await page.locator('#nav [data-page="progress"]').click();
      await page.locator("#familyProgressSection").selectOption("progress-recovery");
      const recovery=await page.locator(".recovery-heading .btn").evaluate(b=>{const r=document.createRange();r.selectNodeContents(b);return r.getClientRects().length;});
      assert.equal(recovery,1);
      assert.deepEqual(errors,[]);
      await context.close();
    }
  });


  await t.test("Signature Health: settings navigation, all imported records and backup preview",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},colorScheme:"dark",locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{
        const old=await SytoStorage.read(db),s=old.data,stamp=Date.now();
        const health=SytoHealthData.writable(s);
        health.records=Array.from({length:85},(_,i)=>SytoHealthData.normalize(i<45?"android":"apple",{type:"steps",sourceId:"test-"+i,origin:"watch",method:"sample",start:stamp-(i+1)*3600000,end:stamp-i*3600000,offset:180,value:100+i},stamp));
        await SytoStorage.put(db,old.revision,s);
      }finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await click(page,"settings");
    assert.equal(await page.locator('[data-signature-target^="settings-"]').count(),6);
    await page.locator('[data-signature-target="settings-health"]').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),"settings-health");
    await page.getByText(/В браузере нет прямого доступа/).waitFor();
    await click(page,"health-records");
    await page.locator("#healthListCount").getByText("1–40 из 85",{exact:true}).waitFor();
    await click(page,"health-list-next");
    assert.equal(await page.locator("#healthListCount").innerText(),"41–80 из 85");
    await click(page,"health-list-next");
    assert.equal(await page.locator("#healthListCount").innerText(),"81–85 из 85");
    assert.equal(await page.locator('[data-action="health-list-next"]').isDisabled(),true);
    await page.locator("#healthListProvider").selectOption("android");
    assert.equal(await page.locator("#healthListCount").innerText(),"1–40 из 45");
    await click(page,"health-list-next");
    assert.equal(await page.locator("#healthListCount").innerText(),"41–45 из 45");
    await click(page,"close");
    await page.locator('[data-signature-target="settings-backup"]').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),"settings-backup");
    const backup=await page.evaluate(async()=>SytoStorage.encode(S));
    let message="";
    page.once("dialog",async d=>{message=d.message();await d.dismiss();});
    await page.locator("#importFile").setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(backup)});
    await page.waitForFunction(()=>!document.querySelector("#importFile").value);
    for(let i=0;i<50&&!message;i++)await page.waitForTimeout(20);
    assert.match(message,/Текущий дневник:/);
    assert.match(message,/Копия:/);
    assert.match(message,/импорт здоровья: 85/);
    assert.equal(await page.evaluate(()=>SytoHealthData.state(S).records.length),85);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
    await screen(page,"signature-settings-dark");
    await context.close();
  });


  await t.test("Signature Athlete: narrow live session, invalid reps, rest controls and next set",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},colorScheme:"dark",locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.locator('#nav [data-page="sport"]').click();
    await click(page,"athlete-start");
    await click(page,"athlete-add");
    await page.locator("#athlete-search").fill("жим лёжа");
    await page.locator('[data-action="athlete-pick"][data-id="bench-press"]').click();
    const first=page.locator('[data-ex-index="0"] [data-set-index="0"]');
    await first.getByLabel("Повторы",{exact:true}).fill("1001");
    await first.locator('[data-action="athlete-check"]').click();
    assert.equal(await first.locator('[data-action="athlete-check"]').getAttribute("aria-pressed"),"false");
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("syto-active-workout-v1")).exercises[0].sets[0].reps),null);
    await first.getByLabel("Повторы",{exact:true}).fill("8");
    await first.getByLabel("Кг",{exact:true}).fill("60");
    await first.locator('[data-action="athlete-check"]').click();
    assert.equal(await page.locator("#athlete-progress").innerText(),"Подходы: 1 / 1");
    const deadline=await page.evaluate(()=>JSON.parse(localStorage.getItem("syto-active-workout-v1")).restUntil);
    await click(page,"athlete-rest-more");
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("syto-active-workout-v1")).restUntil),deadline+30000);
    await click(page,"athlete-rest-end");
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("syto-active-workout-v1")).restUntil),null);
    await click(page,"athlete-set-add");
    await click(page,"athlete-next");
    assert.equal(await page.evaluate(()=>document.activeElement.closest("[data-set-index]").dataset.setIndex),"1");
    page.once("dialog",d=>d.dismiss());
    await click(page,"athlete-replace");
    assert.equal(await page.locator("#athlete-rows").count(),1);
    await screen(page,"signature-athlete-dark");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test("Signature Nutrition: filter state, live portions and cleared draft",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},colorScheme:"dark",locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.getByRole("button",{name:"Записать еду",exact:true}).click();
    await click(page,"favfilter");
    assert.equal(await page.locator('[data-action="favfilter"]').getAttribute("aria-pressed"),"true");
    await page.getByText("Нет совпадений",{exact:true}).waitFor();
    await click(page,"resetfoodfilter");
    assert.equal(await page.locator('[data-action="allfoodfilter"]').getAttribute("aria-pressed"),"true");
    await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
    await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
    await page.getByText(/Выбрано: 1 ·/).waitFor();
    await click(page,"cart-review");
    assert.equal(await page.evaluate(()=>document.activeElement.id),"cartHeading");
    const amount=page.locator("#cartRows input[type=number]").first();
    await amount.fill("200");
    const expected=await page.evaluate(()=>num(cart[0].product.k*2,1)+" ккал");
    assert.equal(await page.locator("[data-cart-energy='0']").innerText(),expected);
    await amount.fill("");
    assert.equal(await page.locator("[data-cart-energy='0']").innerText(),"Проверьте количество");
    await amount.fill("185");
    await click(page,"cartdel");
    assert.equal(await page.locator("#cartReview").isDisabled(),true);
    assert.equal(await page.evaluate(()=>loadScanDraft()),null);
    await click(page,"close");
    await page.getByRole("button",{name:"Записать еду",exact:true}).click();
    await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
    await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
    await page.locator("#cartRows input[type=number]").fill("185");
    await screen(page,"signature-nutrition-dark");
    await formSubmit(page,"batchForm");
    await stable(page);
    const saved=await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{return (await SytoStorage.read(db)).data.food;}finally{db.close();}});
    assert.equal(saved.length,1);assert.equal(saved[0].grams,185);
    assert.equal(saved[0].product.id,"sr28-20445");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test("Signature: home shortcuts, historical weight edit and analytics navigation",async()=>{
    for(const theme of ["light","dark"]){
      const context=await browser.newContext({viewport:{width:320,height:740},colorScheme:theme,locale:"ru-RU",timezoneId:"Europe/Moscow"});
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(String(error)));
      await start(page,url);
      await page.evaluate(async()=>{
        const db=await SytoStorage.open(indexedDB);
        try{
          const old=await SytoStorage.read(db),s=old.data;
          s.weights=[{date:shift(today(),-1),kg:90},{date:today(),kg:91}];
          await SytoStorage.put(db,old.revision,s);
        }finally{db.close();}
      });
      await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
      await page.locator('.signature-quick [data-action="weight"]').click();
      assert.equal(await page.locator("#weightForm [name=kg]").inputValue(),"91");
      await page.locator("#weightForm [name=date]").fill(olderDate);
      assert.equal(await page.locator("#weightForm [name=kg]").inputValue(),"");
      await click(page,"close");
      await click(page,"prev");
      await page.locator('.signature-quick [data-action="weight"]').click();
      const yesterday=await page.evaluate(()=>shift(today(),-1));
      assert.equal(await page.locator("#weightForm [name=date]").inputValue(),yesterday);
      assert.equal(await page.locator("#weightForm [name=kg]").inputValue(),"90");
      await page.locator("#weightForm [name=kg]").fill("89.5");
      await formSubmit(page,"weightForm");
      await page.getByText("Вес сохранён",{exact:true}).waitFor();
      const values=await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{return (await SytoStorage.read(db)).data.weights;}finally{db.close();}});
      assert.equal(values.find(x=>x.date===yesterday).kg,89.5);
      assert.equal(values.find(x=>x.date===localDate).kg,91);
      await page.locator('#nav [data-page="progress"]').click();
      const links=page.locator("[data-signature-target]");
      assert.equal(await links.count(),7);
      for(const id of await links.evaluateAll(xs=>xs.map(x=>x.dataset.signatureTarget))){
        await page.locator('[data-signature-target="'+id+'"]').click();
        assert.equal(await page.evaluate(()=>document.activeElement.id),id);
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      await screen(page,"signature-progress-"+theme);
      assert.deepEqual(errors,[]);
      await context.close();
    }
  });


  await t.test("Health Analytics: recovery coverage and next-day comparison on 320px",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{
        const old=await SytoStorage.read(db),s=old.data,dates=dates22(7,shift(today(),-1));
        s.wellbeing=dates.map((date,i)=>({date,sleep:i===0?0:7,mood:4,energy:3,note:""}));
        Athlete.writable(s).recovery=dates.map(date=>({date,pulse:60,quality:4,readiness:3}));
        await SytoStorage.put(db,old.revision,s);
      }finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await page.locator('#nav [data-page="progress"]').click();
    await page.getByText("Анализ восстановления",{exact:true}).click();
    await page.getByText("Восстановление на следующий день",{exact:true}).click();
    await page.getByText(/День без записи не обязательно был днём отдыха/).waitFor();
    await page.locator("#healthMetricB").selectOption("quality");
    await page.getByText("Анализ восстановления",{exact:true}).click();
    const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll("#main *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0).slice(0,10).map(e=>[e.tagName,e.className?.baseVal??e.className,e.getBoundingClientRect().right])}));
    assert.ok(overflow.scroll<=overflow.width+1,JSON.stringify(overflow));
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test("Health Analytics: paired composition and classified sports on narrow screen",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{
        const old=await SytoStorage.read(db),s=old.data,d=shift(today(),-1);
        s.weights=[{date:d,kg:90}];
        s.measurements=[{date:d,waist:90,hips:null,chest:null,arm:null,bodyFat:20}];
        await SytoStorage.put(db,old.revision,s);
      }finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await page.locator('#nav [data-page="progress"]').click();
    const body = page.locator("#progress-body");
    await body.getByRole("heading",{name:"Состав тела и динамика",exact:true}).waitFor();
    await body.getByText("Замеры и сравнение периодов",{exact:true}).click();
    const lean = body.locator(".entry").filter({has:page.getByText("Безжировая масса (оценка)",{exact:true})});
    await lean.getByText("72 кг",{exact:true}).waitFor();
    await page.getByRole("heading",{name:"Спортивная аналитика"}).waitFor();
    await page.locator("#healthMetricB").selectOption("fatMass");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test("Health Analytics: shared period, incomplete nutrition and two synchronized metrics",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{
        const old=await SytoStorage.read(db),s=old.data,dates=dates22(7,today());
        s.weights=dates.map((date,i)=>({date,kg:90+i*.1}));
        s.food=dates.map((date,i)=>({id:"health-"+date,date,meal:"Обед",grams:1000,product:{name:"Тест",k:200,p:10,f:10,c:20,fib:2,extras:{sodium:i===0?0:null}}}));
        s.completedDays=dates.slice(0,6).map(date=>({date}));
        await SytoStorage.put(db,old.revision,s);
      }finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await page.locator('#nav [data-page="progress"]').click();
    await page.getByRole("heading",{name:"Сопоставление показателей"}).waitFor();
    await page.locator("#healthMetricB").selectOption("sodium");
    await page.locator("#healthBucket").selectOption("1");
    await page.locator("#healthDay").focus();
    await page.locator("#healthDay").press("End");
    await page.getByText(/Натрий: — · дней с данными 0\/1/).waitFor();
    assert.match(await page.locator("#healthReading0").innerText(),/Масса тела:/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test("Intelligence: conditional weight trend appears only with sufficient observations",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage();
    await start(page,url);
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{
        const old=await SytoStorage.read(db),s=old.data;
        s.person={...SytoEngine.emptyProfile(),sex:"m",age:35,height:180,weight:92,pal:"light",goal:"lose",targetWeight:88};
        s.weights=dates22(28,shift(today(),-1)).map((date,i)=>({date,kg:92-i*.06}));
        await SytoStorage.put(db,old.revision,s);
      }finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await page.locator('#nav [data-page="progress"]').click();
    await page.getByText("Тенденция к цели веса",{exact:true}).click();
    await page.getByText(/Условный диапазон до цели/).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{const old=await SytoStorage.read(db);old.data.weights=old.data.weights.slice(0,20);await SytoStorage.put(db,old.revision,old.data);}finally{db.close();}});
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await page.locator('#nav [data-page="progress"]').click();
    await page.getByText("Тенденция к цели веса",{exact:true}).click();
    await page.getByText(/Нужно минимум четыре измерения/).waitFor();
    assert.equal(await page.getByText(/Условный диапазон до цели/).count(),0);
    await context.close();
  });


  await t.test("Intelligence: observed energy is read-only and excludes incomplete diaries",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage();
    await start(page,url);
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{
        const old=await SytoStorage.read(db),s=old.data;
        s.person={...SytoEngine.emptyProfile(),sex:"m",age:35,height:180,weight:90,pal:"light",goal:"maintain",trainFreq:0};
        const dates=dates22(42,shift(today(),-1));
        s.completedDays=dates.map(date=>({date}));
        s.weights=dates.map(date=>({date,kg:90}));
        s.food=dates.map(date=>({id:"energy-"+date,date,meal:"Обед",grams:1000,product:{name:"Тестовые данные",k:250,p:10,f:10,c:30,fib:2}}));
        await SytoStorage.put(db,old.revision,s);
      }finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();await click(page,"settings");
    await page.getByText("Энергозатраты по наблюдениям",{exact:true}).click();
    await page.getByText(/Ориентировочная поддерживающая калорийность по дневнику/).waitFor();
    assert.match(await page.getByText(/ккал\/сут/).first().innerText(),/2.500/);
    const goalCount=await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{return (await SytoStorage.read(db)).data.goalHistory.length;}finally{db.close();}});
    assert.equal(goalCount,0);
    await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{const old=await SytoStorage.read(db);old.data.completedDays.pop();await SytoStorage.put(db,old.revision,old.data);}finally{db.close();}});
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();await click(page,"settings");
    await page.getByText("Энергозатраты по наблюдениям",{exact:true}).click();
    await page.getByText(/Нужны все 42 подтверждённых дня/).waitFor();
    assert.equal(await page.getByText(/Ориентировочная поддерживающая калорийность по дневнику/).count(),0);
    await context.close();
  });


  await t.test("Intelligence: decline and accept decisions persist atomically with the target",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage();
    await start(page,url);
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{
        const old=await SytoStorage.read(db),s=old.data;
        s.person={...SytoEngine.emptyProfile(),sex:"m",age:35,height:184,weight:115,pal:"light",goal:"lose",trainFreq:0};
        const t={...SytoPersonal.macros(s.person),water:2000};
        const dates=dates22(28,shift(today(),-1));
        s.goalHistory=[{from:shift(dates[0],-1),targets:t,source:"estimated",basis:SytoIntelligence.basis(s.person)}];
        s.completedDays=dates.map(date=>({date}));
        s.weights=dates.map(date=>({date,kg:115}));
        s.food=dates.map(date=>({id:"history-"+date,date,meal:"Обед",grams:t.k/2.5,product:{name:"Тестовые данные",k:250,p:10,f:10,c:30,fib:2}}));
        await SytoStorage.put(db,old.revision,s);
      }finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await click(page,"settings");
    await page.getByRole("button",{name:"Оставить текущую цель"}).click();
    await page.getByText("Текущая цель сохранена",{exact:true}).waitFor();
    await page.getByText("История рекомендаций (1)",{exact:true}).click();
    await page.getByText("Отклонено. Цель не изменена.",{exact:true}).waitFor();
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();await click(page,"settings");
    await page.getByText(/Помощник не повторяет его 14 дней/).waitFor();
    await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{const old=await SytoStorage.read(db);old.data.recommendations[0].date=shift(today(),-14);old.data.recommendations[0].from=shift(today(),-14);await SytoStorage.put(db,old.revision,old.data);}finally{db.close();}
    });
    await page.reload();await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();await click(page,"settings");
    await page.getByRole("button",{name:"Подтвердить изменение"}).click();
    await page.getByText("Ориентир обновлён",{exact:true}).waitFor();
    const result=await page.evaluate(async()=>{
      const db=await SytoStorage.open(indexedDB);
      try{const s=(await SytoStorage.read(db)).data;const r=s.recommendations.at(-1);return {count:s.recommendations.length,decision:r.decision,linked:s.goalHistory.some(g=>g.recommendationId===r.id&&g.targets.k===r.after.k),past:s.goalHistory.length,food:s.food.length};}finally{db.close();}
    });
    assert.deepEqual(result,{count:2,decision:"accepted",linked:true,past:2,food:28});
    await context.close();
  });


  await t.test("Intelligence: menu preview writes only a confirmed empty-day plan",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage();
    await start(page,url);
    await click(page,"settings");
    await fill(page,"personForm",{name:"Тест",age:35,height:180,weight:85});
    for(const [name,value] of Object.entries({sex:"m",goal:"maintain",pal:"light"}))await page.locator("#personForm [name="+name+"]").selectOption(value);
    await formSubmit(page,"personForm");
    await page.getByText("Профиль сохранён",{exact:true}).waitFor();
    await page.getByRole("button",{name:/Применить с/}).click();
    await page.getByText("Ориентир применён",{exact:true}).waitFor();
    await page.locator("#nav [data-page=food]").click();
    await click(page,"open-planner");
    await page.locator('[data-action="menu-draft"][data-date="'+localDate+'"]').click();
    await page.getByRole("button",{name:"Сохранить в план питания"}).waitFor();
    const before=await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{return (await SytoStorage.read(db)).data.food.length;}finally{db.close();}});
    await page.getByRole("button",{name:"Сохранить в план питания"}).click();
    await page.getByText("Рацион добавлен в план",{exact:true}).waitFor();
    const after=await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{const s=(await SytoStorage.read(db)).data;return {food:s.food.length,slots:s.nutritionPlan.slots.length,logged:s.nutritionPlan.slots.some(x=>x.logged)};}finally{db.close();}});
    assert.deepEqual(after,{food:before,slots:4,logged:false});
    assert.equal(await page.locator('[data-action="menu-draft"][data-date="'+localDate+'"]').count(),0);
    await context.close();
  });


  await t.test("Intelligence: weekly report and safe adaptation status on mobile", async () => {
    const context=await browser.newContext({viewport:{width:320,height:740},locale:"ru-RU",timezoneId:"Europe/Moscow"});
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await start(page,url);
    await page.getByText("Персональный отчёт за 7 дней",{exact:true}).click();
    await page.getByText(/Для сравнения силы нужны минимум два дня/).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await click(page,"settings");
    await page.getByText("Адаптация ориентиров",{exact:true}).waitFor();
    await page.getByText(/Автоматическая корректировка недоступна/).waitFor();
    assert.equal(await page.locator('[data-action="adapt-target"]').count(),0);
    assert.deepEqual(errors,[]);
    await context.close();
  });


  await t.test(
    "fresh profile, complete meal, immutable history, workout, analytics and offline reload",
    async () => {
      const context = await browser.newContext({
        ...devices[platform === "webkit" ? "iPhone 13" : "Galaxy S9+"],
        timezoneId: "Europe/Moscow",
        locale: "ru-RU",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      const errors = [];
      page.on("pageerror", (error) => {
        errors.push(String(error));
        console.error(error);
      });
      await start(page, url);
      await click(page, "settings");
      await fill(page, "personForm", {
        name: "Алексей",
        age: 35,
        height: 184,
        weight: 115,
      });
      for (const [name, value] of Object.entries({
        sex: "m",
        goal: "lose",
        pal: "light",
      })) {
        await page.locator(`#personForm [name=${name}]`).selectOption(value);
      }
      await formSubmit(page, "personForm");
      await page.getByText("Профиль сохранён", { exact: true }).waitFor();
      await page.getByRole("button", { name: /Применить с/ }).click();
      await page.getByText("Ориентир применён", { exact: true }).waitFor();
      await page.locator("#nav [data-page=home]").click();
      await page
        .getByRole("button", { name: "Записать еду", exact: true })
        .click();
      await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
      await page
        .getByRole("button", { name: /^Рис длиннозёрный отварной/ })
        .click();
      await page
        .locator("#foodSearch")
        .fill("куриная грудка запечённая без кожи");
      await page
        .getByRole("button", { name: /^Куриная грудка запечённая без кожи/ })
        .click();
      await screen(page, platform + "-meal");
      await formSubmit(page, "batchForm");
      await stable(page);
      await screen(page, platform + "-today");
      await page.locator("#nav [data-page=food]").click();
      await page
        .locator("#main")
        .getByText("Рис длиннозёрный отварной", { exact: true })
        .waitFor();
      await click(page, "edit-meal");
      await page.locator("input[data-cart]").first().fill("185");
      await formSubmit(page, "batchForm");
      await stable(page);
      await page.locator("#main").getByText("185 г", { exact: true }).waitFor();
      await click(page, "complete22");
      await page.getByText("Дневник подтверждён", { exact: true }).waitFor();
      await click(page, "settings");
      await fill(page, "profileForm", { k: 3000 });
      await formSubmit(page, "profileForm");
      await page.getByText("Ориентиры сохранены", { exact: true }).waitFor();
      await page.locator("#nav [data-page=home]").click();
      assert.match(await page.locator(".hero-target").innerText(), /2.684/);
      await page.locator("#nav [data-page=sport]").click();
      await click(page, "addsport");
      await page.locator("#sportType").selectOption("hockey");
      await fill(page, "sportForm", { minutes: 80, ice: 45 });
      await formSubmit(page, "sportForm");
      await stable(page);
      await page
        .getByText(/на льду 45/)
        .first()
        .waitFor();
      await screen(page, platform + "-sport");
      await page.locator("#nav [data-page=progress]").click();
      await page.locator("#chartKind").selectOption("food");
      await page
        .getByText(/Дневник подтверждён/)
        .first()
        .waitFor();
      await page.getByRole("button", { name: "Год", exact: true }).click();
      await page.locator("#chartDay").fill("2");
      assert.match(
        await page.locator("#chartReading").innerText(),
        /нет данных/,
      );
      await click(page, "custom-period");
      await fill(page, "periodForm", { from: localDate, to: localDate });
      await formSubmit(page, "periodForm");
      await stable(page);
      await screen(page, platform + "-progress");
      await click(page, "settings");
      await page.locator("#viewForm [name=theme]").selectOption("dark");
      await page.locator("#viewForm [name=dense]").check();
      await formSubmit(page, "viewForm");
      await page.waitForFunction(
        () => document.documentElement.dataset.theme === "dark",
      );
      await page.locator("#nav [data-page=home]").click();
      await screen(page, platform + "-dark");
      for (const selector of [
        "#nav [data-page=home]",
        "#nav [data-page=food]",
        "#nav [data-page=sport]",
        "#nav [data-page=progress]",
        "[data-action=settings]",
      ]) {
        await page.locator(selector).click();
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          true,
          selector,
        );
      }
      if (platform === "chromium") {
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        await context.setOffline(true);
        await page.reload();
        await page
          .getByRole("heading", { name: "Сегодня", exact: true })
          .waitFor();
        assert.match(await page.getByRole("region", { name: "Питание за день" }).locator(".evo-energy-reading").innerText(), /\d/);
      }
      assert.deepEqual(errors, []);
      await context.close();
    },
  );

  await t.test(
    "both migrations, conflicting tabs and damaged import",
    async () => {
      for (const mode of ["legacy", "both"]) {
        const context = await browser.newContext({
          timezoneId: "Europe/Moscow",
          locale: "ru-RU",
        });
        await context.addInitScript(
          ({ legacy, stale, mode }) => {
            if (!localStorage.getItem("syto-pro-v1"))
              localStorage.setItem("syto-pro-v1", JSON.stringify(legacy));
            if (mode === "both" && !localStorage.getItem("syto-pro-preview-v2"))
              localStorage.setItem(
                "syto-pro-preview-v2",
                JSON.stringify(stale),
              );
          },
          { legacy, stale, mode },
        );
        const a = await context.newPage(),
          b = await context.newPage();
        a.setDefaultTimeout(7500);
        b.setDefaultTimeout(7500);
        await Promise.all([start(a, url), start(b, url)]);
        await a.locator("#dateInput").fill(olderDate);
        await a.locator("#nav [data-page=food]").click();
        await a.getByText("Рис из старого дневника", { exact: true }).waitFor();
        await a.locator("#nav [data-page=home]").click();
        await a.getByRole("button", { name: "+250 мл", exact: true }).click();
        await a.getByText("1\u00a0000 мл", { exact: true }).waitFor();
        await b.getByRole("button", { name: "+250 мл", exact: true }).click();
        await b.getByText(/другой вкладке/).waitFor();
        await b.getByRole("button", { name: "+250 мл", exact: true }).click();
        await b.getByText("250 мл", { exact: true }).waitFor();
        const previous = await b.evaluate(() => [
          localStorage.getItem("syto-pro-v1"),
          localStorage.getItem("syto-pro-preview-v2"),
        ]);
        assert.equal(previous[0], JSON.stringify(legacy));
        assert.equal(
          previous[1],
          mode === "both" ? JSON.stringify(stale) : null,
        );
        await b.locator("#importFile").setInputFiles({
          name: "invalid.json",
          mimeType: "application/json",
          buffer: Buffer.from('{"version":'),
        });
        await b.getByText(/Файл повреждён/).waitFor();
        await b.reload();
        await b.getByText("250 мл", { exact: true }).waitFor();
        await context.close();
      }
    },
  );

  await t.test(
    "barcode remote lookup, local fallback and unavailable service",
    async () => {
      const context = await browser.newContext({ serviceWorkers: "block" });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      const network = "https://world.openfoodfacts.org/**";
      await page.route(network, (route) =>
        route.fulfill({
          json: {
            status: 1,
            product: {
              product_name_ru: "Продукт тестового каталога",
              nutriments: { "energy-kcal_100g": 135, proteins_100g: 5 },
            },
          },
        }),
      );
      await start(page, url);
      await page
        .getByRole("button", { name: "Записать еду", exact: true })
        .click();
      await click(page, "scan-food");
      await page.locator("#scanPhoto").setInputFiles({
        name: "ean13.svg",
        mimeType: "image/svg+xml",
        buffer: eanImage("3017620422003"),
      });
      await page.getByText(/Код считан/).waitFor();
      assert.equal(
        await page.locator("#scanForm [name=code]").inputValue(),
        "3017620422003",
      );
      await page
        .getByRole("button", { name: "Найти продукт", exact: true })
        .click();
      await page
        .getByText("Продукт тестового каталога", { exact: true })
        .waitFor();
      await click(page, "scan-save");
      await page
        .getByText("Продукт тестового каталога", { exact: true })
        .last()
        .waitFor();
      await formSubmit(page, "batchForm");
      await stable(page);
      await page.unroute(network);
      await page.route(network, (route) => route.abort());
      await page
        .getByRole("button", { name: "Записать еду", exact: true })
        .click();
      await click(page, "scan-food");
      await fill(page, "scanForm", { code: "4006381333931" });
      await page
        .getByRole("button", { name: "Найти продукт", exact: true })
        .click();
      await page.getByText(/Сервис поиска недоступен/).waitFor();
      await click(page, "scan-manual");
      await fill(page, "productForm", {
        name: "Этикетка без клетчатки",
        k: 50,
      });
      await formSubmit(page, "productForm");
      await page
        .getByText("Этикетка без клетчатки", { exact: true })
        .last()
        .waitFor();
      await context.close();
    },
  );

  if (platform === "chromium")
    await t.test(
      "real IndexedDB load and duplicate click at 1k, 10k and 50k",
      async (t) => {
        const context = await browser.newContext({
          locale: "ru-RU",
          timezoneId: "Europe/Moscow",
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        await start(page, url);
        for (const size of [1000, 10000, 50000]) {
          const started = Date.now();
          await page.evaluate(async (size) => {
            const db = await SytoStorage.open(indexedDB);
            try {
              const previous = await SytoStorage.read(db);
              const data = {
                ...previous.data,
                food: Array.from({ length: size }, (_, i) => ({
                  id: "load-" + i,
                  date:
                    "2025-" +
                    String(1 + Math.floor((i % 336) / 28)).padStart(2, "0") +
                    "-" +
                    String(1 + (i % 28)).padStart(2, "0"),
                  meal: "Обед",
                  grams: 100,
                  product: { name: "Рис", k: 130, p: 3, f: 1, c: 29, fib: 1 },
                })),
              };
              await SytoStorage.put(db, previous.revision, data);
            } finally {
              db.close();
            }
          }, size);
          await page.reload();
          await page
            .getByRole("heading", { name: "Сегодня", exact: true })
            .waitFor();
          await page.locator("#nav [data-page=progress]").click();
          await page.getByRole("button", { name: "Год", exact: true }).click();
          await page.locator("#chartKind").selectOption("food");
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            true,
          );
          t.diagnostic(
            `${size} records, insert + page reload + annual view: ${Date.now() - started} ms`,
          );
        }
        await page.locator("#nav [data-page=home]").click();
        await page
          .getByRole("button", { name: "+250 мл", exact: true })
          .evaluate((button) => {
            button.click();
            button.click();
          });
        await page.getByText("250 мл", { exact: true }).waitFor();
        await page.reload();
        await page.getByText("250 мл", { exact: true }).waitFor();
        await context.close();
      },
    );

  await t.test("guided profile, backup export, restore and undo", async () => {
    const context = await browser.newContext({
      locale: "ru-RU",
      timezoneId: "Europe/Moscow",
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on("dialog", (dialog) => dialog.accept());
    await start(page, url);
    await click(page, "profile-start");
    await fill(page, "onboardingForm", { age: 29, height: 178, weight: 78 });
    await page.locator("#onboardingForm [name=sex]").selectOption("m");
    await page.getByRole("button", { name: "Продолжить", exact: true }).click();
    await page.locator("#onboardingForm [name=goal]").selectOption("maintain");
    await page.locator("#onboardingForm [name=pal]").selectOption("low");
    await formSubmit(page, "onboardingForm");
    await stable(page);
    const download = page.waitForEvent("download");
    await click(page, "export");
    const saved = await fs.readFile(await (await download).path());
    const envelope = JSON.parse(saved);
    assert.equal(envelope.format, "syto-pro-backup-v3");
    assert.equal(envelope.sha256.length, 64);
    assert.equal(JSON.parse(envelope.payload).person.age, 29);

    await page.locator("#nav [data-page=home]").click();
    await page.getByRole("button", { name: "+250 мл", exact: true }).click();
    await page.getByText("250 мл", { exact: true }).waitFor();
    await page.locator("#importFile").setInputFiles({
      name: "saved.json",
      mimeType: "application/json",
      buffer: saved,
    });
    await page.getByText("Копия восстановлена", { exact: true }).waitFor();
    await page.getByText("0 мл", { exact: true }).waitFor();
    await click(page, "settings");
    await page.getByText("Предыдущие версии", { exact: true }).click();
    await click(page, "undo-import");
    await page
      .getByText("Предыдущая копия восстановлена", { exact: true })
      .waitFor();
    await page.locator("#nav [data-page=home]").click();
    await page.getByText("250 мл", { exact: true }).waitFor();
    await context.close();
  });
  await t.test(
    "Nutrition 0.4: action budgets, yesterday, measures and historical snapshots",
    async (t) => {
      const context = await browser.newContext({
        ...devices[platform === "webkit" ? "iPhone 13" : "Galaxy S9+"],
        locale: "ru-RU",
        timezoneId: "Europe/Moscow",
      });
      const yesterday = new Date(
        new Date(localDate + "T12:00:00Z").getTime() - 86200000,
      )
        .toISOString()
        .slice(0, 10);
      const foods = [
        {
          id: "sr28-08121",
          name: "Овсяная каша на воде",
          k: 71,
          p: 2.5,
          f: 1.5,
          c: 12,
          fib: 1.7,
        },
        {
          id: "sr28-09040",
          name: "Банан",
          k: 89,
          p: 1.1,
          f: 0.3,
          c: 22.8,
          fib: 2.6,
        },
      ].map((product, i) => ({
        id: "old-" + i,
        date: yesterday,
        meal: "Завтрак",
        grams: 120,
        product,
      }));
      await context.addInitScript(
        (seed) => {
          if (!localStorage.getItem("syto-pro-preview-v2"))
            localStorage.setItem("syto-pro-preview-v2", JSON.stringify(seed));
        },
        { ...stale, food: foods },
      );
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await start(page, url);
      let actions = 0;
      async function action(run) {
        await run();
        actions++;
      }
      const breakfastOpening = () =>
        page
          .locator('[data-action=addfood][data-meal="Завтрак"]')
          .last()
          .click();
      await action(breakfastOpening);
      await action(() => click(page, "recentfilter"));
      await action(() =>
        page.locator('[data-action=cartadd][data-id="sr28-08121"]').click(),
      );
      await action(() =>
        page.locator('[data-action=cartadd][data-id="sr28-09040"]').click(),
      );
      await action(() => formSubmit(page, "batchForm"));
      await stable(page);
      assert.equal(actions, 5);
      t.diagnostic(
        "Breakfast from two recent products: " + actions + " actions",
      );
      await page.locator("#nav [data-page=food]").click();

      // Copy the same source day into a fresh destination.
      await page
        .locator("#dateInput")
        .fill(
          new Date(new Date(localDate + "T12:00:00Z").getTime() - 2 * 86200000)
            .toISOString()
            .slice(0, 10),
        );
      actions = 0;
      await action(() => click(page, "copy-day"));
      await action(() => fill(page, "copyDayForm", { from: yesterday }));
      await action(() => page.locator("#copyDayForm button").last().click());
      await stable(page);
      await page.locator("#main").getByText("Банан", { exact: true }).waitFor();
      assert.equal(actions, 3);
      t.diagnostic(
        "Yesterday's meals to an empty date: " + actions + " actions",
      );

      actions = 0;
      await action(breakfastOpening);
      await action(() =>
        page.locator("#foodSearch").fill("рис длиннозёрный отварной"),
      );
      await action(() =>
        page.locator('[data-action=cartadd][data-id="sr28-20445"]').click(),
      );
      assert.equal(actions, 3);
      t.diagnostic(
        "Exact product search and selection: " + actions + " actions",
      );
      const amount = page.locator("input[data-cart]");
      await page.locator("[data-measure-unit]").selectOption("usda-48");
      await amount.fill("0.5");
      await formSubmit(page, "batchForm");
      await stable(page);
      await page
        .locator("#main")
        .getByText(/0,5.*79 г/)
        .waitFor();
      await page
        .getByText("Нутриенты и полнота данных", { exact: true })
        .click();
      assert.match(
        await page.locator(".nutrient-table").innerText(),
        /1 из 3 · частично/,
      );
      await page.reload();
      await page.locator("#nav [data-page=food]").click();
      const snapshot = await page.evaluate(async () => {
        const db = await SytoStorage.open(indexedDB);
        try {
          return (await SytoStorage.read(db)).data.food;
        } finally {
          db.close();
        }
      });
      assert.equal(
        snapshot.find((entry) => entry.id === "old-1").product.p,
        1.1,
      );
      assert.equal(
        snapshot.find((entry) => entry.quantity?.value === 0.5).grams,
        79,
      );
      assert.deepEqual(errors, []);
      await context.close();
    },
  );

  await t.test(
    "Nutrition 0.4: recipe, week plan, shopping and one-time logging",
    async (t) => {
      const context = await browser.newContext({
        viewport: { width: 320, height: 740 },
        locale: "ru-RU",
        timezoneId: "Europe/Moscow",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      page.on("dialog", (dialog) => dialog.accept());
      await start(page, url);
      await page.locator("#nav [data-page=food]").click();
      let actions = 0;
      async function action(run) {
        await run();
        actions++;
      }
      await action(() => click(page, "recipe-new"));
      await action(() =>
        fill(page, "recipeForm", { title: "Рис с курицей — тестовый рецепт" }),
      );
      await action(() =>
        page.locator("#recipeSearch").fill("рис длиннозёрный отварной"),
      );
      await action(() =>
        page.locator('[data-action=recipe-add][data-id="sr28-20445"]').click(),
      );
      await action(() =>
        page
          .locator("#recipeSearch")
          .fill("куриная грудка запечённая без кожи"),
      );
      await action(() =>
        page.locator('[data-action=recipe-add][data-id="sr28-05064"]').click(),
      );
      await action(() => fill(page, "recipeForm", { cooked: 270 }));
      await action(() => fill(page, "recipeForm", { servings: 2 }));
      await action(() => formSubmit(page, "recipeForm"));
      await stable(page);
      assert.equal(actions, 9);
      t.diagnostic("Two-ingredient weighed recipe: " + actions + " actions");
      await page
        .getByText("Рис с курицей — тестовый рецепт", { exact: true })
        .waitFor();
      await click(page, "open-planner");
      await page
        .locator(
          `[data-action=plan-meal][data-date="${localDate}"][data-meal="Обед"]`,
        )
        .click();
      await page.locator("#foodSearch").fill("Рис с курицей — тестовый рецепт");
      await page
        .locator("#foodList")
        .getByRole("button", { name: /^Рис с курицей — тестовый рецепт/ })
        .click();
      assert.equal(await page.evaluate(()=>cart.length),1,"Recipe must be selected");
      assert.equal(await page.locator("#batchForm").evaluate(f=>f.checkValidity()),true,"Recipe quantity must be valid");
      await formSubmit(page, "batchForm");
      try { await stable(page); } catch(error) {
        const diagnostic=await page.evaluate(()=>({toast:document.getElementById("toast")?.textContent,cart:cart.map(x=>({id:x.product.id,grams:x.grams})),plan:cartPlan,invalid:[...document.querySelectorAll("#batchForm :invalid")].map(x=>({name:x.name,message:x.validationMessage}))}));
        throw new Error("Recipe plan save did not close: "+JSON.stringify(diagnostic),{cause:error});
      }
      await page
        .locator(`[data-action=schedule-training][data-date="${localDate}"]`)
        .click();
      await page
        .getByText("Тренировка запланирована", { exact: true })
        .waitFor();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        true,
      );
      await screen(page, platform + "-nutrition-plan");
      await click(page, "show-shopping");
      await page
        .getByText("Рис длиннозёрный отварной", { exact: true })
        .waitFor();
      assert.match(await page.locator("#sheet").innerText(), /75 г/);
      assert.match(await page.locator("#sheet").innerText(), /60 г/);
      await page.locator("[data-shopping]").first().check();
      await page.waitForFunction(() => S.nutritionPlan.checked.length === 1);
      await screen(page, platform + "-nutrition-shopping");
      await click(page, "close");
      await page.locator("#nav [data-page=food]").click();
      assert.equal(
        await page
          .locator("#main")
          .getByText(/ккал записано/)
          .count(),
        1,
      );
      assert.match(await page.locator(".ringtext").innerText(), /—/);

      await click(page, "open-planner");
      await click(page, "show-shopping");
      assert.equal(await page.locator("[data-shopping]:checked").count(), 1);
      await click(page, "close");
      await page
        .locator(
          `[data-action=plan-log][data-date="${localDate}"][data-meal="Обед"]`,
        )
        .click();
      await page.getByText("План внесён в дневник", { exact: true }).waitFor();
      assert.equal(
        await page.locator('[data-action=plan-log][data-meal="Обед"]').count(),
        0,
      );
      await page.locator("#nav [data-page=food]").click();
      const meals = page
        .locator(".entry")
        .filter({ hasText: "Рис с курицей — тестовый рецепт" });
      assert.equal(await meals.count(), 2); // one diary entry and one recipe card
      if (platform === "chromium") {
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        await context.setOffline(true);
        await page.reload();
        await page
          .getByRole("heading", { name: "Сегодня", exact: true })
          .waitFor();
        await page.locator("#nav [data-page=food]").click();
        await click(page, "open-planner");
        await page
          .getByText("Тренировка запланирована", { exact: true })
          .waitFor();
      }
      await context.close();
    },
  );
  await t.test(
    "Nutrition 0.4: package unit, supplement coverage and 320 px layout",
    async () => {
      const context = await browser.newContext({
        viewport: { width: 320, height: 740 },
        locale: "ru-RU",
        timezoneId: "Europe/Moscow",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      await start(page, url);
      await page.locator("#nav [data-page=food]").click();
      await click(page, "newproduct");
      await page.locator("#productForm [name=unit]").selectOption("ml");
      await page.locator("#productForm [name=category]").selectOption("drinks");
      await fill(page, "productForm", {
        name: "Тестовый напиток по этикетке",
        k: 40,
      });
      await page
        .locator("#productForm")
        .getByText("Сколько в штуке, упаковке или ложке", { exact: true })
        .click();
      await fill(page, "productForm", { "measure-pack": 330 });
      await page
        .locator("#productForm")
        .getByText("Сахар, натрий, витамины и минералы", { exact: true })
        .click();
      await fill(page, "productForm", { "extra-sugar": 0, "extra-sodium": 15 });
      await formSubmit(page, "productForm");
      await stable(page);
      await page
        .locator("#main")
        .getByText(/40 ккал \/ 100 мл/)
        .waitFor();
      await page
        .locator(".entry")
        .filter({ hasText: "Тестовый напиток по этикетке" })
        .locator("[data-action=addcustom]")
        .click();
      await page.locator("[data-measure-unit]").selectOption("pack");
      await page.locator("input[data-cart]").fill("1");
      assert.equal(
        await page.evaluate(
          () => document.querySelector("#sheet").scrollWidth <= innerWidth + 1,
        ),
        true,
      );
      await formSubmit(page, "batchForm");
      await stable(page);
      await page.getByText(/упаковка \(330 мл\)/).waitFor();
      await click(page, "suppnew");
      await fill(page, "suppForm", {
        name: "Добавка по этикетке",
        amount: 10,
        k: 25,
      });
      await page
        .locator("#suppForm")
        .getByText("Сахар, натрий, витамины и минералы", { exact: true })
        .click();
      await fill(page, "suppForm", { "extra-sodium": 20 });
      await formSubmit(page, "suppForm");
      await stable(page);
      await page
        .getByText("Нутриенты и полнота данных", { exact: true })
        .click();
      const info = page.locator(".nutrient-table");
      await info.getByText("157 ккал", { exact: true }).waitFor();
      await info.getByText("69,5 мг", { exact: true }).waitFor();
      await info.getByText("0 г", { exact: true }).waitFor();
      assert.match(await info.innerText(), /1 из 2 · частично/);
      await context.close();
    },
  );
  await t.test("Smart Scan: twenty rendered barcode controls", async (t) => {
    const { codes, barcodePng } = require("./fixtures/smart-scan.cjs");
    const context = await browser.newContext();
    const page = await context.newPage();
    await start(page, url);
    const images = await Promise.all(
      codes.map(async ({ type, code, expected }) => ({
        encoded: (await barcodePng(type, code)).toString("base64"),
        expected: expected || code,
      })),
    );
    const from = performance.now();
    const result = await page.evaluate(async (images) => {
      const actual = [];
      for (const row of images) {
        const bytes = Uint8Array.from(atob(row.encoded), (c) =>
          c.charCodeAt(0),
        );
        try {
          actual.push(
            await SytoScan.decodeImage(
              new File([bytes], "barcode.png", { type: "image/png" }),
            ),
          );
        } catch (error) {
          actual.push(String(error));
        }
      }
      return actual;
    }, images);
    assert.deepEqual(
      result,
      images.map((row) => row.expected),
    );
    t.diagnostic(
      "20 images per browser: " + Math.round(performance.now() - from) + " ms",
    );
    await context.close();
  });

  await t.test(
    "Smart Scan: blocked camera, oversized and corrupt photo, saved meal draft",
    async () => {
      const context = await browser.newContext({
        viewport: { width: 320, height: 740 },
      });
      await context.addInitScript(() => {
        Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
          value: () =>
            Promise.reject(new DOMException("Test fixture", "NotAllowedError")),
        });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      await start(page, url);
      await page
        .getByRole("button", { name: "Записать еду", exact: true })
        .click();
      await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
      await page.locator('[data-action=cartadd][data-id="sr28-20445"]').click();
      await click(page, "scan-food");
      await click(page, "scan-live");
      await page.getByText(/Доступ к камере закрыт/).waitFor();
      await page.locator("#scanPhoto").setInputFiles({
        name: "broken.png",
        mimeType: "image/png",
        buffer: Buffer.from("broken"),
      });
      await page.getByText(/Штрихкод не прочитан/).waitFor();
      await page.locator("#scanPhoto").setInputFiles({
        name: "large.png",
        mimeType: "image/png",
        buffer: Buffer.alloc(20_000_001),
      });
      await page.getByText(/Выберите фото размером/).waitFor();
      await page.locator("#scanForm [name=code]").fill("3017620422003");
      await page.reload();
      await page.locator("#nav [data-page=food]").click();
      await click(page, "resume-food-draft");
      assert.equal(
        await page.locator("#scanForm [name=code]").inputValue(),
        "3017620422003",
      );
      await click(page, "back-to-meal");
      assert.equal(await page.locator("#foodSearch").inputValue(),"рис длиннозёрный отварной");
      await page
        .locator("#cartRows")
        .getByText("Рис длиннозёрный отварной", { exact: true })
        .waitFor();
      await context.close();
    },
  );

  await t.test(
    "Smart Scan: local OCR confirmation and private food photo",
    async () => {
      const { labelFixture } = require("./fixtures/smart-scan.cjs");
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: "ru-RU",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      const external = [];
      page.on("request", (request) => {
        if (
          /^https?:/.test(request.url()) &&
          !request.url().startsWith(url.split("/preview/")[0])
        )
          external.push(request.url());
      });
      await start(page, url);
      if (platform === "chromium") {
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        await context.setOffline(true);
      }
      await page
        .getByRole("button", { name: "Записать еду", exact: true })
        .click();
      await page.waitForFunction(()=>SytoArchive.current().length>0&&SytoFoodPacks.ready()&&SytoBrands.ready()&&SytoBrands.usdaReady());
      await page.locator('[data-action="load-archive"]').waitFor({state:"hidden"});
      assert.equal(
        await page.evaluate(() => SytoArchive.current().length),
        8620,
      );
      if ((await page.locator("#foodOtherMethods").getAttribute("open"))===null) await page.locator("#foodOtherMethods > summary").click();
      await click(page, "ocr-open");
      const fixture = labelFixture(2);
      await page.locator("#ocrGallery").setInputFiles({
        name: "fixture.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from(fixture.svg),
      });
      await page.locator("#ocrForm [name=language]").selectOption("rus");
      await page.locator("#ocrForm [name=contrast]").check();
      await click(page, "ocr-run");
      await page.getByText(/Текст получен/).waitFor({ timeout: 45000 });
      assert.match(
        await page.locator("#ocrForm [name=text]").inputValue(),
        /Белки/i,
      );
      await screen(page, platform + "-smart-ocr");
      await page
        .getByRole("button", { name: "Проверить поля", exact: true })
        .click();
      await page.locator("#productForm").waitFor();
      assert.equal(
        Number(await page.locator("#productForm [name=k]").inputValue()),
        82,
      );
      assert.equal(
        await page.locator("#productForm [name=verifiedOCR]").isChecked(),
        false,
      );
      await page.locator("#productForm [name=verifiedOCR]").check();
      await formSubmit(page, "productForm");
      await page
        .locator("#cartRows")
        .getByText(/ЙОГУРТ/i)
        .waitFor();
      if ((await page.locator("#foodOtherMethods").getAttribute("open"))===null) await page.locator("#foodOtherMethods > summary").click();
      await click(page, "food-photo-cart");
      await page.locator("#foodPhotoForm [name=gallery]").setInputFiles({
        name: "photo.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from(fixture.svg),
      });
      await formSubmit(page, "foodPhotoForm");
      await page
        .getByText("Фото сохранено на устройстве", { exact: true })
        .waitFor();
      await click(page, "food-photo-compose");
      await page
        .locator("#cartRows")
        .getByText(/ЙОГУРТ/i)
        .waitFor();
      await page.locator("#mealVisualReference summary").click();
      const reference = page.getByRole("img", { name: "Фото блюда для ручного ввода состава" });
      await reference.waitFor();
      assert.match(await reference.getAttribute("src"), /^data:image\/jpeg;base64,/);
      await formSubmit(page, "batchForm");
      await stable(page);
      if (platform === "chromium") await context.setOffline(false);
      assert.deepEqual(external, []);
      await context.close();
    },
  );

  if (platform === "chromium")
    await t.test(
      "Smart Scan: 30 labelled OCR images, field accuracy and latency",
      async (t) => {
        const { labelFixture } = require("./fixtures/smart-scan.cjs");
        const context = await browser.newContext();
        const page = await context.newPage();
        await start(page, url);
        const fixtures = Array.from({ length: 30 }, (_, i) => labelFixture(i));
        const metrics = await page.evaluate(async (fixtures) => {
          const worker = await SytoOCR.create("both");
          try {
            const stats = {
              correct: 0,
              total: 0,
              absent: 0,
              wrong: 0,
              ms: [],
              byField: {},
              names: 0,
              pack: 0,
              basis: 0,
            };
            for (const [index, fixture] of fixtures.entries()) {
              const started = performance.now();
              const canvas = await SytoImages.canvasFrom(
                new File([fixture.svg], "label.svg", { type: "image/svg+xml" }),
                { quarterTurns: fixture.turns, contrast: fixture.contrast },
              );
              const { data } = await worker.recognize(canvas);
              const parsed = SytoLabel.parse(data.text);
              for (const [key, value] of Object.entries(fixture.expected)) {
                const got = parsed.fields[key];
                const stat = (stats.byField[key] ??= { correct: 0, total: 0 });
                stat.total++;
                stats.total++;
                if (got === value) {
                  stats.correct++;
                  stat.correct++;
                } else if (got === undefined) stats.absent++;
                else stats.wrong++;
              }
              if (
                parsed.name ===
                (index % 2 === 0 ? "ТЕСТОВЫЙ ЙОГУРТ" : "TEST YOGURT")
              )
                stats.names++;
              if (parsed.pack?.amount === 250) stats.pack++;
              if (parsed.unit === fixture.unit) stats.basis++;
              stats.ms.push(Math.round(performance.now() - started));
            }
            return stats;
          } finally {
            await worker.terminate();
          }
        }, fixtures);
        metrics.ms.sort((a, b) => a - b);
        t.diagnostic(
          JSON.stringify({
            ...metrics,
            max: metrics.ms.at(-1),
            median: (metrics.ms[14] + metrics.ms[15]) / 2,
            ms: undefined,
          }),
        );
        assert.ok(metrics.correct / metrics.total >= 0.65);
        await context.close();
      },
    );
  if (platform === "chromium")
    await t.test(
      "Smart Scan: continuous video, one lookup and cached correction offline",
      async () => {
        const { barcodePng } = require("./fixtures/smart-scan.cjs");
        const encoded = (await barcodePng("ean13", "3017620422003")).toString(
          "base64",
        );
        const context = await browser.newContext({
          viewport: { width: 390, height: 844 },
          serviceWorkers: "block",
        });
        await context.addInitScript((encoded) => {
          window.cameraTrack = null;
          Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
            value: async () => {
              const canvas = document.createElement("canvas");
              canvas.width = 640;
              canvas.height = 450;
              const drawing = canvas.getContext("2d");
              drawing.fillStyle = "#fff";
              drawing.fillRect(0, 0, 640, 450);
              const image = new Image();
              image.src = "data:image/png;base64," + encoded;
              await image.decode();
              const stream = canvas.captureStream(12);
              window.cameraTrack = stream.getVideoTracks()[0];
              let number = 0;
              const draw = setInterval(() => {
                if (window.cameraTrack.readyState !== "live") {
                  clearInterval(draw);
                  return;
                }
                if (number++ > 2) drawing.drawImage(image, 30, 40, 550, 300);
              }, 85);
              return stream;
            },
          });
        }, encoded);
        let requests = 0;
        await context.route("https://world.openfoodfacts.org/**", (route) => {
          requests++;
          return route.fulfill({
            json: {
              status: 1,
              product: {
                product_name_ru: "Тестовый товар с камеры",
                nutriments: { "energy-kcal_100g": 120 },
              },
            },
          });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(7500);
        await start(page, url);
        await page
          .getByRole("button", { name: "Записать еду", exact: true })
          .click();
        await click(page, "scan-food");
        await click(page, "scan-live");
        await page
          .getByText("Тестовый товар с камеры", { exact: true })
          .waitFor();
        assert.equal(requests, 1);
        assert.equal(
          await page.evaluate(() => window.cameraTrack.readyState),
          "ended",
        );
        await screen(page, platform + "-smart-barcode");
        await context.setOffline(true);
        await page
          .getByRole("button", { name: "Найти продукт", exact: true })
          .click();
        await page.getByText(/Сохранённый результат Open Food Facts/).waitFor();
        assert.equal(requests, 1);
        await click(page, "scan-edit");
        await fill(page, "productForm", { name: "Исправленная карточка" });
        await formSubmit(page, "productForm");
        await page
          .locator("#cartRows")
          .getByText("Исправленная карточка", { exact: true })
          .waitFor();
        await context.setOffline(false);
        await context.close();
      },
    );

  if (platform === "chromium")
    await t.test(
      "Mobile reliability: full storage rollback and PWA update retains the diary",
      async () => {
        const context = await browser.newContext({ locale: "ru-RU" });
        const page = await context.newPage();
        page.setDefaultTimeout(9000);
        await start(page, url);
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        const water = page.getByRole("button", {
          name: "+250 мл",
          exact: true,
        });
        await water.click();
        await page.getByText("250 мл", { exact: true }).waitFor();
        await page.evaluate(() => {
          window.testOriginalPut = SytoStorage.put;
          SytoStorage.put = () =>
            Promise.reject(
              new DOMException("Test disk full", "QuotaExceededError"),
            );
        });
        await water.click();
        await page
          .getByText("Не удалось сохранить данные.", { exact: true })
          .waitFor();
        await page.getByText("250 мл", { exact: true }).waitFor();
        await page.evaluate(() => {
          SytoStorage.put = window.testOriginalPut;
        });
        server.updateFixture();
        await page.evaluate(async () => {
          await (await navigator.serviceWorker.getRegistration()).update();
        });
        await page
          .getByRole("button", { name: "Обновить", exact: true })
          .waitFor();
        await page
          .getByRole("button", { name: "Записать еду", exact: true })
          .click();
        // The modal traps focus, so an update from another listener must also see the open form.
        await page.locator("#updateApp").evaluate((button) => button.click());
        await page
          .getByText("Завершите запись перед обновлением.", { exact: true })
          .waitFor();
        await click(page, "close");
        const navigated = page.waitForEvent("framenavigated");
        await page.locator("#updateApp").click();
        await navigated;
        await page.getByText("250 мл", { exact: true }).waitFor();
        await context.setOffline(true);
        await page.reload();
        await page.getByText("250 мл", { exact: true }).waitFor();
        await context.close();
      },
    );
});
