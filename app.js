const CATEGORIES = /** @type {const} */ (["tops", "pants", "dresses", "others"]);

const CATEGORY_TO_LAYER_SELECTOR = /** @type {const} */ ({
  tops: ".tops-layer",
  pants: ".pants-layer",
  dresses: ".dresses-layer",
  others: ".others-layer",
});

const CATEGORY_TO_ASSET_DIR = /** @type {const} */ ({
  tops: "./assets/clothes/tops/",
  pants: "./assets/clothes/pants/",
  dresses: "./assets/clothes/dresses/",
  others: "./assets/clothes/others/",
});

const BACKGROUNDS_DIR = "/assets/backgrounds/";
const MODELS_DIR = "/assets/models/";
const DEFAULT_MODEL_SRC = "/assets/person.png";
const STORAGE_KEY_BG = "dressingapp.background";
const STORAGE_KEY_MODEL = "dressingapp.model";
const STORAGE_KEY_CUSTOM_BACKGROUNDS = "dressingapp.customBackgrounds";
const STORAGE_KEY_CUSTOM_MODELS = "dressingapp.customModels";

const FALLBACK_MANIFEST = /** @type {Record<string, string[]>} */ ({
  tops: ["tops_01.png", "tops_02.png", "tops_03.png", "tops_04.png", "tops_05.png", "tops_06.png", "tops_07.png"],
  pants: ["pants_01.png", "pants_02.png", "pants_03.png", "pants_04.png", "pants_05.png"],
  dresses: ["dress_01.png", "dress_02.png", "dress_03.png", "dress_04.png", "dress_05.png"],
  others: ["others_01.png"],
});

const FALLBACK_BACKGROUNDS = ["Background_01.png", "Background_02.png", "Background_03.png"];
const FALLBACK_MODELS = ["model_01.png", "model_02.png", "model_03.png"];

const DOUBLE_TAP_MS = 320;
let pendingDeleteCard = null;
let pendingDeleteMeta = null;
let deleteDialogBound = false;
const lastTapAtByCard = new WeakMap();

function qs(sel, root = document) {
  const el = root.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
}

function normalizeAssetUrlsForFileProtocol() {
  // 统一使用 /assets/icons/（按项目规范）
  const r = document.documentElement.style;
  r.setProperty("--icon-shape", 'url("/assets/icons/Icon-Shape.svg")');
  r.setProperty("--icon-dresses", 'url("/assets/icons/Icon-Dresses.svg")');
  r.setProperty("--icon-pants", 'url("/assets/icons/Icon-Pants.svg")');
  r.setProperty("--icon-tops", 'url("/assets/icons/Icon-Tops.svg")');
  r.setProperty("--icon-others", 'url("/assets/icons/Icon-Others.svg")');
  r.setProperty("--icon-dressing-room", 'url("/assets/icons/Icon-Dressing-Room.svg")');
  r.setProperty("--icon-lookbook", 'url("/assets/icons/Icon-Lookbook.svg")');
  r.setProperty("--icon-wardrobe", 'url("/assets/icons/Icon-Wardrobe.svg")');
  r.setProperty("--icon-settings", 'url("/assets/icons/Icon-Button-Settings.svg")');
}

function clearImg(imgEl) {
  imgEl.removeAttribute("src");
  imgEl.removeAttribute("srcset");
}

function applyAppBackground(src) {
  const val = src ? `url("${src}")` : "none";
  document.documentElement.style.setProperty("--app-background-image", val);
}

function applyBaseModel(src) {
  qs(".base-model").src = src || DEFAULT_MODEL_SRC;
}

function clearLayerIfMatches(category, src) {
  const selector = CATEGORY_TO_LAYER_SELECTOR[category];
  if (!selector) return;
  const layer = document.querySelector(selector);
  if (!layer) return;
  if (layer.getAttribute("src") === src) {
    clearImg(layer);
  }
}

function handleReset() {
  [qs(".pants-layer"), qs(".dresses-layer"), qs(".tops-layer"), qs(".others-layer")].forEach(clearImg);
  document.querySelectorAll(".card.is-active").forEach((c) => c.classList.remove("is-active"));
}

