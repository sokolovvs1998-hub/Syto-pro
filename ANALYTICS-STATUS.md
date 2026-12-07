# 0.8 Analytics & Health — checkpoint 1

Base: 89967f9f341648dae12a0e8dd99df73c98486b28, both CI jobs passed (47884831906). Separate branch develop/v08-analytics. Existing package versions remain 0.7 until integration checkpoint.

Added aligned dual-metric charts, shared date cursor, daily/7/30-day grouping, equal-length prior-period summaries, nutrition coverage from actual nutrient snapshots including supplements, missing/zero distinction and independent scales. No causal inference or health diagnosis. Sports totals include recorded sessions only and incomplete active-energy days are excluded; no automatic rest-day zero. Means compare only when coverage is adequate and similar; no percent comparison of incomplete workout totals. Three unit tests including a 366-day/50,000-entry scenario and a 320px browser integration test added; ten isolated assertions passed using a coverage stub. Full CI pending. Physical devices, health provider permissions, source deduplication, richer strength/load metrics, export and final audit still open. No schema change, no publication.

## Checkpoint 2 — paired composition and classified training

Checkpoint 1 CI 47886783512 verify and Android passed, including the 366-day/50,000 food-entry regression. Added same-date derived fat/non-fat mass, all four circumference metrics, dated first/last measurements, distinct exercise ID/load-mode/unit groups, non-warmup completed sets, separate implement and added volume, primary muscle set counts, sport-specific recorded distance and ice time, and descriptive session-RPE totals with coverage. Replaced the misleading mixed-volume and name-only records section in Progress; legacy strength records remain readable in their history, excluded from classified totals. Daily volume and RPE charts exclude partial days; period sport panel labels coverage. No schema change or clinical interpretation. Four Node tests (including 50,000 strength sessions) and one browser test; fourteen isolated assertions passed. CI pending. Remaining: deeper recovery analytics, health source adapters, deduplication, reports, device tests and final integration.

## Checkpoint 3 — recovery observations and WebKit layout correction

Checkpoint 2 (47889201783): unit tests, Chromium and Android passed; WebKit failed the 320px body/sport analytics overflow assertion (browser.cjs:465). Added narrow-card single-column layout, intrinsic-width and wrapping constraints; original assertion remains unchanged. This is a targeted layout correction, not yet verified by WebKit. New recovery analysis uses existing manual measurements, all nine fields, period medians with at least three observations, comparable coverage for differences, and descriptive next-calendar-day groups after recorded training vs after no recorded session (not verified rest). No new data, medical inference, automated readiness score or change to diary. Added three unit tests and narrow-screen browser integration with overflow diagnostics. Eleven isolated assertions passed. Full CI pending; do not mark checkpoint 2 closed until WebKit passes. Native health integrations and export remain open.

## Интеграция 0.8.0

CI 47891161147 прошёл WebKit с исходным проверочным условием на 320 px, Chromium и Android. На этой основе добавлены независимое хранилище, нативные адаптеры, предварительный просмотр, восстановимая ручная правка, очистка предыдущего локального снимка при удалении источника и отчёты CSV/PDF. Веб-аналитика показывает импорт отдельными рядами. Wellness и расчёт калорийности по-прежнему используют ручной дневник.

Записи сохраняют исходные значения и источник. Для одного показателя выбирается одна комбинация приложения-источника, устройства (если сообщается) и метода расчёта. HRV SDNN и RMSSD различаются. Перекрывающиеся суммируемые записи выбранного источника исключаются из дневного итога. Для суммируемых интервалов через полночь остаётся детализация; сон относится к дате окончания, с учётом доступного смещения. При неизвестной зоне используется UTC. Apple не раскрывает статус разрешения на чтение, Android может возвращать ограниченную глубину истории.

Пакет импортирует до 20 000 записей за один вызов адаптера. Можно выбирать меньшие интервалы. Дневник хранит до 100 000 импортированных записей. Исчезновение замера у поставщика не трактуется как указание удалить локальную копию. Скачанные резервные копии управляются пользователем.

Проверки физического iPhone и Galaxy, Apple Watch, Samsung Health, отзыв на устройстве, сохранение PDF через системные диалоги и обновление с постоянным ключом завершаются отдельным прогоном. Инструкции — в [MOBILE.md](MOBILE.md), дальнейший план — в [DEVELOPMENT.md](DEVELOPMENT.md).

Первый финальный CI 47896851200 выявил отсутствующий тег Swift PM 8.3.8 и хвостовой пробел в тексте OFL. Все пакеты Capacitor синхронизированы на 8.5.3, существующий тег Swift PM проверен. Идентификаторы приложений и данные сохраняются.

CI 47897346442 прошёл веб-проверки и Android на 8.5.3. Xcode получил зависимости и выявил несовпадение типов Objective-C в объявлениях методов нативных плагинов. Оба списка переведены на типизированные Swift-селекторы Capacitor.

Код сборки 0.8.0, включая исправление Swift-селекторов, зафиксирован в `bbc767d`. В CI 47898705760 прошли Chromium, WebKit и Android. На момент записи задача Xcode ждёт macOS-исполнителя. После её завершения проверьте шаг сборки для симулятора, затем пройдите полевой сценарий из MOBILE.md на iPhone и Galaxy. Локально проверены 100 000 реальных записей в IndexedDB на синтетической нагрузке и повторное чтение с резервной копией.
