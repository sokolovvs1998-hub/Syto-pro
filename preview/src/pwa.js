// An explicit web update must not interrupt data entry or pending diary writes.
function familyUpdateBlock({screen,focus,dialog,writing,problem,ready,training}){
 if(!ready)return "Дневник ещё загружается.";
 if(problem)return "Сначала восстановите доступ к дневнику.";
 if(dialog||writing||training)return "Завершите запись или тренировку перед обновлением.";
 if(screen!=="home"||focus==="recover")return "Перейдите на главный экран перед обновлением.";
 return "";
}
async function familyDrainWrites(getPending){
 // New taps can extend the queue while it is draining.
 let pending;
 do{pending=getPending();await pending;}while(pending!==getPending());
}
function familyUpdateReason(){
 return familyUpdateBlock({screen:page,focus:adaptiveFocus,dialog:!!document.querySelector("dialog[open]"),writing:busy,problem:storageProblem,ready:!!db&&revision>0,training:!!readLive()});
}
function familyLockUpdate(locked){
 appUpdateInProgress=locked;
 for(const el of document.querySelectorAll("header,#main,#nav"))el.inert=locked;
}
start();
if (
  !SytoPlatform.native() &&
  "serviceWorker" in navigator &&
  location.protocol !== "file:"
) {
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .then((registration) => {
      const promote = () => {
        if (!registration.waiting || !navigator.serviceWorker.controller || document.querySelector("#updateApp"))return;
        const button = document.createElement("button");
        button.className = "btn secondary";
        button.id = "updateApp";
        button.textContent = "Обновить";
        button.onclick = async () => {
          if(button.disabled||appUpdateInProgress)return;
          let reason=familyUpdateReason();
          if(reason){notify(reason);return;}
          button.disabled=true;
          try{await familyDrainWrites(()=>waterWrites);}catch{button.disabled=false;notify("Не удалось завершить запись. Повторите обновление.");return;}
          reason=familyUpdateReason();
          if(reason){button.disabled=false;notify(reason);return;}
          const worker=registration.waiting;
          if(!worker){button.remove();notify("Обновление уже применено. Откройте приложение снова.");return;}
          familyLockUpdate(true);
          button.textContent="Обновляем…";
          let timeout;
          const release=()=>{clearTimeout(timeout);navigator.serviceWorker.removeEventListener("controllerchange",changed);familyLockUpdate(false);button.disabled=false;button.textContent="Обновить";};
          const changed=()=>{clearTimeout(timeout);location.reload();};
          navigator.serviceWorker.addEventListener("controllerchange",changed,{once:true});
          timeout=setTimeout(()=>{release();notify("Обновление не завершилось. Дневник сохранён. Повторите позже.");},15000);
          try{worker.postMessage({type:"UPDATE"});}catch{release();notify("Не удалось запустить обновление.");}
        };
        document.querySelector("header").insertBefore(button,document.querySelector("#settingsIcon"));
      };
      promote();
      registration.addEventListener("updatefound",()=>registration.installing?.addEventListener("statechange",promote));
    })
    .catch(()=>{});
}
