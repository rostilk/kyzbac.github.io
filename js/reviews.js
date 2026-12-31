// Reviews: rating summary, published reviews, Discord sign-in and the review form.
// Settings live in reviews-config.js.
(() => {
  "use strict";

  const config = window.REVIEWS_CONFIG || {};
  const base = (config.supabaseUrl || "").replace(/\/$/, "");
  const key = config.anonKey || "";
  const endpoint = `${base}/rest/v1/${encodeURIComponent(config.table || "portfolio_reviews")}`;
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) && key.length > 20 && !/YOUR_|REPLACE_/i.test(key + base);

  const $ = (selector) => document.querySelector(selector);
  const list = $("#reviews-list");
  const form = $("#review-form");
  const status = $("#review-form-status");
  const say = (text) => { if (status) status.textContent = text; };

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }

  /* Rating and list */

  const stars = (rating) => {
    const full = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return "★".repeat(full) + "☆".repeat(5 - full);
  };

  function starRow(rating) {
    const row = el("span", { className: "stars", textContent: stars(rating) });
    row.setAttribute("role", "img");
    row.setAttribute("aria-label", `${Number(rating)} out of 5 stars`);
    return row;
  }

  function showScore(reviews) {
    const box = $("#review-score");
    if (!box || !reviews.length) return;
    const average = (reviews.reduce((sum, review) => sum + Number(review.rating), 0) / reviews.length).toFixed(1);
    $("#rating-average").textContent = average;
    $("#rating-count").textContent = reviews.length === 1 ? "1 review" : `${reviews.length} reviews`;
    $("#rating-stars").textContent = stars(average);
    $("#rating-stars").setAttribute("aria-label", `${average} out of 5 stars`);
    box.hidden = false;
  }

  /** Only pictures from Discord's own image server are shown. */
  function safeAvatar(value) {
    try {
      const url = new URL(value);
      const known = url.pathname.startsWith("/avatars/") || url.pathname.startsWith("/embed/avatars/");
      return url.protocol === "https:" && url.hostname === "cdn.discordapp.com" && known ? url.href : "";
    } catch {
      return "";
    }
  }

  function hashedAvatar(id, hash) {
    if (!/^\d{15,22}$/.test(id || "") || !/^[a-zA-Z0-9_]{1,128}$/.test(hash || "")) return "";
    return `https://cdn.discordapp.com/avatars/${id}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}?size=128`;
  }

  function avatarFor(review, name) {
    const letter = () => {
      const node = el("span", { className: "avatar", textContent: name.trim().charAt(0).toUpperCase() || "?" });
      node.setAttribute("aria-hidden", "true");
      return node;
    };
    // The saved hash comes first. Some older rows hold Discord's default picture as their URL.
    const src = hashedAvatar(String(review.discord_user_id || ""), String(review.discord_avatar_hash || "")) || safeAvatar(review.discord_avatar_url);
    if (!src) return letter();
    const image = el("img", { className: "avatar", alt: "", width: 42, height: 42, loading: "lazy", referrerPolicy: "no-referrer", src });
    image.addEventListener("error", () => image.replaceWith(letter()));
    return image;
  }

  function reviewCard(review) {
    const name = review.discord_global_name || review.discord_username || review.name || "Discord user";
    const date = new Date(review.created_at || NaN);
    const time = Number.isNaN(date.valueOf()) ? null
      : el("time", { dateTime: date.toISOString().slice(0, 10), textContent: new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(date) });
    const handle = review.discord_username ? `@${review.discord_username} on Discord` : review.discord_user_id ? "Discord account" : "";
    return el("article", { className: "review" },
      el("div", { className: "review-top" }, starRow(review.rating), time),
      el("blockquote", { textContent: review.message || "" }),
      el("div", { className: "review-author" }, avatarFor(review, name),
        el("span", {}, el("strong", { textContent: name }), handle && el("small", { textContent: handle }), review.project && el("small", { textContent: `Project: ${review.project}` }))));
  }

  function note(title, text) {
    list?.replaceChildren(el("div", { className: "reviews-note" }, el("strong", { textContent: title }), el("p", { textContent: text })));
  }

  async function loadReviews() {
    if (!configured) {
      note("Reviews are not available right now.", "Send me a message if you want to talk to past clients.");
      return;
    }
    try {
      const limit = Math.max(1, Math.min(Number(config.statsLimit) || 5000, 5000));
      const columns = "id,name,project,rating,message,created_at,discord_user_id,discord_username,discord_global_name,discord_avatar_hash,discord_avatar_url";
      const response = await fetch(`${endpoint}?select=${columns}&status=eq.approved&order=created_at.desc&limit=${limit}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store"
      });
      if (!response.ok) throw new Error(`Review service returned ${response.status}`);
      const reviews = await response.json();
      showScore(reviews);
      if (reviews.length) list?.replaceChildren(...reviews.slice(0, Number(config.publicLimit) || 8).map(reviewCard));
      else note("No reviews yet.", "If we worked together, yours can be the first.");
    } catch (error) {
      note("Reviews could not be loaded.", "Please try again in a moment.");
      console.warn("Reviews:", error.message);
    }
  }

  /* Discord sign-in */

  let client = null;
  let profile = null;

  function defaultAvatar(id) {
    try { return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`; } catch { return "https://cdn.discordapp.com/embed/avatars/0.png"; }
  }

  function readProfile(user, extra = []) {
    if (!user) return null;
    const identity = [...(user.identities || []), ...extra].find((item) => item?.provider === "discord");
    const meta = user.app_metadata || {};
    if (!identity && meta.provider !== "discord" && !(meta.providers || []).includes("discord")) return null;

    // The Discord fields can arrive on the identity or on the user, depending on the account's age.
    const data = { ...(user.user_metadata || {}), ...(identity?.identity_data || {}) };
    const id = String(identity?.provider_id || data.provider_id || data.id || data.sub || data.user_id || "");
    if (!/^\d{15,22}$/.test(id)) return null;
    const username = String(data.username || data.preferred_username || data.user_name || `discord-${id.slice(-6)}`);
    const name = String(data.global_name || data.globalName || data.display_name || data.name || data.full_name || username);
    const avatar = safeAvatar(data.avatar_url || data.picture) || hashedAvatar(id, String(data.avatar || data.avatar_hash || "")) || defaultAvatar(id);
    return { id, username, name, avatar };
  }

  function showProfile(next) {
    const changed = Boolean(profile) !== Boolean(next);
    profile = next;
    const fields = $("#review-form-fields");
    fields.disabled = fields.hidden = !profile;
    $("#review-discord-login").hidden = Boolean(profile);
    $("#review-discord-gate .small").hidden = Boolean(profile);
    $("#review-discord-profile").hidden = !profile;
    const picture = $("#review-discord-avatar");
    if (!profile) {
      picture.src = "./favicon.svg";
      if (changed) say("");
      return;
    }
    picture.src = profile.avatar;
    $("#review-discord-name").textContent = profile.name;
    $("#review-discord-username").textContent = `@${profile.username}`;
    $("#review-discord-id").textContent = `ID ${profile.id}`;
    if (changed) say("Discord is connected. Your name and avatar will be shown with the review.");
  }

  async function refreshProfile() {
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!data.session) { showProfile(null); return; }
      let { user } = data.session;
      const fresh = await client.auth.getUser(data.session.access_token);
      if (!fresh.error && fresh.data?.user) user = fresh.data.user;
      let extra = [];
      if (!(user.identities || []).some((item) => item?.provider === "discord")) {
        const more = await client.auth.getUserIdentities();
        if (!more.error) extra = more.data?.identities || [];
      }
      showProfile(readProfile(user, extra));
      if (!profile) say("Discord did not send your profile. Please disconnect and try again.");
    } catch (error) {
      showProfile(null);
      say("Your Discord session could not be restored. Please connect again.");
      console.warn("Discord session:", error.message);
    }
  }

  function cleanAddress() {
    const url = new URL(location.href);
    ["code", "error", "error_description", "error_code", "state"].forEach((name) => url.searchParams.delete(name));
    history.replaceState({}, "", url.pathname + url.search + url.hash);
  }

  /** Discord sends people back to this page with a one-time code in the address. */
  async function finishSignIn() {
    const params = new URL(location.href).searchParams;
    const problem = params.get("error_description") || params.get("error");
    const code = params.get("code");
    if (problem) {
      cleanAddress();
      say(params.get("error") === "access_denied" ? "Discord sign-in was cancelled." : `Discord sign-in failed: ${problem}`);
      return;
    }
    if (code) {
      say("Finishing Discord sign-in…");
      try {
        const { error } = await client.auth.exchangeCodeForSession(code);
        if (error) throw error;
      } catch (error) {
        cleanAddress();
        say("Discord sign-in did not finish. Please try again.");
        console.warn("Discord sign-in:", error.message);
        return;
      }
      cleanAddress();
    }
    await refreshProfile();
  }

  async function signIn() {
    const button = $("#review-discord-login");
    button.disabled = true;
    say("Opening Discord…");
    try {
      await start();
      const back = new URL(location.pathname, location.origin);
      back.hash = "reviews";
      const { error } = await client.auth.signInWithOAuth({ provider: "discord", options: { scopes: "identify", redirectTo: back.href } });
      if (error) throw error;
    } catch (error) {
      say("Discord sign-in could not start. Please try again.");
      console.warn("Discord sign-in:", error.message);
      button.disabled = false;
    }
  }

  async function signOut() {
    const button = $("#review-discord-logout");
    button.disabled = true;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      showProfile(null);
      $("#review-discord-login").disabled = false;
      $("#review-discord-login").focus();
    } catch (error) {
      say("Discord could not be disconnected. Please try again.");
      console.warn("Discord sign-out:", error.message);
    } finally {
      button.disabled = false;
    }
  }

  let starting = null;
  /** Loads the Supabase library the first time it is needed. */
  function start() {
    starting ||= new Promise((resolve, reject) => {
      const script = el("script", { src: "./lib/supabase/supabase.js", onload: resolve, onerror: () => reject(new Error("The sign-in library did not load.")) });
      document.head.append(script);
    }).then(async () => {
      client = window.supabase.createClient(base, key, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: "pkce" } });
      client.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION") return;
        if (!session) showProfile(null);
        // Supabase calls must not run inside this callback, so the refresh waits one step.
        else if (event === "SIGNED_IN" || event === "USER_UPDATED") setTimeout(refreshProfile, 0);
      });
      await finishSignIn();
    });
    starting.catch(() => { starting = null; });
    return starting;
  }

  /* Form */

  function setupStars() {
    const picker = $("#review-star-picker");
    const value = $("#review-rating");
    const buttons = [...picker.querySelectorAll("[data-rating]")];
    const pick = (rating) => {
      value.value = rating || "";
      buttons.forEach((button) => {
        const own = Number(button.dataset.rating);
        button.classList.toggle("is-selected", own <= rating);
        button.setAttribute("aria-pressed", String(own === rating));
      });
    };
    picker.addEventListener("click", (event) => {
      const button = event.target.closest("[data-rating]");
      if (button) pick(Number(button.dataset.rating));
    });
    picker.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = Math.max(1, Math.min(5, (Number(value.value) || 0) + step));
      pick(next);
      buttons[next - 1].focus();
    });
    return () => pick(0);
  }

  async function submit(event, clearStars) {
    event.preventDefault();
    if (form.elements.website.value) return;
    if (!profile) { say("Connect Discord before you send a review."); return; }
    const rating = Number($("#review-rating").value);
    if (!rating) {
      say("Please choose a star rating.");
      $("#review-star-picker button").focus();
      return;
    }
    if (!form.reportValidity()) return;

    const { data, error } = await client.auth.getSession();
    if (error || !data.session?.access_token) {
      showProfile(null);
      say("Your Discord session has ended. Please connect again.");
      return;
    }
    const button = form.querySelector("[type=submit]");
    button.disabled = true;
    say("Sending your review…");
    try {
      // Name and avatar are added by the database from the signed-in account, never by this page.
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ project: form.elements.project.value.trim(), rating, message: form.elements.message.value.trim(), status: "pending" })
      });
      if (!response.ok) throw new Error(await response.text() || `Review service returned ${response.status}`);
      form.reset();
      clearStars();
      say("Thank you. Your review was received and will appear here after approval.");
    } catch (problem) {
      say("Your review could not be sent. Please try again in a moment.");
      console.warn("Review form:", problem.message);
    } finally {
      button.disabled = false;
    }
  }

  function setupForm() {
    if (!configured) {
      $("#review-discord-login").disabled = true;
      say("The review form is closed for now.");
      return;
    }
    const clearStars = setupStars();
    form.addEventListener("submit", (event) => submit(event, clearStars));
    $("#review-discord-login").addEventListener("click", signIn);
    $("#review-discord-logout").addEventListener("click", signOut);

    const begin = () => start().catch((error) => console.warn("Discord sign-in:", error.message));
    if (/[?&](code|error)=/.test(location.search)) { begin(); return; }
    // A returning visitor may still be signed in, so check once the section is close.
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      begin();
    }, { rootMargin: "500px" });
    watcher.observe(form);
  }

  if (form) setupForm();
  loadReviews();
})();
