(() => {
  /***********************
   * Helpers
   ***********************/
  const tr = (s) =>
    (s || "")
      .replace(/\u00A0|\u2007|\u2009|\u202F/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  // Supports: R, ZAR, $, £, €
  const parseMoney = (s) => {
    if (!s) return null;
    const t = tr(s);

    const m =
      t.match(/^(R|ZAR|\$|£|€)\s*([-]?[0-9][0-9\s.,]*)/i) ||
      t.match(/(R|ZAR|\$|£|€)\s*([-]?[0-9][0-9\s.,]*)/i);

    if (!m) return null;

    const symbol = m[1];
    const digits = m[2].replace(/[,\s]/g, "");
    const amount = Number(digits);

    if (Number.isNaN(amount)) return null;

    const currency =
      symbol === "R" || symbol === "ZAR"
        ? "ZAR"
        : symbol === "$"
        ? "USD"
        : symbol === "£"
        ? "GBP"
        : symbol === "€"
        ? "EUR"
        : symbol;

    return { currency, amount };
  };

  /***********************
   * Core extractor
   ***********************/
  function extractInvestmentSummary() {
    const output = {
      lastValuation: null,
      purchaseValue: null,
    };

    const container = document.querySelector("#investment-summary-items");
    if (!container) return output;

    const rows = Array.from(
      container.querySelectorAll(".row.control-margin-top-mini")
    );

    for (const row of rows) {
      const labelEl = row.querySelector(".col-xs-6.bold");
      const valueEl = row.querySelector(
        ".col-xs-6.text-align-right span"
      );

      const label = tr(labelEl?.textContent).toLowerCase();
      const money = parseMoney(valueEl?.textContent);

      if (!money) continue;

      if (label === "last valuation") {
        output.lastValuation = money;
      }

      if (label === "purchase value") {
        output.purchaseValue = money;
      }
    }

    return output;
  }

  /***********************
   * Run + expose
   ***********************/
  const result = extractInvestmentSummary();
  window.investmentValuationSummary = result;

  console.log("Investment valuation summary:", result);
  return result;
})();