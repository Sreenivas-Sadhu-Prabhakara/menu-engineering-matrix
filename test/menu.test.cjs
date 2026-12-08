"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../assets/menu.js");

function item(name, category, units, price, cost) {
  const r = M.makeItem({ name, category, units: String(units), price: String(price), cost: String(cost) });
  assert.deepEqual(r.errors, []);
  return r.item;
}

// Worked example used in the README: four mains, prices without tax.
const MAINS = [
  item("Paneer tikka", "Mains", 100, 300, 100),   // CM 200
  item("Dal makhani", "Mains", 200, 200, 120),    // CM 80
  item("Prawn curry", "Mains", 20, 400, 150),     // CM 250
  item("Veg pulao", "Mains", 30, 150, 100)        // CM 50
];

test("parsing: quantities, money in minor units, percentages in basis points", () => {
  assert.equal(M.parseQty("1,200"), 1200);
  assert.equal(M.parseQty("12.5"), null);
  assert.equal(M.parseQty("-3"), null);
  assert.equal(M.parseQty(""), null);
  assert.equal(M.parseMoney("180"), 18000);
  assert.equal(M.parseMoney("₹1,234.05"), 123405);
  assert.equal(M.parseMoney("₱99.5"), 9950);
  assert.equal(M.parseMoney("0.1"), 10);
  assert.equal(M.parseMoney("1.234"), null);
  assert.equal(M.parseMoney("-5"), null);
  assert.equal(M.parseMoney(""), null);
  assert.equal(M.parseMoney("0.10") + M.parseMoney("0.20"), 30);
  assert.equal(M.parseBp("70"), 7000);
  assert.equal(M.parseBp("12.5%"), 1250);
  assert.equal(M.parseBp(""), 0);
  assert.equal(M.parseBp("abc"), null);
});

test("formatting: INR lakh grouping, PHP thousands, percentages", () => {
  assert.equal(M.formatMoney(12345678905, "INR"), "₹12,34,56,789.05");
  assert.equal(M.formatMoney(12345678905, "PHP"), "₱123,456,789.05");
  assert.equal(M.formatMoney(-150, "INR"), "-₹1.50");
  assert.equal(M.minorToText(-150), "-1.50");
  assert.equal(M.bpText(2857), "28.57%");
  assert.equal(M.bpText(1250), "12.5%");
  assert.equal(M.bpText(7000), "70%");
});

test("makeItem reports every problem with a row", () => {
  const r = M.makeItem({ name: " ", units: "x", price: "abc", cost: "" });
  assert.equal(r.item, null);
  assert.equal(r.errors.length, 4);
});

test("integer helpers round half up and strip included tax exactly", () => {
  assert.equal(M.divRound(5, 2), 3);
  assert.equal(M.divRound(-5, 2), -3);
  assert.equal(M.divRound(4, 3), 1);
  assert.equal(M.netOfTax(10500, 500), 10000);      // ₹105 incl. 5% -> ₹100
  assert.equal(M.netOfTax(11200, 1200), 10000);     // ₱112 incl. 12% -> ₱100
  assert.equal(M.netOfTax(9999, 0), 9999);
});

test("worked example: the four classes, averages and thresholds", () => {
  const g = M.analyzeGroup(MAINS, { popBp: 7000 });
  const by = Object.fromEntries(g.items.map((r) => [r.name, r]));
  assert.equal(by["Paneer tikka"].cls, "star");
  assert.equal(by["Dal makhani"].cls, "plowhorse");
  assert.equal(by["Prawn curry"].cls, "puzzle");
  assert.equal(by["Veg pulao"].cls, "dog");

  assert.equal(g.units, 350);
  assert.equal(g.cm, 4250000);                // ₹42,500 total contribution
  assert.equal(g.avgCm, 12143);               // ₹121.43 weighted average CM
  assert.equal(g.popThresholdBp, 1750);       // 70% of a 25% equal share
  assert.equal(g.foodCostBp, 4848);           // 40,000 / 82,500
  assert.equal(by["Paneer tikka"].mixBp, 2857);
  assert.equal(by["Paneer tikka"].cm, 20000);
  assert.equal(by["Paneer tikka"].foodCostBp, 3333);
  assert.equal(by["Paneer tikka"].cmTotal, 2000000);
  assert.deepEqual(g.counts, { star: 1, plowhorse: 1, puzzle: 1, dog: 1 });
});

