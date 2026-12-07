(function (root) {
  "use strict";
  const readers = new Set();
  async function openCamera(video) {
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
    if (document.hidden || !video.isConnected) {
      stop();
      return stop;
    }
    try {
      video.srcObject = stream;
      await video.play();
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
  if (root.visualViewport) {
    const viewport = root.visualViewport;
    const update = () => {
      document.documentElement.style.setProperty(
        "--visual-height",
        Math.round(viewport.height) + "px",
      );
      document.documentElement.style.setProperty(
        "--keyboard-offset",
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + "px",
      );
    };
    viewport.addEventListener("resize", update, { passive: true });
    viewport.addEventListener("scroll", update, { passive: true });
    update();
  }
  root.SytoPlatform = {
    openCamera,
    closeCameras,
    native,
    saveBackup,
    saveReport,
    capabilities,
    authenticate,
    scheduleReminder,
    healthProvider,
    healthStatus,
    healthSettings,
    healthPermissions,
    healthRead,
  };
})(globalThis);
