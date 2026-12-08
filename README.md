# Menu engineering matrix

A free, browser-only tool for cafes, restaurants and cloud kitchens: enter each dish's
**units sold**, **menu price** and **plate cost**, and every dish is classified as a
**Star, Plowhorse, Puzzle or Dog** by margin times popularity — with what to do about it
(promote, reprice, reposition, drop) and a suggested order for each menu section.
Part of the **Open MSME** family of free tools for micro and small businesses in
**India and the Philippines**.

Live: <https://sreenivas-sadhu-prabhakara.github.io/menu-engineering-matrix/>

## What it does

- **Dish list**: name, menu section, units sold in the period, menu price and plate cost.
  Type them in, import a CSV (`name, category, units, price, cost` — common header names
  like `dish`, `qty`, `plate_cost` also work; bad rows are reported by row number and
  skipped) or load the sample menu.
- **Classification** per dish, within each menu section (or across the whole menu if you
  choose): contribution margin, menu-mix share, food cost %, total margin, and the class.
- **Actions**: Stars → promote, Plowhorses → reprice (with the **price that would bring the
  dish up to the section's average margin**), Puzzles → reposition, Dogs → drop or rework.
  Dishes that sell below plate cost are flagged.
- **Matrix chart** for each section: popularity across, margin up, split at the two
  thresholds.
- **Suggested order** for each section: Stars, then Puzzles, then Plowhorses, Dogs last or
  removed, with the leading Star and Puzzle flagged for a highlight.
- Settings: popularity factor (70% default), tax included in menu prices (stripped before
  margins are computed), ₹ INR or ₱ PHP display, a period label for the printout.
- Export the dish list or the full results as CSV; print or save the results as PDF.

## Who it's for

Owners and managers of cafes, restaurants, canteens and cloud kitchens whose menu was
built by taste and habit, who have POS or KOT sales counts and a rough recipe cost for each
dish, and want to know which dishes actually earn their place.

## Named rules and methods it implements

| Rule / method | What the tool does |
|---|---|
| Menu engineering — M. Kasavana & D. Smith, *Menu Engineering: A Practical Guide to Menu Analysis* (1982) | Contribution margin = price − plate cost. High margin = at or above the weighted average margin (total margin ÷ total units). High popularity = menu-mix share at or above 70% of an equal share (0.7 ÷ number of dishes). Star / Plowhorse / Puzzle / Dog from the two tests |
| The "70% rule" for popularity | Default factor 70%, editable (1–100%) |
| Analyse within a menu category | Each section is classified on its own by default; whole-menu comparison is an option |
| Tax-inclusive menu prices (GST in India, VAT in the Philippines) | Not hard-coded. If your prices include tax, you enter the rate (check current rules) and it is removed before margins are computed; the reprice target adds it back |
| Menu placement (primacy, highlighting) | A suggested order and highlight flags — presented as a commonly used practice to test, not a proven rule |
| RFC 4180 (CSV) | Quoted fields on import/export; exported cells starting with `= + - @` are prefixed to stop spreadsheet formula injection |

There is no regulation behind menu engineering itself; it is a management method.

### Worked example (from the tests)

| Dish | Sold | Price | Plate cost | Margin | Class |
|---|---:|---:|---:|---:|---|
| Paneer tikka | 100 | ₹300 | ₹100 | ₹200 | Star |
| Dal makhani | 200 | ₹200 | ₹120 | ₹80 | Plowhorse — ₹242 reaches average margin |
| Prawn curry | 20 | ₹400 | ₹150 | ₹250 | Puzzle |
| Veg pulao | 30 | ₹150 | ₹100 | ₹50 | Dog |

Total margin ₹42,500 over 350 units → average ₹121.43. Popularity line: 70% × ¼ = 17.5%
of units (61.25 portions).

## Install and run

Static page — no build step, no dependencies, no network calls:

```sh
git clone https://github.com/Sreenivas-Sadhu-Prabhakara/menu-engineering-matrix
cd menu-engineering-matrix
python3 -m http.server 8173
```

Then open <http://localhost:8173/>. Run the tests of the core logic (Node 18+):

```sh
node --test
```

The calculations are in `assets/menu.js` (pure functions, no DOM); the UI is
`assets/app.js`.

## Scope and accuracy

- **Data stays in your browser** (localStorage). Nothing is uploaded. Clearing browser data
  deletes it — export a CSV to keep a copy.
- Money is held in whole paise / centavos and every high/low decision is an exact integer
  comparison. Shares and averages are rounded to two decimals for display only.
- Margin is **food cost only** — labour, fuel, rent, packaging and delivery-app commission
  are not included unless you put them into the plate cost. The tool does not cost recipes;
  bring your own plate cost.
- It does not pull sales from a POS; you enter or import the counts for one period.
- No tax rates are built in. Whether your menu prices may or must include GST/VAT is for you
  to check against current rules.
- Placement advice is a starting point to test. Studies of where diners look on a menu
  disagree.
- One period at a time; no history or trend between periods, no multi-outlet roll-up.
- Switching ₹/₱ changes the symbol only; nothing is converted.

MIT licensed. Part of Open MSME — <https://sreenivas-sadhu-prabhakara.github.io/openmsme/>.
