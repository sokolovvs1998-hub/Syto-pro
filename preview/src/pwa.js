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
        if (
          !registration.waiting ||
          !navigator.serviceWorker.controller ||
          document.querySelector("#updateApp")
        )
          return;
        const button = document.createElement("button");
        button.className = "btn secondary";
        button.id = "updateApp";
        button.textContent = "Обновить";
        button.onclick = () => {
          if (document.querySelector("dialog[open]") || busy) {
            notify("Завершите запись перед обновлением.");
            return;
          }
          registration.waiting?.postMessage({ type: "UPDATE" });
          navigator.serviceWorker.addEventListener(
            "controllerchange",
            () => location.reload(),
            { once: true },
          );
        };
        document
          .querySelector("header")
          .insertBefore(button, document.querySelector("#settingsIcon"));
      };
      promote();
      registration.addEventListener("updatefound", () =>
        registration.installing?.addEventListener("statechange", promote),
      );
    })
    .catch(() => {});
}
