/* ============================================ */
/* FLUENT FUTURE - LIVING BACKGROUND            */
/* Floating learning icons + drifting colour    */
/* orbs. Transform/opacity only = buttery.      */
/* ============================================ */
(function () {
  "use strict";
  if (!window.FFIcons) return;

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var mobile = window.innerWidth < 768;

  var css = [
    ".bg-anim{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:-1}",
    ".bg-anim.paused *{animation-play-state:paused!important}",
    ".bg-blob{position:absolute;border-radius:50%;will-change:transform;animation:ffBlob 26s ease-in-out infinite}",
    ".bg-blob.b1{width:520px;height:520px;left:-140px;top:-120px;background:radial-gradient(circle,rgba(76,175,80,.20),transparent 68%)}",
    ".bg-blob.b2{width:600px;height:600px;right:-180px;top:28%;background:radial-gradient(circle,rgba(33,150,243,.18),transparent 68%);animation-delay:-9s;animation-duration:32s}",
    ".bg-blob.b3{width:460px;height:460px;left:18%;bottom:-180px;background:radial-gradient(circle,rgba(250,204,21,.14),transparent 68%);animation-delay:-17s;animation-duration:29s}",
    "@keyframes ffBlob{0%,100%{transform:translate3d(0,0,0) scale(1)}33%{transform:translate3d(60px,40px,0) scale(1.12)}66%{transform:translate3d(-40px,70px,0) scale(.94)}}",
    ".bg-float{position:absolute;bottom:-70px;will-change:transform,opacity;animation:ffRise linear infinite;opacity:0}",
    ".bg-float svg{display:block;width:100%;height:100%}",
    "@keyframes ffRise{0%{transform:translate3d(0,0,0) rotate(0deg);opacity:0}10%{opacity:var(--o,.28)}50%{transform:translate3d(var(--sway,30px),-55vh,0) rotate(calc(var(--rot,20deg)*.5))}90%{opacity:var(--o,.28)}100%{transform:translate3d(calc(var(--sway,30px)*-1),-115vh,0) rotate(var(--rot,20deg));opacity:0}}",
    ".bg-dot{position:absolute;bottom:-20px;border-radius:50%;will-change:transform,opacity;animation:ffRise linear infinite;opacity:0}",
    "@media (prefers-reduced-motion:reduce){.bg-blob,.bg-float,.bg-dot{animation:none}.bg-float{opacity:.14;bottom:auto}}"
  ].join("");
  var st = document.createElement("style");
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);

  var wrap = document.createElement("div");
  wrap.className = "bg-anim";
  wrap.setAttribute("aria-hidden", "true");

  ["b1", "b2", "b3"].forEach(function (c) {
    var b = document.createElement("div");
    b.className = "bg-blob " + c;
    wrap.appendChild(b);
  });

  var names = ["book", "pencil", "star", "graduation-cap", "lightbulb", "globe", "calculator", "music", "palette", "rocket", "apple", "microscope", "book-open", "sparkles"];
  var colors = ["#4CAF50", "#2196F3", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6", "#ef4444", "#6366f1"];
  var count = mobile ? 9 : 16;
  function rnd(a, b) { return a + Math.random() * (b - a); }

  for (var i = 0; i < count; i++) {
    var el = document.createElement("div");
    el.className = "bg-float";
    var size = Math.round(rnd(mobile ? 22 : 26, mobile ? 40 : 54));
    el.style.width = el.style.height = size + "px";
    el.style.left = rnd(2, 96).toFixed(1) + "%";
    el.style.animationDuration = rnd(22, 40).toFixed(1) + "s";
    el.style.animationDelay = "-" + rnd(0, 36).toFixed(1) + "s";
    el.style.setProperty("--o", rnd(0.18, 0.34).toFixed(2));
    el.style.setProperty("--sway", Math.round(rnd(20, 70)) + "px");
    el.style.setProperty("--rot", Math.round(rnd(-40, 40)) + "deg");
    var color = colors[i % colors.length];
    el.innerHTML = FFIcons.svg(names[i % names.length], { color: color, stroke: 1.6 });
    wrap.appendChild(el);
  }

  var dots = mobile ? 8 : 16;
  for (var d = 0; d < dots; d++) {
    var dot = document.createElement("div");
    dot.className = "bg-dot";
    var ds = Math.round(rnd(5, 12));
    dot.style.width = dot.style.height = ds + "px";
    dot.style.left = rnd(0, 100).toFixed(1) + "%";
    dot.style.background = colors[d % colors.length];
    dot.style.animationDuration = rnd(14, 28).toFixed(1) + "s";
    dot.style.animationDelay = "-" + rnd(0, 26).toFixed(1) + "s";
    dot.style.setProperty("--o", rnd(0.2, 0.4).toFixed(2));
    dot.style.setProperty("--sway", Math.round(rnd(10, 40)) + "px");
    dot.style.setProperty("--rot", "0deg");
    wrap.appendChild(dot);
  }

  document.body.appendChild(wrap);

  // Save battery: pause when the tab is hidden
  document.addEventListener("visibilitychange", function () {
    wrap.classList.toggle("paused", document.hidden);
  });
})();