function applyMutualExclusion(selectedCategory) {
  const tops = qs(".tops-layer");
  const pants = qs(".pants-layer");
  const dresses = qs(".dresses-layer");

  if (selectedCategory === "dresses") {
    clearImg(tops);
    clearImg(pants);
  } else if (selectedCategory === "tops" || selectedCategory === "pants") {
    clearImg(dresses);
  }
}

function setLayerImage(category, src) {
  const selector = CATEGORY_TO_LAYER_SELECTOR[category];
  const layer = qs(selector);
  applyMutualExclusion(category);
  layer.src = src;
}

async function fetchManifest(category) {
  const base = CATEGORY_TO_ASSET_DIR[category];
  const url = `${base}manifest.json`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.items)) return data.items;
    return [];
  } catch {
    return [];
  }
}

async function fetchAssetList(baseDir, fallback) {
  try {
    const res = await fetch(`${baseDir}manifest.json`, { cache: "no-store" });
    if (!res.ok) return fallback;
    const data = await res.json();
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.items)) return data.items;
    return fallback;
  } catch {
    return fallback;
  }
}

function clearDeleteState() {
  if (!pendingDeleteCard) return;
  const dialog = qs("#deleteDialog");
  pendingDeleteCard.classList.remove("is-longpress");
  dialog.classList.remove("is-visible");
  dialog.setAttribute("aria-hidden", "true");
  pendingDeleteCard = null;
  pendingDeleteMeta = null;
}

function showDeleteDialog(cardEl, meta = null) {
  const dialog = qs("#deleteDialog");
  clearDeleteState();
  pendingDeleteCard = cardEl;
  pendingDeleteMeta = meta;
  cardEl.classList.add("is-longpress");

  const rect = cardEl.getBoundingClientRect();
  dialog.style.left = `${rect.left + rect.width / 2}px`;
  dialog.style.top = `${rect.top}px`;
  dialog.classList.add("is-visible");
  dialog.setAttribute("aria-hidden", "false");
}

function deletePendingCard() {
  if (!pendingDeleteCard) return;

  const card = pendingDeleteCard;
  const src = card.dataset.src;
  const category = pendingDeleteMeta?.category;
  const onDelete = pendingDeleteMeta?.onDelete;

  clearDeleteState();

  if (typeof onDelete === "function") {
    onDelete(card);
  } else if (src && category) {
    clearLayerIfMatches(category, src);
  }

  card.classList.add("is-deleting");
  setTimeout(() => {
    card.remove();
  }, 180);
}

function setupDeleteDialogHandlers() {
  if (deleteDialogBound) return;
  deleteDialogBound = true;

  const dialog = qs("#deleteDialog");

  dialog.addEventListener("click", (ev) => {
    ev.stopPropagation();
    deletePendingCard();
  });

  document.addEventListener("click", (ev) => {
    if (!pendingDeleteCard) return;
    if (dialog.contains(ev.target)) return;
    if (pendingDeleteCard.contains(ev.target)) return;
    clearDeleteState();
  });
}

function setupDeleteByDoubleTap(cardEl, meta = null) {
  cardEl.addEventListener("click", (ev) => {
    const now = Date.now();
    const lastTapAt = lastTapAtByCard.get(cardEl) ?? 0;
    lastTapAtByCard.set(cardEl, now);

    if (now - lastTapAt > DOUBLE_TAP_MS) return;

    // 双击进入删除确认，不触发本次“穿衣”
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    showDeleteDialog(cardEl, meta);
  });
}

function createClothingCard({ src, category, isObjectUrl = false }) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "card";
  btn.dataset.category = category;
  btn.dataset.src = src;
  if (isObjectUrl) btn.dataset.objectUrl = "1";

  const img = document.createElement("img");
  img.alt = `${category} item`;
  img.loading = "lazy";
  img.decoding = "async";
  img.src = src;
  btn.appendChild(img);

  setupDeleteByDoubleTap(btn, {
    category,
    onDelete: () => {
      clearLayerIfMatches(category, src);
    },
  });

  btn.addEventListener("click", () => {
    activateCard(btn);
    setLayerImage(category, src);
  });

  return btn;
}

