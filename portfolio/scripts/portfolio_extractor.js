(() => {
  /***********************
   * Helpers
   ***********************/
  const tr = (s) => (s || "")
    .replace(/\u00A0|\u2007|\u2009|\u202F/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Parse "R 1 234.56", "ZAR 1 234.56", "$ 123.45", "£ 2.64", "€ 0.67"
  const parseMoney = (s) => {
    if (!s) return null;
    const t = tr(s);
    const m = t.match(/^(R|ZAR|\$|£|€)\s*([-]?[0-9][0-9\s.,]*)$/i) ||
              t.match(/(?:^|\s)(R|ZAR|\$|£|€)\s*([-]?[0-9][0-9\s.,]*)/i);
    if (!m) return null;
    const sym = m[1]?.toUpperCase?.() || "";
    const digits = (m[2] || "").replace(/[,\s]/g, "");
    const n = Number(digits.replace(/(?<=\d)\.(?=\d{3}\b)/g, "")); // tolerate dot as thousand sep
    if (Number.isNaN(n)) return null;
    const currency = (sym === "R" || sym === "ZAR") ? "ZAR"
                     : sym === "$" ? "$"
                     : sym === "£" ? "GBP"
                     : sym === "€" ? "EUR"
                     : sym;
    return { currency, amount: n };
  };

  const parsePercent = (s) => {
    if (!s) return null;
    const m = tr(s).match(/(-?\+?\s*\d+(?:\.\d+)?)\s*%/);
    return m ? Number(m[1].replace(/\s+/g, "")) : null;
  };

  // Resolve "$" to USD/AUD using account name suffix if present
  const resolveDollarCode = (currency, accountName) => {
    if (currency !== "$") return currency;
    const name = (accountName || "").toUpperCase();
    if (/\bUSD\b/.test(name)) return "USD";
    if (/\bAUD\b/.test(name)) return "AUD";
    return "USD";
  };

  // Collect all money tokens from nodes (supports stacked amounts)
  const pickAllCurrencies = (root, selectorList) => {
    const els = [];
    selectorList.forEach(sel => els.push(...root.querySelectorAll(sel)));
    const arr = [];
    for (const el of els) {
      const txt = tr(el.textContent);
      if (!txt) continue;
      // Split in case multiple amounts are concatenated
      for (const line of txt.split(/(?=\b(?:R|ZAR|\$|£|€)\b)/)) {
        const mm = parseMoney(tr(line));
        if (mm) arr.push(mm);
      }
    }
    return arr;
  };

  const uniqByCurrency = (list, accountName) => {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const code = resolveDollarCode(item.currency, accountName);
      if (!seen.has(code)) {
        seen.add(code);
        out.push({ currency: code, amount: item.amount });
      }
    }
    return out;
  };

  const getSectionTitleForDesktopCard = (card) => {
    const sec = card.closest("section.isDesktop");
    const header = sec && sec.querySelector(
      ".ff-questrial.fw-400.fs-20.lh-28.theme-color.hr.pb-1.mt-3.d-flex.align-items-center"
    );
    return tr(header?.textContent || "");
  };

  /***********************
   * Desktop extractor
   ***********************/
  function extractDesktopCardsRaw() {
    const cards = Array.from(document.querySelectorAll(".row-grid-3.investment-account-card"));
    return cards.map(card => {
      const section = getSectionTitleForDesktopCard(card); // e.g., "Equities", "Retire", ...
      // Account name (exclude inline flag <img>)
      const nameEl = card.querySelector(".name-grid .ff-questrial.fw-400.fs-18.lh-28.theme-color");
      const accountName = tr(
        nameEl?.childNodes
          ? Array.from(nameEl.childNodes)
              .map(n => (n.nodeType === Node.TEXT_NODE ? n.nodeValue : " "))
              .join("")
          : nameEl?.textContent
      );
      // Account ID
      const idEl = card.querySelector(".name-grid .ff-open-sans.fw-400.fs-12.lh-20.theme-secondary-color.d-flex > span");
      const accountId = tr(idEl?.textContent);

      // CURRENT VALUE (beneath the "CURRENT VALUE" label)
      const cvRoot = card.querySelector(".current-value-wrap");
      const cvValues = cvRoot ? pickAllCurrencies(cvRoot, [
        ".ff-open-sans.fw-600.fs-13.lh-17.theme-color.pt-1",
        ".ff-open-sans.fw-600.fs-13.lh-18.mb-0" // safety
      ]) : [];
      const currentValue = uniqByCurrency(cvValues, accountName);

      // PROFIT & LOSS VALUE
      const plRoot = card.querySelector(".text-end .ff-open-sans.fw-600.fs-13.lh-17.theme-color.pt-1");
      const percentSpan = plRoot && (plRoot.querySelector("span.positive") || plRoot.querySelector("span.negative"));
      const profitLossPercent = percentSpan ? parsePercent(percentSpan.textContent) : parsePercent(plRoot?.textContent);

      // Amount (usually in sibling span)
      let profitLossAmount = null, plCurrency = null;
      if (plRoot) {
        const spans = Array.from(plRoot.querySelectorAll("span"));
        for (const sp of spans) {
          if (sp === percentSpan) continue;
          const mm = parseMoney(tr(sp.textContent));
          if (mm) { profitLossAmount = mm.amount; plCurrency = resolveDollarCode(mm.currency, accountName); break; }
        }
        if (profitLossAmount == null) {
          const mm = parseMoney(tr(plRoot.textContent).replace(/[+\-]?\s*\d+(\.\d+)?\s*%/, "").trim());
          if (mm) { profitLossAmount = mm.amount; plCurrency = resolveDollarCode(mm.currency, accountName); }
        }
      }

      return {
        section,
        accountName,
        accountId,
        currentValue, // [{currency, amount}, ...]
        pl: { currency: plCurrency, amount: profitLossAmount, percent: profitLossPercent }
      };
    });
  }

  function getCurrencySymbol(s){
    const map = {
    "United States Dollar": "USD",
    "Australian Dollar": "AUD",
    "Pound": "GBP",
    "British Pound": "GBP",
    "Euro": "EUR"
    };

    return map[s] || s; // fallback just in case
  }

  /***********************
   * FX rates extractor
   * Example lines: "* 1 United States Dollar: R16.64"
   ***********************/
  function extractFxRates() {
    const nodes = Array.from(document.querySelectorAll(".ff-open-sans.fw-600.fs-11.lh-16.theme-secondary-color"));
    const rates = [];
    for (const n of nodes) {
      const txt = tr(n.textContent);
      const m = txt.match(/^\*\s*1\s+(.+?):\s*R\s*([\d.]+)/i);
      if (m) {
        const base = getCurrencySymbol(m[1].trim()); // e.g., "United States Dollar"
        const rate = Number(m[2]);
        rates.push({
          pair: `${base}/ZAR`,
          rateZARPerUnit: rate
        });
      }
    }
    return rates;
  }

  /***********************
   * Shape into requested format and group by section
   ***********************/
  const raw = extractDesktopCardsRaw(); // Desktop only, selectors per uploaded HTML.

  // For each account, emit one row per CURRENT VALUE currency
  const rows = [];
  for (const item of raw) {
    const { section, accountName, accountId, currentValue, pl } = item;

    // If no currentValue found, still emit a single row with nulls
    const cvList = (currentValue && currentValue.length) ? currentValue : [{ currency: null, amount: null }];

    for (const cv of cvList) {
      // Prefer P&L amount that matches this row's currency; otherwise fallback to given P&L currency
      let profitLossAmount = null;
      if (pl && typeof pl.amount === "number") {
        if (!cv.currency || !pl.currency || cv.currency === pl.currency) {
          profitLossAmount = pl.amount;
        } else {
          // Different currency: keep numeric value as-is (no conversion here)
          profitLossAmount = pl.amount;
        }
      }

      rows.push({
        section: section || null,
        accountName: accountName || null,
        accountId: accountId || null,
        currency: cv.currency || (pl?.currency ?? null),
        currentValue: typeof cv.amount === "number" ? cv.amount : null,
        profitLossPercent: (typeof pl?.percent === "number") ? pl.percent : null,
        profitLossAmount: profitLossAmount
      });
    }
  }

  // Group by section into the exact structure requested
  const grouped = rows.reduce((acc, r) => {
    const key = r.section || "Unknown";
    (acc[key] ||= []).push(r);
    return acc;
  }, {});

  // Also attach FX rates (top-level) from helper text lines
  grouped.fxRates = extractFxRates(); // e.g., ZAR/United States Dollar : 16.64, etc. [1](https://discovery365-my.sharepoint.com/personal/mpendulo5_discovery_co_za/Documents/Microsoft%20Copilot%20Chat%20Files/New%20Text%20Document.html)

  // Save & preview
  window.desktopBySectionFormatted = grouped;

  // Example: show Equities (if present) and FX
  if (grouped["Equities"]) {
    console.log("Equities example:", JSON.stringify({ Equities: grouped["Equities"] }, null, 2));
  }
  console.log("fxRates:", grouped.fxRates);

  return grouped;
})();