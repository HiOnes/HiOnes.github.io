"use strict";

function setupFilm() {
  const video = document.getElementById("paper-film");
  const start = document.getElementById("film-play");
  const chapters = Array.from(document.querySelectorAll(".chapters [data-seconds]"));
  let requestedTime = null;

  if (location.protocol === "file:" && "VTTCue" in window) {
    // Some browsers block external subtitle files when the HTML is opened locally.
    video.querySelector("track").remove();
    const track = video.addTextTrack("captions", "English", "en");
    const cues = JSON.parse(document.getElementById("local-captions").textContent);
    for (const [begin, end, text] of cues) track.addCue(new VTTCue(begin, end, text));
    track.mode = "disabled";
  }

  function play() {
    const playing = video.play();
    if (playing) playing.catch(() => { start.hidden = !video.paused; });
  }
  function seekRequestedChapter() {
    if (requestedTime !== null && video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      video.currentTime = requestedTime;
      requestedTime = null;
    }
  }
  start.hidden = false;
  start.addEventListener("click", play);
  video.addEventListener("play", () => { start.hidden = true; });
  video.addEventListener("ended", () => { start.hidden = false; });
  video.addEventListener("loadedmetadata", seekRequestedChapter);
  chapters.forEach(link => link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    requestedTime = Number(link.dataset.seconds);
    seekRequestedChapter();
    play();
  }));
  video.addEventListener("timeupdate", () => {
    chapters.forEach((link, index) => {
      const end = chapters[index + 1] ? Number(chapters[index + 1].dataset.seconds) : Infinity;
      if (video.currentTime >= Number(link.dataset.seconds) && video.currentTime < end) {
        link.setAttribute("aria-current", "true");
      } else link.removeAttribute("aria-current");
    });
  });
}

function setupDemoPlayback() {
  const players = Array.from(document.querySelectorAll("main video"));
  const demos = new Map(players.filter(video => video.hasAttribute("data-scroll-demo"))
    .map(video => [video, {visible: false, held: false, automaticPauses: 0, restart: false}]));

  function pausePlayer(video) {
    if (video.paused) return;
    const state = demos.get(video);
    if (state) state.automaticPauses++;
    video.pause();
  }

  function sharePlayback(a, b) {
    return a.dataset.playbackGroup && a.dataset.playbackGroup === b.dataset.playbackGroup;
  }

  for (const player of players) {
    player.addEventListener("play", () => {
      if (player.paused) return;
      const state = demos.get(player);
      if (state) state.held = false;
      for (const other of players) if (other !== player && !sharePlayback(player, other)) pausePlayer(other);
    });
  }
  if (!("IntersectionObserver" in window)) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const viewer = document.getElementById("figure-viewer");
  if (!reducedMotion.matches && !navigator.connection?.saveData) {
    const warmup = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting) continue;
        target.preload = "auto";
        warmup.unobserve(target);
      }
    }, {rootMargin: "400px 0px"});
    for (const video of demos.keys()) warmup.observe(video);
  }
  function update() {
    const obscured = document.hidden || viewer.open;
    for (const [video, state] of demos) {
      if (obscured || (!state.visible && document.fullscreenElement !== video && !video.webkitDisplayingFullscreen)) {
        pausePlayer(video);
      }
    }
    if (obscured || reducedMotion.matches) return;
    const playing = players.filter(player => !player.paused);
    for (const [video, state] of demos) {
      if (video.paused && state.visible && !video.hidden && !state.held && !video.error
          && (!video.ended || state.restart) && playing.every(other => sharePlayback(video, other))) {
        if (state.restart) {
          video.currentTime = 0;
          state.restart = false;
        }
        video.play().catch(() => {}); // Manual playback remains available in the caption.
        playing.push(video);
      }
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const state = demos.get(entry.target);
      if (!entry.isIntersecting) {
        if (state.visible && !state.held && entry.target.dataset.scrollDemo === "replay") state.restart = true;
        state.visible = false;
      } else if (entry.intersectionRatio >= 0.45) state.visible = true;
    }
    update();
  }, {threshold: [0, 0.45]});
  for (const [video, state] of demos) {
    video.addEventListener("ended", update);
    video.addEventListener("pause", () => {
      if (state.automaticPauses > 0) state.automaticPauses--;
      else if (!video.ended && state.visible && !document.hidden) state.held = true;
    });
    observer.observe(video);
  }
  document.addEventListener("visibilitychange", update);
  new MutationObserver(update).observe(viewer, {attributes: true, attributeFilter: ["open"]});
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) for (const video of demos.keys()) pausePlayer(video);
    else update();
  });
}

