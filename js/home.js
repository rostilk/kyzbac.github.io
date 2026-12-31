// Home page: projects, filters, details dialog, 3D scenes loaded on demand.
(() => {
  "use strict";

  const projects = Array.isArray(window.PORTFOLIO_PROJECTS) ? window.PORTFOLIO_PROJECTS : [];
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const PALETTE = ["#ffcb2e", "#ff7a5c", "#176b78", "#86cf6a", "#ffb3c7", "#5b93ff"];
  const DEMO_TITLES = {
    quickcomplete: "Module autocomplete", combat: "Hit timing", dungeon: "Live generator",
    npc: "Guard with a state machine", customizer: "Character customizer", inventory: "Bag and hotbar"
  };
  const NEEDS_3D = ["combat", "dungeon", "npc", "customizer"];

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key in node && key !== "style") node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
  }

  const hasUrl = (value) => typeof value === "string" && value.trim() !== "" && !/YOUR_|REPLACE_/.test(value);
  const hasPreview = (project) => Boolean(project.preview && hasUrl(project.preview.url));
  const hasVideo = (project) => hasPreview(project) && project.preview.type !== "image";
  const colorOf = (project, index) => (/^#[0-9a-f]{6}$/i.test(project.color || "") ? project.color : PALETTE[index % PALETTE.length]);

  function isDark(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.2;
  }

  function streamableEmbed(url) {
    try {
      const parsed = new URL(url.trim());
      if (!/(^|\.)streamable\.com$/i.test(parsed.hostname)) return null;
      const parts = parsed.pathname.split("/").filter(Boolean);
      const id = parts[0] === "e" ? parts[1] : parts[0];
      return id ? `https://streamable.com/e/${encodeURIComponent(id)}?autoplay=1&muted=1` : null;
    } catch {
      return null;
    }
  }

  let gpu = null;
  /** Checks 3D support once. "weak" means the browser draws 3D on the processor, which is slow. */
  function getGpu() {
    if (gpu) return gpu;
    gpu = { has3D: false, weak: false };
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      if (gl) {
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        gpu = { has3D: true, weak: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name) && !window.SiteMotion.chosen };
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    } catch { /* no 3D */ }
    window.SiteGpu = gpu;
    // Scenes then stand still until someone uses them. The "Play motion" button overrules this.
    if (gpu.weak) window.SiteMotion.set(false, false);
    return gpu;
  }

  /* Sections */

  function buildStage(project) {
    const note = (text) => el("p", { class: "stage-note" }, text);
    if (project.demo && DEMO_TITLES[project.demo]) {
      const stage = el("div", { class: `stage stage-${project.demo}` });
      stage.dataset.demo = project.demo;
      return el("div", { class: "stage-frame" }, stage, note(`${DEMO_TITLES[project.demo]}. Web demo, not Roblox footage.`));
    }
    if (hasUrl(project.model)) {
      const stage = el("div", { class: "stage stage-model" });
      stage.dataset.model = project.model;
      return el("div", { class: "stage-frame" }, stage, note("3D model. Drag to turn it."));
    }
    if (!hasPreview(project)) return null;
    if (project.preview.type === "image") {
      const image = el("img", { class: "stage-image", src: project.preview.url, alt: `${project.title} preview`, loading: "lazy" });
      image.addEventListener("error", () => image.closest(".stage-frame").remove());
      return el("div", { class: "stage-frame" }, image);
    }
    const play = el("button", { class: "stage-video", type: "button", "aria-label": `Watch the ${project.title} video` });
    play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>';
    play.addEventListener("click", () => openDialog(project));
    return el("div", { class: "stage-frame" }, play);
  }

  function buildSection(project, index) {
    const color = colorOf(project, index);
    const stage = buildStage(project);
    const details = el("button", { class: hasVideo(project) ? "btn" : "btn btn-ink", type: "button" }, hasVideo(project) ? "Watch video" : "Details");
    details.setAttribute("aria-haspopup", "dialog");
    details.append(el("span", { class: "visually-hidden" }, ` for ${project.title}`));
    details.addEventListener("click", () => openDialog(project));
    const link = hasUrl(project.projectUrl)
      ? el("a", { class: "btn btn-ink", href: project.projectUrl, target: "_blank", rel: "noopener noreferrer" }, "Open project page")
      : null;
    const section = el("article", { class: `stratum${isDark(color) ? " is-dark" : ""}${stage ? "" : " is-plain"}`, id: project.id, "aria-labelledby": `${project.id}-title` },
      el("div", { class: "wrap stratum-grid" },
        el("div", { class: "stratum-copy" },
          el("h3", { id: `${project.id}-title` }, project.title),
          el("p", { class: "stratum-kind" }, project.subtitle || ""),
          el("p", {}, project.description || ""),
          project.contribution ? el("p", { class: "stratum-role" }, el("strong", {}, "My part: "), project.contribution) : null,
          el("div", { class: "actions" }, details, link)),
        stage));
    section.dataset.category = project.category || "systems";
    section.style.setProperty("--c", color);
    return section;
  }

  const list = $("#project-list");
  const sections = projects.map(buildSection);
  if (list && sections.length) list.replaceChildren(...sections);

  function layoutSections() {
    let shown = 0;
    sections.forEach((section) => {
      if (section.hidden) return;
      section.classList.toggle("is-flipped", shown % 2 === 1);
      section.classList.toggle("is-first", shown === 0);
      shown += 1;
    });
    return shown;
  }
  layoutSections();

  /** Still picture for places where the 3D version is not running yet, or cannot run. */
  function blockPicture(className, name) {
    const canvas = el("canvas", { class: className, "aria-hidden": "true" });
    new ResizeObserver(() => window.Iso.picture(canvas, name)).observe(canvas);
    return canvas;
  }

  /* Hero links follow the project list */

  const heroRooms = $("#hero-rooms");
  const roomProjects = projects.slice(0, 6);
  if (heroRooms && roomProjects.length) {
    heroRooms.replaceChildren(...roomProjects.map((project, index) => {
      const link = el("a", { class: "room", href: `#${project.id}` }, blockPicture("room-art", project.demo || "modules"), el("span", {}, project.title));
      link.style.setProperty("--c", colorOf(project, index));
      return el("li", {}, link);
    }));
    heroRooms.addEventListener("click", (event) => {
      if (event.target.closest("a")) setFilter("all");
    });
  }

  $(".hero-copy")?.append(blockPicture("hero-art", "build"));

  /* Filters */

  const filters = $("#filters");
  const status = $("#filter-status");
  function setFilter(name, announce = false) {
    if (!filters) return;
    filters.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.filter === name)));
    sections.forEach((section) => { section.hidden = name !== "all" && section.dataset.category !== name; });
    const count = layoutSections();
    if (announce) status.textContent = count === 1 ? "1 project shown" : `${count} projects shown`;
  }
  if (filters && projects.length) {
    filters.hidden = false;
    filters.querySelectorAll("button").forEach((button) => {
      const name = button.dataset.filter;
      const count = name === "all" ? projects.length : projects.filter((project) => project.category === name).length;
      button.append(el("span", {}, String(count)));
      if (!count) button.hidden = true;
      button.addEventListener("click", () => setFilter(name, true));
    });
  }

  /* Details dialog */

  const dialog = $("#project-dialog");
  const media = $("#dialog-media");

  function openDialog(project) {
    $("#dialog-title").textContent = project.title;
    $("#dialog-kind").textContent = project.subtitle || "";
    $("#dialog-description").textContent = project.description || "";
    $("#dialog-role").textContent = project.contribution || "";
    $("#dialog-tags").textContent = (project.tags || []).join(", ");
    const link = $("#dialog-link");
    link.hidden = !hasUrl(project.projectUrl);
    if (link.hidden) link.removeAttribute("href");
    else Object.assign(link, { href: project.projectUrl, target: "_blank", rel: "noopener noreferrer" });

    media.replaceChildren();
    const embed = hasVideo(project) ? streamableEmbed(project.preview.url) : null;
    if (embed) {
      media.append(el("iframe", { src: embed, title: `${project.title} video`, allow: "autoplay; fullscreen; picture-in-picture", allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" }));
    } else if (hasPreview(project) && project.preview.type === "image") {
      media.append(el("img", { src: project.preview.url, alt: `${project.title} preview` }));
    }
    media.hidden = !media.childElementCount;
    dialog.showModal();
    document.documentElement.classList.add("has-dialog");
  }

  if (dialog) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog || event.target.closest("[data-close]")) dialog.close();
    });
    dialog.addEventListener("close", () => {
      media.replaceChildren();
      document.documentElement.classList.remove("has-dialog");
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const items = [...dialog.querySelectorAll("button, a[href], iframe")].filter((node) => node.offsetParent);
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  }

  /* Demos start near the screen and are removed again far away from it */

  const running = new Map();

  function fallback(stage, project) {
    stage.classList.add("is-off");
    if (stage.dataset.demo === "dungeon") {
      import("./demos/dungeon-flat.js").then((module) => module.mount(stage));
      return;
    }
    stage.replaceChildren(blockPicture("off-art", stage.dataset.demo || "modules"), el("p", {}, "This demo needs 3D graphics (WebGL), and this browser has it turned off."),
      hasVideo(project) ? el("p", {}, "The video shows the real system.") : "");
  }

  async function start(stage) {
    if (running.has(stage)) return;
    const project = projects.find((item) => item.id === stage.closest(".stratum").id);
    const name = stage.dataset.demo;
    const { has3D } = getGpu();
    if (!has3D && (NEEDS_3D.includes(name) || stage.dataset.model)) {
      running.set(stage, null);
      fallback(stage, project);
      return;
    }
    running.set(stage, null);
    try {
      const module = await import(name ? `./demos/${name}.js` : "./3d/model-viewer.js");
      if (!running.has(stage)) return;
      running.set(stage, module.mount(stage, { project, has3D, color: getComputedStyle(stage).getPropertyValue("--c").trim() }));
      stage.classList.add("is-ready");
      stage.style.minHeight = "";
    } catch (error) {
      console.error(`Demo "${name || stage.dataset.model}" could not start:`, error);
      fallback(stage, project);
    }
  }

  function stop(stage) {
    const demo = running.get(stage);
    if (!demo || stage.contains(document.activeElement)) return;
    stage.style.minHeight = `${stage.offsetHeight}px`;
    demo.destroy();
    running.delete(stage);
    stage.classList.remove("is-ready");
    stage.replaceChildren();
  }

  const stages = document.querySelectorAll("[data-demo], [data-model]");
  const near = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting) start(entry.target);
  }), { rootMargin: "600px 0px" });
  const far = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) stop(entry.target);
  }), { rootMargin: "1800px 0px" });
  stages.forEach((stage) => { near.observe(stage); far.observe(stage); });

  /* Opening scene */

  function startHero() {
    const host = $("#hero-scene");
    if (!host || !getGpu().has3D) return;
    const links = [...document.querySelectorAll("#hero-rooms .room")];
    import("./3d/hero.js").then(({ mountHero }) => {
      const scene = mountHero({
        host,
        ground: $("#hero-ground"),
        rooms: links.map((element, i) => ({ element, demo: roomProjects[i]?.demo, color: colorOf(roomProjects[i] || {}, i) })),
        onReady: () => $(".hero").classList.add("is-live")
      });
      const group = $("#hero-switch");
      group.hidden = false;
      group.addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        group.querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
        const covered = button.dataset.cover === "1";
        $(".hero").classList.toggle("is-covered", covered);
        scene.cover(covered);
      });
    }).catch((error) => console.error("The opening scene could not start:", error));
  }
  // Text first. The scene starts once the page is idle, or on the first move when there is no graphics chip.
  function planHero() {
    const { has3D, weak } = getGpu();
    if (!has3D) return;
    if (!weak) { startHero(); return; }
    const events = ["pointermove", "pointerdown", "touchstart", "keydown", "scroll"];
    const begin = () => {
      events.forEach((type) => removeEventListener(type, begin));
      startHero();
    };
    events.forEach((type) => addEventListener(type, begin, { passive: true }));
  }
  const whenIdle = window.requestIdleCallback || ((run) => setTimeout(run, 200));
  if (document.readyState === "complete") whenIdle(planHero, { timeout: 1500 });
  else addEventListener("load", () => whenIdle(planHero, { timeout: 1500 }));

  /* Stack plates */

  const plates = document.querySelectorAll("#stack-art .plate");
  const rows = document.querySelectorAll("#stack-list li");
  const lift = (index) => {
    plates.forEach((plate) => plate.classList.toggle("is-lifted", plate.dataset.plate === index));
    rows.forEach((row) => row.classList.toggle("is-active", row.dataset.plate === index));
  };
  rows.forEach((row) => {
    row.addEventListener("pointerenter", () => lift(row.dataset.plate));
    row.addEventListener("click", () => lift(row.dataset.plate));
  });
  const rowWatcher = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting) lift(entry.target.dataset.plate);
  }), { rootMargin: "-45% 0px -45% 0px" });
  if (matchMedia("(hover: none)").matches) rows.forEach((row) => rowWatcher.observe(row));

  window.Iso?.setup();
  window.revealOnScroll([...document.querySelectorAll(".stratum, .stack-art")]);
  window.mountBuilder?.($("#builder"));

  // Sections and demos are built by script, so aim again until the visitor scrolls.
  const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target) {
    let free = false;
    const aim = () => { if (!free) target.scrollIntoView({ behavior: "instant" }); };
    ["wheel", "touchstart", "pointerdown", "keydown"].forEach((type) => addEventListener(type, () => { free = true; }, { once: true, passive: true }));
    setTimeout(() => { free = true; }, 4000);
    new ResizeObserver(aim).observe(document.body);
    aim();
  }
})();
