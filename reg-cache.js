if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.type !== "SW_LOG") return;
    const { level, message } = event.data;
    if (message.startsWith("[Cache] Sparad")) {
      console.log(
        "%c✓ %c" + message,
        "color: #16a34a; font-weight: bold;",
        "color: inherit;"
      );
    } else {
      console[level]?.(message);
    }
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./cache.js", { scope: "./" })
      .catch(error => console.error("Cache inte registrerad:", error));
  });
}
