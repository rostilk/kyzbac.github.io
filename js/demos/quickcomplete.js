// Type a module name, get its full path and the lines that load it.

const TREE = [
  { name: "ReplicatedStorage", kind: "service", children: [
    { name: "Modules", kind: "folder", children: [
      { name: "Combat", kind: "folder", children: [{ name: "Hitbox", kind: "module" }, { name: "ComboState", kind: "module" }] },
      { name: "Items", kind: "folder", children: [{ name: "ItemInfo", kind: "module" }, { name: "Hotbar", kind: "module" }] },
      { name: "Signal", kind: "module" }
    ] }
  ] },
  { name: "ServerScriptService", kind: "service", children: [
    { name: "Main", kind: "script" },
    { name: "Services", kind: "folder", children: [{ name: "DataService", kind: "module" }, { name: "DungeonService", kind: "module" }, { name: "NpcService", kind: "module" }] }
  ] },
  { name: "ServerStorage", kind: "service", children: [{ name: "RoomTemplates", kind: "module" }] }
];

const MODULES = [];
(function walk(nodes, path) {
  nodes.forEach((node) => {
    node.path = [...path, node.name];
    if (node.kind === "module") MODULES.push(node);
    if (node.children) walk(node.children, node.path);
  });
})(TREE, []);

