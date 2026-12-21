var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
(function () {
  var s1 = document.createElement("script"), s0 = document.getElementsByTagName("script")[0];
  s1.async = true;
  s1.src = "https://embed.tawk.to/6b0001c8b983da3cba0c326e/1k7s0dtqu";
  s1.charset = "UTF-8";
  s1.setAttribute("crossorigin", "*");
  s0.parentNode.insertBefore(s1, s0);
})();

// New API already loads this script in its outer page.
if (window.self === window.top && window.location.pathname === "/") {
  const clarityLoader = document.createElement("script");
  clarityLoader.async = true;
  clarityLoader.src = "/stc/clarity.js";
  document.head.appendChild(clarityLoader);
}
