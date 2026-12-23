(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DishCostCore = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_FOOD_COST_PCT = 33;
  // Kept for older callers; the live target comes from the food cost percentage setting.
  const TARGET_FOOD_COST = DEFAULT_FOOD_COST_PCT / 100;

  // Weight factors are grams per unit, volume factors are millilitres per unit. Volume never converts to grams (density varies by ingredient).
  const UNITS = {
    mg: { label: "mg", family: "weight", factor: 0.001 },
    g: { label: "g", family: "weight", factor: 1 },
    kg: { label: "kg", family: "weight", factor: 1000 },
    oz: { label: "oz", family: "weight", factor: 28.349523125 },
    lb: { label: "lb", family: "weight", factor: 453.59237 },
    ml: { label: "ml", family: "volume", factor: 1 },
    cl: { label: "cl", family: "volume", factor: 10 },
    dl: { label: "dl", family: "volume", factor: 100 },
    l: { label: "L", family: "volume", factor: 1000 },
    tsp: { label: "tsp", family: "volume", factor: 4.92892159375 },
    tbsp: { label: "tbsp", family: "volume", factor: 14.78676478125 },
    "fl oz": { label: "fl oz", family: "volume", factor: 29.5735295625 },
    cup: { label: "cup", family: "volume", factor: 236.5882365 },
    pt: { label: "pt", family: "volume", factor: 473.176473 },
    qt: { label: "qt", family: "volume", factor: 946.352946 },
    gal: { label: "gal", family: "volume", factor: 3785.411784 },
    each: { label: "each", family: "count", factor: 1 }
  };

  const UNIT_FAMILIES = [
    { id: "weight", label: "Weight" },
    { id: "volume", label: "Volume" },
    { id: "count", label: "Count" }
  ];

  const DEFAULT_PACK_UNIT = "kg";
  const DEFAULT_AMOUNT_UNIT = "g";
  const DEFAULT_SERVING_SIZE_UNIT = "g";
  const DEFAULT_DENSITY_UNIT = "cup";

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

  function normalizeFoodCostPct(value) {
    const pct = parseNumber(value);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return DEFAULT_FOOD_COST_PCT;
    return pct;
  }

  function foodCostPctFromBackup(value) {
    if (isBlank(value)) return null;
    const pct = parseNumber(value);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return null;
    return pct;
  }

  function volumeUnitFor(value) {
    return Object.prototype.hasOwnProperty.call(UNITS, value) && UNITS[value].family === "volume"
      ? value
      : DEFAULT_DENSITY_UNIT;
  }

  function isRecipeRow(row) {
    return Boolean(row && typeof row === "object" && row.type === "recipe");
  }

  function isMasterRow(row) {
    return Boolean(
      row &&
      typeof row === "object" &&
      !isRecipeRow(row) &&
      typeof row.masterId === "string" &&
      row.masterId.trim()
    );
  }

  function rowHasAnyInput(row) {
    if (!row || typeof row !== "object") return false;
    if (isRecipeRow(row)) {
      return !isBlank(row.recipeId) || !isBlank(row.amount);
    }
    if (isMasterRow(row)) return true;
    return (
      !isBlank(row.name) ||
      !isBlank(row.packPrice) ||
      !isBlank(row.packSize) ||
      !isBlank(row.amount)
    );
  }

  function emptyResult() {
    return {
      valid: false, empty: true, incomplete: false, invalid: false,
      cost: null, error: "", cycle: false, rate: null
    };
  }

  function incompleteResult(error, extra) {
    return Object.assign(
      {
        valid: false, empty: false, incomplete: true, invalid: false,
        cost: null, error: error || "", cycle: false, rate: null
      },
      extra || {}
    );
  }

  function invalidResult(error, extra) {
    return Object.assign(
      {
        valid: false, empty: false, incomplete: false, invalid: true,
        cost: null, error, cycle: false, rate: null
      },
      extra || {}
    );
  }

  function validResult(cost, extra) {
    return Object.assign(
      {
        valid: true, empty: false, incomplete: false, invalid: false,
        cost, error: "", cycle: false, rate: null
      },
      extra || {}
    );
  }

  function recipeIngredientCost(row, ctx) {
    const recipeId = typeof row.recipeId === "string" ? row.recipeId.trim() : "";
    const amountRaw = row.amount;

    if (!recipeId) {
      return incompleteResult(isBlank(amountRaw) ? "" : "Pick a recipe to use.");
    }

    const lookup = ctx && typeof ctx.lookupRecipe === "function" ? ctx.lookupRecipe : null;
    if (!lookup) return invalidResult("Recipe not found.");
    const recipe = lookup(recipeId);
    if (!recipe) return invalidResult("Recipe not found. It may have been deleted.");

    const name = String(recipe.name || "").trim() || "Untitled dish";
    if (ctx.stack && ctx.stack.has(recipe.id)) {
      return invalidResult("Recipe loop: this recipe can’t use itself.", { cycle: true });
    }

    const sub = calculateDishInternal(recipe, {}, ctx);
    if (sub.cycle) {
      return invalidResult("Recipe loop: this recipe can’t use itself.", { cycle: true });
    }

    const subComplete =
      sub.validCount > 0 &&
      sub.invalidCount === 0 &&
      sub.incompleteCount === 0 &&
      sub.servingsValid;
    const rate = subComplete ? sub.costPerServing : null;

    if (sub.validCount === 0 && sub.invalidCount === 0 && sub.incompleteCount === 0) {
      return invalidResult("“" + name + "” has no costed ingredients yet.", { rate });
    }
    if (sub.invalidCount > 0 || sub.incompleteCount > 0) {
      return invalidResult("Finish “" + name + "” first.", { rate });
    }
    if (!sub.servingsValid) {
      return invalidResult(
        recipe.servingMode === "size"
          ? "“" + name + "” needs a valid serving size."
          : "“" + name + "” needs servings of at least 1.",
        { rate }
      );
    }
    if (isBlank(amountRaw)) {
      return incompleteResult("Enter how many servings to use.", { rate });
    }

    const amount = parseNumber(amountRaw);
    if (!Number.isFinite(amount) || amount < 0) {
      return invalidResult("Amount used must be 0 or more.", { rate });
    }

    return validResult(sub.costPerServing * amount, { rate });
  }

  function ingredientCost(row, options) {
    const safeRow = row && typeof row === "object" ? row : {};
    if (!rowHasAnyInput(safeRow)) return emptyResult();

    if (isRecipeRow(safeRow)) {
      const ctx =
        options && options.stack
          ? options
          : {
              lookupRecipe: options && options.lookupRecipe,
              lookupItem: options && options.lookupItem,
              cache: new Map(),
              stack: new Set()
            };
      return recipeIngredientCost(safeRow, ctx);
    }

    if (isMasterRow(safeRow)) return masterIngredientCost(safeRow, options);

    const packPriceRaw = safeRow.packPrice;
    const packSizeRaw = safeRow.packSize;
    const amountRaw = safeRow.amount;
    const packUnit = unitFor(safeRow.packUnit, DEFAULT_PACK_UNIT);
    const amountUnit = unitFor(safeRow.amountUnit, DEFAULT_AMOUNT_UNIT);

    if (isBlank(packPriceRaw) || isBlank(packSizeRaw) || isBlank(amountRaw)) {
      return incompleteResult("");
    }

    const packPrice = parseNumber(packPriceRaw);
    const packSize = parseNumber(packSizeRaw);
    const amount = parseNumber(amountRaw);

    if (!Number.isFinite(packPrice) || packPrice < 0) {
      return invalidResult("Pack price must be 0 or more.");
    }
    if (!Number.isFinite(packSize) || packSize <= 0) {
      return invalidResult("Pack size must be more than 0.");
    }
    if (!Number.isFinite(amount) || amount < 0) {
      return invalidResult("Amount used must be 0 or more.");
    }

    const packUnitInfo = UNITS[packUnit];
    const amountUnitInfo = UNITS[amountUnit];
    if (packUnitInfo.family !== amountUnitInfo.family) {
      return invalidResult(
        "Pack and amount units must match: both weight (mg/g/kg/oz/lb), both volume (ml/cl/dl/L/tsp/tbsp/fl oz/cup/pt/qt/gal), or both each."
      );
    }

    const cost =
      (packPrice / (packSize * packUnitInfo.factor)) *
      (amount * amountUnitInfo.factor);

    return validResult(cost);
  }

  // A master ingredient is what you buy (pack) plus what one piece or one cup of it weighs.
  function masterItemInfo(item) {
    const safe = item && typeof item === "object" ? item : {};
    const packUnit = unitFor(safe.packUnit, DEFAULT_PACK_UNIT);
    const packUnitInfo = UNITS[packUnit];
    const packPrice = parseNumber(safe.packPrice);
    const packSize = parseNumber(safe.packSize);

    let packStatus = "valid";
    if (isBlank(safe.packPrice) && isBlank(safe.packSize)) packStatus = "empty";
    else if (isBlank(safe.packPrice) || isBlank(safe.packSize)) packStatus = "incomplete";
    else if (
      !Number.isFinite(packPrice) ||
      packPrice < 0 ||
      !Number.isFinite(packSize) ||
      packSize <= 0
    ) {
      packStatus = "invalid";
    }

    const eachRaw = parseNumber(safe.gramsPerEach);
    const gramsPerEachInvalid = !isBlank(safe.gramsPerEach) && (!Number.isFinite(eachRaw) || eachRaw <= 0);
    const gramsPerEach = !gramsPerEachInvalid && Number.isFinite(eachRaw) && eachRaw > 0 ? eachRaw : null;

    const densityUnit = volumeUnitFor(safe.densityUnit);
    const densityRaw = parseNumber(safe.densityGrams);
    const densityInvalid = !isBlank(safe.densityGrams) && (!Number.isFinite(densityRaw) || densityRaw <= 0);
    const densityGrams = !densityInvalid && Number.isFinite(densityRaw) && densityRaw > 0 ? densityRaw : null;

    return {
      packUnit,
      packUnitInfo,
      packFamily: packUnitInfo.family,
      packPrice,
      packSize,
      packStatus,
      eachLabel: typeof safe.eachLabel === "string" ? safe.eachLabel.trim().slice(0, 24) : "",
      gramsPerEach,
      gramsPerEachInvalid,
      densityUnit,
      densityGrams,
      densityInvalid,
      gramsPerMl: densityGrams == null ? null : densityGrams / UNITS[densityUnit].factor
    };
  }

  function amountToGrams(info, amount, amountUnit) {
    const unitInfo = UNITS[unitFor(amountUnit, DEFAULT_AMOUNT_UNIT)];
    const base = amount * unitInfo.factor;
    if (unitInfo.family === "weight") return { grams: base, error: "" };
    if (unitInfo.family === "count") {
      if (info.gramsPerEach == null) return { grams: null, error: "missing-g-per-each" };
      return { grams: base * info.gramsPerEach, error: "" };
    }
    if (info.gramsPerMl == null) return { grams: null, error: "missing-density" };
    return { grams: base * info.gramsPerMl, error: "" };
  }

  function gramsToPackFamily(info, grams) {
    if (info.packFamily === "weight") return { amount: grams, error: "" };
    if (info.packFamily === "count") {
      if (info.gramsPerEach == null) return { amount: null, error: "missing-g-per-each" };
      return { amount: grams / info.gramsPerEach, error: "" };
    }
    if (info.gramsPerMl == null) return { amount: null, error: "missing-density" };
    return { amount: grams / info.gramsPerMl, error: "" };
  }

  // Converts an amount in any unit to the item's pack family (g / ml / each). Families only cross through grams.
  function convertToPackFamily(info, amount, amountUnit) {
    const unitInfo = UNITS[unitFor(amountUnit, DEFAULT_AMOUNT_UNIT)];
    if (unitInfo.family === info.packFamily) return { amount: amount * unitInfo.factor, error: "" };
    const inGrams = amountToGrams(info, amount, amountUnit);
    if (inGrams.grams == null) return { amount: null, error: inGrams.error };
    return gramsToPackFamily(info, inGrams.grams);
  }

  function masterConversionError(info, error) {
    if (error === "missing-g-per-each") {
      return "Tell DishCost how much 1 " + (info.eachLabel || "each") + " weighs in Master ingredients.";
    }
    return "Tell DishCost what 1 " + UNITS[info.densityUnit].label + " weighs in Master ingredients.";
  }

  function masterIngredientCost(row, options) {
    const lookup = options && typeof options.lookupItem === "function" ? options.lookupItem : null;
    const masterId = typeof row.masterId === "string" ? row.masterId.trim() : "";
    const item = lookup ? lookup(masterId) : null;
    if (!item) return invalidResult("Master ingredient not found. It may have been deleted.");

    const name = String(item.name || "").trim() || "Untitled item";
    const info = masterItemInfo(item);
    if (info.packStatus === "empty" || info.packStatus === "incomplete") {
      return invalidResult("Add a pack price and size for “" + name + "” in Master ingredients.");
    }
    if (info.packStatus === "invalid") {
      return invalidResult("Fix the pack price or size for “" + name + "” in Master ingredients.");
    }

    const amountRaw = row.amount;
    if (isBlank(amountRaw)) return incompleteResult("");

    const amount = parseNumber(amountRaw);
    if (!Number.isFinite(amount) || amount < 0) {
      return invalidResult("Amount used must be 0 or more.");
    }

    const converted = convertToPackFamily(info, amount, row.amountUnit);
    if (converted.error) return invalidResult(masterConversionError(info, converted.error));

    const cost =
      (info.packPrice / (info.packSize * info.packUnitInfo.factor)) * converted.amount;
    return validResult(cost);
  }

  function masterItemCosts(item) {
    const info = masterItemInfo(item);
    const out = Object.assign({}, info, {
      valid: false,
      error: "",
      packCost: null,
      perGram: null,
      perMl: null,
      perEach: null
    });

    if (info.gramsPerEachInvalid) {
      out.error = "How much 1 " + (info.eachLabel || "each") + " weighs must be more than 0.";
      return out;
    }
    if (info.densityInvalid) {
      out.error = "What 1 " + UNITS[info.densityUnit].label + " weighs must be more than 0.";
      return out;
    }
    if (info.packStatus === "empty") {
      out.error = "Enter a pack price and size to see unit costs.";
      return out;
    }
    if (info.packStatus === "incomplete") {
      out.error = "Enter both a pack price and a pack size.";
      return out;
    }
    if (info.packStatus === "invalid") {
      out.error = "Pack price must be 0 or more and pack size must be more than 0.";
      return out;
    }

    const costPerBase = info.packPrice / (info.packSize * info.packUnitInfo.factor);
    out.valid = true;
    out.packCost = info.packPrice / info.packSize;
    if (info.packFamily === "weight") {
      out.perGram = costPerBase;
      if (info.gramsPerMl != null) out.perMl = costPerBase * info.gramsPerMl;
      if (info.gramsPerEach != null) out.perEach = costPerBase * info.gramsPerEach;
    } else if (info.packFamily === "volume") {
      out.perMl = costPerBase;
      if (info.gramsPerMl != null) out.perGram = costPerBase / info.gramsPerMl;
    } else {
      out.perEach = costPerBase;
      if (info.gramsPerEach != null) {
        out.perGram = costPerBase / info.gramsPerEach;
        if (info.gramsPerMl != null) out.perMl = out.perGram * info.gramsPerMl;
      }
    }
    return out;
  }

  function supportedAmountUnits(item) {
    const info = masterItemInfo(item);
    return Object.keys(UNITS).filter((unit) => convertToPackFamily(info, 1, unit).error === "");
  }

  function preferredAmountUnit(item) {
    const info = masterItemInfo(item);
    if (info.packFamily === "count") return info.gramsPerEach != null ? "g" : "each";
    if (info.packFamily === "volume") return info.gramsPerMl != null ? "g" : "ml";
    return "g";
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

  function emptyQuantity() {
    return {
      weight: 0, volume: 0, count: 0,
      unweighedVolume: 0, unweighedCount: 0,
      incomplete: false
    };
  }

  function addQuantity(target, qty) {
    target.weight += qty.weight;
    target.volume += qty.volume;
    target.count += qty.count;
    target.unweighedVolume += qty.unweighedVolume;
    target.unweighedCount += qty.unweighedCount;
    if (qty.incomplete) target.incomplete = true;
  }

  // Weight/volume/count totals don't depend on pack prices, so amounts still count when a row is only half filled.
  function ingredientQuantity(row, ctx) {
    const qty = emptyQuantity();
    if (!rowHasAnyInput(row)) return qty;

    if (isRecipeRow(row)) {
      const recipeId = typeof row.recipeId === "string" ? row.recipeId.trim() : "";
      if (!recipeId) return qty;
      const lookup = ctx && typeof ctx.lookupRecipe === "function" ? ctx.lookupRecipe : null;
      const recipe = lookup ? lookup(recipeId) : null;
      if (!recipe) return qty;
      if (ctx.stack && ctx.stack.has(recipe.id)) return qty;

      const amount = parseNumber(row.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        qty.incomplete = true;
        return qty;
      }

      const sub = calculateDishInternal(recipe, {}, ctx);
      if (sub.cycle) return qty;
      const factor = amount / sub.servings;
      qty.weight = sub.weightGrams * factor;
      qty.volume = sub.volumeMl * factor;
      qty.count = sub.countEach * factor;
      qty.unweighedVolume = sub.unweighedVolumeMl * factor;
      qty.unweighedCount = sub.unweighedCountEach * factor;
      qty.incomplete = sub.quantityIncomplete;
      return qty;
    }

    const amount = parseNumber(row.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      qty.incomplete = true;
      return qty;
    }

    if (isMasterRow(row)) {
      const lookup = ctx && typeof ctx.lookupItem === "function" ? ctx.lookupItem : null;
      const item = lookup ? lookup(row.masterId.trim()) : null;
      if (!item) return qty;
      const info = masterItemInfo(item);
      const unitInfo = UNITS[unitFor(row.amountUnit, DEFAULT_AMOUNT_UNIT)];
      const base = amount * unitInfo.factor;
      if (unitInfo.family === "weight") {
        qty.weight = base;
      } else if (unitInfo.family === "volume") {
        qty.volume = base;
        if (info.gramsPerMl != null) qty.weight = base * info.gramsPerMl;
        else qty.unweighedVolume = base;
      } else {
        qty.count = base;
        if (info.gramsPerEach != null) qty.weight = base * info.gramsPerEach;
        else qty.unweighedCount = base;
      }
      return qty;
    }

    const unitInfo = UNITS[unitFor(row.amountUnit, DEFAULT_AMOUNT_UNIT)];
    const base = amount * unitInfo.factor;
    if (unitInfo.family === "weight") {
      qty.weight = base;
    } else if (unitInfo.family === "volume") {
      qty.volume = base;
      qty.unweighedVolume = base;
    } else {
      qty.count = base;
      qty.unweighedCount = base;
    }
    return qty;
  }

  function resolveServings(dish, quantities) {
    if (dish && dish.servingMode === "size") {
      const unitInfo = UNITS[unitFor(dish.servingSizeUnit, DEFAULT_SERVING_SIZE_UNIT)];
      const size = parseNumber(dish.servingSize);
      if (!Number.isFinite(size) || size <= 0) {
        return { valid: false, servings: 1, error: "Enter a serving size above 0." };
      }
      const total =
        unitInfo.family === "weight"
          ? quantities.weight
          : unitInfo.family === "volume"
            ? quantities.volume
            : quantities.count;
      if (!(total > 0)) {
        const familyHint =
          unitInfo.family === "weight"
            ? "weight ingredients (mg/g/kg/oz/lb)"
            : unitInfo.family === "volume"
              ? "volume ingredients (ml/L/cup/gal)"
              : "ingredients counted in each";
        return {
          valid: false,
          servings: 1,
          error: "Add " + familyHint + " to calculate servings from the serving size."
        };
      }
      return { valid: true, servings: total / (size * unitInfo.factor), error: "" };
    }

    const rawServings = parseNumber(dish && dish.servings);
    const valid = Number.isFinite(rawServings) && rawServings > 0;
    return {
      valid,
      servings: valid ? rawServings : 1,
      error: valid ? "" : "Servings must be at least 1."
    };
  }

  function calculateDishInternal(dish, options, ctx) {
    const safeDish = dish && typeof dish === "object" ? dish : {};
    const increment =
      options && Number.isFinite(options.roundingIncrement) && options.roundingIncrement > 0
        ? options.roundingIncrement
        : 0.5;
    const foodCostPct = normalizeFoodCostPct(options && options.foodCostPct);
    const foodCostRatio = foodCostPct / 100;
    const dishId = typeof safeDish.id === "string" && safeDish.id ? safeDish.id : null;

    if (dishId && ctx.cache.has(dishId)) return ctx.cache.get(dishId);
    if (dishId) ctx.stack.add(dishId);

    const rows = Array.isArray(safeDish.ingredients) ? safeDish.ingredients : [];
    let totalCost = 0;
    let validCount = 0;
    let incompleteCount = 0;
    let invalidCount = 0;
    let cycle = false;
    const quantities = emptyQuantity();

    for (const row of rows) {
      const result = ingredientCost(row, ctx);
      if (result.valid) {
        totalCost += result.cost;
        validCount += 1;
      } else if (result.invalid) {
        invalidCount += 1;
        if (result.cycle) cycle = true;
      } else if (result.incomplete) {
        incompleteCount += 1;
      }
      addQuantity(quantities, ingredientQuantity(row, ctx));
    }

    const servingInfo = resolveServings(safeDish, quantities);
    const servings = servingInfo.servings;
    const servingsValid = servingInfo.valid;
    const costPerServing = totalCost / servings;
    const exactPrice = costPerServing / foodCostRatio;
    const roundedPrice = roundUpTo(exactPrice, increment);

    const result = {
      totalCost,
      validCount,
      incompleteCount,
      invalidCount,
      servings,
      servingsValid,
      servingsError: servingInfo.error,
      costPerServing,
      foodCostPct,
      foodCostRatio,
      exactPrice,
      roundedPrice,
      roundingIncrement: increment,
      weightGrams: quantities.weight,
      weightPerServingGrams: quantities.weight / servings,
      volumeMl: quantities.volume,
      countEach: quantities.count,
      unweighedVolumeMl: quantities.unweighedVolume,
      unweighedCountEach: quantities.unweighedCount,
      quantityIncomplete: quantities.incomplete,
      cycle
    };

    if (dishId) {
      ctx.stack.delete(dishId);
      if (!cycle) ctx.cache.set(dishId, result);
    }

    return result;
  }

  function calculateDish(dish, options) {
    const increment =
      options && Number.isFinite(options.roundingIncrement) && options.roundingIncrement > 0
        ? options.roundingIncrement
        : 0.5;
    const ctx = {
      lookupRecipe: options && typeof options.lookupRecipe === "function" ? options.lookupRecipe : null,
      lookupItem: options && typeof options.lookupItem === "function" ? options.lookupItem : null,
      cache: new Map(),
      stack: new Set()
    };
    return calculateDishInternal(
      dish,
      {
        roundingIncrement: increment,
        foodCostPct: options && options.foodCostPct
      },
      ctx
    );
  }

  function isEmptyDish(dish) {
    if (!dish || typeof dish !== "object") return true;
    if (!isBlank(dish.name)) return false;
    const rows = Array.isArray(dish.ingredients) ? dish.ingredients : [];
    return !rows.some(rowHasAnyInput);
  }

  function recipeUsesDish(dishId, targetId, lookup, seen) {
    if (dishId === targetId) return true;
    if (!dishId || typeof lookup !== "function") return false;
    const visited = seen || new Set();
    if (visited.has(dishId)) return false;
    visited.add(dishId);

    const dish = lookup(dishId);
    if (!dish || !Array.isArray(dish.ingredients)) return false;

    return dish.ingredients.some((row) => {
      if (!isRecipeRow(row) || isBlank(row.recipeId)) return false;
      return recipeUsesDish(String(row.recipeId).trim(), targetId, lookup, visited);
    });
  }

  function canUseRecipeAsIngredient(dishes, parentId, childId) {
    if (!childId || childId === parentId) return false;
    const list = Array.isArray(dishes) ? dishes : [];
    const byId = new Map(list.map((dish) => [dish.id, dish]));
    if (!byId.has(childId)) return false;
    return !recipeUsesDish(childId, parentId, (id) => byId.get(id) || null, new Set());
  }

  function normalizeIngredient(raw, makeId, seenIds) {
    const safe = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    let id = typeof safe.id === "string" && safe.id.trim() ? safe.id.trim().slice(0, 100) : "";
    if (!id || seenIds.has(id)) id = makeId("ing");
    seenIds.add(id);

    if (safe.type === "recipe") {
      return {
        id,
        type: "recipe",
        name: "",
        recipeId: typeof safe.recipeId === "string" ? safe.recipeId.trim().slice(0, 100) : "",
        packPrice: "",
        packSize: "",
        packUnit: DEFAULT_PACK_UNIT,
        amount: toInputString(safe.amount),
        amountUnit: DEFAULT_AMOUNT_UNIT
      };
    }

    return {
      id,
      type: "item",
      name: typeof safe.name === "string" ? safe.name.slice(0, 160) : "",
      recipeId: "",
      masterId: typeof safe.masterId === "string" ? safe.masterId.trim().slice(0, 100) : "",
      packPrice: toInputString(safe.packPrice),
      packSize: toInputString(safe.packSize),
      packUnit: unitFor(safe.packUnit, DEFAULT_PACK_UNIT),
      amount: toInputString(safe.amount),
      amountUnit: unitFor(safe.amountUnit, DEFAULT_AMOUNT_UNIT)
    };
  }

  function normalizeDish(raw, makeId, seenDishIds, seenIngredientIds, referencedRecipeIds) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 100) : "";
    if (!id || seenDishIds.has(id)) id = makeId("dish");
    seenDishIds.add(id);

    // Older backups have no kind; dishes referenced as a recipe row become recipes so existing links stay in the Recipes tab.
    const kind =
      raw.kind === "recipe" || raw.kind === "dish"
        ? raw.kind
        : referencedRecipeIds && referencedRecipeIds.has(id)
          ? "recipe"
          : "dish";

    const ingredients = Array.isArray(raw.ingredients)
      ? raw.ingredients
          .filter((item) => item && typeof item === "object" && !Array.isArray(item))
          .map((item) => normalizeIngredient(item, makeId, seenIngredientIds))
      : [];

    const now = new Date().toISOString();
    return {
      id,
      kind,
      name: typeof raw.name === "string" ? raw.name.slice(0, 160) : "",
      servings: isBlank(raw.servings) ? "1" : toInputString(raw.servings),
      servingMode: raw.servingMode === "size" ? "size" : "count",
      servingSize: toInputString(raw.servingSize),
      servingSizeUnit: unitFor(raw.servingSizeUnit, DEFAULT_SERVING_SIZE_UNIT),
      ingredients,
      createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now
    };
  }

  function normalizeMasterItem(raw, makeId, seenItemIds) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 100) : "";
    if (!id || seenItemIds.has(id)) id = makeId("item");
    seenItemIds.add(id);

    const now = new Date().toISOString();
    return {
      id,
      name: typeof raw.name === "string" ? raw.name.slice(0, 160) : "",
      packPrice: toInputString(raw.packPrice),
      packSize: toInputString(raw.packSize),
      packUnit: unitFor(raw.packUnit, DEFAULT_PACK_UNIT),
      eachLabel: typeof raw.eachLabel === "string" ? raw.eachLabel.trim().slice(0, 24) : "",
      gramsPerEach: toInputString(raw.gramsPerEach),
      densityUnit: volumeUnitFor(raw.densityUnit),
      densityGrams: toInputString(raw.densityGrams),
      createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now
    };
  }

  function isEmptyMasterItem(item) {
    if (!item || typeof item !== "object") return true;
    return (
      isBlank(item.name) &&
      isBlank(item.packPrice) &&
      isBlank(item.packSize) &&
      isBlank(item.gramsPerEach) &&
      isBlank(item.densityGrams)
    );
  }

  function normalizeBackup(data, makeId) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    if (!Array.isArray(data.dishes) && !Array.isArray(data.items)) return null;
    if (typeof makeId !== "function") throw new Error("makeId is required");
    const rawDishes = Array.isArray(data.dishes) ? data.dishes : [];
    const rawItems = Array.isArray(data.items) ? data.items : [];

    const referencedRecipeIds = new Set();
    rawDishes.forEach((dish) => {
      if (!dish || typeof dish !== "object" || !Array.isArray(dish.ingredients)) return;
      dish.ingredients.forEach((item) => {
        if (
          item &&
          typeof item === "object" &&
          item.type === "recipe" &&
          typeof item.recipeId === "string" &&
          item.recipeId.trim()
        ) {
          referencedRecipeIds.add(item.recipeId.trim());
        }
      });
    });

    const seenDishIds = new Set();
    const seenIngredientIds = new Set();
    const dishes = rawDishes
      .map((dish) => normalizeDish(dish, makeId, seenDishIds, seenIngredientIds, referencedRecipeIds))
      .filter(Boolean);

    const seenItemIds = new Set();
    const items = rawItems
      .map((item) => normalizeMasterItem(item, makeId, seenItemIds))
      .filter(Boolean);

    const currency =
      typeof data.currency === "string" && /^[A-Z]{3}$/.test(data.currency)
        ? data.currency
        : null;

    return {
      version: 4,
      currency,
      foodCostPct: foodCostPctFromBackup(data.foodCostPct),
      dishes,
      items
    };
  }

  return {
    TARGET_FOOD_COST,
    DEFAULT_FOOD_COST_PCT,
    UNITS,
    UNIT_FAMILIES,
    DEFAULT_PACK_UNIT,
    DEFAULT_AMOUNT_UNIT,
    DEFAULT_SERVING_SIZE_UNIT,
    DEFAULT_DENSITY_UNIT,
    parseNumber,
    normalizeFoodCostPct,
    isMasterRow,
    rowHasAnyInput,
    ingredientCost,
    masterItemCosts,
    supportedAmountUnits,
    preferredAmountUnit,
    percentageOf,
    roundUpTo,
    calculateDish,
    canUseRecipeAsIngredient,
    isEmptyDish,
    isEmptyMasterItem,
    normalizeBackup
  };
});