function createNewOutfitCard() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "card card--new";
  btn.id = "cardNewOutfit";
  btn.setAttribute("aria-label", "添加新素材");

  const wrap = document.createElement("div");
  wrap.className = "new-button";

  const cta = document.createElement("div");
  cta.className = "new-cta";
  cta.setAttribute("aria-hidden", "true");

  const label = document.createElement("div");
  label.className = "new-label";
  label.textContent = "New Outfit";

  wrap.appendChild(cta);
  wrap.appendChild(label);
  btn.appendChild(wrap);

  btn.addEventListener("click", () => {
    qs("#uploadInput").click();
  });

  return btn;
}

function activateCard(cardEl) {
  const category = cardEl.dataset.category;
  if (!category) return;

  const grid = qs("#cardGrid");
  const cards = grid.querySelectorAll(`.card[data-category="${category}"]`);
  cards.forEach((c) => c.classList.remove("is-active"));
  cardEl.classList.add("is-active");
}

function renderCards(category, assetFileNames) {
  const grid = qs("#cardGrid");
  clearDeleteState();

  // Revoke old object URLs when re-rendering this category
  grid.querySelectorAll('.card[data-object-url="1"]').forEach((c) => {
    const src = c.dataset.src;
    if (src) URL.revokeObjectURL(src);
  });

  grid.textContent = "";

  const baseDir = CATEGORY_TO_ASSET_DIR[category];
  assetFileNames.forEach((name) => {
    const src = `${baseDir}${name}`;
    grid.appendChild(createClothingCard({ src, category }));
  });

  // New Outfit card must always be last (append)
  grid.appendChild(createNewOutfitCard());
}

async function setCategory(category) {
  if (!CATEGORIES.includes(category)) return;

  document.querySelectorAll(".category-item").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.category === category);
  });

  const manifest = await fetchManifest(category);
  const items = manifest.length ? manifest : FALLBACK_MANIFEST[category] ?? [];
  renderCards(category, items);
}

function setupUpload() {
  const input = qs("#uploadInput");
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;

    const activeCategoryBtn = qs(".category-item.is-active");
    const category = activeCategoryBtn.dataset.category;
    if (!category || !CATEGORIES.includes(category)) return;

    const objectUrl = URL.createObjectURL(file);

    const grid = qs("#cardGrid");
    const newOutfitCard = qs("#cardNewOutfit", grid);
    const card = createClothingCard({ src: objectUrl, category, isObjectUrl: true });

    // Must be inserted before Card-New-Outfit
    grid.insertBefore(card, newOutfitCard);

    activateCard(card);
    setLayerImage(category, objectUrl);

    input.value = "";
  });
}

function setupBottomNav() {
  const dressingNav = qs("#dressingPage .bottom-nav");
  dressingNav.querySelectorAll(".bottom-nav__item").forEach((btn) => {
    btn.addEventListener("click", () => {
      dressingNav.querySelectorAll(".bottom-nav__item").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      // 路由/页面切换逻辑可在这里扩展（目前仅实现颜色切换）
    });
  });
}

function setupResetButton() {
  const btn = qs("#sparkleReset");
  btn.addEventListener("click", handleReset);
}

function waitForImage(img) {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onLoad = () => cleanup(resolve);
    const onError = () => cleanup(() => reject(new Error("Image failed to load")));
    const cleanup = (done) => {
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
      done();
    };
    img.addEventListener("load", onLoad, { once: true });
    img.addEventListener("error", onError, { once: true });
  });
}

function getTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function handleSave() {
  const base = qs(".base-model");
  const pants = qs(".pants-layer");
  const dresses = qs(".dresses-layer");
  const tops = qs(".tops-layer");
  const others = qs(".others-layer");

  // Ensure base image is loaded to get correct canvas size
  await waitForImage(base);

  const canvas = document.createElement("canvas");
  canvas.width = base.naturalWidth;
  canvas.height = base.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Draw in stacking order (matches your z-index rules)
  ctx.drawImage(base, 0, 0, canvas.width, canvas.height);

  const layers = [pants, dresses, tops, others];
  for (const layer of layers) {
    const src = layer.getAttribute("src");
    if (!src) continue;
    await waitForImage(layer);
    ctx.drawImage(layer, 0, 0, canvas.width, canvas.height);
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png", 1));
  if (!blob) return;

  const filename = `dressing-room-${getTimestamp()}.png`;
  const file = new File([blob], filename, { type: "image/png" });

  // Prefer native share sheet on mobile (iOS: user can "Save Image")
  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] });

  if (canShareFiles) {
    await navigator.share({ files: [file], title: "DressingApp", text: "My outfit" });
    return;
  }

  // Fallback: download
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function setupSaveButton() {
  const btn = qs("#saveOutfit");
  btn.addEventListener("click", () => {
    handleSave().catch(() => {
      // swallow; user can retry
    });
  });
}