test("reprice target brings a Plowhorse or Dog up to the average margin", () => {
  const g = M.analyzeGroup(MAINS, {});
  const by = Object.fromEntries(g.items.map((r) => [r.name, r]));
  assert.equal(by["Dal makhani"].targetPrice, 24200);   // 120 + 121.43 -> ₹242
  assert.equal(by["Veg pulao"].targetPrice, 22200);     // 100 + 121.43 -> ₹222
  assert.equal(by["Paneer tikka"].targetPrice, undefined);
  // With tax included in the menu price the target is grossed back up.
  assert.equal(M.targetPrice(5000, 600000, 100, 500), 11600); // net 110 -> 115.50 -> ₹116
  assert.equal(M.targetPrice(5000, 600000, 100, 0), 11000);
  // The target price really does reach the average CM.
  const t = by["Dal makhani"].targetPrice;
  assert.ok((t - 12000) * g.units >= g.cm);
});

test("thresholds are inclusive and exact (no float drift)", () => {
  // Two dishes: equal share 50%, threshold 35%. 35 of 100 is exactly on the line -> popular.
  const g = M.analyzeGroup([item("A", "", 35, 100, 40), item("B", "", 65, 100, 40)], { popBp: 7000 });
  assert.equal(g.items[0].highPop, true);
  // Equal margins are both at the average -> both high margin -> both Stars.
  assert.deepEqual(g.items.map((r) => r.cls), ["star", "star"]);
  // 34 of 100 is just under.
  const h = M.analyzeGroup([item("A", "", 34, 100, 40), item("B", "", 66, 100, 40)], { popBp: 7000 });
  assert.equal(h.items[0].cls, "puzzle");
  // A factor of 100% means "at least an equal share".
  const k = M.analyzeGroup([item("A", "", 49, 100, 40), item("B", "", 51, 100, 40)], { popBp: 10000 });
  assert.equal(k.items[0].highPop, false);
  // Prices like 0.10 and 0.20 that drift in floats classify cleanly.
  const f = M.analyzeGroup([item("A", "", 10, "0.30", "0.10"), item("B", "", 10, "0.30", "0.10"), item("C", "", 10, "0.30", "0.10")], {});
  assert.deepEqual(f.items.map((r) => r.cls), ["star", "star", "star"]);
});

test("tax-inclusive prices change margins but not popularity", () => {
  const items = [item("Lechon kawali", "Ulam", 80, 280, 110), item("Sinigang", "Ulam", 40, 224, 70)];
  const g = M.analyzeGroup(items, { taxBp: 1200 });
  assert.equal(g.items[0].net, 25000);
  assert.equal(g.items[1].net, 20000);
  assert.equal(g.items[0].cm, 14000);
  assert.equal(g.sales, 280 * 100 * 80 + 224 * 100 * 40);
  assert.equal(g.netSales, 25000 * 80 + 20000 * 40);
});

test("edge cases: no sales, one dish, below-cost dish", () => {
  const z = M.analyzeGroup([item("A", "", 0, 100, 40), item("B", "", 0, 100, 40)], {});
  assert.equal(z.items[0].cls, null);
  assert.equal(z.avgCm, null);
  assert.deepEqual(z.placement, []);

  const one = M.analyzeGroup([item("Only", "", 5, 100, 40)], {});
  assert.equal(one.items[0].cls, "star");

  const loss = M.analyzeGroup([item("Loss", "", 50, 100, 140), item("Win", "", 50, 100, 40)], {});
  assert.equal(loss.items[0].belowCost, true);
  assert.equal(loss.items[0].cm, -4000);
  assert.equal(loss.items[0].cls, "plowhorse");

  const free = M.analyzeGroup([item("Free water", "", 10, 0, 0)], {});
  assert.equal(free.items[0].foodCostBp, null);
  assert.equal(M.analyzeGroup([], {}).popThresholdBp, null);
});

