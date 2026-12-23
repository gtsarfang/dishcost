(function () {
  "use strict";

  const Core = window.DishCostCore;
  if (!Core) {
    console.error("DishCost core failed to load.");
    return;
  }

  const STORAGE_KEY = "dishcost.v1";
  const CURRENCIES = [
    "USD", "EUR", "GBP", "CAD", "AUD", "NZD", "JPY", "CNY", "INR",
    "CHF", "SEK", "NOK", "DKK", "PLN", "ZAR", "BRL", "MXN", "SGD", "HKD"
  ];
  const REGION_CURRENCIES = {
    US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD",
    IE: "EUR", FR: "EUR", DE: "EUR", ES: "EUR", IT: "EUR", PT: "EUR",
    NL: "EUR", BE: "EUR", AT: "EUR", FI: "EUR", GR: "EUR",
    JP: "JPY", CN: "CNY", IN: "INR", CH: "CHF", SE: "SEK", NO: "NOK",
    DK: "DKK", PL: "PLN", ZA: "ZAR", BR: "BRL", MX: "MXN", SG: "SGD", HK: "HKD"
  };
  const TRASH_ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';

  const els = {
    newDishBtn: document.getElementById("newDishBtn"),
    newItemLabel: document.getElementById("newItemLabel"),
    tabDishes: document.getElementById("tabDishes"),
    tabRecipes: document.getElementById("tabRecipes"),
    recipeCount: document.getElementById("recipeCount"),
    listHeading: document.getElementById("listHeading"),
    savedList: document.getElementById("savedList"),
    dishCount: document.getElementById("dishCount"),
    foodCostPct: document.getElementById("foodCostPct"),
    currencySelect: document.getElementById("currencySelect"),
    exportBtn: document.getElementById("exportBtn"),
    importBtn: document.getElementById("importBtn"),
    importFile: document.getElementById("importFile"),
    installBtn: document.getElementById("installBtn"),
    dishKind: document.getElementById("dishKind"),
    dishName: document.getElementById("dishName"),
    saveStatus: document.getElementById("saveStatus"),
    duplicateBtn: document.getElementById("duplicateBtn"),
    deleteBtn: document.getElementById("deleteBtn"),
    servingMode: document.getElementById("servingMode"),
    servings: document.getElementById("servings"),
    servingSize: document.getElementById("servingSize"),
    servingSizeUnit: document.getElementById("servingSizeUnit"),
    computedServings: document.getElementById("computedServings"),
    ingredientRows: document.getElementById("ingredientRows"),
    addIngredientBtn: document.getElementById("addIngredientBtn"),
    addRecipeBtn: document.getElementById("addRecipeBtn"),
    suggestedPrice: document.getElementById("suggestedPrice"),
    priceNote: document.getElementById("priceNote"),
    foodBar: document.getElementById("foodBar"),
    otherBar: document.getElementById("otherBar"),
    foodBarLabel: document.getElementById("foodBarLabel"),
    otherBarLabel: document.getElementById("otherBarLabel"),
    minimumLabel: document.getElementById("minimumLabel"),
    formulaNote: document.getElementById("formulaNote"),
    minimumPrice: document.getElementById("minimumPrice"),
    ingredientCost: document.getElementById("ingredientCost"),
    costPerServing: document.getElementById("costPerServing"),
    totalWeight: document.getElementById("totalWeight"),
    servingWeight: document.getElementById("servingWeight"),
    weightNote: document.getElementById("weightNote"),
    summaryHint: document.getElementById("summaryHint"),
    toast: document.getElementById("toast")
  };

  let deferredInstallPrompt = null;
  let toastTimer = null;
  let moneyCache = { currency: null, formatter: null, digits: 2 };
  let lastValidFoodCostPct = String(Core.DEFAULT_FOOD_COST_PCT);

  function makeId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return prefix + "-" + window.crypto.randomUUID();
    }
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function guessCurrency() {
    try {
      const locale = new Intl.Locale(navigator.language || "en-US");
      const region = locale.region || (locale.maximize && locale.maximize().region);
      if (region && REGION_CURRENCIES[region]) return REGION_CURRENCIES[region];
    } catch (error) {
      // Fall through to USD.
    }
    return "USD";
  }

  function createIngredient(overrides) {
    return Object.assign(
      {
        id: makeId("ing"),
        type: "item",
        name: "",
        recipeId: "",
        packPrice: "",
        packSize: "",
        packUnit: Core.DEFAULT_PACK_UNIT,
        amount: "",
        amountUnit: Core.DEFAULT_AMOUNT_UNIT
      },
      overrides || {}
    );
  }

  function createDish(overrides) {
    const now = nowIso();
    return Object.assign(
      {
        id: makeId("dish"),
        kind: "dish",
        name: "",
        servings: "1",
        servingMode: "count",
        servingSize: "",
        servingSizeUnit: Core.DEFAULT_SERVING_SIZE_UNIT,
        ingredients: [createIngredient()],
        createdAt: now,
        updatedAt: now
      },
      overrides || {}
    );
  }

  function freshState() {
    const dish = createDish();
    return {
      dishes: [dish],
      activeId: dish.id,
      currency: guessCurrency(),
      foodCostPct: String(Core.DEFAULT_FOOD_COST_PCT)
    };
  }

  function loadState() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch (error) {
      return freshState();
    }
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.dishes)) return freshState();

    const normalized = Core.normalizeBackup(raw, makeId);
    if (!normalized || normalized.dishes.length === 0) return freshState();

    const currency =
      normalized.currency && CURRENCIES.indexOf(normalized.currency) !== -1
        ? normalized.currency
        : guessCurrency();
    const activeId = normalized.dishes.some((dish) => dish.id === raw.activeId)
      ? raw.activeId
      : normalized.dishes[0].id;
    const foodCostPct = String(
      normalized.foodCostPct == null ? Core.DEFAULT_FOOD_COST_PCT : normalized.foodCostPct
    );

    return { dishes: normalized.dishes, activeId, currency, foodCostPct };
  }

  let state = loadState();

  function getActive() {
    return state.dishes.find((dish) => dish.id === state.activeId) || null;
  }

  function lookupRecipe(id) {
    return state.dishes.find((dish) => dish.id === id) || null;
  }

  function dishKind(dish) {
    return dish && dish.kind === "recipe" ? "recipe" : "dish";
  }

  function activeKind() {
    return dishKind(getActive());
  }

  function getFoodCostPct() {
    return Core.normalizeFoodCostPct(state.foodCostPct);
  }

  function isValidFoodCostPct(value) {
    const pct = Core.parseNumber(value);
    return Number.isFinite(pct) && pct > 0 && pct <= 100;
  }

  function recipeName(dish) {
    return dish && dish.name.trim() ? dish.name.trim() : "Untitled dish";
  }

  function ingredientLabel(ingredient) {
    if (ingredient && ingredient.type === "recipe") {
      const recipe = lookupRecipe(ingredient.recipeId);
      return recipe ? "recipe " + recipeName(recipe) : "recipe";
    }
    return ingredient && ingredient.name.trim() ? ingredient.name.trim() : "ingredient";
  }

  function sortedDishes() {
    return state.dishes.slice().sort((a, b) => {
      const updated = String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      if (updated !== 0) return updated;
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
  }

  function touchActive() {
    const active = getActive();
    if (active) active.updatedAt = nowIso();
  }

  function ensureActiveHasRow() {
    const active = getActive();
    if (active && active.ingredients.length === 0) active.ingredients.push(createIngredient());
  }

  function cleanupEmptyDishes(keepId) {
    const keep = keepId === undefined ? state.activeId : keepId;
    state.dishes = state.dishes.filter((dish) => dish.id === keep || !Core.isEmptyDish(dish));
    if (!state.dishes.some((dish) => dish.id === state.activeId)) {
      state.activeId = state.dishes.length ? state.dishes[0].id : null;
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setSaveStatus(true);
    } catch (error) {
      setSaveStatus(false);
    }
  }

  function setSaveStatus(ok) {
    els.saveStatus.classList.toggle("is-error", !ok);
    els.saveStatus.innerHTML =
      '<span class="save-dot" aria-hidden="true"></span>' + (ok ? "Saved" : "Couldn’t save");
  }

  function getMoneyInfo() {
    if (moneyCache.currency !== state.currency) {
      let formatter;
      let digits = 2;
      try {
        formatter = new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: state.currency
        });
        digits = formatter.resolvedOptions().maximumFractionDigits;
      } catch (error) {
        formatter = new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: "USD"
        });
        digits = 2;
      }
      moneyCache = { currency: state.currency, formatter, digits };
    }
    return moneyCache;
  }

  function formatMoney(amount) {
    return getMoneyInfo().formatter.format(Number.isFinite(amount) ? amount : 0);
  }

  function formatShare(percent) {
    if (!Number.isFinite(percent) || percent <= 0) return "0%";
    if (percent < 0.1) return "<0.1%";
    if (percent < 10) {
      return (Math.round(percent * 10) / 10).toFixed(1).replace(/\.0$/, "") + "%";
    }
    return Math.round(percent) + "%";
  }

  function formatQuantity(value, unit, digits) {
    return (
      new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value) +
      " " +
      unit
    );
  }

  function formatWeight(grams) {
    return formatQuantity(grams, "g", grams >= 100 ? 0 : grams >= 10 ? 1 : 2);
  }

  function formatVolume(ml) {
    if (ml >= 1000) return formatQuantity(ml / 1000, "L", 2);
    return formatQuantity(ml, "ml", ml >= 100 ? 0 : 1);
  }

  function formatCount(count) {
    return formatQuantity(count, "each", 2);
  }

  function formatServings(value) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
  }

  function getCurrencySymbol() {
    try {
      const parts = new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: state.currency,
        currencyDisplay: "narrowSymbol"
      }).formatToParts(0);
      const part = parts.find((item) => item.type === "currency");
      return part ? part.value : state.currency;
    } catch (error) {
      return "$";
    }
  }

  function getRoundingIncrement() {
    return getMoneyInfo().digits === 0 ? 1 : 0.5;
  }

  function getCalculation() {
    return Core.calculateDish(getActive(), {
      roundingIncrement: getRoundingIncrement(),
      foodCostPct: getFoodCostPct(),
      lookupRecipe
    });
  }

  function updateDocumentTitle() {
    const active = getActive();
    const name = active ? active.name.trim() : "";
    document.title = name ? name + " — DishCost" : "DishCost — Recipe costing";
  }

  function showToast(message, type) {
    window.clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.toggle("is-error", type === "error");
    els.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => els.toast.classList.remove("is-visible"), 3600);
  }

  function populateCurrencies() {
    els.currencySelect.replaceChildren();
    CURRENCIES.forEach((code) => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = code;
      els.currencySelect.appendChild(option);
    });
  }

  function fillUnitSelect(select, value) {
    Core.UNIT_FAMILIES.forEach((family) => {
      const group = document.createElement("optgroup");
      group.label = family.label;
      Object.keys(Core.UNITS).forEach((unit) => {
        if (Core.UNITS[unit].family !== family.id) return;
        const option = document.createElement("option");
        option.value = unit;
        option.textContent = Core.UNITS[unit].label;
        group.appendChild(option);
      });
      select.appendChild(group);
    });
    if (value !== undefined) select.value = value;
  }

  function populateServingUnits() {
    els.servingSizeUnit.replaceChildren();
    fillUnitSelect(els.servingSizeUnit);
  }

  function renderSidebar() {
    const kind = activeKind();
    const all = sortedDishes().filter((dish) => !Core.isEmptyDish(dish));
    els.dishCount.textContent = String(all.filter((dish) => dishKind(dish) === "dish").length);
    els.recipeCount.textContent = String(all.filter((dish) => dishKind(dish) === "recipe").length);

    [
      { kind: "dish", tab: els.tabDishes },
      { kind: "recipe", tab: els.tabRecipes }
    ].forEach((item) => {
      const selected = item.kind === kind;
      item.tab.setAttribute("aria-selected", selected ? "true" : "false");
      item.tab.tabIndex = selected ? 0 : -1;
    });
    els.savedList.setAttribute("aria-labelledby", kind === "recipe" ? "tabRecipes" : "tabDishes");
    els.newItemLabel.textContent = kind === "recipe" ? "New recipe" : "New dish";
    els.listHeading.textContent = kind === "recipe" ? "Saved recipes" : "Saved final dishes";

    const dishes = all.filter((dish) => dishKind(dish) === kind);
    els.savedList.replaceChildren();

    if (dishes.length === 0) {
      const empty = document.createElement("p");
      empty.className = "saved-empty";
      empty.textContent =
        kind === "recipe"
          ? "No saved recipes yet. Recipes are components you can use inside other recipes or final dishes."
          : "No saved final dishes yet. Start typing and your dish appears here.";
      els.savedList.appendChild(empty);
    } else {
      const increment = getRoundingIncrement();
      const foodCostPct = getFoodCostPct();
      dishes.forEach((dish) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "dish-item" + (dish.id === state.activeId ? " is-active" : "");
        button.dataset.dishId = dish.id;

        const name = document.createElement("span");
        name.className = "dish-item-name";
        name.textContent = dish.name.trim() || (dishKind(dish) === "recipe" ? "Untitled recipe" : "Untitled dish");

        const price = document.createElement("span");
        price.className = "dish-item-price";
        const calc = Core.calculateDish(dish, {
          roundingIncrement: increment,
          foodCostPct,
          lookupRecipe
        });
        if (calc.validCount > 0) {
          price.textContent = formatMoney(calc.roundedPrice);
        } else {
          price.textContent = "Draft";
          price.classList.add("is-draft");
        }

        button.append(name, price);
        els.savedList.appendChild(button);
      });
    }

    els.currencySelect.value = state.currency;
  }

  function makeField(className, labelText, labelFor, control) {
    const field = document.createElement("div");
    field.className = "field " + className;

    const label = document.createElement("label");
    label.className = "field-label";
    label.textContent = labelText;
    if (labelFor) label.htmlFor = labelFor;

    field.append(label, control);
    return field;
  }

  function makeUnitSelect(fieldName, value, ariaLabel) {
    const select = document.createElement("select");
    select.className = "select";
    select.dataset.field = fieldName;
    select.setAttribute("aria-label", ariaLabel);
    fillUnitSelect(select, value);
    return select;
  }

  function getRecipeOptions(parentId, currentRecipeId) {
    const options = state.dishes
      .filter(
        (dish) => dish.id !== parentId && dishKind(dish) === "recipe" && !Core.isEmptyDish(dish)
      )
      .sort((a, b) => recipeName(a).localeCompare(recipeName(b), undefined, { sensitivity: "base" }))
      .map((dish) => {
        const allowed = Core.canUseRecipeAsIngredient(state.dishes, parentId, dish.id);
        return {
          id: dish.id,
          name: recipeName(dish),
          loop: !allowed,
          disabled: !allowed && dish.id !== currentRecipeId
        };
      });

    if (currentRecipeId && !options.some((option) => option.id === currentRecipeId)) {
      const current = lookupRecipe(currentRecipeId);
      options.unshift({
        id: currentRecipeId,
        name: current ? recipeName(current) : "Missing recipe",
        loop: false,
        disabled: false
      });
    }
    return options;
  }

  function buildRecipeRow(ingredient) {
    const row = document.createElement("div");
    row.className = "ingredient-row is-recipe";
    row.dataset.id = ingredient.id;

    const selectId = "ing-" + ingredient.id + "-recipe";
    const amountId = "ing-" + ingredient.id + "-amount";

    const recipeSelect = document.createElement("select");
    recipeSelect.className = "input recipe-select";
    recipeSelect.id = selectId;
    recipeSelect.dataset.field = "recipeId";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose a recipe…";
    recipeSelect.appendChild(placeholder);

    const active = getActive();
    getRecipeOptions(active ? active.id : "", ingredient.recipeId).forEach((optionInfo) => {
      const option = document.createElement("option");
      option.value = optionInfo.id;
      option.textContent =
        optionInfo.name + (optionInfo.loop ? " (would create a loop)" : "");
      option.disabled = Boolean(optionInfo.disabled);
      recipeSelect.appendChild(option);
    });
    recipeSelect.value = ingredient.recipeId || "";
    if (recipeSelect.selectedIndex >= 0) {
      recipeSelect.title = recipeSelect.options[recipeSelect.selectedIndex].textContent;
    }

    const info = document.createElement("div");
    info.className = "recipe-info";
    const badge = document.createElement("span");
    badge.className = "recipe-badge";
    badge.textContent = "Recipe";
    const rate = document.createElement("span");
    rate.className = "recipe-rate is-empty";
    rate.textContent = "Not costed yet";
    info.append(badge, rate);

    const amountInput = document.createElement("input");
    amountInput.className = "input";
    amountInput.id = amountId;
    amountInput.type = "number";
    amountInput.dataset.field = "amount";
    amountInput.min = "0";
    amountInput.step = "any";
    amountInput.inputMode = "decimal";
    amountInput.placeholder = "e.g. 1";
    amountInput.value = ingredient.amount;

    const unit = document.createElement("span");
    unit.className = "unit-static";
    unit.textContent = "servings";

    const amountGroup = document.createElement("div");
    amountGroup.className = "input-group";
    amountGroup.append(amountInput, unit);

    const costField = document.createElement("div");
    costField.className = "field field-cost";
    const costLabel = document.createElement("span");
    costLabel.className = "field-label";
    costLabel.textContent = "Cost / share";
    const costStack = document.createElement("div");
    costStack.className = "cost-stack";
    const costOutput = document.createElement("output");
    costOutput.className = "row-cost is-empty";
    costOutput.textContent = "—";
    const shareOutput = document.createElement("span");
    shareOutput.className = "row-share is-empty";
    shareOutput.textContent = "—";
    costStack.append(costOutput, shareOutput);
    costField.append(costLabel, costStack);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "row-remove";
    removeButton.setAttribute("aria-label", "Remove " + ingredientLabel(ingredient));
    removeButton.title = "Remove recipe";
    removeButton.innerHTML = TRASH_ICON;

    const error = document.createElement("p");
    error.className = "row-error";
    error.hidden = true;

    row.append(
      makeField("field-name", "Recipe", selectId, recipeSelect),
      info,
      makeField("field-amount", "Servings used", amountId, amountGroup),
      costField,
      removeButton,
      error
    );

    return row;
  }

  function buildIngredientRow(ingredient, symbol) {
    if (ingredient.type === "recipe") return buildRecipeRow(ingredient);

    const row = document.createElement("div");
    row.className = "ingredient-row";
    row.dataset.id = ingredient.id;

    const nameId = "ing-" + ingredient.id + "-name";
    const priceId = "ing-" + ingredient.id + "-price";
    const sizeId = "ing-" + ingredient.id + "-size";
    const amountId = "ing-" + ingredient.id + "-amount";

    const nameInput = document.createElement("input");
    nameInput.className = "input";
    nameInput.id = nameId;
    nameInput.type = "text";
    nameInput.dataset.field = "name";
    nameInput.placeholder = "e.g. Flour";
    nameInput.autocomplete = "off";
    nameInput.maxLength = 160;
    nameInput.value = ingredient.name;

    const priceInput = document.createElement("input");
    priceInput.className = "input";
    priceInput.id = priceId;
    priceInput.type = "number";
    priceInput.dataset.field = "packPrice";
    priceInput.min = "0";
    priceInput.step = "any";
    priceInput.inputMode = "decimal";
    priceInput.placeholder = getMoneyInfo().digits === 0 ? "0" : "0.00";
    priceInput.value = ingredient.packPrice;

    const affix = document.createElement("div");
    affix.className = "input-affix";
    const symbolEl = document.createElement("span");
    symbolEl.className = "currency-symbol";
    symbolEl.setAttribute("aria-hidden", "true");
    symbolEl.textContent = symbol;
    affix.append(symbolEl, priceInput);

    const sizeInput = document.createElement("input");
    sizeInput.className = "input";
    sizeInput.id = sizeId;
    sizeInput.type = "number";
    sizeInput.dataset.field = "packSize";
    sizeInput.min = "0";
    sizeInput.step = "any";
    sizeInput.inputMode = "decimal";
    sizeInput.placeholder = "e.g. 1";
    sizeInput.value = ingredient.packSize;

    const packUnit = makeUnitSelect("packUnit", ingredient.packUnit, "Pack unit");
    const sizeGroup = document.createElement("div");
    sizeGroup.className = "input-group";
    sizeGroup.append(sizeInput, packUnit);

    const amountInput = document.createElement("input");
    amountInput.className = "input";
    amountInput.id = amountId;
    amountInput.type = "number";
    amountInput.dataset.field = "amount";
    amountInput.min = "0";
    amountInput.step = "any";
    amountInput.inputMode = "decimal";
    amountInput.placeholder = "e.g. 200";
    amountInput.value = ingredient.amount;

    const amountUnit = makeUnitSelect("amountUnit", ingredient.amountUnit, "Amount unit");
    const amountGroup = document.createElement("div");
    amountGroup.className = "input-group";
    amountGroup.append(amountInput, amountUnit);

    const costField = document.createElement("div");
    costField.className = "field field-cost";
    const costLabel = document.createElement("span");
    costLabel.className = "field-label";
    costLabel.textContent = "Cost / share";
    const costStack = document.createElement("div");
    costStack.className = "cost-stack";
    const costOutput = document.createElement("output");
    costOutput.className = "row-cost is-empty";
    costOutput.textContent = "—";
    const shareOutput = document.createElement("span");
    shareOutput.className = "row-share is-empty";
    shareOutput.textContent = "—";
    costStack.append(costOutput, shareOutput);
    costField.append(costLabel, costStack);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "row-remove";
    removeButton.setAttribute("aria-label", "Remove " + ingredientLabel(ingredient));
    removeButton.title = "Remove ingredient";
    removeButton.innerHTML = TRASH_ICON;

    const error = document.createElement("p");
    error.className = "row-error";
    error.hidden = true;

    row.append(
      makeField("field-name", "Ingredient", nameId, nameInput),
      makeField("field-price", "Pack price", priceId, affix),
      makeField("field-size", "Pack size", sizeId, sizeGroup),
      makeField("field-amount", "Amount used", amountId, amountGroup),
      costField,
      removeButton,
      error
    );

    return row;
  }

  function renderIngredients(focus) {
    const active = getActive();
    if (!active) return;
    ensureActiveHasRow();

    const symbol = getCurrencySymbol();
    const fragment = document.createDocumentFragment();
    active.ingredients.forEach((ingredient) => {
      fragment.appendChild(buildIngredientRow(ingredient, symbol));
    });
    els.ingredientRows.replaceChildren(fragment);

    if (focus) {
      window.requestAnimationFrame(() => {
        const row = els.ingredientRows.querySelector(
          '.ingredient-row[data-id="' + focus.id + '"]'
        );
        const input = row && row.querySelector('[data-field="' + (focus.field || "name") + '"]');
        if (input) {
          input.focus();
          if (typeof input.select === "function" && input.tagName === "INPUT") input.select();
        }
      });
    }
  }

  function formatPct(value) {
    return String(Math.round(value * 100) / 100);
  }

  function formatRatio(value) {
    return value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  }

  function updateSummary(calc) {
    els.suggestedPrice.textContent = formatMoney(calc.roundedPrice);
    els.minimumPrice.textContent = formatMoney(calc.exactPrice);
    els.ingredientCost.textContent = formatMoney(calc.totalCost);
    els.costPerServing.textContent = formatMoney(calc.costPerServing);
    els.priceNote.textContent =
      "Rounded up to the nearest " + formatMoney(calc.roundingIncrement);

    const pctText = formatPct(calc.foodCostPct);
    const otherText = formatPct(100 - calc.foodCostPct);
    els.foodBar.style.width = pctText + "%";
    els.otherBar.style.width = otherText + "%";
    els.foodBarLabel.textContent = "Food " + pctText + "%";
    els.otherBarLabel.textContent = "Other " + otherText + "%";
    els.minimumLabel.textContent = "Minimum at " + pctText + "%";
    els.formulaNote.textContent = "Price = cost per serving ÷ " + formatRatio(calc.foodCostRatio);

    const hasQuantity = calc.weightGrams > 0 || calc.volumeMl > 0 || calc.countEach > 0;
    els.totalWeight.textContent = hasQuantity ? formatWeight(calc.weightGrams) : "—";
    els.servingWeight.textContent = hasQuantity ? formatWeight(calc.weightPerServingGrams) : "—";

    const otherQuantities = [];
    if (calc.volumeMl > 0) otherQuantities.push(formatVolume(calc.volumeMl));
    if (calc.countEach > 0) otherQuantities.push(formatCount(calc.countEach));
    let weightNote = "";
    if (otherQuantities.length > 0) {
      weightNote = "Not counted in weight: " + otherQuantities.join(", ") + ".";
    }
    if (calc.quantityIncomplete && hasQuantity) {
      weightNote += (weightNote ? " " : "") + "Some amounts are missing.";
    }
    els.weightNote.textContent = weightNote;
    els.weightNote.hidden = weightNote === "";

    let hint;
    if (!calc.servingsValid) {
      hint = calc.servingsError || "Servings must be at least 1.";
    } else if (calc.invalidCount > 0) {
      hint =
        calc.invalidCount +
        " ingredient" +
        (calc.invalidCount === 1 ? " needs" : "s need") +
        " attention.";
    } else if (calc.incompleteCount > 0) {
      hint =
        calc.incompleteCount +
        " ingredient" +
        (calc.incompleteCount === 1 ? " still needs" : "s still need") +
        " a price, amount or recipe choice.";
    } else if (calc.validCount === 0) {
      hint = "Add ingredient costs to see your price.";
    } else {
      hint =
        "Based on " +
        calc.validCount +
        " ingredient" +
        (calc.validCount === 1 ? "." : "s.");
    }
    els.summaryHint.textContent = hint;
  }

  function updateServingsUI(calc) {
    const active = getActive();
    if (!active) return;
    const bySize = active.servingMode === "size";
    els.servings.hidden = bySize;
    els.servings.disabled = bySize;
    els.servingSize.hidden = !bySize;
    els.servingSize.disabled = !bySize;
    els.servingSizeUnit.hidden = !bySize;
    els.servingSizeUnit.disabled = !bySize;
    if (bySize) {
      const rounded = Math.round(calc.servings * 100) / 100;
      els.computedServings.textContent = calc.servingsValid
        ? "= " + formatServings(rounded) + (rounded === 1 ? " serving" : " servings")
        : "—";
      els.computedServings.hidden = false;
    } else {
      els.computedServings.hidden = true;
      els.computedServings.textContent = "";
    }
  }

  function updateComputedUI() {
    const active = getActive();
    if (!active) return;
    const increment = getRoundingIncrement();
    const calc = Core.calculateDish(active, {
      roundingIncrement: increment,
      foodCostPct: getFoodCostPct(),
      lookupRecipe
    });
    updateServingsUI(calc);

    active.ingredients.forEach((ingredient) => {
      const row = els.ingredientRows.querySelector(
        '.ingredient-row[data-id="' + ingredient.id + '"]'
      );
      if (!row) return;

      const result = Core.ingredientCost(ingredient, { lookupRecipe });
      const costOutput = row.querySelector(".row-cost");
      const shareOutput = row.querySelector(".row-share");
      const rateOutput = row.querySelector(".recipe-rate");
      const error = row.querySelector(".row-error");
      const removeButton = row.querySelector(".row-remove");

      if (result.valid) {
        costOutput.textContent = formatMoney(result.cost);
        costOutput.classList.remove("is-empty");
      } else {
        costOutput.textContent = "—";
        costOutput.classList.add("is-empty");
      }

      if (rateOutput) {
        if (result.rate !== null && Number.isFinite(result.rate)) {
          rateOutput.textContent = "1 serving = " + formatMoney(result.rate);
          rateOutput.classList.remove("is-empty");
        } else {
          rateOutput.textContent = "Not costed yet";
          rateOutput.classList.add("is-empty");
        }
      }

      const share = result.valid ? Core.percentageOf(result.cost, calc.totalCost) : null;
      if (share === null) {
        shareOutput.textContent = "—";
        shareOutput.classList.add("is-empty");
      } else {
        shareOutput.textContent = formatShare(share) + " of total";
        shareOutput.classList.remove("is-empty");
      }

      if (result.error) {
        error.textContent = result.error;
        error.hidden = false;
        row.classList.add("has-error");
      } else {
        error.textContent = "";
        error.hidden = true;
        row.classList.remove("has-error");
      }

      if (removeButton) {
        removeButton.setAttribute("aria-label", "Remove " + ingredientLabel(ingredient));
      }
    });

    updateSummary(calc);
    renderSidebar();
  }

  function renderActiveDish() {
    const active = getActive();
    if (!active) return;
    ensureActiveHasRow();

    const kind = dishKind(active);
    els.dishKind.value = kind;
    els.dishName.placeholder = kind === "recipe" ? "Untitled recipe" : "Untitled dish";
    els.dishName.value = active.name;
    els.servingMode.value = active.servingMode === "size" ? "size" : "count";
    els.servings.value = active.servings;
    els.servingSize.value = active.servingSize || "";
    els.servingSizeUnit.value = active.servingSizeUnit || Core.DEFAULT_SERVING_SIZE_UNIT;
    els.duplicateBtn.disabled = Core.isEmptyDish(active);
    els.deleteBtn.disabled = false;

    renderIngredients();
    updateComputedUI();
    updateDocumentTitle();
  }

  function renderAll() {
    renderActiveDish();
  }

  function handleNameInput(event) {
    const active = getActive();
    if (!active) return;
    active.name = event.target.value;
    touchActive();
    persist();
    els.duplicateBtn.disabled = Core.isEmptyDish(active);
    renderSidebar();
    updateDocumentTitle();
  }

  function handleKindChange(event) {
    const active = getActive();
    if (!active) return;
    const kind = event.target.value === "recipe" ? "recipe" : "dish";
    if (dishKind(active) === kind) return;
    active.kind = kind;
    touchActive();
    persist();
    renderAll();
    showToast(kind === "recipe" ? "Moved to Recipes." : "Moved to Final dishes.");
  }

  function handleFoodCostInput(event) {
    state.foodCostPct = event.target.value;
    // Only valid values are saved, so an unfinished entry can't replace the saved percentage.
    if (isValidFoodCostPct(state.foodCostPct)) {
      lastValidFoodCostPct = state.foodCostPct;
      persist();
    }
    updateComputedUI();
  }

  function handleFoodCostChange(event) {
    if (isValidFoodCostPct(state.foodCostPct)) return;
    state.foodCostPct = lastValidFoodCostPct;
    event.target.value = state.foodCostPct;
    persist();
    updateComputedUI();
  }

  function handleServingsInput(event) {
    const active = getActive();
    if (!active) return;
    active.servings = event.target.value;
    touchActive();
    persist();
    updateComputedUI();
  }

  function handleServingModeChange(event) {
    const active = getActive();
    if (!active) return;
    active.servingMode = event.target.value === "size" ? "size" : "count";
    touchActive();
    persist();
    updateComputedUI();
    if (active.servingMode === "size") els.servingSize.focus();
  }

  function handleServingSizeInput(event) {
    const active = getActive();
    if (!active) return;
    active.servingSize = event.target.value;
    touchActive();
    persist();
    updateComputedUI();
  }

  function handleServingSizeUnitChange(event) {
    const active = getActive();
    if (!active) return;
    active.servingSizeUnit = Core.UNITS[event.target.value]
      ? event.target.value
      : Core.DEFAULT_SERVING_SIZE_UNIT;
    touchActive();
    persist();
    updateComputedUI();
  }

  function handleIngredientInput(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (event.type === "input" && target.tagName === "SELECT") return;

    const rowElement = target.closest(".ingredient-row");
    if (!rowElement) return;
    const field = target.dataset.field;
    if (!field) return;

    const active = getActive();
    if (!active) return;
    const ingredient = active.ingredients.find((item) => item.id === rowElement.dataset.id);
    if (!ingredient) return;

    ingredient[field] = target.value;
    if (
      field === "recipeId" &&
      ingredient.type === "recipe" &&
      target.value &&
      String(ingredient.amount || "").trim() === ""
    ) {
      ingredient.amount = "1";
      const amountInput = rowElement.querySelector('[data-field="amount"]');
      if (amountInput) amountInput.value = "1";
    }
    if (field === "recipeId" && target.tagName === "SELECT" && target.selectedIndex >= 0) {
      target.title = target.options[target.selectedIndex].textContent;
    }
    touchActive();
    persist();
    updateComputedUI();
  }

  function handleIngredientKeydown(event) {
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.dataset.field !== "amount") return;

    const rowElement = target.closest(".ingredient-row");
    const rows = Array.from(els.ingredientRows.querySelectorAll(".ingredient-row"));
    if (rowElement && rows[rows.length - 1] === rowElement) {
      event.preventDefault();
      addIngredient();
    }
  }

  function handleIngredientClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest(".row-remove");
    if (!button) return;
    const rowElement = button.closest(".ingredient-row");
    if (rowElement) removeIngredient(rowElement.dataset.id);
  }

  function addIngredient() {
    const active = getActive();
    if (!active) return;
    const last = active.ingredients[active.ingredients.length - 1];
    const ingredient = createIngredient({
      packUnit: last ? last.packUnit : Core.DEFAULT_PACK_UNIT,
      amountUnit: last ? last.amountUnit : Core.DEFAULT_AMOUNT_UNIT
    });
    active.ingredients.push(ingredient);
    touchActive();
    persist();
    renderIngredients({ id: ingredient.id, field: "name" });
    updateComputedUI();
  }

  function addRecipeRow() {
    const active = getActive();
    if (!active) return;
    const otherRecipes = state.dishes.filter(
      (dish) => dish.id !== active.id && dishKind(dish) === "recipe" && !Core.isEmptyDish(dish)
    );
    const hasCandidate = otherRecipes.some((dish) =>
      Core.canUseRecipeAsIngredient(state.dishes, active.id, dish.id)
    );
    if (!hasCandidate) {
      showToast(
        otherRecipes.length > 0
          ? "No recipe can be used here — that would create a recipe loop."
          : "No other recipes yet. Create one in the Recipes tab first.",
        "error"
      );
      return;
    }

    const ingredient = createIngredient({
      type: "recipe",
      recipeId: "",
      amount: "",
      packPrice: "",
      packSize: ""
    });
    active.ingredients.push(ingredient);
    touchActive();
    persist();
    renderIngredients({ id: ingredient.id, field: "recipeId" });
    updateComputedUI();
  }

  function removeIngredient(id) {
    const active = getActive();
    if (!active) return;
    const index = active.ingredients.findIndex((item) => item.id === id);
    if (index === -1) return;
    active.ingredients.splice(index, 1);
    if (active.ingredients.length === 0) active.ingredients.push(createIngredient());
    touchActive();
    persist();
    renderIngredients();
    updateComputedUI();
  }

  function newDish() {
    const kind = activeKind();
    cleanupEmptyDishes();
    const active = getActive();
    if (active && dishKind(active) === kind && Core.isEmptyDish(active)) {
      els.dishName.focus();
      return;
    }
    const dish = createDish({ kind });
    state.dishes.push(dish);
    state.activeId = dish.id;
    persist();
    renderAll();
    els.dishName.focus();
  }

  function switchKind(kind) {
    if (getActive() && activeKind() === kind) return;
    cleanupEmptyDishes(null);
    let next = sortedDishes().find((dish) => dishKind(dish) === kind);
    if (!next) {
      next = createDish({ kind });
      state.dishes.push(next);
    }
    state.activeId = next.id;
    ensureActiveHasRow();
    persist();
    renderAll();
    if (Core.isEmptyDish(next)) els.dishName.focus();
  }

  function handleTabKeydown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextKind = event.currentTarget === els.tabRecipes ? "dish" : "recipe";
    if (activeKind() !== nextKind) switchKind(nextKind);
    (nextKind === "recipe" ? els.tabRecipes : els.tabDishes).focus();
  }

  function loadDish(id) {
    if (id === state.activeId) return;
    if (!state.dishes.some((dish) => dish.id === id)) return;
    cleanupEmptyDishes(id);
    state.activeId = id;
    ensureActiveHasRow();
    persist();
    renderAll();
  }

  function deleteActiveDish() {
    const active = getActive();
    if (!active) return;
    const usedBy = state.dishes.filter(
      (dish) =>
        dish.id !== active.id &&
        dish.ingredients.some(
          (row) => row.type === "recipe" && row.recipeId === active.id
        )
    );
    let confirmMessage =
      'Delete "' + recipeName(active) + '"? This can’t be undone.';
    if (usedBy.length > 0) {
      confirmMessage =
        'Delete "' +
        recipeName(active) +
        '"? It’s used in ' +
        usedBy.map((dish) => '"' + recipeName(dish) + '"').join(", ") +
        ". Those rows will need a new recipe. This can’t be undone.";
    }
    if (!Core.isEmptyDish(active) && !window.confirm(confirmMessage)) return;

    const kind = dishKind(active);
    state.dishes = state.dishes.filter((dish) => dish.id !== active.id);
    cleanupEmptyDishes(null);
    let next = sortedDishes().find((dish) => dishKind(dish) === kind);
    if (!next) {
      next = createDish({ kind });
      state.dishes.push(next);
    }
    state.activeId = next.id;
    ensureActiveHasRow();
    persist();
    renderAll();
    showToast(kind === "recipe" ? "Recipe deleted." : "Dish deleted.");
  }

  function duplicateActiveDish() {
    const active = getActive();
    if (!active || Core.isEmptyDish(active)) return;
    const now = nowIso();
    const kind = dishKind(active);
    const copy = {
      id: makeId("dish"),
      kind,
      name: (active.name.trim()
        ? active.name.trim() + " (copy)"
        : (kind === "recipe" ? "Untitled recipe" : "Untitled dish") + " (copy)"
      ).slice(0, 160),
      servings: active.servings,
      servingMode: active.servingMode,
      servingSize: active.servingSize,
      servingSizeUnit: active.servingSizeUnit,
      ingredients: active.ingredients.map((ingredient) =>
        Object.assign({}, ingredient, { id: makeId("ing") })
      ),
      createdAt: now,
      updatedAt: now
    };
    state.dishes.push(copy);
    state.activeId = copy.id;
    persist();
    renderAll();
    showToast(kind === "recipe" ? "Recipe duplicated." : "Dish duplicated.");
  }

  function exportDishes() {
    const dishes = state.dishes.filter((dish) => !Core.isEmptyDish(dish));
    if (dishes.length === 0) {
      showToast("There’s nothing to export yet. Add a dish first.", "error");
      return;
    }

    const payload = {
      app: "DishCost",
      version: 3,
      exportedAt: nowIso(),
      currency: state.currency,
      foodCostPct: getFoodCostPct(),
      dishes
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "dishcost-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Exported " + dishes.length + (dishes.length === 1 ? " dish." : " dishes."));
  }

  function handleImportFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast("That file is too large to be a DishCost backup.", "error");
      return;
    }

    file
      .text()
      .then((text) => {
        let data;
        try {
          data = JSON.parse(text);
        } catch (error) {
          showToast("That file isn’t a valid DishCost backup.", "error");
          return;
        }

        const normalized = Core.normalizeBackup(data, makeId);
        if (!normalized || normalized.dishes.length === 0) {
          showToast("That file doesn’t contain any DishCost dishes.", "error");
          return;
        }

        const hadNonEmptyDish = state.dishes.some((dish) => !Core.isEmptyDish(dish));
        let importedCount = 0;
        normalized.dishes.forEach((dish) => {
          const index = state.dishes.findIndex((item) => item.id === dish.id);
          if (index === -1) state.dishes.push(dish);
          else state.dishes[index] = dish;
          importedCount += 1;
        });

        if (
          !hadNonEmptyDish &&
          normalized.currency &&
          CURRENCIES.indexOf(normalized.currency) !== -1
        ) {
          state.currency = normalized.currency;
        }
        if (!hadNonEmptyDish && normalized.foodCostPct != null) {
          state.foodCostPct = String(normalized.foodCostPct);
          lastValidFoodCostPct = state.foodCostPct;
          els.foodCostPct.value = state.foodCostPct;
        }

        const first =
          normalized.dishes.find((dish) => !Core.isEmptyDish(dish)) || normalized.dishes[0];
        state.activeId = first.id;
        ensureActiveHasRow();
        cleanupEmptyDishes(first.id);
        persist();
        renderAll();
        showToast("Imported " + importedCount + (importedCount === 1 ? " dish." : " dishes."));
      })
      .catch(() => {
        showToast("I couldn’t read that file. Try exporting a fresh backup.", "error");
      });
  }

  function handleCurrencyChange(event) {
    const next = event.target.value;
    if (CURRENCIES.indexOf(next) === -1) return;
    state.currency = next;
    moneyCache = { currency: null, formatter: null, digits: 2 };
    persist();
    updateComputedUI();
    const symbol = getCurrencySymbol();
    els.ingredientRows.querySelectorAll(".currency-symbol").forEach((element) => {
      element.textContent = symbol;
    });
  }

  function updateInstallButton() {
    const standalone =
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;
    els.installBtn.hidden = Boolean(standalone);
  }

  function installApp() {
    if (deferredInstallPrompt) {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      promptEvent.prompt();
      Promise.resolve(promptEvent.userChoice)
        .then((choice) => {
          if (choice && choice.outcome === "accepted") showToast("Installing DishCost…");
        })
        .catch(() => {})
        .finally(updateInstallButton);
      return;
    }
    showToast(
      "Open your browser menu and choose “Install DishCost”, or click the install icon in the address bar."
    );
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    const local =
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1" ||
      location.hostname === "[::1]";
    if (location.protocol !== "https:" && !local) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((error) => {
        console.warn("Service worker registration failed:", error);
      });
    });
  }

  function bindEvents() {
    els.newDishBtn.addEventListener("click", newDish);
    els.tabDishes.addEventListener("click", () => switchKind("dish"));
    els.tabRecipes.addEventListener("click", () => switchKind("recipe"));
    els.tabDishes.addEventListener("keydown", handleTabKeydown);
    els.tabRecipes.addEventListener("keydown", handleTabKeydown);
    els.dishKind.addEventListener("change", handleKindChange);
    els.foodCostPct.addEventListener("input", handleFoodCostInput);
    els.foodCostPct.addEventListener("change", handleFoodCostChange);
    els.savedList.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const item = target.closest(".dish-item");
      if (item) loadDish(item.dataset.dishId);
    });
    els.dishName.addEventListener("input", handleNameInput);
    els.servingMode.addEventListener("change", handleServingModeChange);
    els.servings.addEventListener("input", handleServingsInput);
    els.servingSize.addEventListener("input", handleServingSizeInput);
    els.servingSizeUnit.addEventListener("change", handleServingSizeUnitChange);
    els.duplicateBtn.addEventListener("click", duplicateActiveDish);
    els.deleteBtn.addEventListener("click", deleteActiveDish);
    els.addIngredientBtn.addEventListener("click", addIngredient);
    els.addRecipeBtn.addEventListener("click", addRecipeRow);
    els.ingredientRows.addEventListener("input", handleIngredientInput);
    els.ingredientRows.addEventListener("change", (event) => {
      if (event.target instanceof Element && event.target.tagName === "SELECT") {
        handleIngredientInput(event);
      }
    });
    els.ingredientRows.addEventListener("keydown", handleIngredientKeydown);
    els.ingredientRows.addEventListener("click", handleIngredientClick);
    els.exportBtn.addEventListener("click", exportDishes);
    els.importBtn.addEventListener("click", () => els.importFile.click());
    els.importFile.addEventListener("change", handleImportFile);
    els.currencySelect.addEventListener("change", handleCurrencyChange);
    els.installBtn.addEventListener("click", installApp);

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      updateInstallButton();
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      updateInstallButton();
      showToast("DishCost is installed. You can open it from your desktop.");
    });
  }

  function init() {
    populateCurrencies();
    populateServingUnits();
    cleanupEmptyDishes();
    if (!getActive()) {
      const dish = createDish();
      state.dishes.push(dish);
      state.activeId = dish.id;
    }
    ensureActiveHasRow();
    lastValidFoodCostPct = String(getFoodCostPct());
    els.foodCostPct.value = lastValidFoodCostPct;
    bindEvents();
    persist();
    renderAll();
    updateInstallButton();
    registerServiceWorker();

    const active = getActive();
    if (active && Core.isEmptyDish(active)) {
      window.setTimeout(() => els.dishName.focus(), 0);
    }
  }

  init();
})();
