/* Menu engineering matrix — pure logic, no DOM, no network.
   Money is integer minor units (paise / centavos); quantities are whole portions.
   Every comparison that decides a class is done in integers, so a dish never flips
   class because of floating-point rounding.
   Works as a browser global (window.MENU) and a CommonJS module. */
(function (root) {
  "use strict";

  var CLASSES = ["star", "plowhorse", "puzzle", "dog"];
  var LABEL = { star: "Star", plowhorse: "Plowhorse", puzzle: "Puzzle", dog: "Dog" };
  var VERB = { star: "Promote", plowhorse: "Reprice", puzzle: "Reposition", dog: "Drop" };

  // ---------- parsing ----------
  function str(v, max) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max || 80); }

  // Whole non-negative count, or null. Accepts "1,200".
  function parseQty(s) {
    var t = String(s == null ? "" : s).replace(/[,\s]/g, "");
    if (!/^\d+$/.test(t)) return null;
    var n = Number(t);
    return Number.isSafeInteger(n) ? n : null;
  }

  // Money text -> integer minor units, or null. Up to 2 decimals, parsed as text (no floats).
  function parseMoney(s) {
    var t = String(s == null ? "" : s).replace(/[,\s₹₱]/g, "").replace(/^(rs\.?|php)/i, "");
    var m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(t);
    if (!m) return null;
    var minor = Number(m[1]) * 100 + Number(((m[2] || "") + "00").slice(0, 2));
    return Number.isSafeInteger(minor) ? minor : null;
  }

  // Percentage text with up to 2 decimals -> basis points (1% = 100), or null.
  function parseBp(s) {
    var t = String(s == null ? "" : s).replace(/[\s%]/g, "");
    if (t === "") return 0;
    var m = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(t);
    if (!m) return null;
    return Number(m[1]) * 100 + Number(((m[2] || "") + "00").slice(0, 2));
  }

  function formatMoney(minor, cur) {
    var neg = minor < 0, a = Math.abs(minor);
    var whole = String(Math.floor(a / 100)), frac = String(a % 100).padStart(2, "0");
    var g;
    if (cur === "INR" && whole.length > 3) {
      g = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + whole.slice(-3);
    } else {
      g = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }
    return (neg ? "-" : "") + (cur === "PHP" ? "₱" : "₹") + g + "." + frac;
  }
  function minorToText(minor) {
    var a = Math.abs(minor);
    return (minor < 0 ? "-" : "") + Math.floor(a / 100) + "." + String(a % 100).padStart(2, "0");
  }
  // Basis points -> "12.5%" style text.
  function bpText(bp) {
    if (bp == null) return "—";
    var neg = bp < 0, a = Math.abs(bp), w = Math.floor(a / 100), f = a % 100;
    var frac = f === 0 ? "" : "." + String(f).padStart(2, "0").replace(/0$/, "");
    return (neg ? "-" : "") + w + frac + "%";
  }

  // ---------- integer arithmetic ----------
  // a / b rounded half up (half away from zero for negatives); b > 0.
  function divRound(a, b) {
    return a >= 0 ? Math.floor((2 * a + b) / (2 * b)) : -Math.floor((-2 * a + b) / (2 * b));
  }
  function divCeil(a, b) { return -Math.floor(-a / b); }

  // Menu price -> price net of tax included in it. taxBp = 500 means 5%.
  function netOfTax(priceMinor, taxBp) {
    return taxBp > 0 ? divRound(priceMinor * 10000, 10000 + taxBp) : priceMinor;
  }

  // ---------- items ----------
  // Raw form/CSV values -> {item, errors}.
  function makeItem(raw) {
    raw = raw || {};
    var errors = [];
    var name = str(raw.name);
    var category = str(raw.category, 40);
    var units = parseQty(raw.units);
    var price = parseMoney(raw.price);
    var cost = parseMoney(raw.cost);
    if (!name) errors.push("dish name is required");
    if (units == null) errors.push("units sold must be a whole number");
    if (price == null) errors.push("price must be an amount like 180 or 180.50");
    if (cost == null) errors.push("plate cost must be an amount like 62 or 62.40");
    return {
      item: errors.length ? null : { name: name, category: category, units: units, price: price, cost: cost },
      errors: errors
    };
  }

  // Classify one group of items (a menu section, or the whole menu).
  // opts.popBp: popularity factor in basis points of the equal share (7000 = the 70% rule).
  // opts.taxBp: tax included in menu prices, stripped before computing margin.
  function analyzeGroup(items, opts) {
    var popBp = opts && opts.popBp != null ? opts.popBp : 7000;
    var taxBp = opts && opts.taxBp ? opts.taxBp : 0;
    var n = items.length;
    var units = 0, sales = 0, netSales = 0, foodCost = 0, cm = 0;
    var rows = items.map(function (it) {
      var net = netOfTax(it.price, taxBp);
      var r = {
        name: it.name, category: it.category, units: it.units, price: it.price, cost: it.cost,
        net: net, cm: net - it.cost,
        foodCostBp: net > 0 ? divRound(it.cost * 10000, net) : null
      };
      units += it.units; sales += it.price * it.units; netSales += net * it.units;
      foodCost += it.cost * it.units; cm += r.cm * it.units;
      return r;
    });

    var hasSales = units > 0;
    // Weighted average contribution margin = total CM / total units (display, rounded).
    var avgCm = hasSales ? divRound(cm, units) : null;

    rows.forEach(function (r) {
      r.mixBp = hasSales ? divRound(r.units * 10000, units) : null;
      r.cmTotal = r.cm * r.units;
      r.belowCost = r.cm < 0;
      if (!hasSales) { r.cls = null; return; }
      // Popular when mix share >= factor x (1 / items):  units/total >= popBp/10000/n
      r.highPop = r.units * n * 10000 >= popBp * units;
      // High margin when CM >= weighted average CM:  cm >= totalCm/totalUnits
      r.highCm = r.cm * units >= cm;
      r.cls = r.highPop ? (r.highCm ? "star" : "plowhorse") : (r.highCm ? "puzzle" : "dog");
      if (r.cls === "plowhorse" || r.cls === "dog") r.targetPrice = targetPrice(r.cost, cm, units, taxBp);
    });

    var counts = { star: 0, plowhorse: 0, puzzle: 0, dog: 0 };
    rows.forEach(function (r) { if (r.cls) counts[r.cls]++; });

    return {
      items: rows,
      count: n,
      units: units, sales: sales, netSales: netSales, foodCost: foodCost, cm: cm,
      avgCm: avgCm,
      foodCostBp: netSales > 0 ? divRound(foodCost * 10000, netSales) : null,
      // Popularity threshold as a share of units: factor / n.
      popThresholdBp: n > 0 ? divRound(popBp, n) : null,
      counts: counts,
      placement: hasSales ? placement(rows) : []
    };
  }

  // Lowest whole-unit menu price (tax included) at which the dish's CM reaches the
  // group's weighted average CM. Returned in minor units, rounded up to a whole rupee/peso.
  function targetPrice(cost, totalCm, totalUnits, taxBp) {
    var net = cost + divCeil(totalCm, totalUnits);
    var gross = taxBp > 0 ? divCeil(net * (10000 + taxBp), 10000) : net;
    // The gross-up can round a hair low after the tax is stripped again; step up until it holds.
    while (netOfTax(gross, taxBp) < net) gross++;
    return divCeil(Math.max(gross, 0), 100) * 100;
  }

  // Suggested order within a section: Stars, then Puzzles (both high margin, so they get
  // the eye-catching slots), then Plowhorses, with Dogs last or removed.
  function placement(rows) {
    var rank = { star: 0, puzzle: 1, plowhorse: 2, dog: 3 };
    var sorted = rows.filter(function (r) { return r.cls; }).slice().sort(function (a, b) {
      return rank[a.cls] - rank[b.cls] || b.cm - a.cm || b.units - a.units || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    });
    var firstStar = true, firstPuzzle = true;
    return sorted.map(function (r, i) {
      var slot;
      if (r.cls === "star") { slot = firstStar ? "Top of the section — highlight it (box, icon or photo)" : "Top of the section"; firstStar = false; }
      else if (r.cls === "puzzle") { slot = firstPuzzle ? "High in the section — highlight it and add a selling description" : "High in the section, with a selling description"; firstPuzzle = false; }
      else if (r.cls === "plowhorse") slot = "Middle of the section — no highlight needed";
      else slot = "Bottom of the section, or remove";
      return { position: i + 1, name: r.name, cls: r.cls, slot: slot };
    });
  }

  // Whole menu analysis. opts.scope: "category" (each section on its own, the usual way)
  // or "menu" (all dishes compared together).
  function analyze(items, opts) {
    opts = opts || {};
    var groups = [];
    if (opts.scope === "menu") {
      groups.push(Object.assign({ category: "Whole menu" }, analyzeGroup(items, opts)));
    } else {
      var order = [], by = {};
      items.forEach(function (it) {
        var c = it.category || "Uncategorised";
        if (!by[c]) { by[c] = []; order.push(c); }
        by[c].push(it);
      });
      order.forEach(function (c) { groups.push(Object.assign({ category: c }, analyzeGroup(by[c], opts))); });
    }
    var t = { count: 0, units: 0, sales: 0, netSales: 0, foodCost: 0, cm: 0, counts: { star: 0, plowhorse: 0, puzzle: 0, dog: 0 } };
    groups.forEach(function (g) {
      t.count += g.count; t.units += g.units; t.sales += g.sales; t.netSales += g.netSales;
      t.foodCost += g.foodCost; t.cm += g.cm;
      CLASSES.forEach(function (k) { t.counts[k] += g.counts[k]; });
    });
    t.foodCostBp = t.netSales > 0 ? divRound(t.foodCost * 10000, t.netSales) : null;
    t.avgCm = t.units > 0 ? divRound(t.cm, t.units) : null;
    return { groups: groups, totals: t };
  }

  // ---------- CSV (RFC 4180) ----------
  function parseCSV(text) {
    var rows = [], row = [], cell = "", q = false, i = 0, s = String(text || "").replace(/^﻿/, "");
    for (; i < s.length; i++) {
      var ch = s[i];
      if (q) {
        if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && s[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ""; }); });
  }
  function csvCell(v) {
    var t = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // stop spreadsheet formula injection
    return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  function toCSV(header, rows) {
    return [header].concat(rows).map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  var HEAD = ["name", "category", "units", "price", "cost"];
  var ALIAS = {
    dish: "name", item: "name", item_name: "name", dish_name: "name",
    section: "category", menu_section: "category",
    qty: "units", quantity: "units", units_sold: "units", sold: "units", covers: "units",
    selling_price: "price", menu_price: "price", sale_price: "price",
    plate_cost: "cost", food_cost: "cost", recipe_cost: "cost", unit_cost: "cost"
  };

  // Header row (case-insensitive, common aliases) -> {items, errors:["row N: ..."]}.
  function importCSV(text) {
    var rows = parseCSV(text);
    if (!rows.length) return { items: [], errors: ["file is empty"] };
    var head = rows[0].map(function (h) {
      var k = h.trim().toLowerCase().replace(/[\s-]+/g, "_");
      return ALIAS[k] || k;
    });
    var missing = HEAD.filter(function (h) { return h !== "category" && head.indexOf(h) < 0; });
    if (missing.length) return { items: [], errors: ["missing column(s): " + missing.join(", ") + " — expected " + HEAD.join(", ")] };
    var items = [], errors = [];
    rows.slice(1).forEach(function (r, i) {
      var raw = {};
      head.forEach(function (h, j) { raw[h] = r[j]; });
      var res = makeItem(raw);
      if (res.errors.length) errors.push("row " + (i + 2) + ": " + res.errors.join("; "));
      else items.push(res.item);
    });
    return { items: items, errors: errors };
  }
  function itemsCSV(items) {
    return toCSV(HEAD, items.map(function (it) { return [it.name, it.category, it.units, minorToText(it.price), minorToText(it.cost)]; }));
  }
  function resultsCSV(analysis) {
    var rows = [];
    analysis.groups.forEach(function (g) {
      g.items.forEach(function (r) {
        rows.push([g.category, r.name, r.units, r.mixBp == null ? "" : bpText(r.mixBp), minorToText(r.price), minorToText(r.net),
          minorToText(r.cost), minorToText(r.cm), r.foodCostBp == null ? "" : bpText(r.foodCostBp), minorToText(r.cmTotal),
          r.cls ? LABEL[r.cls] : "no sales", r.cls ? VERB[r.cls] : "", r.targetPrice != null ? minorToText(r.targetPrice) : ""]);
      });
    });
    return toCSV(["section", "dish", "units", "menu_mix", "price", "price_net_of_tax", "plate_cost", "contribution_margin",
      "food_cost_pct", "total_margin", "class", "action", "price_for_average_margin"], rows);
  }

  var api = {
    CLASSES: CLASSES, LABEL: LABEL, VERB: VERB,
    parseQty: parseQty, parseMoney: parseMoney, parseBp: parseBp, formatMoney: formatMoney, minorToText: minorToText, bpText: bpText,
    divRound: divRound, netOfTax: netOfTax, makeItem: makeItem, analyzeGroup: analyzeGroup, analyze: analyze,
    targetPrice: targetPrice, placement: placement,
    parseCSV: parseCSV, toCSV: toCSV, importCSV: importCSV, itemsCSV: itemsCSV, resultsCSV: resultsCSV
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MENU = api;
})(typeof self !== "undefined" ? self : this);
