(function (root) {
  "use strict";
  let request = null,
    products = [];
  const file = "./catalog/sr28.bin";
  // Exact archive descriptors guard translations against source changes.
  const localized = new Map([
    ["01008",["CHEESE,CARAWAY","Сыр с тмином"]],
    ["01014",["CHEESE,COTTAGE,NONFAT,UNCRMD,DRY,LRG OR SML CURD","Зернёный творог обезжиренный, без сливок"]],
    ["01088",["MILK,BTTRMLK,FLUID,CULTURED,LOWFAT","Пахта кисломолочная нежирная"]],
    ["01091",["MILK,DRY,NONFAT,REG,WO/ ADDED VIT A & VITAMIN D","Молоко сухое обезжиренное, без добавленных витаминов A и D"]],
    ["01094",["MILK,BUTTERMILK,DRIED","Пахта сухая"]],
    ["01095",["MILK,CND,COND,SWTND","Молоко сгущённое с сахаром"]],
    ["01151",["MILK,NONFAT,FLUID,WO/ ADDED VIT A & VIT D (FAT FREE OR SKIM)","Молоко обезжиренное, без добавленных витаминов A и D"]],
    ["01174",["MILK,RED FAT,FLUID,2% MILKFAT,WO/ ADDED VIT A & VIT D","Молоко 2%, без добавленных витаминов A и D"]],
    ["01175",["MILK,FLUID,1% FAT,WO/ ADDED VIT A & VIT D","Молоко 1%, без добавленных витаминов A и D"]],
    ["01211",["MILK,WHL,3.25% MILKFAT,WO/ ADDED VIT A & VITAMIN D","Молоко цельное 3,25%, без добавленных витаминов A и D"]],
    ["01214",["MILK,CND,EVAP,WO/ ADDED VIT A & VITAMIN D","Молоко концентрированное без добавленных витаминов A и D"]],
    ["01284",["YOGURT,GREEK,STRAWBERRY,LOWFAT","Йогурт греческий клубничный нежирный"]],
    ["01285",["YOGURT,GREEK,STRAWBERRY,NONFAT","Йогурт греческий клубничный обезжиренный"]],
    ["01286",["YOGURT,GREEK,VANILLA,NONFAT","Йогурт греческий ванильный обезжиренный"]],
    ["01297",["YOGURT,GREEK,VANILLA,LOWFAT","Йогурт греческий ванильный нежирный"]],
    ["09005",["APPLES,RAW,WO/SKN,CKD,BLD","Яблоки отварные без кожуры"]],
    ["09006",["APPLES,RAW,WO/ SKN,CKD,MICROWAVE","Яблоки без кожуры, приготовленные в микроволновке"]],
    ["09011",["APPLES,DRIED,SULFURED,UNCKD","Яблоки сушёные, обработанные диоксидом серы"]],
    ["09012",["APPLES,DRIED,SULFURED,STWD,WO/ SUGAR","Яблоки сушёные, тушёные без сахара, обработанные диоксидом серы"]],
    ["09014",["APPLES,FRZ,UNSWTND,UNHTD","Яблоки замороженные без сахара, без нагрева"]],
    ["09019",["APPLESAUCE,CND,UNSWTND,WO/ADDED VIT C (INCLUDES USDA COMMOD)","Яблочное пюре консервированное без сахара и добавленного витамина C"]],
    ["09021",["APRICOTS,RAW","Абрикосы свежие"]],
    ["09032",["APRICOTS,DRIED,SULFURED,UNCKD","Абрикосы сушёные (курага), обработанные диоксидом серы"]],
    ["09033",["APRICOTS,DRIED,SULFURED,STWD,WO/ SUGAR","Курага тушёная без сахара, обработанная диоксидом серы"]],
    ["09044",["CHERRIES,TART,DRIED,SWTND","Вишня сушёная с сахаром"]],
    ["09048",["BLACKBERRIES,FRZ,UNSWTND","Ежевика замороженная без сахара"]],
    ["09053",["BLUEBERRIES,WILD,FRZ","Голубика дикорастущая замороженная"]],
    ["09054",["BLUEBERRIES,FRZ,UNSWTND","Голубика замороженная без сахара"]],
    ["09055",["BLUEBERRIES,FRZ,SWTND","Голубика замороженная с сахаром"]],
    ["09076",["CHERRIES,SWT,FRZ,SWTND","Черешня замороженная с сахаром"]],
    ["09181",["MELONS,CANTALOUPE,RAW","Дыня канталупа свежая"]],
    ["09184",["MELONS,HONEYDEW,RAW","Дыня медовая свежая"]],
    ["09202",["ORANGES,RAW,NAVELS","Апельсины сорта Навел свежие"]],
    ["09219",["TANGERINES,(MANDARIN ORANGES),CND,JUC PK","Мандарины консервированные в соке"]],
    ["09246",["PEACHES,DRIED,SULFURED,UNCKD","Персики сушёные, обработанные диоксидом серы"]],
    ["09259",["PEARS,DRIED,SULFURED,UNCKD","Груши сушёные, обработанные диоксидом серы"]],
    ["09263",["PERSIMMONS,JAPANESE,RAW","Хурма восточная свежая"]],
    ["09264",["PERSIMMONS,JAPANESE,DRIED","Хурма восточная сушёная"]],
    ["09292",["PLUMS,DRIED (PRUNES),STWD,WO/ ADDED SUGAR","Чернослив тушёный без добавленного сахара"]],
    ["09293",["PLUMS,DRIED (PRUNES),STWD,W/ ADDED SUGAR","Чернослив тушёный с добавленным сахаром"]],
    ["09318",["STRAWBERRIES,FRZ,UNSWTND","Клубника замороженная без сахара"]],
    ["09319",["STRAWBERRIES,FRZ,SWTND,WHL","Клубника замороженная целая с сахаром"]],
    ["09326",["WATERMELON,RAW","Арбуз свежий"]],
    ["09340",["PEARS,ASIAN,RAW","Груша азиатская свежая"]],
    ["09500",["APPLES,RAW,RED DELICIOUS,W/ SKN","Яблоки Ред Делишес с кожурой"]],
    ["09501",["APPLES,RAW,GOLDEN DELICIOUS,W/ SKN","Яблоки Голден Делишес с кожурой"]],
    ["09502",["APPLES,RAW,GRANNY SMITH,W/ SKN","Яблоки Гренни Смит с кожурой"]],
    ["09503",["APPLES,RAW,GALA,W/ SKN","Яблоки Гала с кожурой"]],
    ["09504",["APPLES,RAW,FUJI,W/ SKN","Яблоки Фуджи с кожурой"]],
    ["09518",["RASPBERRIES,FRZ,UNSWTND","Малина замороженная без сахара"]],
    ["09520",["KIWIFRUIT,ZESPRI SUNGOLD,RAW","Киви жёлтый Zespri SunGold"]],
    ["11054",["BEANS,SNAP,GRN,CND,REG PK,SOL & LIQUIDS","Фасоль стручковая зелёная консервированная с жидкостью"]],
    ["11056",["BEANS,SNAP,GRN,CND,REG PK,DRND SOL","Фасоль стручковая зелёная консервированная без жидкости"]],
    ["11060",["BEANS,SNAP,GRN,FRZ,ALL STYLES,UNPREP","Фасоль стручковая зелёная замороженная, без приготовления"]],
    ["11061",["BEANS,SNAP,GRN,FRZ,CKD,BLD,DRND WO/SALT","Фасоль стручковая зелёная замороженная, отварная без соли и жидкости"]],
    ["01001",["BUTTER,WITH SALT","Масло сливочное солёное"]],
    ["01019",["CHEESE,FETA","Сыр фета"]],
    ["02046",["MUSTARD,PREPARED,YELLOW","Горчица жёлтая готовая"]],
    ["05665",["GROUND TURKEY,93% LN,7% FAT,RAW","Фарш индейки сырой, 7% жира"]],
    ["09152",["LEMON JUICE,RAW","Лимонный сок свежий"]],
    ["11165",["CORIANDER (CILANTRO) LEAVES,RAW","Кинза свежая"]],
    ["11297",["PARSLEY,FRSH","Петрушка свежая"]],
    ["11422",["PUMPKIN,RAW","Тыква сырая"]],
    ["11429",["RADISHES,RAW","Редис сырой"]],
    ["11670",["PEPPERS,HOT CHILI,GRN,RAW","Перец чили зелёный сырой"]],
    ["11821",["PEPPERS,SWT,RED,RAW","Перец сладкий красный сырой"]],
    ["11974",["GRAPE LEAVES,RAW","Виноградные листья свежие"]],
    ["17009",["LAMB,DOM,FORESHANK,LN,1/4\"FAT,CHOIC,RAW","Баранья голяшка сырая, постная мякоть"]],
    ["19335",["SUGARS,GRANULATED","Сахар-песок"]],
    ["20020",["CORNMEAL,WHOLE-GRAIN,YEL","Мука кукурузная цельнозерновая жёлтая"]],
    ["20066",["SEMOLINA,ENRICHED","Манная крупа обогащённая"]],
    ["20081",["WHEAT FLR,WHITE,ALL-PURPOSE,ENR,BLEACHED","Мука пшеничная белая обогащённая"]],
    ["23562",["BEEF,GROUND,90% LN MEAT / 10% FAT,RAW","Фарш говяжий сырой, 10% жира"]],
  ]);
  function displayName(code,name){
    const entry=localized.get(code);
    return entry?.[0]===name?entry[1]:title(name);
  }
  const terms = [
    [/\bMILK\b/, "молоко"],
    [/\bYOGURT\b/, "йогурт"],
    [/\bCHEESE\b/, "сыр"],
    [/\bWHEY\b/, "молочная сыворотка"],
    [/\bWHEY\b.*\bPROT(?:EIN)?\b/, "сывороточный белок протеин"],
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
    [/\bOATS\b|\bOATMEAL\b/, "овсянка овсяная каша"],
    [/\b(?:APPLES?)\b/, "яблоко яблоки"],
    [/\b(?:APPLESAUCE)\b/, "яблочное пюре"],
    [/\b(?:APRICOTS?)\b/, "абрикос абрикосы"],
    [/\b(?:PEARS?)\b/, "груша груши"],
    [/\b(?:PEACHES?)\b/, "персик персики"],
    [/\bCHERRIES?,(?:SOUR|TART)\b/, "вишня вишни"],
    [/\b(?:CHERRIES?,SWT)\b/, "черешня"],
    [/\b(?:PERSIMMONS?)\b/, "хурма"],
    [/\b(?:PLUMS?)\b/, "слива сливы"],
    [/\b(?:PRUNES)\b/, "чернослив"],
    [/\b(?:RASPBERRIES)\b/, "малина"],
    [/\b(?:STRAWBERRIES)\b/, "клубника земляника"],
    [/\b(?:BLACKBERRIES)\b/, "ежевика"],
    [/\b(?:BLUEBERRIES)\b/, "голубика"],
    [/\b(?:CRANBERRIES)\b/, "клюква"],
    [/\b(?:WATERMELON)\b/, "арбуз"],
    [/\b(?:MELONS?)\b/, "дыня"],
    [/\b(?:KIWIFRUIT)\b/, "киви"],
    [/\b(?:ORANGES)\b/, "апельсин"],
    [/\b(?:TANGERINES)\b/, "мандарины мандарин"],
    [/\b(?:GRAPES)\b/, "виноград"],
    [/\b(?:BEETS)\b/, "свекла свекольный"],
    [/\b(?:CARROTS)\b/, "морковь морковный"],
    [/\b(?:POTATOES)\b/, "картофель картошка"],
    [/\b(?:CABBAGE)\b/, "капуста"],
    [/\b(?:CUCUMBERS?)\b/, "огурец огурцы"],
    [/\b(?:TOMATOES)\b/, "томат помидоры"],
    [/\b(?:ONIONS)\b/, "лук"],
    [/\b(?:LENTILS)\b/, "чечевица"],
    [/\b(?:CHICKPEAS)\b/, "нут"],
    [/\b(?:GARBANZO)\b/, "нут"],
    [/\b(?:BEANS)\b/, "фасоль бобы"],
    [/\b(?:PEAS)\b/, "горошек горох"],
    [/\b(?:MUSHROOMS)\b/, "грибы гриб"],
    [/\b(?:BUCKWHEAT)\b/, "гречка гречневая"],
    [/\b(?:BARLEY)\b/, "перловка ячмень"],
    [/\b(?:MILLET)\b/, "пшено просо"],
    [/\b(?:HERRING)\b/, "сельдь селедка"],
    [/\b(?:MACKEREL)\b/, "скумбрия"],
    [/\b(?:BUTTERMILK)\b/, "пахта"],
    [/\b(?:BTTRMLK)\b/, "пахта"],
    [/\b(?:DRIED)\b/, "сушеный сухофрукты"],
    [/\b(?:BLD)\b/, "отварной вареный"],
    [/\b(?:BOILED)\b/, "отварной вареный"],
    [/\b(?:UNSWTND)\b/, "без сахара"],
    [/\b(?:NONFAT)\b/, "обезжиренный"],
    [/\b(?:LOWFAT)\b/, "нежирный"],
    [/\b(?:DRND)\b/, "без жидкости"],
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
        name: displayName(code,name),
        archiveName: name,
        source: "USDA SR28 · архив",
        sourceId: code,
        category23: category(code.slice(0, 2)),
        unit: "g",
        syn: [name,...terms.filter(([pattern]) => pattern.test(name)).map(([, word]) => word)].join(" "),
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
  root.SytoArchive = { load, current: () => products, searchAliases: name=>terms.filter(([pattern])=>pattern.test(name)).map(([,word])=>word).join(" "), displayName, localizedEntries: () => [...localized].map(([code,[source,name]])=>({code,source,name})) };
})(globalThis);
