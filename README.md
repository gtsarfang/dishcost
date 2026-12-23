# DishCost

A small installable web app for costing recipes and pricing final dishes at your target food cost (33% by default).

**Live app:** https://gtsarfang.github.io/dishcost/

## What it does

- Two lists in the sidebar: **Final dishes** (what you sell) and **Recipes** (components you make, like a stock, sauce or mousse). The **+ New dish / + New recipe** button always adds to the list you're viewing, and the **Dish name / Recipe name** selector above the title moves an item between the two lists.
- Enter a name, optional servings, and ingredient rows.
- For each ingredient, enter the pack price, pack size/unit, and amount used.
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
- The summary shows **Total weight** and **Weight per serving** in grams, adding all weight ingredients together (including portions of sub-recipes). Volume and `each` items are listed separately below it because millilitres don't convert to grams without the ingredient's density.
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

## Sharing recipes

Each person has their own local recipe list in this version. To share, use **Export** and send the JSON file; the other person uses **Import**.

A single shared live recipe list is intentionally left for a later phase.

## Notes and limits

- Pack and amount units must be in the same family (weight with weight, volume with volume, or both each).
- Volume is never converted to grams because the weight of a cup, litre or gallon depends on the ingredient. Total weight adds weight units only; count and volume items are listed separately.
- Clearing the browser's site data removes locally saved recipes. Export a backup first.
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
