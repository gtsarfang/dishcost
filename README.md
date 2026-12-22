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
- Dishes save automatically in the browser on that computer.
- Export creates one JSON backup file. Import merges dishes from a backup file.
- Install it as a desktop app from Edge or Chrome: open the live link, then use the install icon in the address bar or the **Install app** button.

Recipes and costs stay on the device. Nothing is uploaded to a server. The app code is hosted publicly on GitHub Pages; no recipe data is in the repository.

## Sharing recipes

Each person has their own local recipe list in this version. To share, use **Export** and send the JSON file; the other person uses **Import**.

A single shared live recipe list is intentionally left for a later phase.

## Notes and limits

- Units convert automatically within weight (g/kg/lb), volume (ml/L), and count (each). Cups are not converted to grams because that depends on the ingredient.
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
