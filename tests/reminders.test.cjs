const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/app.js"),"utf8");
const code=s.slice(s.indexOf("const reminderKinds="),s.indexOf("let reminderOperation="));
const panel=s.slice(s.indexOf("function reminderPanel("),s.indexOf("async function reminderRun("));
const setup=available=>new Function("SytoPlatform","esc",code+panel+";return {reminderTime,reminderClock,reminderSettingsCard,reminderPanel};")({capabilities:()=>({notifications:available})},String);
test("local reminder times are strict and round trip every minute",()=>{
 const {reminderTime,reminderClock}=setup(true);
 for(let i=0;i<1440;i++)assert.equal(reminderTime(reminderClock(i)),i);
 for(const x of ["24:00","7:00","12:60","",null,0])assert.equal(reminderTime(x),null);
 assert.equal(reminderClock(1440),null);assert.equal(reminderClock(1.5),null);
});
test("reminders are opt-in; unsupported web builds do not advertise scheduling",()=>{
 const web=setup(false),native=setup(true);
 assert.doesNotMatch(web.reminderSettingsCard(),/data-action="reminders-open"/);
 assert.match(native.reminderSettingsCard(),/data-action="reminders-open"/);
 const denied=native.reminderPanel({allowed:false,reminders:[]});
 assert.equal((denied.match(/Не настроено/g)||[]).length,4);
 assert.equal((denied.match(/type="submit" class="btn secondary" disabled/g)||[]).length,4);
 assert.match(denied,/reminders-permission/);
 const enabled=native.reminderPanel({allowed:true,reminders:[{kind:"water",minutes:780}]});
 assert.match(enabled,/Расписание сохранено · 13:00/);
 assert.equal((enabled.match(/data-action="reminders-cancel"/g)||[]).length,1);
 assert.doesNotMatch(enabled,/reminders-permission/);
});

test("native reminder adapters share the platform contract and the four independent categories",()=>{
 const android=fs.readFileSync(path.join(__dirname,"../android/app/src/main/java/app/sytopro/mobile/SytoNotificationsPlugin.java"),"utf8");
 const receiver=fs.readFileSync(path.join(__dirname,"../android/app/src/main/java/app/sytopro/mobile/SytoReminderReceiver.java"),"utf8");
 const ios=fs.readFileSync(path.join(__dirname,"../ios/App/App/AppDelegate.swift"),"utf8");
 const adapter=ios.slice(ios.indexOf("@objc(SytoNotificationsPlugin)"));
 for(const method of ["status","requestPermission","schedule","cancel"]){
   assert.ok(android.includes("void "+method+"("),method+" Android");
   assert.ok(adapter.includes("#selector("+method+"(_:))"),method+" iOS");
   assert.ok(adapter.includes("func "+method+"("),method+" implementation");
 }
 const extract=x=>Array.from(x.matchAll(/"([^"]+)"/g),m=>m[1]);
 const kinds=["nutrition","water","training","recovery"];
 assert.deepEqual(extract(receiver.match(/String\[\] KINDS = \{([^}]+)\}/)[1]),kinds);
 assert.deepEqual(extract(adapter.match(/private let kinds = \[([^\]]+)\]/)[1]),kinds);
 assert.match(ios,/registerPluginInstance\(SytoNotificationsPlugin\(\)\)/);
 assert.match(adapter,/UNCalendarNotificationTrigger\(dateMatching: time, repeats: true\)/);
 assert.match(adapter,/removePendingNotificationRequests\(withIdentifiers: ids\)/);
});
