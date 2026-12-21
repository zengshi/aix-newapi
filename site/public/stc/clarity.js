(function () {
  if (window.self !== window.top || window.clarity) return;

  const { pathname } = window.location;
  const isNewApiHome = pathname === "/";
  const isStaticHome = pathname === "/stc/" || pathname === "/stc/index.html";
  if (!isStaticHome && !isNewApiHome) return;

  // New API can navigate into the dashboard without loading a new document.
  if (isNewApiHome && !window.navigation) return;

  let leftHomepage = false;
  window.clarity = function (command, ...args) {
    if (command === "start") {
      // The project tag can arrive after a route change. Start with cookies disabled.
      const start = leftHomepage ? ["stop"] : ["start", { ...args[0], track: false }];
      window.clarity.q.push(start);
      return;
    }
    window.clarity.q.push([command, ...args]);
  };
  window.clarity.q = [];
  window.clarity("consentv2", { analytics_Storage: "denied", ad_Storage: "denied" });

  if (isNewApiHome) {
    window.navigation.addEventListener("navigate", (event) => {
      if (new URL(event.destination.url).pathname !== "/") {
        leftHomepage = true;
        if (window.clarity.v) {
          window.clarity("stop");
        } else if (window.clarity.q) {
          window.clarity.q.length = 0;
        }
      }
    }, { passive: true });
  }

  const clarityTag = document.createElement("script");
  clarityTag.async = true;
  clarityTag.src = "https://www.clarity.ms/tag/zm6w3yb8c0";
  document.head.appendChild(clarityTag);
})();
