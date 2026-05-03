(() => {
  // holdings extractor (paste into browser console)
  // =================================================

  const AUTO_DOWNLOAD_JSON = false;
  const AUTO_DOWNLOAD_CSV  = false;

  const txt = (el) => (el ? el.textContent.trim() : null);

  const randsToNumber = (str) => {
    if (!str) return null;
    const sign = /-\s*/.test(str) ? -1 : 1;
    const num = (str + "").replace(/[^0-9.,\s]/g, "").replace(/[,\s]/g, "");
    const v = parseFloat(num);
    return Number.isFinite(v) ? sign * v : null;
  };

  const getPct = (str) => {
    if (!str) return null;
    const m = (str + "").match(/([\d.]+)\s*%/);
    return m ? parseFloat(m[1]) : null;
  };

  const amountAfter = (labelRe, block) => {
    const re = new RegExp(labelRe + String.raw`.*?(-?\s*\(?\s*-?\s*R[\s\d.,]+\)?)`, "is");
    const m = block.match(re);
    return m ? m[1] : null;
  };

  const percentAfter = (labelRe, block) => {
    const re = new RegExp(labelRe + String.raw`.*?([\d.]+)\s*%`, "is");
    const m = block.match(re);
    return m ? m[1] : null;
  };

  const cleanBlockText = (el) =>
    (el.innerText || "").replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim();

  // find cards
  let cards = Array.from(document.querySelectorAll("li"))
    .filter(li => li.querySelector(".property__location-title"));

  if (cards.length === 0) {
    cards = Array.from(document.querySelectorAll(".property__itemcontainer,.property-card,.property"));
  }

  if (cards.length === 0) {
    const titles = document.querySelectorAll(".property__location-title,.property-title");
    cards = Array.from(titles).map(t => t.closest("li") || t.closest("div")).filter(Boolean);
  }

  if (cards.length === 0) {
    console.warn("No property cards found. Try expanding your holdings or check selectors.");
  }

  // extract rows
  const results = cards.map(card => {
    const nameEl = card.querySelector(".property__location-title,.property-title");
    const addressEl = card.querySelector(".property__location-details,.property-address");

    const holding = txt(nameEl) || null;
    const address = txt(addressEl) || null;

    const block = cleanBlockText(card);

    const purchaseValue = randsToNumber(amountAfter(String.raw`Purchase\s*Value`, block));
    const rentalYieldText = percentAfter(String.raw`Rental\s*yield`, block);   // new raw text
    const rentalYieldPercent = getPct(rentalYieldText);                        // numeric as before

    const valuationGainLoss = randsToNumber(amountAfter(String.raw`Valuation\s*Gain\s*\(Loss\)`, block));
    const currentValue = randsToNumber(amountAfter(String.raw`Current\s*Value`, block));

    let valuationGainPercent = null;
    if (Number.isFinite(valuationGainLoss) && Number.isFinite(purchaseValue) && purchaseValue !== 0) {
      valuationGainPercent = (valuationGainLoss / purchaseValue) * 100;
    }

    // 🔥 NEW: detect auction banner
    const auctionEl = card.querySelector(".auction--banner span");
    const isAuctionOpen =
      auctionEl && auctionEl.textContent.trim().toLowerCase().includes("auction open") ? true : false;

    return {
      property: holding,
      address,
      purchaseValue,
      rentalYield: rentalYieldText,        // 🔥 NEW (string, e.g. "1.59%")
      valuationGainLoss,
      currentValue,
      valuationGainPercent,
      isAuctionOpen                        // 🔥 NEW (true/false)
    };
  }).filter(r => r.property);

  // output
  console.log(results);
  console.log(JSON.stringify(results, null, 2));

  const download = (data, filename = "holdings.json", mime = "application/json") => {
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    a.remove();
  };

  const toCSV = (rows) => {
    if (!rows || !rows.length) return "";
    const headers = Object.keys(rows[0]);
    const esc = (v) => {
      if (v == null) return "";
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(",")];
    for (const row of rows) {
      lines.push(headers.map(h => esc(row[h])).join(","));
    }
    return lines.join("\n");
  };

  if (AUTO_DOWNLOAD_JSON) download(JSON.stringify(results, null, 2), "holdings.json");
  if (AUTO_DOWNLOAD_CSV) download(toCSV(results), "holdings.csv", "text/csv");

  return results;
})();