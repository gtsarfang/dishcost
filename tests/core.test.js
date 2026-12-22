const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../core.js");

function row(overrides) {
  return Object.assign(
    {
      id: "ing-1",
      name: "Flour",
      packPrice: "2.50",
      packSize: "1",
      packUnit: "kg",
      amount: "200",
      amountUnit: "g"
    },
    overrides || {}
  );
}

test("costs an ingredient across units of the same family", () => {
  assert.equal(Core.ingredientCost(row()).cost, 0.5);
  assert.equal(
    Core.ingredientCost(row({ packPrice: "4", packSize: "2", packUnit: "l", amount: "500", amountUnit: "ml" })).cost,
    1
  );
  assert.equal(
    Core.ingredientCost(row({ name: "Egg", packPrice: "3.60", packSize: "12", packUnit: "each", amount: "2", amountUnit: "each" })).cost,
    0.6
  );
  assert.equal(
    Core.ingredientCost(row({ packPrice: "4", packSize: "1", packUnit: "lb", amount: "0.5", amountUnit: "lb" })).cost,
    2
  );
  assert.ok(
    Math.abs(
      Core.ingredientCost(row({ packPrice: "4", packSize: "1", packUnit: "lb", amount: "250", amountUnit: "g" })).cost -
        2.2046226218
    ) < 0.000001
  );
  assert.ok(
    Math.abs(
      Core.ingredientCost(row({ packPrice: "8", packSize: "2", packUnit: "kg", amount: "1", amountUnit: "lb" })).cost -
        1.81436948
    ) < 0.000001
  );
});

test("rejects mismatched unit families and zero pack sizes", () => {
  const mismatch = Core.ingredientCost(row({ amountUnit: "ml" }));
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.invalid, true);
  assert.match(mismatch.error, /units must match/i);

  const zero = Core.ingredientCost(row({ packSize: "0" }));
  assert.equal(zero.valid, false);
  assert.match(zero.error, /more than 0/i);
});

test("marks partially filled rows as incomplete without treating them as errors", () => {
  const partial = Core.ingredientCost(row({ packPrice: "" }));
  assert.equal(partial.valid, false);
  assert.equal(partial.incomplete, true);
  assert.equal(partial.invalid, false);

  const blank = Core.ingredientCost(row({ name: "", packPrice: "", packSize: "", amount: "" }));
  assert.equal(blank.empty, true);
});

test("calculates dish total, per-serving cost and 33% price", () => {
  const dish = {
    servings: "1",
    ingredients: [
      row({ packPrice: "2.50", packSize: "1", packUnit: "kg", amount: "200", amountUnit: "g" }),
      row({ id: "ing-2", name: "Beef", packPrice: "12", packSize: "1", packUnit: "kg", amount: "250", amountUnit: "g" })
    ]
  };
  const calc = Core.calculateDish(dish);
  assert.equal(calc.totalCost, 3.5);
  assert.equal(calc.costPerServing, 3.5);
  assert.ok(Math.abs(calc.exactPrice - 10.606060606) < 0.000001);
  assert.equal(calc.roundedPrice, 11);
  assert.equal(calc.validCount, 2);
});

test("uses servings for per-serving price", () => {
  const dish = {
    servings: "2",
    ingredients: [row({ packPrice: "6.60", packSize: "1", packUnit: "kg", amount: "1", amountUnit: "kg" })]
  };
  const calc = Core.calculateDish(dish);
  assert.equal(calc.totalCost, 6.6);
  assert.equal(calc.costPerServing, 3.3);
  assert.ok(Math.abs(calc.exactPrice - 10) < 0.000001);
  assert.equal(calc.roundedPrice, 10);
});

test("falls back to one serving when servings is missing or not positive", () => {
  const dish = {
    servings: "",
    ingredients: [row({ packPrice: "3.30", packSize: "1", packUnit: "kg", amount: "1", amountUnit: "kg" })]
  };
  const calc = Core.calculateDish(dish);
  assert.equal(calc.servings, 1);
  assert.equal(calc.servingsValid, false);
  assert.equal(calc.costPerServing, 3.3);
  assert.equal(calc.roundedPrice, 10);
});

