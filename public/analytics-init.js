// Deferred analytics & AdSense loader (externalized from index.html so strict
// CSP can drop 'unsafe-inline' from script-src).
(function () {
  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;
  gtag("js", new Date());
  gtag("config", "G-QMWHYXJ6YE");

  window.addEventListener("load", function () {
    var loadAds = function () {
      var s = document.createElement("script");
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src =
        "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8052282199595049";
      document.head.appendChild(s);
    };
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(loadAds, { timeout: 2500 });
    } else {
      setTimeout(loadAds, 1200);
    }
  });
})();
