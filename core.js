(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DishCostCore = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TARGET_FOOD_COST = 0.33;

  const UNITS = {
    g: { label: "g", family: "weight", factor: 1 },
    kg: { label: "kg", family: "weight", factor: 1000 },
    lb: { label: "lb", family: "weight", factor: 453.59237 },
    ml: { label: "ml", family: "volume", factor: 1 },
    l: { label: "L", family: "volume", factor: 1000 },
    each: { label: "each", family: "count", factor: 1 }
  };

  const DEFAULT_PACK_UNIT = "kg";
  const DEFAULT_AMOUNT_UNIT = "g";

  function isBlank(value) {
    return String(value == null ? "" : value).trim() === "";
  }

  function parseNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
    const text = String(value == null ? "" : value).trim().replace(",", ".");
    if (text === "") return NaN;
    const number = Number(text);
    return Number.isFinite(number) ? number : NaN;
  }

  function toInputString(value) {
    if (value == null) return "";
    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
    return String(value).slice(0, 100);
  }

  function unitFor(value, fallback) {
    return Object.prototype.hasOwnProperty.call(UNITS, value) ? value : fallback;
  }

  function rowHasAnyInput(row) {
    if (!row || typeof row !== "object") return false;
    return (
      !isBlank(row.name) ||
      !isBlank(row.packPrice) ||
      !isBlank(row.packSize) ||
      !isBlank(row.amount)
    );
  }

  function ingredientCost(row) {
    const safeRow = row && typeof row === "object" ? row : {};
    if (!rowHasAnyInput(safeRow)) {
      return { valid: false, empty: true, incomplete: false, invalid: false, cost: null, error: "" };
    }

    const packPriceRaw = safeRow.packPrice;
    const packSizeRaw = safeRow.packSize;
    const amountRaw = safeRow.amount;
    const packUnit = unitFor(safeRow.packUnit, DEFAULT_PACK_UNIT);
    const amountUnit = unitFor(safeRow.amountUnit, DEFAULT_AMOUNT_UNIT);

    if (isBlank(packPriceRaw) || isBlank(packSizeRaw) || isBlank(amountRaw)) {
      return { valid: false, empty: false, incomplete: true, invalid: false, cost: null, error: "" };
    }

    const packPrice = parseNumber(packPriceRaw);
    const packSize = parseNumber(packSizeRaw);
    const amount = parseNumber(amountRaw);

    if (!Number.isFinite(packPrice) || packPrice < 0) {
      return {
        valid: false, empty: false, incomplete: false, invalid: true, cost: null,
        error: "Pack price must be 0 or more."
      };
    }
    if (!Number.isFinite(packSize) || packSize <= 0) {
      return {
        valid: false, empty: false, incomplete: false, invalid: true, cost: null,
        error: "Pack size must be more than 0."
      };
    }
    if (!Number.isFinite(amount) || amount < 0) {
      return {
        valid: false, empty: false, incomplete: false, invalid: true, cost: null,
        error: "Amount used must be 0 or more."
      };
    }

    const packUnitInfo = UNITS[packUnit];
    const amountUnitInfo = UNITS[amountUnit];
    if (packUnitInfo.family !== amountUnitInfo.family) {
      return {
        valid: false, empty: false, incomplete: false, invalid: true, cost: null,
        error: "Pack and amount units must match (g/kg, ml/L, or each)."
      };
    }

    const cost =
      (packPrice / (packSize * packUnitInfo.factor)) *
      (amount * amountUnitInfo.factor);

    return { valid: true, empty: false, incomplete: false, invalid: false, cost, error: "" };
  }

  function percentageOf(part, whole) {
    if (!Number.isFinite(part) || !Number.isFinite(whole) || part < 0 || whole <= 0) {
      return null;
    }
    return (part / whole) * 100;
  }

  function roundUpTo(value, increment) {
    if (!Number.isFinite(value) || value <= 0) return 0;
    if (!Number.isFinite(increment) || increment <= 0) return value;
    const steps = Math.ceil((value - 1e-9) / increment);
    return Math.round(steps * increment * 1e6) / 1e6;
  }

  function calculateDish(dish, options) {
    const safeDish = dish && typeof dish === "object" ? dish : {};
    const increment =
      options && Number.isFinite(options.roundingIncrement) && options.roundingIncrement > 0
        ? options.roundingIncrement
        : 0.5;
    const rows = Array.isArray(safeDish.ingredients) ? safeDish.ingredients : [];

    let totalCost = 0;
    let validCount = 0;
    let incompleteCount = 0;
    let invalidCount = 0;

    for (const row of rows) {
      const result = ingredientCost(row);
      if (result.valid) {
        totalCost += result.cost;
        validCount += 1;
      } else if (result.invalid) {
        invalidCount += 1;
      } else if (result.incomplete) {
        incompleteCount += 1;
      }
    }

    const rawServings = parseNumber(safeDish.servings);
    const servingsValid = Number.isFinite(rawServings) && rawServings > 0;
    const servings = servingsValid ? rawServings : 1;
    const costPerServing = totalCost / servings;
    const exactPrice = costPerServing / TARGET_FOOD_COST;
    const roundedPrice = roundUpTo(exactPrice, increment);

    return {
      totalCost,
      validCount,
      incompleteCount,
      invalidCount,
      servings,
      servingsValid,
      costPerServing,
      exactPrice,
      roundedPrice,
      roundingIncrement: increment
    };
  }

  function isEmptyDish(dish) {
    if (!dish || typeof dish !== "object") return true;
    if (!isBlank(dish.name)) return false;
    const rows = Array.isArray(dish.ingredients) ? dish.ingredients : [];
    return !rows.some(rowHasAnyInput);
  }

  function normalizeIngredient(raw, makeId, seenIds) {
    const safe = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    let id = typeof safe.id === "string" && safe.id.trim() ? safe.id.trim().slice(0, 100) : "";
    if (!id || seenIds.has(id)) id = makeId("ing");
    seenIds.add(id);

    return {
      id,
      name: typeof safe.name === "string" ? safe.name.slice(0, 160) : "",
      packPrice: toInputString(safe.packPrice),
      packSize: toInputString(safe.packSize),
      packUnit: unitFor(safe.packUnit, DEFAULT_PACK_UNIT),
      amount: toInputString(safe.amount),
      amountUnit: unitFor(safe.amountUnit, DEFAULT_AMOUNT_UNIT)
    };
  }

  function normalizeDish(raw, makeId, seenDishIds, seenIngredientIds) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 100) : "";
    if (!id || seenDishIds.has(id)) id = makeId("dish");
    seenDishIds.add(id);

    const ingredients = Array.isArray(raw.ingredients)
      ? raw.ingredients
          .filter((item) => item && typeof item === "object" && !Array.isArray(item))
          .map((item) => normalizeIngredient(item, makeId, seenIngredientIds))
      : [];

    const now = new Date().toISOString();
    return {
      id,
      name: typeof raw.name === "string" ? raw.name.slice(0, 160) : "",
      servings: isBlank(raw.servings) ? "1" : toInputString(raw.servings),
      ingredients,
      createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now
    };
  }

  function normalizeBackup(data, makeId) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    if (!Array.isArray(data.dishes)) return null;
    if (typeof makeId !== "function") throw new Error("makeId is required");

    const seenDishIds = new Set();
    const seenIngredientIds = new Set();
    const dishes = data.dishes
      .map((dish) => normalizeDish(dish, makeId, seenDishIds, seenIngredientIds))
      .filter(Boolean);

    const currency =
      typeof data.currency === "string" && /^[A-Z]{3}$/.test(data.currency)
        ? data.currency
        : null;

    return { version: 1, currency, dishes };
  }

  return {
    TARGET_FOOD_COST,
    UNITS,
    DEFAULT_PACK_UNIT,
    DEFAULT_AMOUNT_UNIT,
    parseNumber,
    rowHasAnyInput,
    ingredientCost,
    percentageOf,
    roundUpTo,
    calculateDish,
    isEmptyDish,
    normalizeBackup
  };
});