const ICONS = {
  service: '<path d="M3 6 12 2l9 4v12l-9 4-9-4z" fill="#5b93ff"/><path d="M12 2v20M3 6l9 4 9-4" stroke="#111c33" stroke-width="1.6" fill="none"/>',
  folder: '<path d="M2 5h8l2 3h10v12H2z" fill="#ffcb2e" stroke="#111c33" stroke-width="1.6"/>',
  module: '<path d="M4 3h16v18H4z" fill="#b78bff" stroke="#111c33" stroke-width="1.6"/><path d="M8 9h8M8 13h8M8 17h5" stroke="#111c33" stroke-width="1.8"/>',
  script: '<path d="M4 3h16v18H4z" fill="#fff" stroke="#111c33" stroke-width="1.6"/><path d="M8 9h8M8 13h8M8 17h5" stroke="#111c33" stroke-width="1.8"/>'
};
const icon = (kind) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind]}</svg>`;
const safe = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Letters must appear in order. Starts of words score higher. */
function score(name, query) {
  const text = name.toLowerCase();
  const at = text.indexOf(query);
  if (at === 0) return 100 - name.length;
  if (at > 0) return (/[A-Z]/.test(name[at]) ? 80 : 60) - name.length;
  let from = 0;
  for (const letter of query) {
    from = text.indexOf(letter, from) + 1;
    if (!from) return -1;
  }
  return 20 - name.length;
}

function mark(name, query) {
  const at = name.toLowerCase().indexOf(query);
  if (at < 0 || !query) return safe(name);
  return `${safe(name.slice(0, at))}<mark>${safe(name.slice(at, at + query.length))}</mark>${safe(name.slice(at + query.length))}`;
}

const paint = {
  service: (name) => `<span class="c-key">local</span> ${name} = game:<span class="c-fn">GetService</span>(<wbr><span class="c-str">"${name}"</span>)`,
  module: (node) => `<span class="c-key">local</span> ${node.name} = <span class="c-fn">require</span>(${node.path.join(".<wbr>")})`
};

export function mount(stage) {
  const list = (nodes) => `<ul>${nodes.map((node) => `<li><span class="tree-row" data-path="${node.path.join(".")}">${icon(node.kind)}${node.name}</span>${node.children ? list(node.children) : ""}</li>`).join("")}</ul>`;
  stage.innerHTML = `
    <div class="tree" role="group" aria-label="Example game tree"><p>Explorer</p>${list(TREE)}</div>
    <div class="editor">
      <p>Main</p>
      <ol class="code" aria-label="Script"></ol>
      <div class="code-entry">
        <input type="text" role="combobox" aria-label="Module name" aria-expanded="false" aria-controls="qc-options" aria-autocomplete="list" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Type a module name">
        <ul class="code-options" id="qc-options" role="listbox" aria-label="Modules" hidden></ul>
      </div>
      <div class="code-tools"><span>Try</span><button class="tool" type="button" data-try="hit">hit</button><button class="tool" type="button" data-try="serv">serv</button><button class="tool" type="button" data-try="it">it</button><button class="link-button" type="button" data-clear>Clear script</button></div>
      <p class="visually-hidden" role="status"></p>
    </div>`;
  const code = stage.querySelector(".code");
  const input = stage.querySelector("input");
  const options = stage.querySelector(".code-options");
  const status = stage.querySelector("[role=status]");
  const rows = [...stage.querySelectorAll(".tree-row")];

  let services = [];
  let required = [];
  let matches = [];
  let active = 0;
  let fresh = [];

  function drawCode() {
    const lines = [...services.map((name) => ({ key: name, html: paint.service(name) })), ...(services.length ? [{ key: "", html: "" }] : []), ...required.map((node) => ({ key: node.path.join("."), html: paint.module(node) }))];
    code.innerHTML = lines.map(({ key, html }) => `<li${key && fresh.includes(key) ? ' class="is-new"' : ""}><code>${html || "&nbsp;"}</code></li>`).join("");
    code.style.setProperty("--next", `"${lines.length + 1}"`);
    code.scrollTop = code.scrollHeight;
  }

  /** Lights the way from the service down to the module. */
  function trace(node) {
    rows.forEach((row) => {
      const on = Boolean(node) && node.path.join(".").startsWith(row.dataset.path) && node.path.includes(row.dataset.path.split(".").pop());
      row.classList.toggle("is-lit", on);
      row.parentElement.classList.toggle("is-open", on);
      row.classList.toggle("is-target", Boolean(node) && row.dataset.path === node.path.join("."));
    });
  }

  function search() {
    const query = input.value.trim().toLowerCase();
    matches = query ? MODULES.map((node) => ({ node, points: score(node.name, query) })).filter((m) => m.points >= 0).sort((a, b) => b.points - a.points).slice(0, 4).map((m) => m.node) : [];
    active = 0;
    options.innerHTML = matches.map((node, i) => `<li role="option" id="qc-${i}" data-index="${i}">${icon("module")}<span><b>${mark(node.name, query)}</b><small>${node.path.slice(0, -1).join(".")}</small></span></li>`).join("")
      || (query ? '<li class="is-empty">No module with that name</li>' : "");
    options.hidden = !query;
    input.setAttribute("aria-expanded", String(matches.length > 0));
    status.textContent = query ? `${matches.length} ${matches.length === 1 ? "match" : "matches"}` : "";
    highlight();
  }

  function highlight() {
    [...options.children].forEach((item, i) => { if (matches.length) item.setAttribute("aria-selected", String(i === active)); });
    if (matches.length) input.setAttribute("aria-activedescendant", `qc-${active}`);
    else input.removeAttribute("aria-activedescendant");
    trace(matches[active]);
  }

  function insert(node) {
    if (!node) return;
    const service = node.path[0];
    const path = node.path.join(".");
    fresh = [path];
    if (!services.includes(service)) { services = [...services, service].sort(); fresh.push(service); }
    if (!required.includes(node)) required = [...required, node].slice(-5);
    services = services.filter((name) => required.some((item) => item.path[0] === name));
    input.value = "";
    search();
    drawCode();
    trace(node);
    status.textContent = `${node.name} added from ${path}`;
  }

  input.addEventListener("input", search);
  input.addEventListener("keydown", (event) => {
    if (!matches.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      active = (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
      highlight();
    } else if (event.key === "Enter" || (event.key === "Tab" && !event.shiftKey)) {
      event.preventDefault();
      insert(matches[active]);
    } else if (event.key === "Escape") {
      input.value = "";
      search();
    }
  });
  options.addEventListener("pointermove", (event) => {
    const item = event.target.closest("[data-index]");
    if (item && Number(item.dataset.index) !== active) { active = Number(item.dataset.index); highlight(); }
  });
  options.addEventListener("pointerdown", (event) => event.preventDefault());
  options.addEventListener("click", (event) => {
    const item = event.target.closest("[data-index]");
    if (item) insert(matches[Number(item.dataset.index)]);
  });
  stage.querySelector(".code-tools").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.try) {
      input.value = button.dataset.try;
      search();
      input.focus({ preventScroll: true });
    } else {
      services = [];
      required = [];
      input.value = "";
      search();
      drawCode();
    }
  });

  /* One short example plays by itself, and stops as soon as the visitor does anything */

  let timer = 0;
  const abort = new AbortController();
  const stopExample = () => {
    clearTimeout(timer);
    watcher.disconnect();
    abort.abort();
  };
  ["pointerdown", "keydown", "focusin"].forEach((type) => stage.addEventListener(type, () => {
    if (input.value === "h" || input.value === "hi") { input.value = ""; search(); }
    stopExample();
  }, { signal: abort.signal, capture: true }));
  const watcher = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    const steps = ["h", "hi", "hit"];
    const next = () => {
      if (steps.length) {
        input.value = steps.shift();
        search();
        timer = setTimeout(next, steps.length ? 260 : 1100);
      } else {
        insert(matches[0]);
        abort.abort();
      }
    };
    timer = setTimeout(next, 900);
  }, { threshold: 0.6 });

  required = [MODULES.find((node) => node.name === "DataService")];
  services = ["ServerScriptService"];
  drawCode();
  if (window.SiteMotion?.on) watcher.observe(stage);

  return { destroy: stopExample };
}
