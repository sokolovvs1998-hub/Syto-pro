import UIKit
import Capacitor
import UserNotifications
import LocalAuthentication

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        SytoPrivacyGate.shared.willResignActive()
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        SytoPrivacyGate.shared.didEnterBackground()
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        SytoPrivacyGate.shared.didBecomeActive()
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
        SytoPrivacyGate.shared.attach(self)
        bridge?.registerPluginInstance(SytoBiometricsPlugin())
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


// All access state is native and main-thread confined. No biometric data is stored.
// This protects the visible application, not the database or exported backups.
final class SytoPrivacyGate: NSObject {
    static let shared = SytoPrivacyGate()
    private let key = "syto_privacy_gate_v1"
    private weak var controller: UIViewController?
    private var cover: UIView?
    private var message: UILabel?
    private var unlock: UIButton?
    private var context: LAContext?
    private var generation = 0
    private var active = false
    private var locked = false
    private var authenticatedWhileInactive = false
    var enabled: Bool { UserDefaults.standard.bool(forKey: key) }

    func attach(_ controller: UIViewController) {
        self.controller = controller
        active = UIApplication.shared.applicationState == .active
        if enabled { lock() }
    }

    func available() -> Bool {
        let check = LAContext()
        var error: NSError?
        return check.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error)
    }

    private func lock() {
        guard enabled else { return }
        locked = true
        guard let controller = controller else { return }
        let host: UIView
        if let window = controller.view.window { host = window }
        else { host = controller.view }
        if let current = cover, current.superview === host {
            host.bringSubviewToFront(current)
            return
        }
        cover?.removeFromSuperview()
        host.endEditing(true)
        let screen = UIView()
        screen.backgroundColor = .systemBackground
        screen.accessibilityViewIsModal = true
        screen.translatesAutoresizingMaskIntoConstraints = false
        let title = UILabel()
        title.text = "СЫТО PRO"
        title.font = .preferredFont(forTextStyle: .largeTitle)
        title.adjustsFontForContentSizeCategory = true
        title.textAlignment = .center
        let info = UILabel()
        info.text = "Дневник защищён. Подтвердите личность на устройстве."
        info.font = .preferredFont(forTextStyle: .body)
        info.adjustsFontForContentSizeCategory = true
        info.numberOfLines = 0
        info.textAlignment = .center
        let button = UIButton(type: .system)
        button.setTitle("Разблокировать", for: .normal)
        button.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        button.isEnabled = context == nil
        button.addTarget(self, action: #selector(unlockTapped), for: .touchUpInside)
        let stack = UIStackView(arrangedSubviews: [title, info, button])
        stack.axis = .vertical
        stack.spacing = 24
        stack.translatesAutoresizingMaskIntoConstraints = false
        screen.addSubview(stack)
        host.addSubview(screen)
        NSLayoutConstraint.activate([
            screen.leadingAnchor.constraint(equalTo: host.leadingAnchor),
            screen.trailingAnchor.constraint(equalTo: host.trailingAnchor),
            screen.topAnchor.constraint(equalTo: host.topAnchor),
            screen.bottomAnchor.constraint(equalTo: host.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: screen.safeAreaLayoutGuide.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: screen.safeAreaLayoutGuide.trailingAnchor, constant: -24),
            stack.centerYAnchor.constraint(equalTo: screen.safeAreaLayoutGuide.centerYAnchor),
            button.heightAnchor.constraint(greaterThanOrEqualToConstant: 48)
        ])
        cover = screen
        message = info
        unlock = button
        UIAccessibility.post(notification: .screenChanged, argument: title)
    }

    private func reveal() {
        locked = false
        authenticatedWhileInactive = false
        cover?.removeFromSuperview()
        cover = nil
        message = nil
        unlock = nil
    }

    func willResignActive() {
        active = false
        authenticatedWhileInactive = false
        if enabled { lock() }
    }

    func didEnterBackground() {
        active = false
        authenticatedWhileInactive = false
        generation += 1
        context?.invalidate()
        context = nil
        if enabled { lock() }
        unlock?.isEnabled = true
    }

    func didBecomeActive() {
        active = true
        if enabled && locked {
            if authenticatedWhileInactive { reveal() } else { lock() }
        }
        authenticatedWhileInactive = false
    }

    private func revealAfterAuthentication() {
        if active { reveal() }
        else { authenticatedWhileInactive = true }
    }

    @objc private func unlockTapped() {
        guard enabled, locked else { return }
        authenticate { success in
            if success { self.revealAfterAuthentication() }
            else { self.message?.text = "Доступ не подтверждён. Повторите попытку." }
        }
    }

    func authenticate(_ completion: @escaping (Bool) -> Void) {
        guard active, context == nil else { completion(false); return }
        let auth = LAContext()
        var error: NSError?
        guard auth.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            completion(false)
            return
        }
        generation += 1
        let token = generation
        context = auth
        unlock?.isEnabled = false
        auth.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Подтвердите доступ к дневнику СЫТО PRO") { success, _ in
            DispatchQueue.main.async {
                guard token == self.generation, self.context === auth else {
                    completion(false)
                    return
                }
                self.context = nil
                self.unlock?.isEnabled = true
                completion(success)
            }
        }
    }

    func changeEnabled(_ next: Bool, completion: @escaping (Bool) -> Void) {
        guard active, !locked, context == nil else { completion(false); return }
        if next == enabled { completion(true); return }
        authenticate { success in
            guard success else { completion(false); return }
            UserDefaults.standard.set(next, forKey: self.key)
            if next && !self.active {
                self.lock()
                self.revealAfterAuthentication()
            } else { self.reveal() }
            completion(true)
        }
    }
}

@objc(SytoBiometricsPlugin)
final class SytoBiometricsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "SytoBiometricsPlugin"
    let jsName = "SytoBiometrics"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(#selector(status(_:))),
        CAPPluginMethod(#selector(setEnabled(_:))),
        CAPPluginMethod(#selector(authenticate(_:)))
    ]

    private func snapshot() -> [String: Any] {
        let gate = SytoPrivacyGate.shared
        return ["available": gate.available(), "enabled": gate.enabled, "platform": "ios"]
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.snapshot()) }
    }

    @objc func setEnabled(_ call: CAPPluginCall) {
        guard let next = call.getBool("enabled") else { call.reject("Invalid access protection setting"); return }
        DispatchQueue.main.async {
            SytoPrivacyGate.shared.changeEnabled(next) { success in
                if success { call.resolve(self.snapshot()) }
                else { call.reject("Identity was not confirmed") }
            }
        }
    }

    @objc func authenticate(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            SytoPrivacyGate.shared.authenticate { success in call.resolve(["authenticated": success]) }
        }
    }
}
