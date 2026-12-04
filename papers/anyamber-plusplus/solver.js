(() => {
  "use strict";
  const figures = [...document.querySelectorAll(".sp-figure")];
  if (!figures.length) return;
  const panels = document.querySelectorAll(".sp-panel,.sp-runtime-chart");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({target, isIntersecting, intersectionRatio}) => {
        if (!isIntersecting) target.dataset.phase = "waiting";
        else if (intersectionRatio >= 0.15) target.dataset.phase = "playing";
      });
    }, {threshold: [0, .15]});
    panels.forEach(panel => observer.observe(panel));
  }

  const tip = document.createElement("div");
  tip.className = "sp-tip";
  tip.id = "solver-reading";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.append(tip);
  let selected = null;
  let pinned = false;

  function hide() {
    if (!selected) return;
    document.querySelectorAll(".sp-figure .is-selected").forEach(el => el.classList.remove("is-selected"));
    selected.removeAttribute("aria-describedby");
    tip.hidden = true;
    selected = null;
    pinned = false;
  }

  function show(el, point) {
    if (selected !== el) {
      hide();
      selected = el;
      const d = el.dataset;
      const matching = d.key ? document.querySelectorAll('.sp-case[data-key="' + d.key + '"]') : [el];
      matching.forEach(item => item.classList.add("is-selected"));
      el.setAttribute("aria-describedby", tip.id);
      const heading = document.createElement("strong");
      heading.textContent = d.title;
      const sub = document.createElement("small");
      sub.textContent = d.measure || d.timing;
      tip.replaceChildren(heading, sub);
      const readings = d.measure ? [["AnyAmber++", d.ours], ["SDP", d.sdp]]
        : [[d.method, d.mean + " ± " + d.sd + " s"]];
      readings.forEach(([label, value]) => {
        const row = document.createElement("span"), num = document.createElement("b");
        num.textContent = value;
        row.append(label, num);
        tip.append(row);
      });
    }
    tip.hidden = false;
    const box = el.getBoundingClientRect();
    const x = point?.clientX ?? (box.x + box.width / 2);
    const y = point?.clientY ?? Math.max(0, box.top);
    tip.style.left = Math.max(8, Math.min(x + 12, innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = (y >= tip.offsetHeight + 18 ? y - tip.offsetHeight - 10
      : Math.min(innerHeight - tip.offsetHeight - 8, y + 18)) + "px";
  }

  figures.forEach(figure => {
    const target = e => e.target.closest(".sp-case,.sp-bar");
    figure.querySelectorAll(".sp-panel,.sp-runtime-chart").forEach(plot => {
      plot.querySelectorAll(".sp-case,.sp-bar").forEach((el, i) => { el.tabIndex = i === 0 ? 0 : -1; });
    });
    figure.addEventListener("pointerover", e => {
      if (e.pointerType === "mouse" && !pinned && target(e)) show(target(e), e);
    });
    figure.addEventListener("pointerout", e => {
      if (!pinned && target(e) && !target(e).contains(e.relatedTarget)) hide();
    });
    figure.addEventListener("focusin", e => {
      const el = target(e);
      if (!el) return;
      el.closest(".sp-panel,.sp-runtime-chart").querySelector('[tabindex="0"].sp-case,[tabindex="0"].sp-bar').tabIndex = -1;
      el.tabIndex = 0;
      show(el);
    });
    figure.addEventListener("focusout", e => { if (target(e)) hide(); });
    figure.addEventListener("click", e => {
      const el = target(e);
      if (!el) return;
      if (pinned && selected === el) { hide(); return; }
      show(el, e.detail ? e : null);
      pinned = true;
    });
    figure.addEventListener("keydown", e => {
      if (!target(e)) return;
      const el = target(e), cells = [...el.closest(".sp-panel,.sp-runtime-chart").querySelectorAll(".sp-case,.sp-bar")];
      const i = cells.indexOf(el), step = el.classList.contains("sp-case") ? 4 : 8;
      const deltas = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-step, ArrowDown:step};
      if (!(e.key in deltas)) return;
      e.preventDefault();
      const next = cells[Math.max(0, Math.min(cells.length - 1, i + deltas[e.key]))];
      next.focus();
    });
  });
  document.addEventListener("pointerdown", e => { if (!e.target.closest(".sp-case,.sp-bar")) hide(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });
  window.addEventListener("resize", hide);
  window.addEventListener("scroll", hide, {passive:true, capture:true});
  const scrollers = [...document.querySelectorAll(".sp-pan")];
  scrollers.forEach(el => el.addEventListener("scroll", () => {
    scrollers.forEach(other => { if (other.scrollLeft !== el.scrollLeft) other.scrollLeft = el.scrollLeft; });
  }, {passive:true}));
})();
