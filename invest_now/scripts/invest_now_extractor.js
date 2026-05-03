(() => {
  // --- helpers ---
  const val = (el) => (el ? el.innerText.trim() : null);

  const toNumber = (txt) => {
    if (!txt) return null;
    return parseFloat(txt.replace(/[^\d.-]/g, ""));
  };

  const getPct = (txt) => {
    if (!txt) return null;
    const m = txt.match(/([+-]?\d+(\.\d+)?)\s*%/);
    return m ? parseFloat(m[1]) : null;
  };

  const getCurrency = (txt) => {
    if (!txt) return null;
    const m = txt.trim().match(/^[^\d]+/);
    return m ? m[0].trim() : null;
  };

  const getTrendFromSparkline = (url) => {
    if (!url) return null;
    if (url.includes("_up")) return "up";
    if (url.includes("_down")) return "down";
    return null;
  };

  // --- extract a single invest card ---
  const extractCard = (card) => {
    const name =
      val(card.querySelector(".invest-card-img.d-none")) ||
      val(card.querySelector(".invest-card-img"));

    const moChangeTxt = val(card.querySelector(".mo-chg-info"));
    const monthlyChangePercent = getPct(moChangeTxt);

    const lastPriceTxt = val(card.querySelector(".last-price-info b"));
    const lastPrice = toNumber(lastPriceTxt);
    const currency = getCurrency(lastPriceTxt);

    const description = val(
      card.querySelector(".investment-description span")
    );

    const logoUrl =
      card.querySelector(".invest-card-up-section img")?.src || null;

    const sparklineUrl =
      card.querySelector(".grap-img img")?.src || null;

    const trendDirection = getTrendFromSparkline(sparklineUrl);

    const country =
      card.querySelector(".invest-flag")?.src
        ?.split("/")
        .pop()
        ?.replace(".png", "") || null;

    return {
      name,
      monthlyChangePercent,
      trendDirection,
      lastPrice,
      currency,
      country,
      description,
      logoUrl,
      sparklineUrl
    };
  };

  // --- collect all cards ---
  const cards = Array.from(
    document.querySelectorAll(".invest-card")
  );

  const results = cards.map(extractCard).filter(r => r.name);

  console.log(results);
  console.log(JSON.stringify(results, null, 2));

  // --- optional: download as JSON ---
  const download = (data, filename = "investments.json") => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: filename
    });
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    a.remove();
  };

  // Uncomment to auto-download:
  // download(results);

  return results;
})();