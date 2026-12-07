/* Classic script, not a module. If app.js never starts (a stale service
   worker served a bad copy, or the module failed), this still shows Retry. */
(function () {
  var timer = setTimeout(function () {
    if (window.__idenreelBooted) return;
    showRecovery("The ideas didn't load", "This phone may still have a saved copy from when the site was unavailable. Retry clears that copy and loads a fresh one.");
  }, 9000);

  window.__idenreelMarkBooted = function () {
    window.__idenreelBooted = true;
    clearTimeout(timer);
  };

  function showRecovery(title, body) {
    if (window.__idenreelBooted) return;
    window.__idenreelBooted = true;
    var card = document.getElementById("slot-current");
    if (!card) return;
    card.textContent = "";
    var heading = document.createElement("h1");
    heading.className = "card-title";
    heading.id = "card-title";
    heading.textContent = title;
    var copy = document.createElement("p");
    copy.className = "card-hook";
    copy.textContent = body;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "btn-primary";
    button.id = "retry-load";
    button.textContent = "Retry";
    button.addEventListener("click", recover);
    card.appendChild(heading);
    card.appendChild(copy);
    card.appendChild(button);
  }

  function recover() {
    var done = function () { location.reload(); };
    var registrations = navigator.serviceWorker && navigator.serviceWorker.getRegistrations
      ? navigator.serviceWorker.getRegistrations()
      : Promise.resolve([]);
    registrations.then(function (regs) {
      return Promise.all(regs.map(function (reg) { return reg.unregister(); }));
    }).then(function () {
      if (!window.caches) return null;
      return caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (key) { return caches.delete(key); }));
      });
    }).then(done, done);
  }

  window.__idenreelRecover = recover;
})();