test("calculates each ingredient's percentage of the dish total", () => {
  assert.equal(Core.percentageOf(3, 4), 75);
  assert.equal(Core.percentageOf(0, 4), 0);
  assert.equal(Core.percentageOf(1, 0), null);
  assert.equal(Core.percentageOf(-1, 4), null);
  assert.equal(Core.percentageOf(Number.NaN, 4), null);
});

test("rounds up to the chosen increment and handles exact boundaries", () => {
  assert.equal(Core.roundUpTo(10, 0.5), 10);
  assert.equal(Core.roundUpTo(9.999999999999998, 0.5), 10);
  assert.equal(Core.roundUpTo(10.0001, 0.5), 10.5);
  assert.equal(Core.roundUpTo(10.01, 0.5), 10.5);
  assert.equal(Core.roundUpTo(3.03, 0.5), 3.5);
  assert.equal(Core.roundUpTo(0, 0.5), 0);
});

test("uses a portion of another recipe as an ingredient", () => {
  const dishes = [
    {
      id: "mousse",
      name: "Truffle mousse",
      servings: "4",
      ingredients: [row({ packPrice: "4", packSize: "1", packUnit: "kg", amount: "500", amountUnit: "g" })]
    },
    {
      id: "chicken",
      name: "Stuffed chicken",
      servings: "1",
      ingredients: [
        row({ id: "ing-chicken", name: "Chicken breast", packPrice: "3", packSize: "1", packUnit: "kg", amount: "1", amountUnit: "kg" }),
        { id: "ing-mousse", type: "recipe", recipeId: "mousse", amount: "1.5" }
      ]
    }
  ];
  const lookup = (id) => dishes.find((dish) => dish.id === id) || null;

  const mousse = Core.calculateDish(dishes[0], { lookupRecipe: lookup });
  assert.equal(mousse.totalCost, 2);
  assert.equal(mousse.costPerServing, 0.5);

  const chicken = Core.calculateDish(dishes[1], { lookupRecipe: lookup });
  assert.equal(chicken.totalCost, 3.75);
  assert.equal(chicken.validCount, 2);
  assert.equal(Core.ingredientCost(dishes[1].ingredients[1], { lookupRecipe: lookup }).cost, 0.75);
});

test("resolves recipes nested more than one level deep", () => {
  const dishes = [
    { id: "stock", name: "Stock", servings: "2", ingredients: [row({ packPrice: "6", packSize: "1", packUnit: "kg", amount: "1", amountUnit: "kg" })] },
    { id: "sauce", name: "Sauce", servings: "1", ingredients: [{ id: "sauce-stock", type: "recipe", recipeId: "stock", amount: "1" }, row({ id: "sauce-butter", name: "Butter", packPrice: "2", packSize: "1", packUnit: "kg", amount: "100", amountUnit: "g" })] },
    { id: "dish", name: "Plated dish", servings: "1", ingredients: [{ id: "dish-sauce", type: "recipe", recipeId: "sauce", amount: "2" }] }
  ];
  const lookup = (id) => dishes.find((dish) => dish.id === id) || null;
  const calc = Core.calculateDish(dishes[2], { lookupRecipe: lookup });
  // Stock is $3/serving, sauce is $3.20 total, plated dish uses 2 servings of sauce.
  assert.equal(calc.totalCost, 6.4);
  assert.equal(calc.validCount, 1);
});

