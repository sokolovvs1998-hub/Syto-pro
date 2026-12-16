import UIKit
import Capacitor
import UserNotifications

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

final class SytoBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SytoFilesPlugin())
        bridge?.registerPluginInstance(SytoAppleHealthPlugin())
        bridge?.registerPluginInstance(SytoNotificationsPlugin())
    }
}

@objc(SytoFilesPlugin)
final class SytoFilesPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    let identifier = "SytoFilesPlugin"
    let jsName = "SytoFiles"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(#selector(save(_:)))]
    private var pending: CAPPluginCall?
    private var temporaryDirectory: URL?

    @objc func save(_ call: CAPPluginCall) {
        guard let contents = call.getString("contents"), contents.utf8.count <= 100_000_000 else {
            call.reject("Invalid backup")
            return
        }
        let filename = call.getString("name") ?? "syto-backup.json"
        let encoding = call.getString("encoding")
        guard filename.range(of: #"^[A-Za-z0-9._-]{1,115}\.(json|csv|pdf)$"#, options: .regularExpression) != nil,
              !filename.hasPrefix(".") else {
            call.reject("Invalid filename")
            return
        }
        let bytes: Data
        if filename.hasSuffix(".pdf") {
            guard encoding == "base64", contents.utf8.count <= 16_000_000,
                  let decoded = Data(base64Encoded: contents) else {
                call.reject("Invalid PDF")
                return
            }
            bytes = decoded
        } else {
            guard encoding == nil else {
                call.reject("Invalid encoding")
                return
            }
            bytes = Data(contents.utf8)
        }
        DispatchQueue.main.async {
            guard self.pending == nil, let presenter = self.bridge?.viewController else {
                call.reject("A file picker is already open")
                return
            }
            let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            do {
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                let file = directory.appendingPathComponent(filename)
                try bytes.write(to: file, options: [.atomic, .completeFileProtection])
                self.pending = call
                self.temporaryDirectory = directory
                let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
                picker.delegate = self
                presenter.present(picker, animated: true)
            } catch {
                try? FileManager.default.removeItem(at: directory)
                call.reject("Could not prepare file", nil, error)
            }
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finish(cancelled: urls.isEmpty)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish(cancelled: true)
    }

    private func finish(cancelled: Bool) {
        if let directory = temporaryDirectory { try? FileManager.default.removeItem(at: directory) }
        temporaryDirectory = nil
        pending?.resolve(["cancelled": cancelled])
        pending = nil
    }
}


// The operating system owns the schedule. No server, background polling or diary data.
@objc(SytoNotificationsPlugin)
final class SytoNotificationsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "SytoNotificationsPlugin"
    let jsName = "SytoNotifications"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(#selector(status(_:))),
        CAPPluginMethod(#selector(requestPermission(_:))),
        CAPPluginMethod(#selector(schedule(_:))),
        CAPPluginMethod(#selector(cancel(_:)))
    ]
    private let center = UNUserNotificationCenter.current()
    private let kinds = ["nutrition", "water", "training", "recovery"]
    private let labels = ["Дневник питания", "Вода", "Тренировки", "Восстановление"]
    private func requestId(_ kind: String) -> String { "syto.daily." + kind }

    private func allowed(_ settings: UNNotificationSettings) -> Bool {
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            return settings.alertSetting == .enabled || settings.notificationCenterSetting == .enabled || settings.lockScreenSetting == .enabled
        default: return false
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        center.getNotificationSettings { settings in
            self.center.getPendingNotificationRequests { requests in
                let reminders: [[String: Any]] = self.kinds.compactMap { kind in
                    guard let request = requests.first(where: { $0.identifier == self.requestId(kind) }),
                          let trigger = request.trigger as? UNCalendarNotificationTrigger,
                          trigger.repeats,
                          let hour = trigger.dateComponents.hour, (0..<24).contains(hour),
                          let minute = trigger.dateComponents.minute, (0..<60).contains(minute) else { return nil }
                    return ["kind": kind, "minutes": hour * 60 + minute]
                }
                call.resolve(["allowed": self.allowed(settings), "reminders": reminders])
            }
        }
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        center.requestAuthorization(options: [.alert, .sound]) { _, error in
            if let error = error { call.reject("Reminder permission unavailable", nil, error); return }
            self.status(call)
        }
    }

    @objc func schedule(_ call: CAPPluginCall) {
        guard let kind = call.getString("kind"), let index = kinds.firstIndex(of: kind),
              let raw = call.getDouble("minutes"), raw.isFinite, raw >= 0, raw < 1440,
              raw.rounded(.towardZero) == raw else { call.reject("Invalid reminder"); return }
        let minutes = Int(raw)
        center.getNotificationSettings { settings in
            guard self.allowed(settings) else { call.reject("Notifications disabled"); return }
            var time = DateComponents()
            time.hour = minutes / 60
            time.minute = minutes % 60
            // Leave the time zone unset so the calendar trigger uses local wall-clock time.
            let trigger = UNCalendarNotificationTrigger(dateMatching: time, repeats: true)
            let content = UNMutableNotificationContent()
            content.title = "СЫТО PRO · " + self.labels[index]
            content.body = "Откройте приложение, если сейчас удобно."
            content.sound = .default
            let request = UNNotificationRequest(identifier: self.requestId(kind), content: content, trigger: trigger)
            self.center.add(request) { error in
                if let error = error { call.reject("Could not schedule reminder", nil, error); return }
                self.status(call)
            }
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        guard let kind = call.getString("kind"), kinds.contains(kind) else { call.reject("Invalid reminder"); return }
        let ids = [requestId(kind)]
        center.removePendingNotificationRequests(withIdentifiers: ids)
        center.removeDeliveredNotifications(withIdentifiers: ids)
        status(call)
    }
}