function getStoredValue(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setStoredValue(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function removeStoredValue(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function getStoredList(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setStoredList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function activateCardInGrid(grid, cardEl) {
  grid.querySelectorAll(".card").forEach((c) => c.classList.remove("is-active"));
  cardEl.classList.add("is-active");
}

function createSettingsCard({ src, grid, isActive, onSelect, onDelete, isCustom = false }) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "card";
  card.dataset.src = src;
  if (isCustom) card.dataset.custom = "1";
  if (isActive) card.classList.add("is-active");

  const img = document.createElement("img");
  img.alt = "asset card";
  img.loading = "lazy";
  img.decoding = "async";
  img.src = src;
  card.appendChild(img);

  setupDeleteByDoubleTap(card, {
    onDelete: () => {
      onDelete?.(src);
    },
  });

  card.addEventListener("click", () => {
    activateCardInGrid(grid, card);
    onSelect?.(src);
  });

  return card;
}

function createSettingsNewCard({ kind, onClick }) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "card card--new settings-card--new";
  card.id = kind === "background" ? "cardNewBackground" : "cardNewModel";
  card.setAttribute("aria-label", kind === "background" ? "添加新背景" : "添加新模特");

  const wrap = document.createElement("div");
  wrap.className = "new-button";
  const cta = document.createElement("div");
  cta.className = "new-cta";
  cta.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "new-label";
  label.textContent = kind === "background" ? "New Background" : "New Model";

  wrap.appendChild(cta);
  wrap.appendChild(label);
  card.appendChild(wrap);
  card.addEventListener("click", onClick);
  return card;
}

async function renderBackgroundGrid() {
  const grid = qs("#backgroundGrid");
  clearDeleteState();
  grid.textContent = "";

  const selected = getStoredValue(STORAGE_KEY_BG);
  const files = await fetchAssetList(BACKGROUNDS_DIR, FALLBACK_BACKGROUNDS);
  const builtIn = files.map((name) => `${BACKGROUNDS_DIR}${name}`);
  const custom = getStoredList(STORAGE_KEY_CUSTOM_BACKGROUNDS);
  const all = [...builtIn, ...custom];

  all.forEach((src) => {
    const isCustom = src.startsWith("data:");
    const card = createSettingsCard({
      src,
      grid,
      isActive: src === selected,
      isCustom,
      onSelect: (value) => {
        applyAppBackground(value);
        setStoredValue(STORAGE_KEY_BG, value);
      },
      onDelete: (value) => {
        if (isCustom) {
          const next = getStoredList(STORAGE_KEY_CUSTOM_BACKGROUNDS).filter((v) => v !== value);
          setStoredList(STORAGE_KEY_CUSTOM_BACKGROUNDS, next);
        }
        if (getStoredValue(STORAGE_KEY_BG) === value) {
          removeStoredValue(STORAGE_KEY_BG);
          applyAppBackground("");
        }
      },
    });
    grid.appendChild(card);
  });

  grid.appendChild(
    createSettingsNewCard({
      kind: "background",
      onClick: () => qs("#backgroundUploadInput").click(),
    })
  );
}

async function renderModelGrid() {
  const grid = qs("#modelGrid");
  clearDeleteState();
  grid.textContent = "";

  const selected = getStoredValue(STORAGE_KEY_MODEL);
  const files = await fetchAssetList(MODELS_DIR, FALLBACK_MODELS);
  const builtIn = files.map((name) => `${MODELS_DIR}${name}`);
  const custom = getStoredList(STORAGE_KEY_CUSTOM_MODELS);
  const all = [...builtIn, ...custom];

  all.forEach((src) => {
    const isCustom = src.startsWith("data:");
    const card = createSettingsCard({
      src,
      grid,
      isActive: src === selected,
      isCustom,
      onSelect: (value) => {
        applyBaseModel(value);
        setStoredValue(STORAGE_KEY_MODEL, value);
      },
      onDelete: (value) => {
        if (isCustom) {
          const next = getStoredList(STORAGE_KEY_CUSTOM_MODELS).filter((v) => v !== value);
          setStoredList(STORAGE_KEY_CUSTOM_MODELS, next);
        }
        if (getStoredValue(STORAGE_KEY_MODEL) === value) {
          removeStoredValue(STORAGE_KEY_MODEL);
          applyBaseModel(DEFAULT_MODEL_SRC);
        }
      },
    });
    grid.appendChild(card);
  });

  grid.appendChild(
    createSettingsNewCard({
      kind: "model",
      onClick: () => qs("#modelUploadInput").click(),
    })
  );
}

function applyPersistedThemeAndModel() {
  const bg = getStoredValue(STORAGE_KEY_BG);
  const model = getStoredValue(STORAGE_KEY_MODEL);
  if (bg) applyAppBackground(bg);
  if (model) applyBaseModel(model);
}

function setPage(pageName) {
  const dressingPage = qs("#dressingPage");
  const settingsPage = qs("#settingsPage");

  if (pageName === "settings") {
    dressingPage.classList.add("is-hidden");
    dressingPage.classList.remove("is-active");
    settingsPage.classList.remove("is-hidden");
    settingsPage.classList.add("is-active");
    renderBackgroundGrid();
    renderModelGrid();
  } else {
    settingsPage.classList.add("is-hidden");
    settingsPage.classList.remove("is-active");
    dressingPage.classList.remove("is-hidden");
    dressingPage.classList.add("is-active");
  }

  document.querySelector(".app")?.setAttribute("data-page", pageName);
  clearDeleteState();
}

function setupSettingsNavigation() {
  qs("#settingsButton").addEventListener("click", () => setPage("settings"));
  qs("#backToDressing").addEventListener("click", () => setPage("dressing-room"));

  const settingsNav = qs("#settingsBottomNav");
  settingsNav.querySelectorAll(".bottom-nav__item").forEach((btn) => {
    btn.addEventListener("click", () => {
      setPage("dressing-room");
      const targetTab = btn.dataset.tab;
      const dressingNav = qs("#dressingPage .bottom-nav");
      dressingNav.querySelectorAll(".bottom-nav__item").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tab === targetTab);
      });
    });
  });
}

