// Pricing page: services come from pricing-config.js
(() => {
  "use strict";

  const list = document.querySelector("#pricing-grid");
  const packages = Array.isArray(window.PRICING_CONFIG?.packages) ? window.PRICING_CONFIG.packages : [];
  const PICTURES = { feature: "feature", system: "system", tooling: "tooling" };

  const text = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = content || "";
    return node;
  };

  if (list && packages.length) {
    list.replaceChildren(...packages.map((item, index) => {
      const row = document.createElement("li");
      row.className = "price";

      const art = document.createElement("canvas");
      art.className = "iso";
      art.dataset.iso = PICTURES[item.id] || Object.values(PICTURES)[index % 3];
      art.width = 230;
      art.height = 200;
      art.setAttribute("aria-hidden", "true");

      const main = document.createElement("div");
      main.append(text("h2", "", item.name), text("p", "price-summary", item.summary), text("p", "price-details", item.details));

      const includes = document.createElement("ul");
      includes.className = "price-includes";
      includes.append(...(item.includes || []).map((entry) => text("li", "", entry)));

      const buy = document.createElement("div");
      buy.className = "price-buy";
      const amount = text("p", "price-amount", "");
      const priced = /\d/.test(item.price || "");
      if (priced) amount.append(text("small", "", window.PRICING_CONFIG.currency ? `From, in ${window.PRICING_CONFIG.currency}` : "From"));
      amount.append(item.price || "Custom quote");
      const button = text("a", `btn${item.featured ? "" : " btn-ink"}`, "Discuss this");
      button.href = "#pricing-contact";
      button.append(text("span", "visually-hidden", `: ${item.name}`));
      buy.append(amount, button);

      row.append(art, main, includes, buy);
      return row;
    }));
  }

  window.Iso?.setup();
})();
