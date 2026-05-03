
(() => {
  // --- helpers ---
  const text = (el) => (el ? el.textContent.trim() : null);

  // Convert "R4 470.29" or "-R3.65" to number (4470.29 or -3.65)
  const randsToNumber = (txt) => {
    if (!txt) return null;
    const cleaned = txt.replace(/[R\s,]/gi, ""); // keep minus sign and dot
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : null;
  };

  // Get signed percent from text like "+ 7.97%" or "-27.68%"
  const getPct = (txt) => {
    if (!txt) return null;
    const m = txt.match(/([+\-]?)\s*([\d.,]+)\s*%/);
    if (!m) return null;
    const sign = m[1] === "-" ? -1 : 1;
    const value = parseFloat(m[2].replace(",", ""));
    return Number.isFinite(value) ? sign * value : null;
  };

  // Derive a symbol/code from the icon filename (e.g., ".../ec10.png" -> "EC10")
  const getSymbolFromImg = (row) => {
    const img = row.querySelector(".crypto-img img");
    if (!img || !img.src) return null;
    const m = img.src.match(/\/([a-z0-9]+)\.(?:png|svg)(?:\?|$)/i);
    return m ? m[1].toUpperCase() : null;
  };

  // Extract 7D change percentage (looks like: "7D CHG  + 7.97%")
  const get7dChangePct = (row) => {
    const chip = row.querySelector(".align-rtn .positive, .align-rtn .negative, .align-rtn span:last-child");
    return getPct(text(chip));
  };

  // Extract profit/loss percent and amount from the block that displays both
  // Example content (innerText):
  //    "-23.87%\n-R3.65"
  const getPL = (row) => {
    const pl = row.querySelector(".pl4");
    if (!pl) return { profitLossPercent: null, profitLossAmount: null };
    const t = pl.innerText || "";
    const percent = getPct(t);
    const amtMatch = t.match(/([+\-]?\s*R[\d\s.,]+)/i);
    const amount = amtMatch ? randsToNumber(amtMatch[1]) : null;
    return { profitLossPercent: percent, profitLossAmount: amount };
  };

  // --- collect all crypto rows ---
  const rows = Array.from(document.querySelectorAll(".bundle-holding-title"));

  const results = rows.map((row) => {
    const symbol = getSymbolFromImg(row);

    // The first "current value" in the row
    const currentValueTxt = row.querySelector(".current-value1 .current-value4")
      ? row.querySelector(".current-value1 .current-value4").textContent.trim()
      : null;

    // Last price block
    const lastPriceTxt = text(row.querySelector(".last-price"));

    // 7D change + Profit/Loss group
    const sevenDayChangePercent = get7dChangePct(row);
    const { profitLossPercent, profitLossAmount } = getPL(row);

    return {
      symbol,                                  // e.g., "EC10"
      currentValue: randsToNumber(currentValueTxt),
      lastPrice: randsToNumber(lastPriceTxt),
      sevenDayChangePercent,                   // number (±%)
      profitLossPercent,                       // number (±%)
      profitLossAmount,                        // number (±R)
      img: row.querySelector(".crypto-img img")?.src || null
    };
  }).filter(r => r.symbol);

  // Output
  console.log(results);
  console.log(JSON.stringify(results, null, 2));

  // Optional: download JSON
  const download = (data, filename = "crypto-holdings.json") => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    a.remove();
  };

  // Uncomment to auto-download:
  // download(results);

  return results;
})();