test("totals dish weight across g, kg and lb and lists each and volume separately", () => {
  const dish = {
    servings: "1",
    ingredients: [
      row({ packPrice: "10", packSize: "1", packUnit: "kg", amount: "500", amountUnit: "g" }),
      row({ id: "ing-2", name: "Foie gras", packPrice: "30", packSize: "1", packUnit: "kg", amount: "0.2", amountUnit: "kg" }),
      row({ id: "ing-3", name: "Truffle", packPrice: "100", packSize: "1", packUnit: "kg", amount: "20", amountUnit: "g" }),
      row({ id: "ing-4", name: "Egg", packPrice: "3.60", packSize: "12", packUnit: "each", amount: "1", amountUnit: "each" }),
      row({ id: "ing-5", name: "Stock", packPrice: "2", packSize: "1", packUnit: "l", amount: "250", amountUnit: "ml" })
    ]
  };
  const calc = Core.calculateDish(dish);
  assert.equal(calc.weightGrams, 720);
  assert.equal(calc.countEach, 1);
  assert.equal(calc.volumeMl, 250);
  assert.equal(calc.quantityIncomplete, false);

  const lb = Core.calculateDish({
    servings: "1",
    ingredients: [row({ packPrice: "4", packSize: "1", packUnit: "lb", amount: "1", amountUnit: "lb" })]
  });
  assert.ok(Math.abs(lb.weightGrams - 453.59237) < 0.000001);
});

test("totals weight without prices and flags missing amounts", () => {
  const calc = Core.calculateDish({
    servings: "1",
    ingredients: [
      row({ packPrice: "", amount: "200", amountUnit: "g" }),
      row({ id: "ing-2", name: "Beef", packPrice: "12", packSize: "1", packUnit: "kg", amount: "", amountUnit: "g" })
    ]
  });
  assert.equal(calc.weightGrams, 200);
  assert.equal(calc.quantityIncomplete, true);
});

test("scales nested recipe weight and count by the servings used", () => {
  const dishes = [
    {
      id: "mousse",
      name: "Mousse",
      servings: "4",
      ingredients: [
        row({ packPrice: "10", packSize: "1", packUnit: "kg", amount: "500", amountUnit: "g" }),
        row({ id: "ing-foie", name: "Foie gras", packPrice: "30", packSize: "1", packUnit: "kg", amount: "200", amountUnit: "g" }),
        row({ id: "ing-truffle", name: "Truffle", packPrice: "100", packSize: "1", packUnit: "kg", amount: "20", amountUnit: "g" }),
        row({ id: "ing-egg", name: "Egg", packPrice: "3.60", packSize: "12", packUnit: "each", amount: "1", amountUnit: "each" })
      ]
    },
    {
      id: "chicken",
      name: "Stuffed chicken",
      servings: "1",
      ingredients: [
        row({ id: "ing-breast", name: "Chicken breast", packPrice: "6", packSize: "1", packUnit: "each", amount: "1", amountUnit: "each" }),
        { id: "ing-mousse", type: "recipe", recipeId: "mousse", amount: "1.5" }
      ]
    }
  ];
  const lookup = (id) => dishes.find((dish) => dish.id === id) || null;
  const mousse = Core.calculateDish(dishes[0], { lookupRecipe: lookup });
  assert.equal(mousse.weightGrams, 720);
  assert.equal(mousse.weightPerServingGrams, 180);
  assert.equal(mousse.countEach, 1);

  const chicken = Core.calculateDish(dishes[1], { lookupRecipe: lookup });
  assert.equal(chicken.weightGrams, 270);
  assert.ok(Math.abs(chicken.countEach - 1.375) < 0.000001);
  assert.equal(chicken.quantityIncomplete, false);
});

test("ignores circular recipe rows when totalling weight", () => {
  const dishes = [
    {
      id: "a",
      name: "A",
      servings: "1",
      ingredients: [
        row({ amount: "100", amountUnit: "g" }),
        { id: "a-b", type: "recipe", recipeId: "b", amount: "1" }
      ]
    },
    {
      id: "b",
      name: "B",
      servings: "1",
      ingredients: [
        row({ id: "b-row", amount: "50", amountUnit: "g" }),
        { id: "b-a", type: "recipe", recipeId: "a", amount: "1" }
      ]
    }
  ];
  const lookup = (id) => dishes.find((dish) => dish.id === id) || null;
  const calc = Core.calculateDish(dishes[0], { lookupRecipe: lookup });
  assert.equal(calc.cycle, true);
  assert.equal(calc.weightGrams, 100);
});

