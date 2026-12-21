/* KYF visit counter (Version: v1.39.0): anonymous, cookie-free, and live only on vividnova.com.

   What it sends (to GoatCounter, a hosted counter that stores no personal data): the page name (never the part after # or ?),
   the page title, the site you came from (its address only) and, for a few taps, an event name such as "file/save".
   What it never sends: holdings, goals, amounts, policies, loans, file contents, or anything typed. No cookies, and nothing stored to follow anyone.
   It stays silent when the browser says Do Not Track or Global Privacy Control, and when the person turns it off with the button in the home page's "Your data" section.

   To change or switch off: the site code is CODE below (the same GoatCounter site as the other Vividnova apps, whose paths start /kyf/, /kyh/ ...).
   Empty it to switch the counter off. The dashboard is at https://<code>.goatcounter.com. */
(function () {
  "use strict";
  var CODE = "vividnova";
  CODE = window.KYF_COUNTER_CODE || CODE;                 /* the tests set this; real visitors never do */
  window.KYF_COUNT = function () {};                       /* safe no-op until the counter is on */
  if (!CODE) return;

  function off() {
    try { if (navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true) return true; } catch (e) {}
    try { if (localStorage.getItem("kyf_nocount") === "1") return true; } catch (e) {}
    return false;
  }
  var host = location.hostname;
  var live = window.KYF_COUNTER_ANYHOST || host === "vividnova.com" || host === "www.vividnova.com";   /* not on localhost or previews */

  function send(path, title, isEvent) {
    if (!live || off()) return;
    var ref = "";
    try { ref = document.referrer ? new URL(document.referrer).origin : ""; } catch (e) {}
    if (ref === location.origin) ref = "";
    var u = "https://" + CODE + ".goatcounter.com/count?p=" + encodeURIComponent(path) + "&t=" + encodeURIComponent(title || "") +
      (isEvent ? "&e=true" : "") + (ref ? "&r=" + encodeURIComponent(ref) : "") + "&rnd=" + Math.random().toString(36).slice(2, 8);
    try { var img = new Image(); img.referrerPolicy = "no-referrer"; img.src = u; } catch (e) {}
  }
  function clean(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9\/-]/g, "").slice(0, 60); }
  window.KYF_COUNT = function (name) { var n = clean(name); if (n) send("event/" + n, n, true); };

  /* one page view per load: the path only */
  send(location.pathname || "/", document.title, false);

  /* home page: which door was tapped (the page it leads to, nothing else) */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a.door-card[href]") : null;
    if (!a) return;
    var m = /^([a-z0-9-]+)\.html/.exec(a.getAttribute("href") || "");
    if (m) window.KYF_COUNT("door/" + m[1]);
  });

  /* the home-page switch: "Do not count my visits" */
  function mountSwitch() {
    var box = document.getElementById("count-opt");
    if (!box) return;
    function paint() {
      var no = false;
      try { no = localStorage.getItem("kyf_nocount") === "1"; } catch (e) {}
      box.innerHTML = "";
      var b = document.createElement("button");
      b.type = "button"; b.id = "count-toggle"; b.className = "linkish";
      b.textContent = no ? "Counting is off on this device. Turn it on" : "Do not count my visits";
      b.addEventListener("click", function () {
        try { if (no) localStorage.removeItem("kyf_nocount"); else localStorage.setItem("kyf_nocount", "1"); } catch (e) {}
        paint();
      });
      box.appendChild(b);
    }
    paint();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountSwitch); else mountSwitch();
})();
