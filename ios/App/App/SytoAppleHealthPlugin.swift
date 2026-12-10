import Capacitor
import HealthKit
import UIKit

@objc(SytoAppleHealthPlugin)
final class SytoAppleHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "SytoAppleHealthPlugin"
    let jsName = "SytoAppleHealth"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(#selector(status(_:))),
        CAPPluginMethod(#selector(requestPermission(_:))),
        CAPPluginMethod(#selector(read(_:))),
        CAPPluginMethod(#selector(openSettings(_:)))
    ]

    private let store = HKHealthStore()
    private let quantities: [String: (HKQuantityTypeIdentifier, HKUnit, Double, String)] = [
        "steps": (.stepCount, .count(), 1, "sample"),
        "distance": (.distanceWalkingRunning, .meter(), 0.001, "sample"),
        "weight": (.bodyMass, .gramUnit(with: .kilo), 1, "sample"),
        "fat": (.bodyFatPercentage, .percent(), 100, "sample"),
        "heart": (.heartRate, HKUnit.count().unitDivided(by: .minute()), 1, "point"),
        "resting": (.restingHeartRate, HKUnit.count().unitDivided(by: .minute()), 1, "sample"),
        "hrv": (.heartRateVariabilitySDNN, .secondUnit(with: .milli), 1, "sdnn"),
        "active": (.activeEnergyBurned, .kilocalorie(), 1, "sample")
    ]

    private var types: [String: HKSampleType] {
        var result: [String: HKSampleType] = quantities.compactMapValues { config -> HKSampleType? in
            HKObjectType.quantityType(forIdentifier: config.0)
        }
        result["sleep"] = HKObjectType.categoryType(forIdentifier: .sleepAnalysis)
        result["workout"] = HKObjectType.workoutType()
        return result
    }

    private func selection(_ call: CAPPluginCall) -> [String: HKSampleType] {
        let codes = call.getArray("types", String.self) ?? []
        return types.filter { codes.contains($0.key) }
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["available": HKHealthStore.isHealthDataAvailable(),
                      "types": types.keys.sorted(), "granted": NSNull()])
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        let selected = selection(call)
        guard HKHealthStore.isHealthDataAvailable(), !selected.isEmpty else {
            call.reject("Apple Health недоступно", "unavailable")
            return
        }
        let reading = Set(selected.values.map { $0 as HKObjectType })
        store.requestAuthorization(toShare: [], read: reading) { success, _ in
            if success {
                // A successfully presented dialog does not disclose read permission.
                self.status(call)
            } else {
                call.reject("Apple Health не завершило запрос", "permissions")
            }
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.reject("Настройки недоступны", "unavailable")
                return
            }
            UIApplication.shared.open(url) { opened in
                if opened { call.resolve() }
                else { call.reject("Откройте настройки Apple Health вручную", "unavailable") }
            }
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        let selected = selection(call)
        guard HKHealthStore.isHealthDataAvailable(), !selected.isEmpty,
              let from = call.getDouble("from"), let to = call.getDouble("to"),
              from.isFinite, to.isFinite, from >= 0, to > from, to <= 4102444800000,
              to - from <= 367 * 86400000 else {
            call.reject("Недоступный период или тип данных", "unavailable")
            return
        }
        let predicate = HKQuery.predicateForSamples(withStart: Date(timeIntervalSince1970: from / 1000),
            end: Date(timeIntervalSince1970: to / 1000), options: [])
        Task {
            do {
                var records = [[String: Any]]()
                var skipped = [String]()
                for (key, type) in selected.sorted(by: { $0.key < $1.key }) {
                    do {
                        let samples = try await samples(type, predicate)
                        if samples.count > 20000 { throw ImportLimit.exceeded }
                        for sample in samples {
                            if let row = serialize(key, sample) { records.append(row) }
                            if records.count > 20000 { throw ImportLimit.exceeded }
                        }
                    } catch let error as HKError where error.code == .errorAuthorizationDenied || error.code == .errorAuthorizationNotDetermined {
                        skipped.append(key)
                    }
                }
                call.resolve(["records": records, "skipped": skipped])
            } catch ImportLimit.exceeded {
                call.reject("Выберите более короткий период", "health-limit")
            } catch {
                call.reject("Apple Health не вернуло данные", "provider-error")
            }
        }
    }

    private enum ImportLimit: Error { case exceeded }

    private func samples(_ type: HKSampleType, _ predicate: NSPredicate) async throws -> [HKSample] {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[HKSample], Error>) in
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
            let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: 20001, sortDescriptors: [sort]) { _, rows, error in
                if let error { continuation.resume(throwing: error) }
                else { continuation.resume(returning: rows ?? []) }
            }
            store.execute(query)
        }
    }

    private func serialize(_ key: String, _ sample: HKSample) -> [String: Any]? {
        let value: Double
        let method: String
        var activity: String?
        var sleepStage: String?
        switch sample {
        case let quantity as HKQuantitySample:
            guard let (_, unit, multiplier, calculation) = quantities[key] else { return nil }
            value = quantity.quantity.doubleValue(for: unit) * multiplier
            method = calculation
        case let sleep as HKCategorySample:
            // asleep (legacy and unspecified), core, deep, REM. Exclude in-bed and awake intervals.
            guard key == "sleep", [1, 3, 4, 5].contains(sleep.value) else { return nil }
            value = sleep.endDate.timeIntervalSince(sleep.startDate) / 3600
            method = "asleep"
            sleepStage = [1: "asleep", 3: "light", 4: "deep", 5: "rem"][sleep.value]
        case let workout as HKWorkout:
            value = workout.duration / 60
            method = "session"
            activity = String(workout.workoutActivityType.rawValue)
        default:
            return nil
        }
        let zone = (sample.metadata?[HKMetadataKeyTimeZone] as? String).flatMap { TimeZone(identifier: $0) }
        let origin = [sample.sourceRevision.source.bundleIdentifier, sample.device?.model]
            .compactMap { $0 }.joined(separator: " · ")
        var result: [String: Any] = [
            "type": key, "sourceId": sample.uuid.uuidString, "origin": String(origin.prefix(200)),
            "start": Int64(sample.startDate.timeIntervalSince1970 * 1000),
            "end": Int64(sample.endDate.timeIntervalSince1970 * 1000),
            "value": value, "method": method
        ]
        if let zone {
            result["zone"] = zone.identifier
            result["offset"] = zone.secondsFromGMT(for: sample.startDate) / 60
            result["offsetEnd"] = zone.secondsFromGMT(for: sample.endDate) / 60
        }
        if let activity { result["activity"] = activity }
        if let sleepStage, sample.endDate > sample.startDate {
            result["sleepStages"] = [["start": Int64(sample.startDate.timeIntervalSince1970 * 1000), "end": Int64(sample.endDate.timeIntervalSince1970 * 1000), "kind": sleepStage]]
        }
        return result
    }
}