test("calculates servings from a serving size in weight, volume and count", () => {
  const mousse = {
    servings: "1",
    servingMode: "size",
    servingSize: "180",
    servingSizeUnit: "g",
    ingredients: [
      row({ packPrice: "10", packSize: "1", packUnit: "kg", amount: "500", amountUnit: "g" }),
      row({ id: "ing-2", name: "Foie gras", packPrice: "30", packSize: "1", packUnit: "kg", amount: "200", amountUnit: "g" }),
      row({ id: "ing-3", name: "Truffle", packPrice: "100", packSize: "1", packUnit: "kg", amount: "20", amountUnit: "g" })
    ]
  };
  const calc = Core.calculateDish(mousse);
  assert.equal(calc.weightGrams, 720);
  assert.equal(calc.servings, 4);
  assert.equal(calc.servingsValid, true);
  assert.equal(calc.weightPerServingGrams, 180);
  assert.equal(calc.totalCost, 13);
  assert.equal(calc.costPerServing, 3.25);
  assert.equal(calc.roundedPrice, 10);

  const sizeKg = Core.calculateDish(Object.assign({}, mousse, { servingSize: "0.2", servingSizeUnit: "kg" }));
  assert.ok(Math.abs(sizeKg.servings - 3.6) < 0.000001);
  const sizeLb = Core.calculateDish(Object.assign({}, mousse, { servingSize: "0.5", servingSizeUnit: "lb" }));
  assert.ok(Math.abs(sizeLb.servings - 720 / 226.796185) < 0.000001);

  const eggs = {
    servings: "1",
    servingMode: "size",
    servingSize: "2",
    servingSizeUnit: "each",
    ingredients: [row({ name: "Egg", packPrice: "3.60", packSize: "12", packUnit: "each", amount: "12", amountUnit: "each" })]
  };
  const eggCalc = Core.calculateDish(eggs);
  assert.equal(eggCalc.servings, 6);
  assert.equal(eggCalc.costPerServing, 0.6);

  const stock = {
    servings: "1",
    servingMode: "size",
    servingSize: "250",
    servingSizeUnit: "ml",
    ingredients: [row({ name: "Stock", packPrice: "4", packSize: "1", packUnit: "l", amount: "1", amountUnit: "l" })]
  };
  const stockCalc = Core.calculateDish(stock);
  assert.equal(stockCalc.servings, 4);
  assert.equal(stockCalc.costPerServing, 1);
});

test("reports serving size problems and falls back to one serving", () => {
  const base = {
    servings: "1",
    servingMode: "size",
    servingSize: "",
    servingSizeUnit: "g",
    ingredients: [row({ packPrice: "10", packSize: "1", packUnit: "kg", amount: "500", amountUnit: "g" })]
  };
  const missing = Core.calculateDish(base);
  assert.equal(missing.servingsValid, false);
  assert.equal(missing.servings, 1);
  assert.match(missing.servingsError, /serving size/i);

  const zero = Core.calculateDish(Object.assign({}, base, { servingSize: "0" }));
  assert.equal(zero.servingsValid, false);
  assert.match(zero.servingsError, /above 0/i);

  const noWeight = Core.calculateDish({
    servings: "1",
    servingMode: "size",
    servingSize: "100",
    servingSizeUnit: "g",
    ingredients: [row({ name: "Egg", packPrice: "3.60", packSize: "12", packUnit: "each", amount: "2", amountUnit: "each" })]
  });
  assert.equal(noWeight.servingsValid, false);
  assert.match(noWeight.servingsError, /weight ingredients/i);
  assert.equal(noWeight.countEach, 2);

  const countMode = Core.calculateDish({ servings: "0", servingMode: "count", ingredients: [] });
  assert.equal(countMode.servingsValid, false);
  assert.match(countMode.servingsError, /at least 1/i);
});

