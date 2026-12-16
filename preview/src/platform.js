(function (root) {
  "use strict";
  const readers = new Set();
  async function openCamera(video,isCurrent=()=>true) {
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error("camera-unavailable");
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
      audio: false,
    });
    const stop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (video.srcObject === stream) video.srcObject = null;
      readers.delete(stop);
    };
    readers.add(stop);
    if (document.hidden || !video.isConnected || !isCurrent()) {
      stop();
      return stop;
    }
    try {
      video.srcObject = stream;
      await video.play();
      if(document.hidden||!video.isConnected||!isCurrent())stop();
      return stop;
    } catch (error) {
      stop();
      throw error;
    }
  }

  function closeCameras() {
    for (const stop of readers) stop();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) closeCameras();
  });
  root.addEventListener("pagehide", closeCameras);
  const native = () => root.Capacitor?.isNativePlatform?.() === true;

  function exportFile(name, contents) {
    const url = URL.createObjectURL(
      new Blob([contents], { type: "application/json" }),
    );
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: name,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  async function saveBackup(name, contents) {
    if (native() && root.Capacitor.Plugins.SytoFiles) {
      return root.Capacitor.Plugins.SytoFiles.save({ name, contents });
    }
    exportFile(name, contents);
  }
  async function saveReport(name, blob) {
    if (native() && root.Capacitor.Plugins.SytoFiles) {
      if (blob.type.startsWith("text/csv"))
        return root.Capacitor.Plugins.SytoFiles.save({ name, contents: await blob.text() });
      const base64 = await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result).split(",")[1]);
        reader.onerror=reject;
        reader.readAsDataURL(blob);
      });
      return root.Capacitor.Plugins.SytoFiles.save({ name, contents: base64, encoding:"base64" });
    }
    const url=URL.createObjectURL(blob);
    const anchor=Object.assign(document.createElement("a"),{href:url,download:name});
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function adapter(name) {
    return native() && root.Capacitor.isPluginAvailable?.(name)
      ? root.Capacitor.Plugins[name]
      : null;
  }
  async function localAction(name, method, parameters) {
    const plugin = adapter(name);
    if (!plugin) throw new Error("platform-unavailable");
    return plugin[method](parameters);
  }
  const healthAdapter = () =>
    root.Capacitor?.getPlatform?.() === "ios"
      ? "SytoAppleHealth"
      : "SytoHealthConnect";
  const capabilities = () => ({
    camera: Boolean(navigator.mediaDevices?.getUserMedia),
    gallery: true,
    barcode: true,
    ocr: true,
    files: true,
    backup: true,
    biometric: Boolean(adapter("SytoBiometrics")),
    notifications: Boolean(adapter("SytoNotifications")),
    appleHealth: Boolean(adapter("SytoAppleHealth")),
    healthConnect: Boolean(adapter("SytoHealthConnect")),
  });
  const authenticate = () => localAction("SytoBiometrics", "authenticate");
  const privacyStatus = () => localAction("SytoBiometrics", "status");
  const privacySet = enabled => localAction("SytoBiometrics", "setEnabled", {enabled});
  const reminderStatus = () => localAction("SytoNotifications", "status");
  const reminderPermission = () => localAction("SytoNotifications", "requestPermission");
  const cancelReminder = (kind) => localAction("SytoNotifications", "cancel", {kind});
  const scheduleReminder = (notice) =>
    localAction("SytoNotifications", "schedule", notice);
  // A native adapter can return a local reading only after the user authorizes the named data types.
  function healthProvider() {
    const name=healthAdapter();
    return adapter(name) ? (name==="SytoAppleHealth"?"apple":"android") : null;
  }
  const healthStatus = () => localAction(healthAdapter(), "status");
  const healthSettings = () => localAction(healthAdapter(), "openSettings");
  const healthPermissions = (types) =>
    localAction(healthAdapter(), "requestPermission", { types });
  const healthRead = (range) => localAction(healthAdapter(), "read", range);
  // A reduced visual viewport is not always a keyboard: preserve pinch zoom.
  const viewport=root.visualViewport;
  let frame=0;
  function refreshMobileLayout(){
    const html=document.documentElement;
    const field=document.activeElement;
    const editing=Boolean(field?.matches('textarea,input:not([type=checkbox]):not([type=range]):not([type=file]):not([type=button]):not([type=hidden]):not([type=radio]):not([type=date]):not([type=time])'));
    const m=root.SytoMobileLayout.metrics({height:viewport?.height,offsetTop:viewport?.offsetTop,layoutHeight:innerHeight,scale:viewport?.scale,editing});
    html.style.setProperty("--visual-height",m.height+"px");
    html.style.setProperty("--keyboard-offset",m.inset+"px");
    html.dataset.shortViewport=String(m.compact);
    html.dataset.editing=String(m.editing);
    if(!m.editing||!field.closest("#sheet[open]"))return;
    const sheet=document.getElementById("sheetbody");
    const rect=sheet.getBoundingClientRect();
    const header=sheet.querySelector(".sheethead");
    const top=Math.max(rect.top,(viewport?.offsetTop||0),header?.getBoundingClientRect().bottom||rect.top);
    let bottom=Math.min(rect.bottom,(viewport?.offsetTop||0)+m.height);
    // A visible sticky confirmation bar is part of the usable viewport boundary.
    const footer=sheet.querySelector("#batchForm .meal-save[data-empty='false']");
    if(footer&&!footer.contains(field)&&getComputedStyle(footer).position==="sticky"){
      const bounds=footer.getBoundingClientRect();
      if(bounds.bottom>top&&bounds.top<bottom&&bounds.top>top)bottom=bounds.top;
    }
    if(bottom-top<70)return;
    const delta=root.SytoMobileLayout.scrollDelta(field.getBoundingClientRect(),{top,bottom});
    if(delta)sheet.scrollTop+=delta;
  }
  function queueMobileLayout(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;refreshMobileLayout();});
  }
  viewport?.addEventListener("resize",queueMobileLayout,{passive:true});
  viewport?.addEventListener("scroll",queueMobileLayout,{passive:true});
  root.addEventListener("resize",queueMobileLayout,{passive:true});
  document.addEventListener("focusin",queueMobileLayout);
  document.addEventListener("focusout",queueMobileLayout);
  document.addEventListener("visibilitychange",queueMobileLayout);
  refreshMobileLayout();
  root.SytoPlatform = {
    openCamera,
    closeCameras,
    native,
    saveBackup,
    saveReport,
    capabilities,
    authenticate,
    privacyStatus,
    privacySet,
    scheduleReminder,
    reminderStatus,
    reminderPermission,
    cancelReminder,
    healthProvider,
    healthStatus,
    healthSettings,
    healthPermissions,
    healthRead,
  };
})(globalThis);
