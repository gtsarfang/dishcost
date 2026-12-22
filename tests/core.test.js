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