test("nested recipes use servings calculated from a serving size", () => {
  const dishes = [
    {
      id: "mousse",
      name: "Mousse",
      servings: "1",
      servingMode: "size",
      servingSize: "250",
      servingSizeUnit: "g",
      ingredients: [row({ packPrice: "13", packSize: "1", packUnit: "kg", amount: "1", amountUnit: "kg" })]
    },
    {
      id: "chicken",
      name: "Stuffed chicken",
      servings: "1",
      servingMode: "count",
      ingredients: [
        row({ id: "ing-breast", name: "Chicken breast", packPrice: "6", packSize: "1", packUnit: "kg", amount: "200", amountUnit: "g" }),
        { id: "ing-mousse", type: "recipe", recipeId: "mousse", amount: "2" }
      ]
    }
  ];
  const lookup = (id) => dishes.find((dish) => dish.id === id) || null;
  const mousse = Core.calculateDish(dishes[0], { lookupRecipe: lookup });
  assert.equal(mousse.servings, 4);
  assert.equal(mousse.costPerServing, 3.25);

  const chicken = Core.calculateDish(dishes[1], { lookupRecipe: lookup });
  // 200 g chicken + 2 servings x 250 g = 700 g; cost 1.20 + 6.50 = 7.70.
  assert.equal(chicken.weightGrams, 700);
  assert.ok(Math.abs(chicken.totalCost - 7.7) < 0.000001);
  assert.equal(chicken.weightPerServingGrams, 700);
});

test("normalizes serving size fields in backups", () => {
  let counter = 0;
  const makeId = (prefix) => prefix + "-new-" + ++counter;
  const backup = Core.normalizeBackup(
    {
      dishes: [
        { id: "old", name: "Old", ingredients: [] },
        { id: "sized", name: "Sized", servings: "1", servingMode: "size", servingSize: 180, servingSizeUnit: "kg", ingredients: [] },
        { id: "bad", name: "Bad", servingMode: "weird", servingSizeUnit: "cups", ingredients: [] }
      ]
    },
    makeId
  );
  assert.equal(backup.dishes[0].servingMode, "count");
  assert.equal(backup.dishes[0].servingSize, "");
  assert.equal(backup.dishes[0].servingSizeUnit, "g");
  assert.equal(backup.dishes[1].servingMode, "size");
  assert.equal(backup.dishes[1].servingSize, "180");
  assert.equal(backup.dishes[1].servingSizeUnit, "kg");
  assert.equal(backup.dishes[2].servingMode, "count");
  assert.equal(backup.dishes[2].servingSizeUnit, "g");
});

test("blocks missing, incomplete, and circular recipe references", () => {
  const dishes = [
    { id: "a", name: "A", servings: "1", ingredients: [{ id: "a-b", type: "recipe", recipeId: "b", amount: "1" }] },
    { id: "b", name: "B", servings: "1", ingredients: [{ id: "b-a", type: "recipe", recipeId: "a", amount: "1" }] },
    { id: "incomplete", name: "Incomplete", servings: "1", ingredients: [row({ packPrice: "" })] },
    { id: "complete", name: "Complete", servings: "1", ingredients: [row({ packPrice: "2", packSize: "1", packUnit: "kg", amount: "1", amountUnit: "kg" })] },
    { id: "uses-incomplete", name: "Uses incomplete", servings: "1", ingredients: [{ id: "ui-row", type: "recipe", recipeId: "incomplete", amount: "1" }] }
  ];
  const lookup = (id) => dishes.find((dish) => dish.id === id) || null;

  const cycle = Core.calculateDish(dishes[0], { lookupRecipe: lookup });
  assert.equal(cycle.cycle, true);
  assert.equal(cycle.invalidCount, 1);
  assert.equal(cycle.totalCost, 0);

  const missing = Core.ingredientCost({ id: "m", type: "recipe", recipeId: "nope", amount: "1" }, { lookupRecipe: lookup });
  assert.equal(missing.invalid, true);
  assert.match(missing.error, /not found/i);

  const unfinished = Core.calculateDish(dishes[4], { lookupRecipe: lookup });
  assert.equal(unfinished.invalidCount, 1);
  assert.equal(unfinished.totalCost, 0);

  const noAmount = Core.ingredientCost({ id: "na", type: "recipe", recipeId: "complete", amount: "" }, { lookupRecipe: lookup });
  assert.equal(noAmount.incomplete, true);
  assert.equal(noAmount.rate, 2);
  assert.match(noAmount.error, /servings to use/i);

  assert.equal(Core.canUseRecipeAsIngredient(dishes, "a", "b"), false);
  assert.equal(Core.canUseRecipeAsIngredient(dishes, "b", "a"), false);
  assert.equal(Core.canUseRecipeAsIngredient(dishes, "a", "a"), false);
});

