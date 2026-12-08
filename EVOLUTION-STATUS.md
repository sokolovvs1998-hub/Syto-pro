# Product Evolution — текущее состояние

- Ветка `develop/product-evolution` начинается с `3f44448e97fb09792daa0057abfa8046d0055b90`.
- Проведён срез 13 продуктов и локальный просмотр главной, питания и конструктора. Приёмы пищи вынесены под дневной факт. Утилиты собраны в отдельный компактный список. Внедрены визуальные токены и состояние компактной плотности.
- Техническая версия 0.9.0, схема дневника и история установок служат базой. На этой ветке продукт развивается, выпуск отделён от итераций.

[Матрица](FEATURE-MATRIX.md) · [Дизайн-система](DESIGN-SYSTEM.md) · [План](EVOLUTION-ROADMAP.md)

## Дневник и питание

- Дневник открывается на списке приёмов пищи. План, рецепты и нутриенты доступны из навигации экрана.
- В конструкторе можно загрузить последний такой приём до выбранной даты, проверить количество и сохранить. Подстановка использует исторические порции и состав продуктов.
- Поиск даёт варианты с одной опечаткой только при отсутствии точного совпадения. В карточке результата раскрываются значения на 100 г или 100 мл и их полнота.
- Сохранённое фото блюда можно держать перед глазами в конструкторе при ручном вводе состава. Фотографии и содержимое дневника обрабатываются локально.

## Спорт и обзоры

- В нижней панели тренировки видно следующее упражнение и номер подхода. Кнопка подтверждения вызывает прежнюю проверку подхода и запускает тот же таймер отдыха. Быстрое повторное нажатие не отмечает следующий подход.
- Персональный отчёт переключается между 7 и 30 завершившимися днями. Показаны подтверждённое питание, план и выполненные занятия, вес, сон и покрытие. Порог для средних значений составляет 3 и 12 наблюдений соответственно. Сравнение силовых результатов охватывает 28 дней.

## Каталог

- Основная офлайн-выборка выросла со 150 до 170 русскоязычных карточек. Добавлены проверяемые позиции USDA SR28 со стабильными номерами, отличиями по способу приготовления и известными бытовыми мерами. Дополнительный архив содержит 8620 строк. Всего в этих двух группах 8790 уникальных позиций.
- 20 карточек перенесены из уже доступных архивных записей в основной каталог. Показатели и пропуски сверены с прежним архивом, а отсутствие пересечений проверяется при каждом прогоне. Значения прошлых записей дневника сохраняются.

## Проверки контрольной точки

- Сборка `npm run build` готова локально. `npm test`: 79 проверок. В набор входят регрессии расчётов, миграций, истории и нагрузочные сценарии до 100 000 записей.
- Chromium: полный браузерный набор, 34 сценария. Проверены офлайн-перезагрузка, миграция, резервные копии, сканирование и регрессии ежедневных сценариев.
- WebKit: 4 целевых сценария. Проверены повтор приёма, поиск, подтверждение подхода, черновик тренировки, отчёт, базовый профиль и дневник, OCR, сохранённое фото.
- В браузерной регрессии сохранены прежние проверки исторического ориентира и дневного итога после офлайн-перезагрузки. Селектор итога обновлён под новый экран. В сценарий фото добавлено открытие снимка из конструктора.
- Скриншоты сняты с работающей сборки Chromium на ширине 393 CSS px с демонстрационными данными. Физические смартфоны, Android/iOS-сборки и полный мультиплатформенный CI относятся к последующим контрольным точкам.

## Ограничения и продолжение

- Обновлены основные ежедневные сценарии. Остальные экраны сохраняют интерфейс Signature и будут обновляться в своих блоках.
- Камера и OCR работают в существующих сценариях. Фото блюда даёт визуальную ссылку для ручного ввода состава и порции. Выбор автономной модели и измерение её качества остаются в бэклоге.
- Следующий блок — перенос блюда в недельном плане, редактирование рецепта и новые локальные позиции с документированным источником. Начать с `preview/src/food-ui.js`, сценариев планировщика в `preview/src/app.js` и существующих проверок Nutrition 0.4. [План](EVOLUTION-ROADMAP.md)

## Calendar and recipe editing — checkpoint 2

Added calendar jump to any date/today; weekly meal cards show position count and calories. New copy/move preview preserves exact product/portion/ingredient snapshots, blocks occupied target plans, target diary records and confirmed days, permits copying but not moving logged source, checks stale source and uses existing revision-checked transaction. Never logs automatically. Recipe editor can replace one ingredient, retains base amount only for identical mass/volume units, requires new quantity otherwise; corrected row removal index, blocks stale recipe save/delete, validates totals. Twelve isolated transfer assertions passed; two Node tests and a narrow browser scenario (copy, move, recipe history, offline reload) added. Targeted Chromium/WebKit workflow only; no native build or physical testing. CI pending. Catalog expansion and other screens remain open.

## Catalog access — checkpoint 3

