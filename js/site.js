// Shared by every page: motion setting, menu, year, contact links.
(() => {
  "use strict";

  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new Set();
  const KEY = "kyzbac-motion";

  function stored() {
    try { return localStorage.getItem(KEY); } catch { return null; }
  }

  const motion = {
    on: stored() ? stored() === "on" : !reduced.matches,
    get chosen() { return stored() === "on"; },
    subscribe(listener) { listeners.add(listener); },
    set(value, remember = true) {
      motion.on = value;
      if (remember) try { localStorage.setItem(KEY, value ? "on" : "off"); } catch { /* storage can be blocked */ }
      apply();
      listeners.forEach((listener) => listener(value));
    }
  };
  window.SiteMotion = motion;

  const toggles = document.querySelectorAll("[data-motion-toggle]");
  function apply() {
    root.classList.toggle("is-calm", !motion.on);
    toggles.forEach((button) => {
      button.hidden = false;
      button.textContent = motion.on ? "Pause motion" : "Play motion";
    });
  }
  apply();
  toggles.forEach((button) => button.addEventListener("click", () => motion.set(!motion.on)));
  reduced.addEventListener("change", () => { if (!stored()) motion.set(!reduced.matches, false); });

  const menuButton = document.querySelector(".menu-button");
  const nav = document.querySelector(".site-nav");
  function setMenu(open) {
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.textContent = open ? "Close" : "Menu";
    nav.classList.toggle("is-open", open);
  }
  if (menuButton && nav) {
    menuButton.addEventListener("click", () => setMenu(menuButton.getAttribute("aria-expanded") !== "true"));
    nav.addEventListener("click", (event) => { if (event.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !nav.classList.contains("is-open")) return;
      setMenu(false);
      menuButton.focus();
    });
    document.addEventListener("click", (event) => { if (!event.target.closest(".site-header")) setMenu(false); });
  }

  document.querySelectorAll("[data-year]").forEach((node) => { node.textContent = new Date().getFullYear(); });

  const isLink = (value) => typeof value === "string" && /^https:\/\//i.test(value) && !/YOUR_|REPLACE_/.test(value);
  const config = window.SITE_CONFIG || {};
  const socials = (Array.isArray(config.socials) ? config.socials : []).filter((item) => item && isLink(item.url));
  const discord = socials.find((item) => String(item.label).toLowerCase() === "discord");

  document.querySelectorAll("#contact-link, #pricing-contact-link").forEach((link) => {
    if (discord) {
      link.href = discord.url;
    } else if (config.email && !/YOUR_/.test(config.email)) {
      link.href = `mailto:${config.email}`;
      link.removeAttribute("target");
      if (link.id === "contact-link") link.textContent = "Send me an email";
    }
  });

  const list = document.querySelector("#social-links");
  if (list && socials.length) {
    list.replaceChildren(...socials.map((item) => {
      const link = Object.assign(document.createElement("a"), { href: item.url, target: "_blank", rel: "noopener noreferrer", textContent: item.label });
      const row = document.createElement("li");
      row.append(link);
      return row;
    }));
  }

  /** Marks elements once they scroll into view. */
  window.revealOnScroll = (elements) => {
    const watcher = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      watcher.unobserve(entry.target);
    }), { rootMargin: "0px 0px -12% 0px" });
    elements.forEach((element) => watcher.observe(element));
  };
})();