function setupFigureAnimation(button) {
  const video = document.getElementById(button.getAttribute("aria-controls"));
  if (!video || video.error) return;
  button.hidden = false;
  video.controls = false;
  const staticButton = button.closest("figure").querySelector(".figure-static");
  const media = button.dataset.mediaLabel || "animation";
  function updateLabel() {
    const action = video.hidden || video.ended ? "Replay" : video.paused ? "Play" : "Pause";
    button.textContent = action + " " + media;
  }
  if (staticButton) {
    staticButton.hidden = false;
    staticButton.addEventListener("click", () => {
      video.hidden = true;
      video.pause();
      video.classList.remove("has-frame");
      updateLabel();
    });
  }
  video.addEventListener("playing", () => {
    video.classList.add("has-frame");
    updateLabel();
  });
  video.addEventListener("pause", updateLabel);
  video.addEventListener("ended", updateLabel);
  video.addEventListener("error", () => {
    video.classList.remove("has-frame");
    button.hidden = true;
  });
  button.addEventListener("click", () => {
    if (video.hidden) {
      video.currentTime = 0;
      video.hidden = false;
    }
    if (video.paused) video.play().catch(updateLabel);
    else video.pause();
  });
}

function recoveryDrawing(plot) {
  const clips = Array.from(plot.querySelectorAll("[data-sweep]"));
  const whiskers = Array.from(plot.querySelectorAll("[data-random-index]"));
  const temporal = plot.id === "temporal-recovery";
  return t => {
    const sweepEnd = .66;
    // Give the first five physical frames extra reading time in both temporal panels.
    const progress = temporal
      ? (t < .35 ? (t / .35) * 5 / 41 : (5 + 36 * (t - .35) / .65) / 41)
      : Math.min(1, t / sweepEnd);
    for (const clip of clips) clip.setAttribute("width", Number(clip.dataset.sweep) * progress);
    const methodProgress = ((t - sweepEnd) / (1 - sweepEnd)) * 5;
    for (const item of whiskers) {
      item.style.opacity = Math.max(0, Math.min(1, methodProgress - Number(item.dataset.randomIndex)));
    }
  };
}

function ablationDrawing(plot) {
  const stages = Array.from(plot.querySelectorAll("[data-start]"), el => {
    const begin = Number(el.dataset.start), end = Number(el.dataset.end);
    const direction = el.dataset.reveal;
    const span = direction ? Number(el.getAttribute(direction === "up" ? "height" : "width")) : 0;
    const bottom = direction === "up" ? Number(el.getAttribute("y")) + span : 0;
    return t => {
      const p = Math.max(0, Math.min(1, (t - begin) / (end - begin)));
      if (direction === "up") {
        el.setAttribute("y", bottom - span * p);
        el.setAttribute("height", span * p);
      } else if (direction === "right") {
        el.setAttribute("width", span * p);
      } else {
        el.style.opacity = p;
      }
    };
  });
  return t => stages.forEach(draw => draw(t));
}

function setupPlotAnimation(button) {
  const plot = document.getElementById(button.getAttribute("aria-controls"));
  const duration = {"initialization-sensitivity": 2400, "temporal-recovery": 3000,
                    "memory-ablation": 900, "trajectory-ablation": 2100}[plot.id];
  const render = plot.querySelector("[data-start]") ? ablationDrawing(plot) : recoveryDrawing(plot);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let elapsed = duration, start = 0, request = 0, visible = false, held = false;
  function draw() { render(elapsed / duration); }
  function label() {
    button.textContent = request ? "Pause animation" : elapsed >= duration ? "Replay animation" : "Play animation";
  }
  function pause() {
    cancelAnimationFrame(request);
    request = 0;
    label();
  }
  function tick(now) {
    elapsed = Math.max(0, Math.min(duration, now - start));
    draw();
    if (elapsed < duration) request = requestAnimationFrame(tick);
    else pause();
  }
  function play(restart) {
    cancelAnimationFrame(request);
    if (restart) elapsed = 0;
    start = performance.now() - elapsed;
    draw();
    request = requestAnimationFrame(tick);
    label();
  }
  button.hidden = false;
  button.addEventListener("click", () => {
    held = Boolean(request);
    if (held) pause();
    else play(elapsed >= duration);
  });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        visible = false;
        pause();
      } else if (!visible && entry.intersectionRatio >= .4) {
        visible = true;
        if (!held && !reduced.matches && !document.hidden) play(true);
      }
    }, {threshold: [0,.4]});
    observer.observe(plot);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    else if (visible && !held && !reduced.matches && elapsed < duration) play(false);
  });
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      elapsed = duration;
      draw();
      pause();
    } else if (visible && !held && !document.hidden) play(true);
  });
}

