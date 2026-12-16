const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/app.js"),"utf8");
const code=source.slice(source.indexOf("function privacySettingsCard("),source.indexOf("let privacyOperation="));
const setup=biometric=>new Function("SytoPlatform",code+";return {privacySettingsCard,privacyPanel};")({capabilities:()=>({biometric})});
test("access protection is opt-in and not promised in unsupported builds",()=>{
 assert.doesNotMatch(setup(false).privacySettingsCard(),/privacy-open/);
 const app=setup(true);
 assert.match(app.privacySettingsCard(),/По умолчанию выключена/);
 assert.match(app.privacyPanel({available:true,enabled:false}),/data-enabled="true"/);
 assert.match(app.privacyPanel({available:true,enabled:true}),/data-enabled="false"/);
 assert.doesNotMatch(app.privacyPanel({available:false,enabled:true}),/privacy-toggle/);
 assert.match(app.privacyPanel({available:true,enabled:true}),/дополнительно не шифруются/);
});

test("both native adapters use the same settings and report their real screenshot limitations",()=>{
 const p=setup(true).privacyPanel({available:true,enabled:false,platform:"ios"});
 assert.match(p,/Face ID, Touch ID/);
 assert.match(p,/на iOS обычные скриншоты не блокируются/);
 const swift=fs.readFileSync(path.join(__dirname,"../ios/App/App/AppDelegate.swift"),"utf8");
 const plist=fs.readFileSync(path.join(__dirname,"../ios/App/App/Info.plist"),"utf8");
 assert.match(plist,/<key>NSFaceIDUsageDescription<\/key>/);
 assert.match(swift,/registerPluginInstance\(SytoBiometricsPlugin\(\)\)/);
 assert.match(swift,/evaluatePolicy\(\.deviceOwnerAuthentication/);
 assert.match(swift,/token == self.generation, self.context === auth/);
 assert.match(swift,/context\?\.invalidate\(\)/);
 assert.match(swift,/SytoPrivacyGate.shared.willResignActive\(\)/);
 assert.match(swift,/SytoPrivacyGate.shared.didEnterBackground\(\)/);
});
