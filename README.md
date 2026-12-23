# DishCost

A small installable web app for costing recipes and pricing final dishes at your target food cost (33% by default).

**Live app:** https://gtsarfang.github.io/dishcost/

## What it does

- Three lists in the sidebar: **Final dishes** (what you sell), **Recipes** (components you make, like a stock, sauce or mousse) and **Master ingredients** (what you buy and what it weighs — see below). The **+ New …** button always adds to the list you're viewing, and the **Dish name / Recipe name** selector above the title moves an item between final dishes and recipes.
- Enter a name, optional servings, and ingredient rows.
- For each ingredient, enter the pack price, pack size/unit, and amount used — or type the name of a master ingredient (or pick it from the list) to use its saved pack price and conversions.
- Results update instantly:
  - Ingredient cost for the item
  - Cost per serving
  - Minimum menu price at your food cost percentage (`cost per serving ÷ food cost %`)
  - Suggested menu price, rounded up to the nearest 0.50 (or nearest 1 for zero-decimal currencies)
- **Food cost** in the sidebar sets the target percentage (1–100, saved with your data). The summary's cost bar, "Minimum at …%" label and formula update with it.
- Each ingredient row shows its cost and its percentage of the item's total ingredient cost.
- Units are grouped by family and convert automatically:
  - Weight: mg, g, kg, oz, lb — all converted to **grams** for costs, amounts and totals
  - Volume: ml, cl, dl, L, tsp, tbsp, fl oz, cup, pt, qt, gal — converted to **millilitres** (US customary values)
  - Count: each
- The summary shows **Total weight** and **Weight per serving** in grams, adding all weight ingredients together (including portions of sub-recipes). Volume and `each` items only count toward weight when the master ingredient says what they weigh; anything that couldn't be converted is listed below it as "Not counted in weight".
- Servings can be entered as a count or as a serving size (for example 180 g, 1 cup, or 1 each). With a serving size, DishCost calculates how many servings the item makes from its matching total weight, volume, or each count.
- A saved recipe can be used as an ingredient in another recipe or a final dish with **Use a recipe**. Enter how many of its servings the parent uses.
- Items save automatically in the browser on that computer.
- Export creates one JSON backup file. Import merges items from a backup file.
- Install it as a desktop app from Edge or Chrome: open the live link, then use the install icon in the address bar or the **Install app** button.

Recipes and costs stay on the device. Nothing is uploaded to a server. The app code is hosted publicly on GitHub Pages; no recipe data is in the repository.

## Using one recipe inside another

1. Open the **Recipes** tab and build the component recipe first, for example a mousse. Set its **Servings** to the number of portions the batch makes, or switch to **Serving size** and enter the portion size (for example 180 g); the app then works out the serving count.
2. Open the parent recipe or final dish and click **Use a recipe**.
3. Pick the recipe and enter how many of its servings the parent uses. Choosing a recipe fills in 1 serving by default.
4. The parent row shows the recipe's cost per serving and its share of the parent item. It updates automatically when the recipe's ingredients or servings change.

Recipe links are blocked from creating loops, such as a mousse that uses the chicken that uses the mousse. Deleting a recipe that is used elsewhere warns first; the affected rows then show as missing until a new recipe is chosen. Export includes all recipes and dishes, so links keep working when the backup is imported elsewhere. Backups from older versions still import: any item that was used as a recipe is placed in the Recipes tab.

## Master ingredients

The **Master ingredients** tab is your price book for things you buy by the piece or by volume but use by weight. Fill in once, use in every recipe:

1. Click **+ New item** and enter what you paid for a pack:
   - **Broccolini:** pack price $36, pack size 18, pack unit `each`, piece name **bunch**, then `1 bunch weighs 50 g`. DishCost shows **$2.00 per bunch** and **$0.04 per g**.
   - **Milk:** pack price $4, pack size 1, pack unit `gal`, then `1 cup weighs 245 g`. DishCost shows **$4.00 per gal**, **$0.001 per g** and **$0.0011 per ml**.
2. In a recipe or dish, type the master ingredient's name in the Ingredient cell (or pick it from the list that appears). The row switches to the saved pack — it shows the pack cost and the conversion, and the unit list for **Amount used** includes every unit the item supports. Enter 500 g of broccolini and the row costs **$20.00**; the same row also accepts `bunch`.
3. Change the pack price (or the weight per bunch, or the density) in the Master ingredients tab and every linked row reprices immediately.

How the conversions work:

- **1 piece weighs __ g** converts between the counted unit (`bunch`, `each`, …) and all weight units.
- **1 cup / tbsp / tsp / ml / L / fl oz / gal weighs __ g** converts between volume and weight (and weight back to volume). Leave it empty for items you never weigh.
- The pack unit does not have to match the recipe unit: a pack bought in kg or lb can still be used in bunches if "1 bunch weighs __ g" is set, and a count-only item (no weight set) still works when the recipe uses `bunch` / `each`.
- If a recipe asks for a unit the item has no conversion for (for example grams of Milk after the density was cleared), the row shows a plain message saying what to fill in and the dish price leaves that row out until it's fixed.
- Rows can be switched back to a one-off price with the select in the Ingredient cell (choose **One-off price…**); the name is kept.
- Deleting a master ingredient that is used somewhere warns first; the affected rows show as "Master ingredient not found" until a new one is chosen.
- Master ingredients travel with **Export** / **Import** (backup version 4). Older backups import fine — they simply have no master ingredients.

## Sharing recipes

Each person has their own local recipe list in this version. To share, use **Export** and send the JSON file; the other person uses **Import**.

A single shared live recipe list is intentionally left for a later phase.

## Notes and limits

- On a one-off row (no master ingredient), pack and amount units must be in the same family (weight with weight, volume with volume, or both each). A master ingredient's saved conversions bridge the families for its linked rows.
- Volume is never converted to grams unless the master ingredient states what that volume weighs, because the weight of a cup, litre or gallon depends on the ingredient. Total weight adds grams only; unweighed volume and count items are listed separately.
- For a counted item, the single "weighs __" figure is the usable weight of one piece as you use it — one number per item, so re-weigh and update it if your supplier's bunches change size.
- Clearing the browser's site data removes locally saved items. Export a backup first.
- Tested on Windows with Microsoft Edge. The layout also works on narrower screens.

## Local preview

The app has no build step or dependencies. From this folder:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8765/`.

## Tests

```powershell
node --test tests/core.test.js
```

## License

MIT — see [LICENSE](LICENSE). You can copy, modify, and share DishCost, including as your own fork.