function setupChartEntrances() {
  if (!("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      // Keep the animation armed for the next visit only after the whole plot leaves.
      if (!entry.isIntersecting) entry.target.dataset.chartEntrance = "waiting";
      else if (entry.intersectionRatio >= 0.2) entry.target.dataset.chartEntrance = "playing";
    }
  }, {threshold: [0, 0.2]});
  for (const chart of document.querySelectorAll(".bm-chart, .sg-runtime-panel")) {
    chart.dataset.chartEntrance = "waiting";
    observer.observe(chart);
  }
}

function setupFigures() {
  const dialog = document.getElementById("figure-viewer");
  if (!dialog.showModal) return;
  const image = document.getElementById("viewer-image");
  const surface = dialog.querySelector(".viewer-scroll");
  const zoom = document.getElementById("figure-zoom");
  let opener = null;
  image.addEventListener("load", () => {
    surface.style.setProperty("--zoom-width", Math.min(2300, image.naturalWidth) + "px");
  });
  function setScale(large) {
    surface.classList.toggle("zoomed", large);
    zoom.setAttribute("aria-pressed", String(large));
    zoom.textContent = large ? "Fit figure" : "Zoom in";
    surface.scrollTo(0, 0);
  }
  document.querySelectorAll("[data-figure]").forEach(link => link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    opener = link;
    document.getElementById("figure-name").textContent = link.dataset.figure;
    const preview = link.closest("figure").querySelector(".figure-image img, .figure-image svg");
    image.src = link.href;
    image.alt = link.dataset.figureAlt || preview?.getAttribute("alt") || preview?.getAttribute("aria-label") || link.dataset.figure;
    setScale(false);
    dialog.showModal();
    document.getElementById("figure-close").focus({preventScroll: true});
  }));
  zoom.addEventListener("click", () => setScale(!surface.classList.contains("zoomed")));
  document.getElementById("figure-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    image.removeAttribute("src");
    if (opener) opener.focus({preventScroll: true});
  });
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
}

function setupGuidance() {
  const controls = document.querySelector(".guidance-controls");
  const buttons = Array.from(controls.querySelectorAll("button"));
  const tables = Array.from(document.getElementById("guidance-tables").children);
  function show(index) {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    tables.forEach((table, i) => { table.hidden = i !== index; });
  }
  controls.hidden = false;
  buttons.forEach((button, index) => button.addEventListener("click", () => show(index)));
  show(0);
}

function setupNavigation() {
  const contents = document.querySelector(".contents");
  document.addEventListener("click", event => {
    if (!contents.contains(event.target) || event.target.closest(".contents-menu a")) contents.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && contents.open) {
      contents.open = false;
      contents.querySelector("summary").focus();
    }
  });
  const links = Array.from(document.querySelectorAll(".section-links a"));
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  let pending = false;
  function update() {
    let activeIndex = -1;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= 115) activeIndex = i; });
    links.forEach((link, i) => {
      if (i === activeIndex) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    pending = false;
  }
  window.addEventListener("scroll", () => {
    if (!pending) { pending = true; requestAnimationFrame(update); }
  }, {passive:true});
  update();
}

setupFilm();
document.querySelectorAll(".figure-play").forEach(setupFigureAnimation);
document.querySelectorAll(".plot-play").forEach(setupPlotAnimation);
setupDemoPlayback();
setupChartEntrances();
setupFigures();
setupGuidance();
setupNavigation();