function setupSettingsUpload() {
  const bgInput = qs("#backgroundUploadInput");
  const modelInput = qs("#modelUploadInput");

  bgInput.addEventListener("change", async () => {
    const file = bgInput.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file).catch(() => "");
    if (!dataUrl) return;
    const current = getStoredList(STORAGE_KEY_CUSTOM_BACKGROUNDS);
    setStoredList(STORAGE_KEY_CUSTOM_BACKGROUNDS, [...current, dataUrl]);
    setStoredValue(STORAGE_KEY_BG, dataUrl);
    applyAppBackground(dataUrl);
    await renderBackgroundGrid();
    bgInput.value = "";
  });

  modelInput.addEventListener("change", async () => {
    const file = modelInput.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file).catch(() => "");
    if (!dataUrl) return;
    const current = getStoredList(STORAGE_KEY_CUSTOM_MODELS);
    setStoredList(STORAGE_KEY_CUSTOM_MODELS, [...current, dataUrl]);
    setStoredValue(STORAGE_KEY_MODEL, dataUrl);
    applyBaseModel(dataUrl);
    await renderModelGrid();
    modelInput.value = "";
  });
}

function setupCategoryNav() {
  document.querySelectorAll(".category-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const category = btn.dataset.category;
      if (category) setCategory(category);
    });
  });
}

function init() {
  normalizeAssetUrlsForFileProtocol();
  applyPersistedThemeAndModel();
  setupDeleteDialogHandlers();
  setupBottomNav();
  setupResetButton();
  setupSaveButton();
  setupSettingsNavigation();
  setupSettingsUpload();
  setupCategoryNav();
  setupUpload();
  setCategory("tops");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

