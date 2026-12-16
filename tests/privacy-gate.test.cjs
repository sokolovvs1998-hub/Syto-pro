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