55 exact Russian archive display names and 48 Russian search alias rules; original descriptors and USDA code visible in product details, exact source-ID lookup. Archive loads on a failed substantive unfiltered search or explicit button. Preserved IDs, all nutrient values, and 170 main + 8620 archive split. No new Russian-brand data; source archive was directly decompressed and inspected before translation. Added data integrity and browser tests. Prior CI 48026799957: unit checks, build and Chromium passed; WebKit failed at offline reload with engine internal error. Align calendar test with existing browser coverage (Chromium offline reload, WebKit online persistent reload); WebKit offline navigation remains unverified, not marked passed. Targeted CI pending; no mobile builds.

## Athlete catalog — checkpoint 4

Added 69 distinct exercise variants with stable IDs, original Russian technique notes, existing muscle/equipment taxonomy and repetition/time semantics. Existing rows unchanged. Related choices require same movement, primary muscle and unit; rank matching load mode and secondary muscles, filter equipment, display count and differing load semantics. Replacing an exercise retains completed sets under the original ID, transfers only the number of pending sets (minimum one), initializes new load/reps, rejects overflow. Existing revision guard remains. Three Node tests and a browser flow added, existing athlete tests included in targeted CI. Prior catalog CI 48028122403 failed on malformed cherry alias regex; corrected and checked all literal patterns. WebKit offline navigation remains unverified. No new training programs or interval storage yet; no mobile builds. Full targeted CI pending.

## Athlete catalog — checkpoint 5

Expanded library by 138 curated distinct rows (275 total), added 11 equipment types and 3 primary muscle groups, explicit added/assist/body/implement modes for selected new exercises, functional mobility classification. No history or storage-schema change. Existing 137 exercise IDs retained. Prior CI 48072012779: archive integrity and 15 of 16 unit tests passed; the replacement test incorrectly assumed makeDraft retained completed marks (it intentionally resets them). Fixed fixture by marking a set after draft creation, without weakening replacement assertions. New tests cover specialized equipment and load modes. Targeted CI pending. Technique descriptions are original, not independently expert-reviewed. No native build.

## Food library expansion — checkpoint 6

Previous CI 48073558533 succeeded. Added separate local FNDDS pack, official dated USDA generator, source-code search, auto-loading archive for substantive queries and history filters, unit checks, unknown handling and source SHA-256. Local source download unavailable; checked-in pack starts empty. Dedicated CI downloads and validates the official archive then commits only the generated data to develop/product-evolution by nonforce push. Count only imported rows. Brand pack and complete Russian localization remain open. No native build.

## Dual library — imported checkpoint

CI 48076262764 succeeded: FNDDS source downloaded, 5432 source rows, 5413 accepted, 19 rejected (16 name, 1 missing macros, 2 invalid nutrient), four Node tests passed and PWA build completed. Generated pack actually committed at c9377ab (1,387,760 bytes). Combined USDA source IDs: 14,203; not guaranteed unique real-world dishes. Additional 45 exercise cards (320 total); prior IDs preserved, checked unique names/IDs and taxonomy. New integration CI pending. Full Russian translation, Russian brand pack, physical tests and independent technique review not completed.

Count correction: broad static regex matched a load-mode lookup array; exact row-only count is 68 original + 252 added = 320. Added integration browser test for real FNDDS food code, portion, source snapshot and persistent diary reload. CI pending.

## Large exercise reference pack

CI 48076915102 passed previous integration. Imported actual 880 source records from pinned Free Exercise DB 1932bd844ae839ec2d9bcdc95be43f49636ee0d4, copied license, separate selectable source filter, English originals and Russian search aliases, 614 classified strength/rep records eligible for workout selection, other rows reference-only. 320 curated cards remain unchanged. No claim of cross-source unique exercises. New tests pending. No images or expert review.

## Large branded food library

Added separate licensed OFF regional pack parser, exact barcode lookup before existing remote fallback, integration into food/recipe search, pinned official Parquet extraction workflow, quality/GTIN/macro/unit validation and provenance. Limit 100k rows; actual count unknown until CI completes. OFF pack initially empty. No claim of Russian retail availability or independent label review. Dataset import CI and combined targeted CI pending; no mobile builds.

## Regional pack and catalog localization — checkpoint

OFF import 48085305400 succeeded after staging the pinned 7.3 GB Parquet locally. Commit 13f01b8 includes 8,155 validated GTIN rows from 46,967 regional source records; 22,358 total source cards across SR28, FNDDS and OFF, not necessarily distinct foods. Pack SHA-256 f7257dcc9e9c126a1a87c22758dea02faa0c8c96455c5fb78ab9465141c6e8cb. PR #1 merged at a747d43: reference index cache, conservative branded food classification, 25 bilingual brand groups, 128 FNDDS Russian titles, 63 reference exercise Russian titles. Direct checks against actual data confirmed 8,155 unique OFF IDs, 5,413 FNDDS rows, unchanged localized macros, and unchanged exercise tracking semantics. 5,391 OFF rows remain in general 'other'; category quality and coverage need further work. English exercise instructions remain unchanged. Targeted CI on integrated branch pending; no physical tests or release.