test("placement orders Stars, Puzzles, Plowhorses, Dogs and highlights the leaders", () => {
  const p = M.analyzeGroup(MAINS, {}).placement;
  assert.deepEqual(p.map((x) => x.name), ["Paneer tikka", "Prawn curry", "Dal makhani", "Veg pulao"]);
  assert.deepEqual(p.map((x) => x.position), [1, 2, 3, 4]);
  assert.match(p[0].slot, /highlight/);
  assert.match(p[1].slot, /highlight/);
  assert.match(p[3].slot, /remove/);
});

test("analyze groups by section by default, or the whole menu together", () => {
  const drinks = [item("Cold coffee", "Drinks", 300, 120, 35), item("Fresh lime", "Drinks", 50, 80, 15)];
  const all = MAINS.concat(drinks);
  const a = M.analyze(all, { scope: "category" });
  assert.deepEqual(a.groups.map((g) => g.category), ["Mains", "Drinks"]);
  assert.equal(a.totals.count, 6);
  assert.equal(a.totals.units, 700);
  assert.equal(a.totals.cm, 4250000 + 8500 * 300 + 6500 * 50);
  assert.equal(a.totals.counts.star + a.totals.counts.plowhorse + a.totals.counts.puzzle + a.totals.counts.dog, 6);
  // Fresh lime: low popularity (50 < 70% x 50% x 350) and below the drinks' average CM -> Dog.
  assert.equal(a.groups[1].items[1].cls, "dog");

  const w = M.analyze(all, { scope: "menu" });
  assert.equal(w.groups.length, 1);
  assert.equal(w.groups[0].category, "Whole menu");
  assert.equal(w.totals.cm, a.totals.cm);
  // Comparing across sections changes classes: next to the mains, cold coffee's margin is below average.
  assert.equal(a.groups[1].items[0].cls, "star");
  assert.equal(w.groups[0].items.find((r) => r.name === "Cold coffee").cls, "plowhorse");

  const u = M.analyze([item("Mystery", "", 1, 10, 5)], {});
  assert.equal(u.groups[0].category, "Uncategorised");
});

test("CSV import: aliases, bad rows reported by row number, missing columns", () => {
  const csv = "﻿Dish,Section,Qty,Menu price,Plate cost\r\n" +
    "Masala dosa,Breakfast,420,\"1,10.00\",32\r\n" +
    "\"Idli, 2 pcs\",Breakfast,610,60,14.5\r\n" +
    "Bad row,Breakfast,ten,60,10\r\n";
  const r = M.importCSV(csv);
  assert.equal(r.items.length, 2);
  assert.equal(r.items[1].name, "Idli, 2 pcs");
  assert.equal(r.items[1].cost, 1450);
  assert.equal(r.items[0].price, 11000);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /^row 4: units sold/);

  assert.match(M.importCSV("name,price\nA,10").errors[0], /missing column\(s\): units, cost/);
  assert.deepEqual(M.importCSV("").errors, ["file is empty"]);
});

test("CSV export round-trips and blocks formula injection", () => {
  const items = [item("=HYPERLINK(\"x\")", "Snacks", 5, "12.50", 4), item("Vada, 2 pcs", "Snacks", 9, 40, 9)];
  const out = M.itemsCSV(items);
  assert.match(out, /^name,category,units,price,cost\r\n/);
  assert.ok(out.includes("\"'=HYPERLINK(\"\"x\"\")\""));
  const back = M.importCSV(out);
  assert.deepEqual(back.errors, []);
  assert.equal(back.items[1].name, "Vada, 2 pcs");
  assert.equal(back.items[0].price, 1250);

  const res = M.resultsCSV(M.analyze(MAINS, {}));
  const lines = res.trim().split("\r\n");
  assert.equal(lines.length, 5);
  assert.equal(lines[2], "Mains,Dal makhani,200,57.14%,200.00,200.00,120.00,80.00,60%,16000.00,Plowhorse,Reprice,242.00");
});
