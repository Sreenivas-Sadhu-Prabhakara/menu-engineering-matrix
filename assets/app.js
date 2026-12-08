/* Menu engineering matrix — browser UI. Data in localStorage; nothing leaves the browser.
   All user text is set via textContent. Logic lives in menu.js. */
(function () {
  "use strict";
  var M = window.MENU;
  var KEY = "omsme-menu-engineering-v1";
  var SVG = "http://www.w3.org/2000/svg";
  var $ = function (id) { return document.getElementById(id); };

  // ---------- state (raw strings as typed, so a half-typed price is never lost) ----------
  function blank() { return { settings: { currency: "INR", period: "", scope: "category", pop: "70", tax: "0" }, rows: [] }; }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && Array.isArray(s.rows)) {
        var b = blank();
        b.settings = Object.assign(b.settings, s.settings);
        b.rows = s.rows.filter(function (r) { return r && typeof r === "object"; });
        return b;
      }
    } catch (e) { /* corrupt or blocked storage: start empty */ }
    return blank();
  }
  var state = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { window.alert("Could not save to this browser's storage (" + e.name + "). Export a CSV now."); }
  }
  var seq = 0;
  function makeId() { return Date.now().toString(36) + "-" + (seq++).toString(36); }
  function cur() { return state.settings.currency; }
  function money(m) { return m == null ? "—" : M.formatMoney(m, cur()); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(tag, attrs, text) {
    var n = document.createElementNS(SVG, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  var SAMPLE = [
    ["Masala dosa", "Breakfast", "420", "110", "32"],
    ["Idli (2 pcs)", "Breakfast", "610", "60", "14"],
    ["Pongal", "Breakfast", "95", "90", "22"],
    ["Poori sagu", "Breakfast", "260", "95", "38"],
    ["Rava idli", "Breakfast", "70", "80", "30"],
    ["Paneer butter masala", "Mains", "180", "260", "92"],
    ["Veg biryani", "Mains", "340", "220", "105"],
    ["Mushroom pepper fry", "Mains", "60", "240", "70"],
    ["North Indian thali", "Mains", "150", "280", "150"],
    ["Bisi bele bath", "Mains", "45", "140", "62"],
    ["Filter coffee", "Drinks", "780", "40", "11"],
    ["Masala chai", "Drinks", "430", "35", "9"],
    ["Cold coffee", "Drinks", "120", "120", "38"],
    ["Fresh lime soda", "Drinks", "40", "70", "18"]
  ];

  // ---------- settings ----------
  function opts() {
    var pop = M.parseBp(state.settings.pop), tax = M.parseBp(state.settings.tax);
    return {
      scope: state.settings.scope,
      popBp: pop == null || pop <= 0 || pop > 10000 ? null : pop,
      taxBp: tax == null || tax > 5000 ? null : tax
    };
  }
  function paintSettings() {
    $("period").value = state.settings.period;
    $("scope").value = state.settings.scope;
    $("pop").value = state.settings.pop;
    $("tax").value = state.settings.tax;
    document.querySelectorAll("[data-cur]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-cur") === cur() ? "true" : "false");
    });
    document.querySelectorAll(".cursym").forEach(function (s) { s.textContent = cur() === "PHP" ? "₱" : "₹"; });
  }
  function bindSettings() {
    ["period", "scope", "pop", "tax"].forEach(function (k) {
      $(k).addEventListener("input", function () { state.settings[k] = $(k).value; save(); renderResults(); });
    });
    document.querySelectorAll("[data-cur]").forEach(function (b) {
      b.addEventListener("click", function () { state.settings.currency = b.getAttribute("data-cur"); save(); paintSettings(); renderResults(); });
    });
  }

  // ---------- dish editor ----------
  var FIELDS = [
    { k: "name", label: "Dish", type: "text", cls: "w-name" },
    { k: "category", label: "Section", type: "text", cls: "w-cat", list: "cats" },
    { k: "units", label: "Units sold", type: "text", cls: "w-num", mode: "numeric" },
    { k: "price", label: "Menu price", type: "text", cls: "w-num", mode: "decimal" },
    { k: "cost", label: "Plate cost", type: "text", cls: "w-num", mode: "decimal" }
  ];
  function renderEditor() {
    var body = $("rows");
    clear(body);
    state.rows.forEach(function (r, i) {
      var tr = el("tr");
      FIELDS.forEach(function (f) {
        var td = el("td");
        var inp = el("input", f.cls);
        inp.type = f.type;
        inp.value = r[f.k] == null ? "" : r[f.k];
        inp.setAttribute("aria-label", f.label + " — row " + (i + 1));
        if (f.mode) inp.inputMode = f.mode;
        if (f.list) inp.setAttribute("list", f.list);
        inp.addEventListener("input", function () {
          r[f.k] = inp.value; save();
          paintRowStatus(tr, r); renderResults();
        });
        inp.addEventListener("change", function () { if (f.k === "category") paintCats(); });
        td.appendChild(inp);
        tr.appendChild(td);
      });
      var st = el("td", "rowst");
      tr.appendChild(st);
      var del = el("td");
      var b = el("button", "btn ghost small", "Remove");
      b.type = "button";
      b.setAttribute("aria-label", "Remove row " + (i + 1));
      b.addEventListener("click", function () {
        state.rows.splice(state.rows.indexOf(r), 1); save(); renderEditor(); renderResults();
      });
      del.appendChild(b);
      tr.appendChild(del);
      body.appendChild(tr);
      paintRowStatus(tr, r);
    });
    $("empty").hidden = state.rows.length > 0;
    $("editor").hidden = state.rows.length === 0;
    paintCats();
  }
  function paintRowStatus(tr, r) {
    var res = M.makeItem(r), st = tr.querySelector(".rowst");
    st.textContent = res.errors.length ? "Check" : "";
    st.title = res.errors.join("; ");
    tr.classList.toggle("bad", res.errors.length > 0);
  }
  function paintCats() {
    var dl = $("cats"), seen = {};
    clear(dl);
    state.rows.forEach(function (r) {
      var c = (r.category || "").trim();
      if (c && !seen[c]) { seen[c] = 1; var o = el("option"); o.value = c; dl.appendChild(o); }
    });
  }
  function addRow(raw) {
    state.rows.push(Object.assign({ id: makeId(), name: "", category: "", units: "", price: "", cost: "" }, raw));
  }

  // ---------- results ----------
  function validItems() {
    var items = [], bad = 0;
    state.rows.forEach(function (r) {
      var res = M.makeItem(r);
      if (res.item) items.push(res.item); else bad++;
    });
    return { items: items, bad: bad };
  }

  function tile(k, v, st) {
    var t = el("div", "tile" + (st ? " cls-" + st : ""));
    t.appendChild(el("span", "n", v));
    t.appendChild(el("span", "k", k));
    return t;
  }

  var last = null;
  function renderResults() {
    var o = opts(), errs = [];
    if (o.popBp == null) errs.push("Popularity factor must be a percentage above 0 and up to 100.");
    if (o.taxBp == null) errs.push("Tax included in prices must be a percentage from 0 to 50.");
    var v = validItems();
    if (v.bad) errs.push(v.bad + " row(s) marked “Check” are incomplete and left out — hover the mark to see why.");
    $("msg").textContent = errs.join("\n");

    var tiles = $("tiles"), groups = $("groups");
    clear(tiles); clear(groups);
    last = null;
    var ok = o.popBp != null && o.taxBp != null && v.items.length > 0;
    $("results").hidden = !ok;
    if (!ok) return;

    var a = M.analyze(v.items, o);
    last = a;
    var t = a.totals;
    tiles.appendChild(tile("Dishes analysed", String(t.count)));
    M.CLASSES.forEach(function (k) { tiles.appendChild(tile(M.LABEL[k] + "s", String(t.counts[k]), k)); });
    tiles.appendChild(tile("Total contribution", money(t.cm)));
    tiles.appendChild(tile("Food cost (of net sales)", M.bpText(t.foodCostBp)));
    var p = (state.settings.period || "").trim();
    $("period-out").textContent = p ? "Period: " + p : "";

    a.groups.forEach(function (g) { groups.appendChild(groupCard(g)); });
  }

  function groupCard(g) {
    var card = el("section", "card group");
    var head = el("div", "reghead");
    head.appendChild(el("h2", null, g.category));
    var facts = el("p", "fine");
    facts.textContent = g.count + " dishes · " + g.units.toLocaleString(cur() === "INR" ? "en-IN" : "en-PH") + " sold · average contribution margin " +
      money(g.avgCm) + " · popular at " + M.bpText(g.popThresholdBp) + " of sales or more";
    head.appendChild(facts);
    card.appendChild(head);

    if (g.avgCm == null) {
      card.appendChild(el("p", "empty", "No units sold in this section yet, so nothing can be classified."));
      return card;
    }
    card.appendChild(matrix(g));

    var wrap = el("div", "tablewrap");
    var tb = el("table", "breakdown reg");
    var thead = el("thead"), hr = el("tr");
    ["Dish", "Class", "Sold", "Menu mix", "Price", "Plate cost", "Margin / dish", "Food cost", "Total margin", "Action"].forEach(function (h, i) {
      hr.appendChild(el("th", i >= 2 && i <= 8 ? "num" : null, h));
    });
    thead.appendChild(hr); tb.appendChild(thead);
    var body = el("tbody");
    g.items.slice().sort(function (x, y) { return y.cmTotal - x.cmTotal; }).forEach(function (r) {
      var tr = el("tr");
      tr.appendChild(el("td", null, r.name));
      var c = el("td"); c.appendChild(badge(r.cls)); tr.appendChild(c);
      tr.appendChild(el("td", "num", String(r.units)));
      tr.appendChild(el("td", "num", M.bpText(r.mixBp)));
      tr.appendChild(el("td", "num", money(r.price)));
      tr.appendChild(el("td", "num", money(r.cost)));
      tr.appendChild(el("td", "num" + (r.belowCost ? " neg" : ""), money(r.cm)));
      tr.appendChild(el("td", "num", M.bpText(r.foodCostBp)));
      tr.appendChild(el("td", "num" + (r.cmTotal < 0 ? " neg" : ""), money(r.cmTotal)));
      var act = el("td", "act");
      act.appendChild(el("b", null, M.VERB[r.cls]));
      if (r.targetPrice != null) act.appendChild(el("span", "fine", "Price for average margin: " + money(r.targetPrice)));
      if (r.belowCost) act.appendChild(el("span", "fine warnx", "Sells below plate cost"));
      tr.appendChild(act);
      body.appendChild(tr);
    });
    tb.appendChild(body);
    var foot = el("tfoot"), fr = el("tr");
    fr.appendChild(el("td", null, "Section total"));
    fr.appendChild(el("td"));
    fr.appendChild(el("td", "num", String(g.units)));
    fr.appendChild(el("td", "num", "100%"));
    fr.appendChild(el("td"));
    fr.appendChild(el("td"));
    fr.appendChild(el("td", "num", "avg " + money(g.avgCm)));
    fr.appendChild(el("td", "num", M.bpText(g.foodCostBp)));
    fr.appendChild(el("td", "num", money(g.cm)));
    fr.appendChild(el("td"));
    foot.appendChild(fr); tb.appendChild(foot);
    wrap.appendChild(tb);
    card.appendChild(wrap);

    var pl = el("div", "placement");
    pl.appendChild(el("h3", null, "Suggested order in this section"));
    var ol = el("ol");
    g.placement.forEach(function (x) {
      var li = el("li");
      li.appendChild(el("b", null, x.name));
      li.appendChild(document.createTextNode(" "));
      li.appendChild(badge(x.cls));
      li.appendChild(el("span", "slot", x.slot));
      ol.appendChild(li);
    });
    pl.appendChild(ol);
    card.appendChild(pl);
    return card;
  }

  function badge(cls) {
    var b = el("span", "badge cls-" + (cls || "none"), cls ? M.LABEL[cls] : "No sales");
    return b;
  }

  // Scatter: menu mix (x) against contribution margin per dish (y), split at the two thresholds.
  function matrix(g) {
    var W = 640, H = 340, L = 64, R = 16, T = 16, B = 40;
    var xs = g.items.map(function (r) { return r.mixBp; }).concat([g.popThresholdBp]);
    var ys = g.items.map(function (r) { return r.cm; }).concat([g.avgCm]);
    var xMax = Math.max.apply(null, xs) * 1.12 || 1;
    var yMin = Math.min(0, Math.min.apply(null, ys)), yMax = Math.max.apply(null, ys);
    var span = (yMax - yMin) || 1; yMax += span * 0.1; if (yMin < 0) yMin -= span * 0.05;
    function X(v) { return L + (W - L - R) * v / xMax; }
    function Y(v) { return T + (H - T - B) * (yMax - v) / (yMax - yMin); }

    var box = el("div", "chart");
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Menu engineering matrix for " + g.category + ": popularity across, margin up" });
    var x0 = X(g.popThresholdBp), y0 = Y(g.avgCm);
    // quadrant shading
    s.appendChild(svg("rect", { x: x0, y: T, width: W - R - x0, height: y0 - T, "class": "q q-star" }));
    s.appendChild(svg("rect", { x: x0, y: y0, width: W - R - x0, height: H - B - y0, "class": "q q-plowhorse" }));
    s.appendChild(svg("rect", { x: L, y: T, width: x0 - L, height: y0 - T, "class": "q q-puzzle" }));
    s.appendChild(svg("rect", { x: L, y: y0, width: x0 - L, height: H - B - y0, "class": "q q-dog" }));
    s.appendChild(svg("line", { x1: L, y1: H - B, x2: W - R, y2: H - B, "class": "axis" }));
    s.appendChild(svg("line", { x1: L, y1: T, x2: L, y2: H - B, "class": "axis" }));
    if (yMin < 0) s.appendChild(svg("line", { x1: L, y1: Y(0), x2: W - R, y2: Y(0), "class": "axis" }));
    s.appendChild(svg("line", { x1: x0, y1: T, x2: x0, y2: H - B, "class": "cut" }));
    s.appendChild(svg("line", { x1: L, y1: y0, x2: W - R, y2: y0, "class": "cut" }));
    // quadrant names
    s.appendChild(svg("text", { x: W - R - 6, y: T + 14, "text-anchor": "end", "class": "qn" }, "STARS"));
    s.appendChild(svg("text", { x: W - R - 6, y: H - B - 6, "text-anchor": "end", "class": "qn" }, "PLOWHORSES"));
    s.appendChild(svg("text", { x: L + 6, y: T + 14, "class": "qn" }, "PUZZLES"));
    s.appendChild(svg("text", { x: L + 6, y: H - B - 6, "class": "qn" }, "DOGS"));
    // axis labels
    s.appendChild(svg("text", { x: (L + W - R) / 2, y: H - 8, "text-anchor": "middle" }, "Menu mix (share of units sold) →"));
    s.appendChild(svg("text", { x: x0, y: H - B + 14, "text-anchor": "middle" }, M.bpText(g.popThresholdBp)));
    s.appendChild(svg("text", { x: L - 6, y: y0 + 4, "text-anchor": "end" }, money(g.avgCm).replace(/\.00$/, "")));
    s.appendChild(svg("text", { x: 14, y: (T + H - B) / 2, "text-anchor": "middle", transform: "rotate(-90 14 " + (T + H - B) / 2 + ")" }, "Margin per dish →"));
    g.items.forEach(function (r) {
      var cx = X(r.mixBp), cy = Y(r.cm);
      var gp = svg("g", { "class": "pt cls-" + r.cls });
      gp.appendChild(svg("title", {}, r.name + " — " + M.LABEL[r.cls] + ": " + M.bpText(r.mixBp) + " of sales, " + money(r.cm) + " margin"));
      gp.appendChild(svg("circle", { cx: cx, cy: cy, r: 6 }));
      var right = cx < W - 150;
      var name = r.name.length > 22 ? r.name.slice(0, 21) + "…" : r.name;
      gp.appendChild(svg("text", { x: right ? cx + 9 : cx - 9, y: cy + 4, "text-anchor": right ? "start" : "end" }, name));
      s.appendChild(gp);
    });
    box.appendChild(s);
    return box;
  }

  // ---------- files ----------
  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function bindFiles() {
    $("add").addEventListener("click", function () {
      var lastCat = state.rows.length ? state.rows[state.rows.length - 1].category : "";
      addRow({ category: lastCat }); save(); renderEditor(); renderResults();
      var inputs = $("rows").querySelectorAll("tr:last-child input");
      if (inputs[0]) inputs[0].focus();
    });
    $("demo").addEventListener("click", loadSample);
    $("sample").addEventListener("click", function () {
      if (state.rows.length && !window.confirm("Replace your dishes with the sample menu?")) return;
      loadSample();
    });
    $("clear").addEventListener("click", function () {
      if (!state.rows.length || !window.confirm("Delete all " + state.rows.length + " dishes from this browser?")) return;
      state.rows = []; save(); renderEditor(); renderResults();
    });
    $("export").addEventListener("click", function () {
      var all = state.rows.map(function (r) { return M.makeItem(r).item; }).filter(Boolean);
      download("menu-items.csv", M.itemsCSV(all), "text/csv");
    });
    $("export-results").addEventListener("click", function () {
      if (last) download("menu-engineering-results.csv", M.resultsCSV(last), "text/csv");
    });
    $("print").addEventListener("click", function () { window.print(); });
    $("import").addEventListener("change", function () {
      var f = this.files && this.files[0], input = this;
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var res = M.importCSV(String(rd.result));
        var replace = res.items.length && (!state.rows.length || window.confirm("Replace your " + state.rows.length + " dishes with the " + res.items.length + " imported? (Cancel adds them to the list.)"));
        if (replace) state.rows = [];
        res.items.forEach(function (it) {
          addRow({ name: it.name, category: it.category, units: String(it.units), price: M.minorToText(it.price), cost: M.minorToText(it.cost) });
        });
        save(); renderEditor(); renderResults();
        var im = $("import-msg");
        im.className = "errors" + (res.errors.length ? "" : " ok");
        im.textContent = "Imported " + res.items.length + " dish(es)." + (res.errors.length ? " Skipped:\n" + res.errors.slice(0, 12).join("\n") + (res.errors.length > 12 ? "\n…and " + (res.errors.length - 12) + " more" : "") : "");
        input.value = "";
      };
      rd.onerror = function () { $("import-msg").textContent = "Could not read that file."; };
      rd.readAsText(f);
    });
  }
  function loadSample() {
    state.rows = [];
    SAMPLE.forEach(function (s) { addRow({ name: s[0], category: s[1], units: s[2], price: s[3], cost: s[4] }); });
    if (!state.settings.period) state.settings.period = "Sample — last 4 weeks";
    save(); paintSettings(); renderEditor(); renderResults();
  }

  paintSettings();
  bindSettings();
  bindFiles();
  renderEditor();
  renderResults();
})();
