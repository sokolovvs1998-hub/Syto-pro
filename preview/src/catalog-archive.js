(function (root) {
  "use strict";
  let request = null,
    products = [];
  const file = "./catalog/sr28.json.gz";
  const terms = [
    [/\bMILK\b/, "молоко"],
    [/\bYOGURT\b/, "йогурт"],
    [/\bCHEESE\b/, "сыр"],
    [/\bWHEY\b/, "сывороточный протеин"],
    [/\bBREAD\b/, "хлеб"],
    [/\bRYE\b/, "ржаной"],
    [/\bCHICKEN\b/, "курица куриная"],
    [/\bBEEF\b/, "говядина говяжий"],
    [/\bPORK\b/, "свинина"],
    [/\bTURKEY\b/, "индейка"],
    [/\bTUNA\b/, "тунец"],
    [/\bSALMON\b/, "лосось семга"],
    [/\bCOD\b/, "треска"],
    [/\bRICE\b/, "рис"],
    [/\bPASTA\b/, "макароны"],
    [/\bOATS\b/, "овсянка"],
    [/\bCOOKED\b|\bCKD\b/, "готовый приготовленный"],
    [/\bRAW\b/, "сырой"],
    [/\bDRY\b/, "сухой"],
    [/\bFRZ\b|\bFROZEN\b/, "замороженный"],
    [/\bCANNED\b|\bCND\b/, "консервированный"],
  ];
  const category = (prefix) =>
    ({
      "01": "dairy",
      "05": "meat",
      "06": "dishes",
      "07": "meat",
      "08": "groats",
      "09": "fruit",
      10: "meat",
      11: "veg",
      12: "nuts",
      13: "meat",
      14: "drinks",
      15: "fish",
      16: "beans",
      17: "meat",
      18: "bread",
      20: "groats",
      21: "dishes",
      22: "dishes",
      23: "meat",
      25: "dishes",
      32: "dishes",
      35: "dishes",
      36: "dishes",
    })[prefix] || "other";
  const title = (name) => name[0] + name.slice(1).toLowerCase();
  async function load() {
    if (products.length) return products;
    request ??= (async () => {
      const response = await fetch(file);
      if (!response.ok) throw new Error("catalogue");
      const bytes = await response.arrayBuffer();
      const zip = new Uint8Array(bytes);
      const text =
        zip[0] === 31 && zip[1] === 139
          ? await new Response(
              new Blob([bytes])
                .stream()
                .pipeThrough(new DecompressionStream("gzip")),
            ).text()
          : new TextDecoder().decode(bytes);
      const data = JSON.parse(text);
      if (
        data.version !== 1 ||
        !Array.isArray(data.foods) ||
        data.foods.length > 10000
      )
        throw new Error("catalogue");
      products = data.foods.map(([code, name, k, p, f, c, fib, extras]) => ({
        id: "sr28-" + code,
        name: title(name),
        source: "USDA SR28 · архив",
        sourceId: code,
        category23: category(code.slice(0, 2)),
        unit: "g",
        syn: terms
          .filter(([pattern]) => pattern.test(name))
          .map(([, word]) => word)
          .join(" "),
        k,
        p,
        f,
        c,
        fib,
        extras: Object.fromEntries(
          data.columns
            .map((key, i) => [key, extras[i]])
            .filter(([, value]) => value !== null),
        ),
      }));
      return products;
    })().catch((error) => {
      request = null;
      throw error;
    });
    return request;
  }
  root.SytoArchive = { load, current: () => products };
})(globalThis);
