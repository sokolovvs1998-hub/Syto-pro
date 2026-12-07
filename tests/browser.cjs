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
  };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const filename = path.resolve(
        root,
        "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
      );
      if (!filename.startsWith(root + path.sep))
        throw new Error("Invalid path");
      const contents = await fs.readFile(filename);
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
  page
    .locator(`#${form} button`)
    .filter({ hasText: /^(Сохранить|Показать)/ })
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

test("preview browser integration", { timeout: 140000 }, async (t) => {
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
        .getByRole("button", { name: /Рис длиннозёрный отварной/ })
        .click();
      await page
        .locator("#foodSearch")
        .fill("куриная грудка запечённая без кожи");
      await page
        .getByRole("button", { name: /Куриная грудка запечённая без кожи/ })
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
        assert.match(await page.locator(".hero-kcal").innerText(), /\d/);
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
});
