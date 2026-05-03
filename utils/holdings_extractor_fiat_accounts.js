(() => {
  // --- helpers ---
  const val = (el) => (el ? el.innerText.trim() : null);
  const randsToNumber = (txt) => {
    if (!txt) return null;
    // Strip currency symbol, spaces in thousands (e.g., "R4 470.29")
    return parseFloat(txt.replace(/[R\s,]/g, ""));
  };
  const getPct = (txt) => {
    if (!txt) return null;
    // e.g., "(+ 33.25%)" or "(- 0.21%)"
    const m = txt.match(/([+-]?)\s*([\d.]+)\s*%/);
    return m ? (m[1] === "-" ? -1 : 1) * parseFloat(m[2]) : null;
  };

  // Figure out which section (DIY Share vs Unit Trust) a row belongs to
  const getType = (row) => {
    // Look up the DOM tree until we hit a known collapsible container
    const diy = row.closest("#collapseDiy");
    const ut = row.closest("#collapseUnitTrust");
    if (diy) return "DIY Share";
    if (ut) return "Unit Trust";
    return null;
  };

  // Extract a single row
  const extractRow = (row) => {
    const nameHidden = row.querySelector(".equity-image-as-text .auto-ellipsis > div");
    // If the hidden name isn't present, try reading any text content inside the holding cell
    const nameVisible = row.querySelector(".holding-cell");
    const name =
      (nameHidden && nameHidden.textContent.trim()) ||
      (nameVisible && nameVisible.textContent.trim()) ||
      null;

    const purchaseTxt = val(row.querySelector(".purchase-value-cell span"));
    const currentValueTxt = val(row.querySelector(".current-value-cell span"));
    const currentPriceTxt = val(row.querySelector(".current-price-cell span"));

    // P/L cell tends to look like: "+ R3.22<br>(+ 8.45%)" or "- R0.08<br>(- 0.21%)"
    const plCell = row.querySelector(".pnl-cell");
    const amountTxt = plCell ? val(plCell.querySelector("span")) : null;
    const percentLine = plCell ? plCell.innerText.split("\n").find(t => t.includes("%")) : null;

    // Sign for amount appears as "+ " or "- " preceding span
    // We'll derive sign from full text if needed
    let amount = randsToNumber(amountTxt);
    if (plCell && /\-\s*R/i.test(plCell.innerText)) amount = amount != null ? -amount : amount;

    const pct = getPct(percentLine);

    return getType(row) != null ? {
      holding: name,
      purchaseValue: randsToNumber(purchaseTxt),
      currentValue: randsToNumber(currentValueTxt),
      currentPrice: randsToNumber(currentPriceTxt),
      profitLossAmount: amount,
      profitLossPercent: pct,
      type: getType(row),
      isAssetFundable: true
    }:{};
  };

  // --- collect all rows from both sections ---
  const rows = Array.from(document.querySelectorAll(".holding-body-table-row"));
  const results = rows.map(extractRow).filter(r => r.holding);

  console.log(results);
  console.log(JSON.stringify(results, null, 2));

  // Optional: download as holdings.json
  const download = (data, filename = "holdings.json") => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    a.remove();
  };

  // Uncomment to download automatically:
  // download(results);

  return results;
})();