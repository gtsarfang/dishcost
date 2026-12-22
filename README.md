# DishCost

A small installable web app for pricing dishes at **33% food cost**.

**Live app:** https://gtsarfang.github.io/dishcost/

## What it does

- Enter a dish name, optional servings, and ingredient rows.
- For each ingredient, enter the pack price, pack size/unit, and amount used.
- Results update instantly:
  - Ingredient cost for the dish
  - Cost per serving
  - Minimum menu price at 33% food cost (`cost per serving ÷ 0.33`)
  - Suggested menu price, rounded up to the nearest 0.50 (or nearest 1 for zero-decimal currencies)
- Each ingredient row shows its cost and its percentage of the dish's total ingredient cost.
- The summary shows the dish's **Total weight** and **Weight per serving** in grams, adding g/kg/lb ingredients together (including portions of sub-recipes). `each` and ml/L items are listed separately below it because they don't convert to weight.
- Servings can be entered as a count or as a serving size (for example 180 g, 250 ml, or 1 each). With a serving size, DishCost calculates how many servings the dish makes from its matching total weight, volume, or each count.
- A saved dish can be used as an ingredient in another dish with **Use a recipe**. Enter how many of its servings the parent dish uses.
- Dishes save automatically in the browser on that computer.
- Export creates one JSON backup file. Import merges dishes from a backup file.
- Install it as a desktop app from Edge or Chrome: open the live link, then use the install icon in the address bar or the **Install app** button.

Recipes and costs stay on the device. Nothing is uploaded to a server. The app code is hosted publicly on GitHub Pages; no recipe data is in the repository.

## Using one recipe inside another

1. Build and save the component recipe first, for example a mousse. Set its **Servings** to the number of portions the batch makes, or switch to **Serving size** and enter the portion size (for example 180 g); the app then works out the serving count.
2. Open the parent dish and click **Use a recipe**.
3. Pick the component recipe and enter how many of its servings the parent uses. Choosing a recipe fills in 1 serving by default.
4. The parent row shows the component's cost per serving and its share of the parent dish. It updates automatically when the component's ingredients or servings change.

Recipe links are blocked from creating loops, such as a mousse that uses the chicken that uses the mousse. Deleting a recipe that is used elsewhere warns first; the affected rows then show as missing until a new recipe is chosen. Export includes all dishes, so recipe links keep working when the backup is imported elsewhere.

## Sharing recipes

Each person has their own local recipe list in this version. To share, use **Export** and send the JSON file; the other person uses **Import**.

A single shared live recipe list is intentionally left for a later phase.

## Notes and limits

- Units convert automatically within weight (g/kg/lb), volume (ml/L), and count (each). Cups are not converted to grams because that depends on the ingredient. Total weight adds weight units only; count and volume items are listed separately.
- Clearing the browser's site data removes locally saved recipes. Export a backup first.
- Fixed at 33% food cost in this version.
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
