(() => {
  /***********************
   * Utility helpers
   ***********************/
  const tr = (s) => (s || "")
    .replace(/\u00A0/g, ' ')   // NBSP -> space
    .replace(/\u2009|\u2007|\u202F/g, ' ') // thin/figure/narrow NBSP -> space
    .replace(/\s+/g, ' ')
    .trim();

  const num = (s) => {
    if (!s) return null;
    const cleaned = s.replace(/[^\d.-]/g, '');
    return cleaned ? Number(cleaned) : null;
  };

  // more tolerant money parser
  const parseMoneyZAR = (s) => {
    if (!s) return null;
    const t = s.replace(/\u00A0|\u202F|\u2007|\u2009/g, ' ');
    let m = t.match(/R\s*([0-9][0-9\s.,'’`]+)/i);
    if (!m) {
      m = t.match(/(^|\s)([0-9][0-9\s.,'’`]+)(\s|$)/);
      if (m) m = [m[0], m[2]];
    }
    if (!m) return null;
    const digits = m[1].replace(/[,'’`.\s]/g, '');
    return num(digits);
  };

  const parsePercent = (s) => {
    if (!s) return null;
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*%/);
    return m ? Number(m[1]) : null;
  };

  const cleanTitle = (t) => tr((t || '').replace(/^keyboard_backspace/,''));

  // Known labels (used to prevent cross-pollination between metrics)
  const LABELS = {
    mv: /Market\s+Valuation/i,
    irr: /Internal\s+Rate\s+of\s+Return\s*\(IRR\)/i,
    yield: /Est\s+Net\s+Rental\s+Yield/i,
    discount: /Discount\s+on\s+Latest\s+Valuation/i
  };
  const ALL_LABELS = [LABELS.mv, LABELS.irr, LABELS.yield, LABELS.discount];

  // Build a stop regex that matches any other label except the current one
  const buildStopRegex = (currentLabelText) => {
    const parts = [
      'Market\\s+Valuation',
      'Internal\\s+Rate\\s+of\\s+Return\\s*\\(IRR\\)',
      'Est\\s+Net\\s+Rental\\s+Yield',
      'Discount\\s+on\\s+Latest\\s+Valuation'
    ].filter(p => !new RegExp(p, 'i').test(currentLabelText || ''));
    return parts.length ? new RegExp(parts.join('|'), 'i') : null;
  };

  // Return the substring that starts **after** label and ends before next label (or window cap)
  function sliceAfterLabel(text, labelText, stopRegex, windowChars = 160) {
    const t = tr(text || '');
    const re = new RegExp(labelText, 'i');
    const m = t.match(re);
    if (!m) return '';
    const start = t.indexOf(m[0]) + m[0].length;
    let seg = t.slice(start, start + windowChars);
    if (stopRegex) {
      const stop = seg.search(stopRegex);
      if (stop >= 0) seg = seg.slice(0, stop);
    }
    return tr(seg);
  }

  /***********************
   * Try DOM-first extraction for each key metric
   ***********************/
  function extractNearbyNumber(card, labelText, { isMoney=false, isPercent=false, windowChars=160 } = {}) {
    if (!card) return null;

    const stopRegex = buildStopRegex(labelText);

    // Find nodes that contain the label text
    const labelNodes = Array.from(card.querySelectorAll('*')).filter(el =>
      /\S/.test(el.textContent || '') && new RegExp(labelText, 'i').test(el.textContent)
    );
    if (!labelNodes.length) return null;

    for (const node of labelNodes) {
      // 1) Same-node segment: only the slice **after** the label and before next label
      const sameFull = tr(node.textContent);
      const same = sliceAfterLabel(sameFull, labelText, stopRegex, windowChars);
      if (same) {
        if (isMoney) {
          const v = parseMoneyZAR(same);
          if (v !== null) return v;
        }
        if (isPercent) {
          const v = parsePercent(same);
          if (v !== null) return v;
        }
      }

      // 2) Immediate siblings (truncate with stopRegex just in case)
      const siblingTexts = [];
      if (node.nextElementSibling) siblingTexts.push(tr(node.nextElementSibling.textContent));
      if (node.parentElement) {
        const sibs = Array.from(node.parentElement.children);
        const idx = sibs.indexOf(node);
        for (let i = idx + 1; i < Math.min(idx + 4, sibs.length); i++) {
          siblingTexts.push(tr(sibs[i].textContent));
        }
      }
      for (let t of siblingTexts) {
        if (stopRegex) {
          const stop = t.search(stopRegex);
          if (stop >= 0) t = t.slice(0, stop);
        }
        if (isMoney) {
          const v = parseMoneyZAR(t);
          if (v !== null) return v;
        }
        if (isPercent) {
          const v = parsePercent(t);
          if (v !== null) return v;
        }
      }

      // 3) Small neighborhood in the card’s concatenated text (slice after label only)
      const cardText = tr(card.textContent || '');
      const windowText = sliceAfterLabel(cardText, labelText, stopRegex, windowChars);
      if (windowText) {
        if (isMoney) {
          const v = parseMoneyZAR(windowText);
          if (v !== null) return v;
        }
        if (isPercent) {
          const v = parsePercent(windowText);
          if (v !== null) return v;
        }
      }

      // 4) Forward DOM scan using Range, truncated by stopRegex
      try {
        const range = document.createRange();
        range.setStartAfter(node);
        range.setEnd(card, card.childNodes.length || 0);
        let forwardText = tr(range.toString()).slice(0, windowChars);
        if (stopRegex) {
          const stop = forwardText.search(stopRegex);
          if (stop >= 0) forwardText = forwardText.slice(0, stop);
        }
        if (isMoney) {
          const v = parseMoneyZAR(forwardText);
          if (v !== null) return v;
        }
        if (isPercent) {
          const v = parsePercent(forwardText);
          if (v !== null) return v;
        }
      } catch(e) {/* ignore */}
    }
    return null;
  }

  /***********************
   * Text-block parser (fallback)
   ***********************/
  function parseBlockText(blockText) {
    const t = tr(
      (blockText || '')
        .replace(/(Market\s+Valuation)[^\S\r\n]*\n+/gi, '$1 ')
        .replace(/(Internal\s+Rate\s+of\s+Return\s*\(IRR\))[^\S\r\n]*\n+/gi, '$1 ')
        .replace(/(Est\s+Net\s+Rental\s+Yield)[^\S\r\n]*\n+/gi, '$1 ')
        .replace(/(Discount\s+on\s+Latest\s+Valuation)[^\S\r\n]*\n+/gi, '$1 ')
    );

    const titleMatch =
      t.match(/^\s*([^\n]+?)\s+(?:Coastal Investment Apartments|Urban living apartments|Multi-family|Hotel|Industrial Property)\b/i) ||
      t.match(/^\s*([^\n]+?)\s+/);
    const title = cleanTitle(titleMatch ? titleMatch[1] : null);

    const categoryMatch = t.match(/\b(Coastal Investment Apartments|Urban living apartments|Multi-family|Hotel|Industrial Property)\b/i);
    const category = categoryMatch ? tr(categoryMatch[1]) : null;

    // Address (best-effort)
    let address = null;
    if (category) {
      const esc = category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const addrMatch = t.match(new RegExp(esc + "\\s+(.+?)\\s*\\[\\s*Auction\\s+Open\\s*\\]", "i"));
      if (addrMatch) address = tr(addrMatch[1]);
    }

    const auctionStatus = /\[\s*Auction\s+Open\s*\]/i.test(t) ? 'Auction Open' : null;

    // Market Valuation (anchored)
    let marketValuationZAR = null;
    {
      const mvWindow = t.match(/Market\s+Valuation(?:\s+info_outline)?\s+([R]?\s*[0-9][0-9\s.,'’`]*)/i);
      if (mvWindow) marketValuationZAR = parseMoneyZAR(mvWindow[1]);
      if (marketValuationZAR === null) {
        const li = t.toLowerCase().indexOf('market valuation');
        if (li >= 0) {
          const w = t.slice(li, li + 120);
          marketValuationZAR = parseMoneyZAR(w);
        }
      }
    }

    // IRR (anchored)
    const irrMatch = t.match(/Internal\s+Rate\s+of\s+Return\s*\(IRR\)[^%]*?(-?\d+(?:\.\d+)?)\s*%/i);
    const irr = irrMatch ? Number(irrMatch[1]) : null;

    // Est Net Rental Yield (anchored)
    const yMatch = t.match(/Est\s+Net\s+Rental\s+Yield[^%]*?(-?\d+(?:\.\d+)?)\s*%/i);
    const estNetRentalYield = yMatch ? Number(yMatch[1]) : null;

    // Discount on Latest Valuation (anchored)
    const discMatch = t.match(/Discount\s+on\s+Latest\s+Valuation[^%]*?(-?\d+(?:\.\d+)?)\s*%/i);
    const discountOnLatestValuation = discMatch ? Number(discMatch[1]) : 0;

    // View Property URL
    const urlMatch = t.match(/\[\s*View\s+Property\s*\]\(([^)]+)\)/i);
    const viewPropertyUrl = urlMatch ? urlMatch[1] : null;

    // Auction closes in X days
    const closesMatch = t.match(/Auction\s+closes\s+in\s+(\d+)\s+days?/i);
    const auctionClosesInDays = closesMatch ? Number(closesMatch[1]) : null;

    return {
      title,
      category,
      address,
      auctionStatus,
      marketValuationZAR,
      irr,
      estNetRentalYield,
      discountOnLatestValuation,
      viewPropertyUrl,
      auctionClosesInDays,
    };
  }

  /***********************
   * Markdown-style listing parser (for your uploaded text structure)
   ***********************/
  function parseMarkdownListingsFromText(raw) {
    const text = tr(raw || '');
    if (!text) return [];

    let chunks = [];
    if (/\n###\s+/.test(text)) {
      chunks = text.split(/\n###\s+/).map(s => s.replace(/^###\s*/, '')).filter(Boolean);
    } else if (/keyboard_backspace\(\)/i.test(text)) {
      chunks = text.split(/keyboard_backspace\(\)\s*/i).filter(Boolean);
    } else {
      return [];
    }

    const parsed = [];
    for (let c of chunks) {
      const vp = c.match(/\[\s*View\s+Property\s*\]\([^)]+\)/i);
      if (vp) c = c.slice(0, c.indexOf(vp[0]) + vp[0].length);
      const d = parseBlockText(c);
      if (d.title || d.marketValuationZAR || d.viewPropertyUrl) parsed.push(d);
    }
    return parsed;
  }

  /***********************
   * Strategy A: Structured DOM (per-card containers)
   ***********************/
  function collectFromCards() {
    const possibleCardSelectors = [
      '[class*=card]', '[class*=Card]', '.card', '.listing', '.property', 'article', 'section'
    ];
    let cards = [];
    for (const sel of possibleCardSelectors) {
      const list = Array.from(document.querySelectorAll(sel)).filter(c =>
        c.querySelector('a') && /view\s*property/i.test(c.textContent || '')
      );
      if (list.length >= 3) { cards = list; break; }
      if (!cards.length && list.length) cards = list;
    }
    if (!cards.length) return null;

    return cards.map(card => {
      const txt = card.textContent || '';
      const data = parseBlockText(txt);

      // STRICT label-anchored DOM reads (short windows + stop at next label)
      const mvDom = extractNearbyNumber(card, 'Market Valuation', { isMoney: true,   windowChars: 160 });
      if (mvDom !== null) data.marketValuationZAR = mvDom;

      const irrDom = extractNearbyNumber(card, 'Internal Rate of Return', { isPercent: true, windowChars: 80 });
      if (irrDom !== null) data.irr = irrDom;

      const yDom  = extractNearbyNumber(card, 'Est Net Rental Yield',     { isPercent: true, windowChars: 80 });
      if (yDom !== null)  data.estNetRentalYield = yDom;

      const dDom  = extractNearbyNumber(card, 'Discount on Latest Valuation', { isPercent: true, windowChars: 80 });
      if (dDom !== null)  data.discountOnLatestValuation = dDom;

      // Strengthen the URL (absolute)
      const link = Array.from(card.querySelectorAll('a')).find(a => /view\s*property/i.test(a.textContent || ''));
      if (link && link.href) data.viewPropertyUrl = link.href;

      if (data.title) data.title = cleanTitle(data.title);
      return data;
    }).filter(d => d.title || d.marketValuationZAR);
  }

  /***********************
   * Strategy B: Single container fallback
   ***********************/
  function collectFromSingleContainer() {
    const container = document.querySelector('main') || document.body;
    const raw = tr(container?.innerText || container?.textContent || '');
    if (!raw) return [];

    const md = parseMarkdownListingsFromText(raw);

    let chunks = [];
    if (/\n###\s+/.test(raw)) {
      chunks = raw.split(/\n###\s+/).map(s => s.replace(/^###\s*/,'')).filter(Boolean);
    } else if (/keyboard_backspace\(\)/i.test(raw)) {
      chunks = raw.split(/keyboard_backspace\(\)\s*/i).filter(Boolean);
    } else {
      chunks = raw.split(/\[\s*View\s+Property\s*\]\([^)]+\)/i)
        .map((part, idx, arr) => {
          const match = raw.match(/\[\s*View\s+Property\s*\]\([^)]+\)/i);
          return idx < arr.length - 1 && match ? part + match[0] : part;
        }).filter(s => s && /\bMarket\s+Valuation\b/i.test(s));
    }

    const parsed = chunks.map(parseBlockText)
      .map(d => (d.title ? { ...d, title: cleanTitle(d.title) } : d))
      .filter(d => d.title || d.marketValuationZAR || d.viewPropertyUrl);

    return [...md, ...parsed];
  }

  /***********************
   * Run both strategies
   ***********************/
  let data = collectFromCards();
  if (!data || data.length < 2) data = collectFromSingleContainer();

  // De-duplicate
  const key = d => [d.title, d.address, d.viewPropertyUrl].map(v => (v || '').toLowerCase()).join('|');
  const uniq = [];
  const seen = new Set();
  for (const d of data) {
    const k = key(d);
    if (!seen.has(k)) { seen.add(k); uniq.push(d); }
  }

  // Sort
  uniq.sort((a, b) => (a.title || '').localeCompare(b.title || ''));

  // Save to window
  window.auctionData = uniq;

  /***********************
   * CSV + download
   ***********************/
  function toCSV(rows) {
    const headers = [
      'title','category','address','auctionStatus',
      'marketValuationZAR','irr','estNetRentalYield','discountOnLatestValuation',
      'viewPropertyUrl','auctionClosesInDays'
    ];
    const esc = v => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [
      headers.join(','),
      ...rows.map(r => headers.map(h => esc(r[h])).join(','))
    ].join('\n');
  }

  const csv = toCSV(uniq);
  window.auctionCSV = csv;

  function download(filename, text) {
    const blob = new Blob([text], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  console.table(uniq);
  // download('auctions.csv', csv); // uncomment if you want auto-download again

  return uniq;
})();