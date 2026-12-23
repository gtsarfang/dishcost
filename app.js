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
    tabItems: document.getElementById("tabItems"),
    recipeCount: document.getElementById("recipeCount"),
    itemCount: document.getElementById("itemCount"),
    listHeading: document.getElementById("listHeading"),
    savedList: document.getElementById("savedList"),
    masterItemList: document.getElementById("masterItemList"),
    dishCount: document.getElementById("dishCount"),
    dishTopbar: document.getElementById("dishTopbar"),
    dishWorkspace: document.getElementById("dishWorkspace"),
    itemTopbar: document.getElementById("itemTopbar"),
    itemWorkspace: document.getElementById("itemWorkspace"),
    itemName: document.getElementById("itemName"),
    itemSaveStatus: document.getElementById("itemSaveStatus"),
    deleteItemBtn: document.getElementById("deleteItemBtn"),
    itemCurrencySymbol: document.getElementById("itemCurrencySymbol"),
    itemPackPrice: document.getElementById("itemPackPrice"),
    itemPackSize: document.getElementById("itemPackSize"),
    itemPackUnit: document.getElementById("itemPackUnit"),
    itemEachLabel: document.getElementById("itemEachLabel"),
    itemGramsPerEach: document.getElementById("itemGramsPerEach"),
    itemDensityUnit: document.getElementById("itemDensityUnit"),
    itemDensityGrams: document.getElementById("itemDensityGrams"),
    itemPackCost: document.getElementById("itemPackCost"),
    itemPackCostUnit: document.getElementById("itemPackCostUnit"),
    itemRates: document.getElementById("itemRates"),
    itemHint: document.getElementById("itemHint"),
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
  let moneyCache = { currency: null, formatter: null, fineFormatter: null, digits: 2 };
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
        masterId: "",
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

  function createItem(overrides) {
    const now = nowIso();
    return Object.assign(
      {
        id: makeId("item"),
        name: "",
        packPrice: "",
        packSize: "",
        packUnit: Core.DEFAULT_PACK_UNIT,
        eachLabel: "",
        gramsPerEach: "",
        densityUnit: Core.DEFAULT_DENSITY_UNIT,
        densityGrams: "",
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
      items: [],
      activeId: dish.id,
      activeItemId: null,
      tab: "dishes",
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
    if (!normalized || (normalized.dishes.length === 0 && normalized.items.length === 0)) {
      return freshState();
    }

    const currency =
      normalized.currency && CURRENCIES.indexOf(normalized.currency) !== -1
        ? normalized.currency
        : guessCurrency();
    const activeId = normalized.dishes.some((dish) => dish.id === raw.activeId)
      ? raw.activeId
      : normalized.dishes.length
        ? normalized.dishes[0].id
        : null;
    const activeItemId = normalized.items.some((item) => item.id === raw.activeItemId)
      ? raw.activeItemId
      : normalized.items.length
        ? normalized.items[0].id
        : null;
    let tab = raw.tab === "dishes" || raw.tab === "recipes" || raw.tab === "items" ? raw.tab : null;
    if (!tab) {
      // Saves from before the master list followed the active dish's kind.
      const active = normalized.dishes.find((dish) => dish.id === activeId);
      tab = active && active.kind === "recipe" ? "recipes" : "dishes";
    }
    const foodCostPct = String(
      normalized.foodCostPct == null ? Core.DEFAULT_FOOD_COST_PCT : normalized.foodCostPct
    );

    return {
      dishes: normalized.dishes,
      items: normalized.items,
      activeId,
      activeItemId,
      tab,
      currency,
      foodCostPct
    };
  }

  let state = loadState();

  function getActive() {
    return state.dishes.find((dish) => dish.id === state.activeId) || null;
  }

  function getActiveItem() {
    return state.items.find((item) => item.id === state.activeItemId) || null;
  }

  function lookupRecipe(id) {
    return state.dishes.find((dish) => dish.id === id) || null;
  }

  function lookupItem(id) {
    return state.items.find((item) => item.id === id) || null;
  }

  function dishKind(dish) {
    return dish && dish.kind === "recipe" ? "recipe" : "dish";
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

  function itemName(item) {
    return item && item.name.trim() ? item.name.trim() : "Untitled item";
  }

  function unitLabelForKey(unit, eachLabel) {
    if (unit === "each") return eachLabel || "each";
    return Core.UNITS[unit] ? Core.UNITS[unit].label : String(unit || "");
  }

  function ingredientLabel(ingredient) {
    if (ingredient && ingredient.type === "recipe") {
      const recipe = lookupRecipe(ingredient.recipeId);
      return recipe ? "recipe " + recipeName(recipe) : "recipe";
    }
    if (ingredient && Core.isMasterRow(ingredient)) {
      const item = lookupItem(ingredient.masterId);
      return item ? itemName(item) : "ingredient";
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

  function sortedItems() {
    return state.items.slice().sort((a, b) => {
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

  function cleanupEmptyItems(keepId) {
    const keep = keepId === undefined ? state.activeItemId : keepId;
    state.items = state.items.filter((item) => item.id === keep || !Core.isEmptyMasterItem(item));
    if (!state.items.some((item) => item.id === state.activeItemId)) {
      const next = sortedItems()[0] || null;
      state.activeItemId = next ? next.id : null;
    }
  }

  function ensureActiveForTab() {
    if (state.tab === "items") {
      if (!getActiveItem()) {
        let next = sortedItems()[0] || null;
        if (!next) {
          next = createItem();
          state.items.push(next);
        }
        state.activeItemId = next.id;
      }
      return;
    }
    const kind = state.tab === "recipes" ? "recipe" : "dish";
    const active = getActive();
    if (!active || dishKind(active) !== kind) {
      let next = sortedDishes().find((dish) => dishKind(dish) === kind) || null;
      if (!next) {
        next = createDish({ kind });
        state.dishes.push(next);
      }
      state.activeId = next.id;
    }
    ensureActiveHasRow();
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
    [els.saveStatus, els.itemSaveStatus].forEach((statusEl) => {
      statusEl.classList.toggle("is-error", !ok);
      statusEl.innerHTML =
        '<span class="save-dot" aria-hidden="true"></span>' + (ok ? "Saved" : "Couldn’t save");
    });
  }

  function getMoneyInfo() {
    if (moneyCache.currency !== state.currency) {
      let formatter;
      let fineFormatter;
      let digits = 2;
      try {
        formatter = new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: state.currency
        });
        digits = formatter.resolvedOptions().maximumFractionDigits;
        fineFormatter = new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: state.currency,
          minimumFractionDigits: 2,
          maximumFractionDigits: 4
        });
      } catch (error) {
        formatter = new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: "USD"
        });
        fineFormatter = new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: "USD",
          minimumFractionDigits: 2,
          maximumFractionDigits: 4
        });
        digits = 2;
      }
      moneyCache = { currency: state.currency, formatter, fineFormatter, digits };
    }
    return moneyCache;
  }

  function formatMoney(amount) {
    return getMoneyInfo().formatter.format(Number.isFinite(amount) ? amount : 0);
  }

  // Small unit costs (per gram, per ml) are often under a cent, so they keep up to four decimals.
  function formatFineMoney(amount) {
    if (!Number.isFinite(amount)) return "—";
    return getMoneyInfo().fineFormatter.format(amount);
  }

  // Prices shown per pack unit (per bunch, per gal) use normal money formatting unless they are under a cent.
  function formatUnitRate(amount) {
    if (!Number.isFinite(amount)) return "—";
    return amount >= 0.01 ? formatMoney(amount) : formatFineMoney(amount);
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
      lookupRecipe,
      lookupItem
    });
  }

  function updateDocumentTitle() {
    const source = state.tab === "items" ? getActiveItem() : getActive();
    const name = source ? String(source.name || "").trim() : "";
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

  function fillUnitSelect(select, value, options) {
    const families = options && options.families ? options.families : null;
    Core.UNIT_FAMILIES.forEach((family) => {
      if (families && families.indexOf(family.id) === -1) return;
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

  function populateItemUnits() {
    els.itemPackUnit.replaceChildren();
    fillUnitSelect(els.itemPackUnit, Core.DEFAULT_PACK_UNIT);
    els.itemDensityUnit.replaceChildren();
    fillUnitSelect(els.itemDensityUnit, Core.DEFAULT_DENSITY_UNIT, { families: ["volume"] });
  }

  function refreshMasterDatalist() {
    const fragment = document.createDocumentFragment();
    state.items
      .filter((item) => !Core.isEmptyMasterItem(item) && item.name.trim())
      .forEach((item) => {
        const option = document.createElement("option");
        option.value = item.name.trim();
        fragment.appendChild(option);
      });
    els.masterItemList.replaceChildren(fragment);
  }

  function renderSidebar() {
    const tab = state.tab;
    const all = sortedDishes().filter((dish) => !Core.isEmptyDish(dish));
    const items = sortedItems().filter((item) => !Core.isEmptyMasterItem(item));
    els.dishCount.textContent = String(all.filter((dish) => dishKind(dish) === "dish").length);
    els.recipeCount.textContent = String(all.filter((dish) => dishKind(dish) === "recipe").length);
    els.itemCount.textContent = String(items.length);

    [
      { tab: "dishes", el: els.tabDishes },
      { tab: "recipes", el: els.tabRecipes },
      { tab: "items", el: els.tabItems }
    ].forEach((entry) => {
      const selected = entry.tab === tab;
      entry.el.setAttribute("aria-selected", selected ? "true" : "false");
      entry.el.tabIndex = selected ? 0 : -1;
    });
    els.savedList.setAttribute(
      "aria-labelledby",
      tab === "items" ? "tabItems" : tab === "recipes" ? "tabRecipes" : "tabDishes"
    );
    els.newItemLabel.textContent =
      tab === "items" ? "New item" : tab === "recipes" ? "New recipe" : "New dish";
    els.listHeading.textContent =
      tab === "items"
        ? "Master ingredients"
        : tab === "recipes"
          ? "Saved recipes"
          : "Saved final dishes";

    const list =
      tab === "items"
        ? items
        : all.filter((dish) => dishKind(dish) === (tab === "recipes" ? "recipe" : "dish"));
    els.savedList.replaceChildren();

    if (list.length === 0) {
      const empty = document.createElement("p");
      empty.className = "saved-empty";
      empty.textContent =
        tab === "items"
          ? "No master ingredients yet. Add what you buy and what one piece or cup weighs, then pick it in any recipe."
          : tab === "recipes"
            ? "No saved recipes yet. Recipes are components you can use inside other recipes or final dishes."
            : "No saved final dishes yet. Start typing and your dish appears here.";
      els.savedList.appendChild(empty);
    } else if (tab === "items") {
      items.forEach((item) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "dish-item" + (item.id === state.activeItemId ? " is-active" : "");
        button.dataset.itemId = item.id;

        const name = document.createElement("span");
        name.className = "dish-item-name";
        name.textContent = itemName(item);

        const price = document.createElement("span");
        price.className = "dish-item-price";
        const costs = Core.masterItemCosts(item);
        if (costs.valid) {
          price.textContent =
            formatUnitRate(costs.packCost) +
            " / " +
            unitLabelForKey(costs.packUnit, costs.eachLabel);
        } else {
          price.textContent = "Draft";
          price.classList.add("is-draft");
        }

        button.append(name, price);
        els.savedList.appendChild(button);
      });
    } else {
      const increment = getRoundingIncrement();
      const foodCostPct = getFoodCostPct();
      list.forEach((dish) => {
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
          lookupRecipe,
          lookupItem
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

    refreshMasterDatalist();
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

  function makeLinkedUnitSelect(value, item) {
    const select = document.createElement("select");
    select.className = "select";
    select.dataset.field = "amountUnit";
    select.setAttribute("aria-label", "Amount unit");
    const costs = Core.masterItemCosts(item);
    const supported = Core.supportedAmountUnits(item);
    if (value && supported.indexOf(value) === -1) supported.push(value);
    const ordered = Object.keys(Core.UNITS).filter((unit) => supported.indexOf(unit) !== -1);
    Core.UNIT_FAMILIES.forEach((family) => {
      const units = ordered.filter((unit) => Core.UNITS[unit].family === family.id);
      if (units.length === 0) return;
      const group = document.createElement("optgroup");
      group.label = family.label;
      units.forEach((unit) => {
        const option = document.createElement("option");
        option.value = unit;
        option.textContent = unitLabelForKey(unit, costs.eachLabel);
        group.appendChild(option);
      });
      select.appendChild(group);
    });
    select.value = value;
    return select;
  }

  function makeRowCostField() {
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
    return costField;
  }

  function buildMasterItemRow(ingredient) {
    const row = document.createElement("div");
    row.className = "ingredient-row is-master";
    row.dataset.id = ingredient.id;

    const selectId = "ing-" + ingredient.id + "-item";
    const amountId = "ing-" + ingredient.id + "-amount";
    const item = lookupItem(ingredient.masterId);
    const costs = item ? Core.masterItemCosts(item) : null;
    const eachLabel = costs ? costs.eachLabel : "";

    const itemSelect = document.createElement("select");
    itemSelect.className = "input recipe-select";
    itemSelect.id = selectId;
    itemSelect.dataset.field = "masterId";
    itemSelect.setAttribute("aria-label", "Master ingredient");

    const manual = document.createElement("option");
    manual.value = "";
    manual.textContent = "One-off price…";
    itemSelect.appendChild(manual);

    let foundCurrent = false;
    state.items
      .filter((entry) => !Core.isEmptyMasterItem(entry))
      .sort((a, b) => itemName(a).localeCompare(itemName(b), undefined, { sensitivity: "base" }))
      .forEach((entry) => {
        const option = document.createElement("option");
        option.value = entry.id;
        option.textContent = itemName(entry);
        if (entry.id === ingredient.masterId) foundCurrent = true;
        itemSelect.appendChild(option);
      });
    if (!foundCurrent && ingredient.masterId) {
      const missing = document.createElement("option");
      missing.value = ingredient.masterId;
      missing.textContent = "Missing item";
      itemSelect.appendChild(missing);
    }
    itemSelect.value = ingredient.masterId || "";
    if (itemSelect.selectedIndex >= 0) {
      itemSelect.title = itemSelect.options[itemSelect.selectedIndex].textContent;
    }

    const priceCell = document.createElement("div");
    priceCell.className = "field field-price";
    const priceLabel = document.createElement("span");
    priceLabel.className = "field-label";
    priceLabel.textContent = "Pack";
    const priceText = document.createElement("span");
    priceText.className = "static-value";
    priceText.textContent =
      costs && costs.valid
        ? formatUnitRate(costs.packCost) + " / " + unitLabelForKey(costs.packUnit, costs.eachLabel)
        : "—";
    priceCell.append(priceLabel, priceText);

    const convertCell = document.createElement("div");
    convertCell.className = "field field-size";
    const convertLabel = document.createElement("span");
    convertLabel.className = "field-label";
    convertLabel.textContent = "Converts";
    const convertText = document.createElement("span");
    convertText.className = "static-value";
    const conversions = [];
    if (costs) {
      if (costs.gramsPerEach != null) {
        conversions.push(
          "1 " + (costs.eachLabel || "each") + " = " + formatQuantity(costs.gramsPerEach, "g", 2)
        );
      }
      if (costs.gramsPerMl != null) {
        conversions.push(
          "1 " + Core.UNITS[costs.densityUnit].label + " = " + formatQuantity(costs.densityGrams, "g", 2)
        );
      }
    }
    convertText.textContent = conversions.length ? conversions.join(" · ") : "—";
    convertCell.append(convertLabel, convertText);

    const amountInput = document.createElement("input");
    amountInput.className = "input";
    amountInput.id = amountId;
    amountInput.type = "number";
    amountInput.dataset.field = "amount";
    amountInput.min = "0";
    amountInput.step = "any";
    amountInput.inputMode = "decimal";
    amountInput.placeholder = costs && costs.valid ? "e.g. 200" : "e.g. 1";
    amountInput.value = ingredient.amount;

    const amountUnit = item
      ? makeLinkedUnitSelect(ingredient.amountUnit, item)
      : makeUnitSelect("amountUnit", ingredient.amountUnit, "Amount unit");
    const amountGroup = document.createElement("div");
    amountGroup.className = "input-group";
    amountGroup.append(amountInput, amountUnit);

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
      makeField("field-name", "Master ingredient", selectId, itemSelect),
      priceCell,
      convertCell,
      makeField("field-amount", "Amount used", amountId, amountGroup),
      makeRowCostField(),
      removeButton,
      error
    );

    return row;
  }

  function buildIngredientRow(ingredient, symbol) {
    if (ingredient.type === "recipe") return buildRecipeRow(ingredient);
    if (Core.isMasterRow(ingredient)) return buildMasterItemRow(ingredient);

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
    nameInput.setAttribute("list", "masterItemList");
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
    if (calc.unweighedVolumeMl > 0) otherQuantities.push(formatVolume(calc.unweighedVolumeMl));
    if (calc.unweighedCountEach > 0) otherQuantities.push(formatCount(calc.unweighedCountEach));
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
      lookupRecipe,
      lookupItem
    });
    updateServingsUI(calc);

    active.ingredients.forEach((ingredient) => {
      const row = els.ingredientRows.querySelector(
        '.ingredient-row[data-id="' + ingredient.id + '"]'
      );
      if (!row) return;

      const result = Core.ingredientCost(ingredient, { lookupRecipe, lookupItem });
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

  function refreshItemUnitLabels(item) {
    const label = item && item.eachLabel.trim() ? item.eachLabel.trim() : "each";
    const countOption = els.itemPackUnit.querySelector('option[value="each"]');
    if (countOption) countOption.textContent = label;
  }

  function updateItemComputedUI() {
    const item = getActiveItem();
    if (!item) return;
    const costs = Core.masterItemCosts(item);

    els.itemPackCost.textContent = costs.valid ? formatUnitRate(costs.packCost) : "—";
    els.itemPackCostUnit.textContent = costs.valid
      ? "per " + unitLabelForKey(costs.packUnit, costs.eachLabel)
      : "";

    const rows = [];
    if (costs.valid) {
      const countLabel = costs.eachLabel || "each";
      if (costs.perEach != null && costs.packFamily !== "count") {
        rows.push(["Per " + countLabel, costs.perEach]);
      }
      if (costs.perGram != null && !(costs.packFamily === "weight" && costs.packUnit === "g")) {
        rows.push(["Per g", costs.perGram]);
      }
      if (costs.perMl != null && !(costs.packFamily === "volume" && costs.packUnit === "ml")) {
        rows.push(["Per ml", costs.perMl]);
      }
    }
    const list = document.createDocumentFragment();
    rows.forEach((entry) => {
      const wrapper = document.createElement("div");
      const term = document.createElement("dt");
      term.textContent = entry[0];
      const value = document.createElement("dd");
      value.textContent = formatFineMoney(entry[1]);
      wrapper.append(term, value);
      list.appendChild(wrapper);
    });
    els.itemRates.replaceChildren(list);
    els.itemRates.hidden = rows.length === 0;

    if (costs.valid) {
      const units = Core.supportedAmountUnits(item).map((unit) =>
        unitLabelForKey(unit, costs.eachLabel)
      );
      els.itemHint.textContent = "Can be used in recipes in: " + units.join(", ") + ".";
      els.itemHint.classList.remove("is-error");
    } else {
      els.itemHint.textContent = costs.error;
      els.itemHint.classList.add("is-error");
    }

    renderSidebar();
  }

  function renderActiveItem() {
    const item = getActiveItem();
    if (!item) return;
    els.itemName.value = item.name;
    els.itemPackPrice.value = item.packPrice;
    els.itemPackSize.value = item.packSize;
    els.itemPackUnit.value = Core.UNITS[item.packUnit] ? item.packUnit : Core.DEFAULT_PACK_UNIT;
    els.itemEachLabel.value = item.eachLabel || "";
    els.itemGramsPerEach.value = item.gramsPerEach || "";
    els.itemDensityUnit.value =
      Core.UNITS[item.densityUnit] && Core.UNITS[item.densityUnit].family === "volume"
        ? item.densityUnit
        : Core.DEFAULT_DENSITY_UNIT;
    els.itemDensityGrams.value = item.densityGrams || "";
    els.itemCurrencySymbol.textContent = getCurrencySymbol();
    refreshItemUnitLabels(item);
    updateItemComputedUI();
    updateDocumentTitle();
  }

  function renderAll() {
    const itemsTab = state.tab === "items";
    els.dishTopbar.hidden = itemsTab;
    els.dishWorkspace.hidden = itemsTab;
    els.itemTopbar.hidden = !itemsTab;
    els.itemWorkspace.hidden = !itemsTab;
    if (itemsTab) renderActiveItem();
    else renderActiveDish();
  }

  function refreshComputed() {
    if (state.tab === "items") updateItemComputedUI();
    else updateComputedUI();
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
    state.tab = kind === "recipe" ? "recipes" : "dishes";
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
    refreshComputed();
  }

  function handleFoodCostChange(event) {
    if (isValidFoodCostPct(state.foodCostPct)) return;
    state.foodCostPct = lastValidFoodCostPct;
    event.target.value = state.foodCostPct;
    persist();
    refreshComputed();
  }

  function handleItemInput(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (event.type === "input" && target.tagName === "SELECT") return;
    const field = target.dataset.field;
    if (!field) return;
    const item = getActiveItem();
    if (!item) return;

    item[field] = target.value;
    item.updatedAt = nowIso();
    if (field === "eachLabel") refreshItemUnitLabels(item);
    persist();
    updateItemComputedUI();
    updateDocumentTitle();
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

  function findItemByName(name) {
    const key = name.trim().toLowerCase();
    if (!key) return null;
    return (
      state.items.find(
        (item) => !Core.isEmptyMasterItem(item) && item.name.trim().toLowerCase() === key
      ) || null
    );
  }

  function linkRowToItem(ingredient, item) {
    ingredient.masterId = item.id;
    ingredient.name = item.name;
    if (Core.supportedAmountUnits(item).indexOf(ingredient.amountUnit) === -1) {
      ingredient.amountUnit = Core.preferredAmountUnit(item);
    }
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

    if (field === "masterId" && target.tagName === "SELECT") {
      if (target.value) {
        const item = lookupItem(target.value);
        if (!item) return;
        linkRowToItem(ingredient, item);
        touchActive();
        persist();
        renderIngredients({ id: ingredient.id, field: "amount" });
        updateComputedUI();
      } else {
        const linked = lookupItem(ingredient.masterId);
        if (linked) ingredient.name = linked.name;
        ingredient.masterId = "";
        touchActive();
        persist();
        renderIngredients({ id: ingredient.id, field: "name" });
        updateComputedUI();
      }
      return;
    }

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
    // Typing the exact name of a master ingredient links the row to it (pack price + conversions).
    if (field === "name" && ingredient.type !== "recipe" && !Core.isMasterRow(ingredient)) {
      const match = findItemByName(target.value);
      if (match) {
        linkRowToItem(ingredient, match);
        touchActive();
        persist();
        renderIngredients({ id: ingredient.id, field: "amount" });
        updateComputedUI();
        return;
      }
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
    const lastManual = active.ingredients
      .slice()
      .reverse()
      .find((entry) => entry.type !== "recipe" && !Core.isMasterRow(entry));
    const ingredient = createIngredient({
      packUnit: lastManual ? lastManual.packUnit : Core.DEFAULT_PACK_UNIT,
      amountUnit: lastManual ? lastManual.amountUnit : Core.DEFAULT_AMOUNT_UNIT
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
    if (state.tab === "items") {
      cleanupEmptyItems();
      const current = getActiveItem();
      if (current && Core.isEmptyMasterItem(current)) {
        els.itemName.focus();
        return;
      }
      const item = createItem();
      state.items.push(item);
      state.activeItemId = item.id;
      persist();
      renderAll();
      els.itemName.focus();
      return;
    }
    const kind = state.tab === "recipes" ? "recipe" : "dish";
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

  const TAB_ORDER = ["dishes", "recipes", "items"];

  function switchTab(tab) {
    if (state.tab === tab) return;
    cleanupEmptyDishes(null);
    cleanupEmptyItems(null);
    state.tab = tab;
    ensureActiveForTab();
    persist();
    renderAll();
    if (tab === "items") {
      const item = getActiveItem();
      if (item && Core.isEmptyMasterItem(item)) els.itemName.focus();
    } else {
      const active = getActive();
      if (active && Core.isEmptyDish(active)) els.dishName.focus();
    }
  }

  function handleTabKeydown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const focused = TAB_ORDER.indexOf(event.currentTarget.dataset.tab);
    const index = focused === -1 ? TAB_ORDER.indexOf(state.tab) : focused;
    const step = event.key === "ArrowRight" ? 1 : -1;
    const nextTab = TAB_ORDER[(index + step + TAB_ORDER.length) % TAB_ORDER.length];
    switchTab(nextTab);
    (nextTab === "items" ? els.tabItems : nextTab === "recipes" ? els.tabRecipes : els.tabDishes).focus();
  }

  function loadDish(id) {
    const dish = state.dishes.find((entry) => entry.id === id);
    if (!dish) return;
    if (id === state.activeId && state.tab !== "items") return;
    cleanupEmptyDishes(id);
    cleanupEmptyItems(null);
    state.activeId = id;
    state.tab = dishKind(dish) === "recipe" ? "recipes" : "dishes";
    ensureActiveHasRow();
    persist();
    renderAll();
  }

  function loadItem(id) {
    if (!state.items.some((item) => item.id === id)) return;
    if (id === state.activeItemId && state.tab === "items") return;
    cleanupEmptyItems(id);
    cleanupEmptyDishes(null);
    state.activeItemId = id;
    state.tab = "items";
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

  function deleteActiveItem() {
    const item = getActiveItem();
    if (!item) return;
    const usedBy = state.dishes.filter((dish) =>
      dish.ingredients.some((row) => Core.isMasterRow(row) && row.masterId === item.id)
    );
    let confirmMessage = 'Delete "' + itemName(item) + '"? This can’t be undone.';
    if (usedBy.length > 0) {
      confirmMessage =
        'Delete "' +
        itemName(item) +
        '"? It’s used in ' +
        usedBy.map((dish) => '"' + recipeName(dish) + '"').join(", ") +
        ". Those rows will need a new master ingredient. This can’t be undone.";
    }
    if (!Core.isEmptyMasterItem(item) && !window.confirm(confirmMessage)) return;

    state.items = state.items.filter((entry) => entry.id !== item.id);
    cleanupEmptyItems(null);
    let next = sortedItems()[0];
    if (!next) {
      next = createItem();
      state.items.push(next);
    }
    state.activeItemId = next.id;
    persist();
    renderAll();
    showToast("Item deleted.");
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

  function describeCounts(dishes, items) {
    const parts = [];
    if (dishes > 0) parts.push(dishes + (dishes === 1 ? " dish" : " dishes"));
    if (items > 0) parts.push(items + (items === 1 ? " master ingredient" : " master ingredients"));
    return parts.join(" and ");
  }

  function exportDishes() {
    const dishes = state.dishes.filter((dish) => !Core.isEmptyDish(dish));
    const items = state.items.filter((item) => !Core.isEmptyMasterItem(item));
    if (dishes.length === 0 && items.length === 0) {
      showToast("There’s nothing to export yet. Add a dish or master ingredient first.", "error");
      return;
    }

    const payload = {
      app: "DishCost",
      version: 4,
      exportedAt: nowIso(),
      currency: state.currency,
      foodCostPct: getFoodCostPct(),
      items,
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
    showToast("Exported " + describeCounts(dishes.length, items.length) + ".");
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
        if (!normalized || (normalized.dishes.length === 0 && normalized.items.length === 0)) {
          showToast("That file doesn’t contain any DishCost dishes or master ingredients.", "error");
          return;
        }

        const hadData =
          state.dishes.some((dish) => !Core.isEmptyDish(dish)) ||
          state.items.some((item) => !Core.isEmptyMasterItem(item));
        let importedDishes = 0;
        normalized.dishes.forEach((dish) => {
          const index = state.dishes.findIndex((entry) => entry.id === dish.id);
          if (index === -1) state.dishes.push(dish);
          else state.dishes[index] = dish;
          importedDishes += 1;
        });
        let importedItems = 0;
        normalized.items.forEach((item) => {
          const index = state.items.findIndex((entry) => entry.id === item.id);
          if (index === -1) state.items.push(item);
          else state.items[index] = item;
          importedItems += 1;
        });

        if (!hadData && normalized.currency && CURRENCIES.indexOf(normalized.currency) !== -1) {
          state.currency = normalized.currency;
        }
        if (!hadData && normalized.foodCostPct != null) {
          state.foodCostPct = String(normalized.foodCostPct);
          lastValidFoodCostPct = state.foodCostPct;
          els.foodCostPct.value = state.foodCostPct;
        }

        const firstDish =
          normalized.dishes.find((dish) => !Core.isEmptyDish(dish)) || normalized.dishes[0] || null;
        if (firstDish) {
          state.activeId = firstDish.id;
          state.tab = dishKind(firstDish) === "recipe" ? "recipes" : "dishes";
          cleanupEmptyDishes(firstDish.id);
          cleanupEmptyItems(null);
        } else {
          const firstItem =
            normalized.items.find((item) => !Core.isEmptyMasterItem(item)) || normalized.items[0];
          state.activeItemId = firstItem.id;
          state.tab = "items";
          cleanupEmptyItems(firstItem.id);
          cleanupEmptyDishes(null);
        }
        ensureActiveForTab();
        persist();
        renderAll();
        showToast("Imported " + describeCounts(importedDishes, importedItems) + ".");
      })
      .catch(() => {
        showToast("I couldn’t read that file. Try exporting a fresh backup.", "error");
      });
  }

  function handleCurrencyChange(event) {
    const next = event.target.value;
    if (CURRENCIES.indexOf(next) === -1) return;
    state.currency = next;
    moneyCache = { currency: null, formatter: null, fineFormatter: null, digits: 2 };
    persist();
    renderAll();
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
    els.tabDishes.addEventListener("click", () => switchTab("dishes"));
    els.tabRecipes.addEventListener("click", () => switchTab("recipes"));
    els.tabItems.addEventListener("click", () => switchTab("items"));
    els.tabDishes.addEventListener("keydown", handleTabKeydown);
    els.tabRecipes.addEventListener("keydown", handleTabKeydown);
    els.tabItems.addEventListener("keydown", handleTabKeydown);
    els.dishKind.addEventListener("change", handleKindChange);
    els.foodCostPct.addEventListener("input", handleFoodCostInput);
    els.foodCostPct.addEventListener("change", handleFoodCostChange);
    els.savedList.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const entry = target.closest(".dish-item");
      if (!entry) return;
      if (entry.dataset.itemId) loadItem(entry.dataset.itemId);
      else loadDish(entry.dataset.dishId);
    });
    [els.itemTopbar, els.itemWorkspace].forEach((container) => {
      container.querySelectorAll("[data-field]").forEach((control) => {
        control.addEventListener("input", handleItemInput);
        if (control.tagName === "SELECT") control.addEventListener("change", handleItemInput);
      });
    });
    els.deleteItemBtn.addEventListener("click", deleteActiveItem);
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
    populateItemUnits();
    cleanupEmptyDishes(state.tab === "items" ? null : undefined);
    cleanupEmptyItems(state.tab === "items" ? undefined : null);
    ensureActiveForTab();
    lastValidFoodCostPct = String(getFoodCostPct());
    els.foodCostPct.value = lastValidFoodCostPct;
    bindEvents();
    persist();
    renderAll();
    updateInstallButton();
    registerServiceWorker();

    if (state.tab === "items") {
      const item = getActiveItem();
      if (item && Core.isEmptyMasterItem(item)) {
        window.setTimeout(() => els.itemName.focus(), 0);
      }
    } else {
      const active = getActive();
      if (active && Core.isEmptyDish(active)) {
        window.setTimeout(() => els.dishName.focus(), 0);
      }
    }
  }

  init();
})();