test("allows valid recipe links and rejects indirect loops", () => {
  const dishes = [
    { id: "mousse", name: "Mousse", servings: "1", ingredients: [] },
    { id: "chicken", name: "Chicken", servings: "1", ingredients: [{ id: "c-m", type: "recipe", recipeId: "mousse", amount: "1" }] },
    { id: "sauce", name: "Sauce", servings: "1", ingredients: [{ id: "s-c", type: "recipe", recipeId: "chicken", amount: "1" }] }
  ];
  assert.equal(Core.canUseRecipeAsIngredient(dishes, "chicken", "mousse"), true);
  assert.equal(Core.canUseRecipeAsIngredient(dishes, "sauce", "mousse"), true);
  // Mousse cannot use Sauce, because Sauce uses Chicken which uses Mousse.
  assert.equal(Core.canUseRecipeAsIngredient(dishes, "mousse", "sauce"), false);
  assert.equal(Core.canUseRecipeAsIngredient(dishes, "mousse", "chicken"), false);
});

test("recipe rows count as ingredient input", () => {
  const dish = { name: "", ingredients: [{ id: "r", type: "recipe", recipeId: "mousse", amount: "" }] };
  assert.equal(Core.isEmptyDish(dish), false);
  assert.equal(Core.rowHasAnyInput(dish.ingredients[0]), true);
});

test("normalizes recipe rows in backups and upgrades old rows to items", () => {
  let counter = 0;
  const makeId = (prefix) => prefix + "-new-" + ++counter;
  const backup = Core.normalizeBackup(
    {
      dishes: [
        {
          id: "d1",
          name: "Parent",
          ingredients: [
            { id: "old-row", name: "Flour", packPrice: "2", packSize: "1", packUnit: "kg", amount: "100", amountUnit: "g" },
            { id: "recipe-row", type: "recipe", recipeId: "sub", amount: "2" }
          ]
        }
      ]
    },
    makeId
  );
  assert.equal(backup.dishes[0].ingredients[0].type, "item");
  assert.equal(backup.dishes[0].ingredients[1].type, "recipe");
  assert.equal(backup.dishes[0].ingredients[1].recipeId, "sub");
  assert.equal(backup.dishes[0].ingredients[1].amount, "2");
  assert.equal(backup.dishes[0].ingredients[1].packPrice, "");
});

test("identifies empty dishes but not named dishes or dishes with ingredient input", () => {
  assert.equal(Core.isEmptyDish({ name: "", ingredients: [row({ name: "", packPrice: "", packSize: "", amount: "" })] }), true);
  assert.equal(Core.isEmptyDish({ name: "Soup", ingredients: [] }), false);
  assert.equal(Core.isEmptyDish({ name: "", ingredients: [row()] }), false);
});

test("normalizes backups, deduplicates ids, and rejects malformed data", () => {
  let counter = 0;
  const makeId = (prefix) => prefix + "-new-" + ++counter;
  const backup = Core.normalizeBackup(
    {
      currency: "usd",
      dishes: [
        {
          id: "same",
          name: "Dish A",
          servings: 2,
          ingredients: [
            { id: "same-ing", packPrice: 5, packSize: 1, packUnit: "kg", amount: 100, amountUnit: "g" }
          ]
        },
        {
          id: "same",
          name: "Dish B",
          ingredients: [{ id: "same-ing", packPrice: "1", packSize: "1", packUnit: "kg", amount: "100", amountUnit: "g" }]
        }
      ]
    },
    makeId
  );
  assert.equal(backup.currency, null);
  assert.equal(backup.dishes.length, 2);
  assert.equal(backup.dishes[0].id, "same");
  assert.notEqual(backup.dishes[1].id, "same");
  assert.equal(backup.dishes[0].servings, "2");
  assert.equal(backup.dishes[0].ingredients[0].packPrice, "5");
  assert.equal(Core.normalizeBackup({ dishes: "nope" }, makeId), null);
  assert.equal(Core.normalizeBackup(null, makeId), null);
});
