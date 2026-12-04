const API_URL = "http://127.0.0.1:8000";
const HERO_IMAGE = "categories/front_page.jpg";
const LOW_STOCK = 50;
const PAGE_SIZE = 20;

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

const STATUS_BADGE = {
  delivered: "bg-green-100 text-green-800 border-green-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  confirmed: "bg-blue-100 text-blue-800 border-blue-200",
  out_for_delivery: "bg-violet-100 text-violet-800 border-violet-200",
  cancelled: "bg-red-100 text-red-800 border-red-200",
};

const state = {
  categories: [],
  catalogProducts: [],
  catalogLoaded: false,
  catalogError: null,
  orders: [],
  productsOffset: 0,
  ordersOffset: 0,
  ordersStatus: "",
  ordersCustomerId: "",
};

let productsReqId = 0;
let ordersReqId = 0;

const app = document.querySelector("#app");

// ---------- Helpers ----------
function esc(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML.replaceAll('"', "&quot;");
}

function price(value) {
  return (
    "Rs " +
    Number(value || 0).toLocaleString("en-PK", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  );
}

function formatDate(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusLabel(status) {
  const text = String(status || "").replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function emojiFor(name = "") {
  const n = name.toLowerCase();
  const map = [
    ["rice", "🍚"],
    ["flour", "🌾"],
    ["oil", "🫒"],
    ["spice", "🌶️"],
    ["masala", "🌶️"],
    ["lentil", "🫘"],
    ["dal", "🫘"],
    ["tea", "🍵"],
    ["dairy", "🥛"],
    ["snack", "🍪"],
    ["beverage", "🥤"],
    ["household", "🧼"],
    ["frozen", "🧊"],
    ["ghee", "🧈"],
    ["bakery", "🥖"],
  ];
  const hit = map.find(([key]) => n.includes(key));
  return hit ? hit[1] : "🛒";
}

// Build ordered fallback image list: API img_url -> categories/{category_id}.jpg -> slug
function imageSources(category) {
  const list = [];
  if (category?.img_url && category.img_url.trim()) {
    const raw = category.img_url.trim();
    if (/^(https?:\/\/|categories\/)/i.test(raw)) {
      list.push(raw);
    } else if (!/^[a-z]+:/i.test(raw)) {
      list.push("categories/" + raw.replace(/^\/+/, ""));
    }
  }
  if (category?.category_id) {
    list.push(`categories/${category.category_id}.jpg`);
  }
  const slug = (category?.name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug) {
    list.push(`categories/${slug}.jpg`, `categories/${slug}.png`);
  }
  return [...new Set(list)];
}

window.nextCategoryImg = function nextCategoryImg(img) {
  const list = JSON.parse(img.dataset.srcs || "[]");
  const next = Number(img.dataset.idx) + 1;
  if (next < list.length) {
    img.dataset.idx = String(next);
    img.src = list[next];
  } else {
    img.remove();
  }
};

function picture(category, fallbackName, heightClass = "h-36") {
  const name = category?.name || fallbackName || "";
  const srcs = imageSources(category);
  const img = srcs.length
    ? `<img src="${esc(srcs[0])}" data-srcs="${esc(JSON.stringify(srcs))}" data-idx="0" alt="${esc(name)}" loading="lazy" onerror="nextCategoryImg(this)" class="absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-300">`
    : "";
  return `<div class="relative ${heightClass} overflow-hidden rounded-xl bg-cream-dark flex items-center justify-center text-4xl">
    <span aria-hidden="true">${emojiFor(name)}</span>${img}
  </div>`;
}

function stockBadge(p) {
  if (p.stock_quantity === 0) {
    return { text: "Out of stock", cls: "bg-red-100 text-red-700" };
  }
  if (p.stock_quantity <= LOW_STOCK) {
    return {
      text: `Only ${p.stock_quantity} left`,
      cls: "bg-amber-100 text-amber-800",
    };
  }
  return {
    text: `In stock (${p.stock_quantity})`,
    cls: "bg-green-100 text-green-800",
  };
}

function categoryOf(id) {
  return state.categories.find((c) => c.category_id === id);
}

function categoryOptions(selected = "", allLabel = "All categories") {
  const head = allLabel ? `<option value="">${esc(allLabel)}</option>` : "";
  return (
    head +
    state.categories
      .map(
        (c) =>
          `<option value="${c.category_id}" ${String(c.category_id) === String(selected) ? "selected" : ""
          }>${esc(c.name)}</option>`
      )
      .join("")
  );
}

function pageHeading(title, subtitle = "") {
  return `<div class="mb-6">
    <h1 class="text-3xl font-bold text-olive-dark tracking-tight">${esc(title)}</h1>
    ${subtitle ? `<p class="mt-1 text-sm sm:text-base text-ink/60">${esc(subtitle)}</p>` : ""}
  </div>`;
}

function emptyBox(title, body) {
  return `<div class="rounded-2xl border border-dashed border-wood bg-white/80 p-8 text-center">
    <p class="font-semibold text-ink">${esc(title)}</p>
    <p class="mt-1 text-sm text-ink/60">${esc(body)}</p>
  </div>`;
}

function loadingBox(text) {
  return `<div class="rounded-2xl border border-wood/30 bg-white p-8 text-center text-sm text-ink/60">${esc(text)}</div>`;
}

function alertBox(text, type = "error") {
  if (!text) return "";
  const styles =
    type === "success"
      ? "border-green-200 bg-green-50 text-green-800"
      : "border-brick/30 bg-brick-soft text-brick";
  return `<div role="alert" class="rounded-xl border px-4 py-3 text-sm font-medium ${styles}">${esc(text)}</div>`;
}

// ---------- API Client ----------
function parseApiError(data, status) {
  if (!data) return `Request failed (HTTP ${status}).`;
  if (typeof data.detail === "string") return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc.slice(1).join(".") : "";
        return field ? `${field}: ${item.msg}` : item.msg;
      })
      .join(" · ");
  }
  return `Request failed (HTTP ${status}).`;
}

async function api(method, path, body) {
  const headers = { Accept: "application/json" };
  const options = { method, headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch {
    throw new Error(
      `Couldn't reach the API at ${API_URL}. Make sure FastAPI is running and open this site at http://127.0.0.1:5500.`
    );
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(parseApiError(data, response.status));
  }
  return data;
}

async function loadCatalog(force = false) {
  if (state.catalogLoaded && !force) return;
  state.catalogError = null;
  try {
    const [categories, products] = await Promise.all([
      api("GET", "/categories"),
      api("GET", "/products?limit=100"),
    ]);
    state.categories = categories;
    state.catalogProducts = products;
    state.catalogLoaded = true;
  } catch (error) {
    state.catalogError = error.message;
  }
}

// ---------- Cards ----------
function categoryCard(c) {
  const count = state.catalogProducts.filter(
    (p) => p.category_id === c.category_id
  ).length;
  return `<a href="#/products?category_id=${c.category_id}" class="card group block p-3 hover:shadow-md hover:border-olive/40 transition">
    ${picture(c, c.name, "h-36")}
    <div class="mt-3 flex items-start justify-between gap-2">
      <h3 class="font-semibold text-ink group-hover:text-olive transition-colors">${esc(c.name)}</h3>
      <span class="text-xs text-ink/40 shrink-0">#${c.category_id}</span>
    </div>
    <p class="mt-0.5 text-xs text-ink/60">${count} item${count === 1 ? "" : "s"}</p>
  </a>`;
}

function productCard(p, { showDelete = false } = {}) {
  const c = categoryOf(p.category_id);
  const badge = stockBadge(p);
  return `<li class="card group p-3 flex flex-col hover:shadow-md transition">
    ${picture(c, p.name, "h-32")}
    <div class="mt-3 flex items-center justify-between gap-2 text-xs text-ink/55">
      <span class="truncate">${esc(c?.name || `Category #${p.category_id}`)}</span>
      <span class="font-mono text-[11px] bg-cream px-1.5 py-0.5 rounded shrink-0">${esc(p.sku)}</span>
    </div>
    <h3 class="mt-1 font-semibold text-ink leading-snug">${esc(p.name)}</h3>
    <div class="mt-auto pt-3 flex items-center justify-between gap-2 flex-wrap">
      <p class="text-lg font-bold text-olive">${price(p.unit_price)}</p>
      <span class="rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}">${esc(badge.text)}</span>
    </div>
    ${showDelete
      ? `<div class="mt-3 pt-2.5 border-t border-cream-dark flex justify-end">
            <button type="button" data-action="delete-product" data-id="${p.product_id}" class="btn-danger">Delete</button>
          </div>`
      : ""
    }
  </li>`;
}

function archivedProductCard(item) {
  const p = item.data || {};
  const c = categoryOf(p.category_id);
  return `<li class="card p-3 flex flex-col opacity-75 bg-cream/50">
    ${picture(c, p.name, "h-32")}
    <div class="mt-3 flex items-center justify-between gap-2 text-xs text-ink/55">
      <span class="truncate">${esc(c?.name || `Category #${p.category_id ?? "?"}`)}</span>
      <span class="font-mono text-[11px] bg-cream px-1.5 py-0.5 rounded shrink-0">${esc(p.sku || "")}</span>
    </div>
    <h3 class="mt-1 font-semibold text-ink leading-snug">${esc(p.name || `Product #${item.entity_id}`)}</h3>
    <div class="mt-auto pt-3 flex items-center justify-between gap-2 flex-wrap">
      <p class="text-lg font-bold text-ink/60 line-through">${price(p.unit_price)}</p>
      <span class="rounded-full px-2.5 py-0.5 text-xs font-medium bg-stone-200 text-stone-700">Previously available</span>
    </div>
    ${item.deleted_at ? `<p class="mt-2 text-[11px] text-ink/50">Removed ${esc(formatDate(item.deleted_at))}</p>` : ""}
  </li>`;
}

function orderCard(o) {
  const badge =
    STATUS_BADGE[o.status] || "bg-stone-100 text-stone-700 border-stone-200";
  const hasItems = Array.isArray(o.items) && o.items.length > 0;
  const total = hasItems
    ? Number(o.items_total || 0) + Number(o.delivery_fee || 0)
    : Number(o.delivery_fee || 0);
  const canDelete = o.status === "pending" || o.status === "cancelled";

  const itemsHtml = hasItems
    ? `<ul class="mt-3 divide-y divide-cream-dark rounded-xl bg-cream/60 px-3 py-1.5 text-sm">
        ${o.items
      .map(
        (i) => `<li class="py-1.5 flex items-center justify-between gap-2">
              <span class="text-ink">${esc(i.product_name)} <span class="text-ink/50">× ${i.quantity}</span></span>
              <span class="font-medium text-ink shrink-0">${price(i.line_total)}</span>
            </li>`
      )
      .join("")}
      </ul>`
    : `<p class="mt-2 text-xs text-ink/50">Item details unavailable.</p>`;

  const statusOptions = ORDER_STATUSES.map(
    (s) =>
      `<option value="${s}" ${s === o.status ? "selected" : ""}>${statusLabel(s)}</option>`
  ).join("");

  return `<li class="card p-4 sm:p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div class="flex items-center gap-2 flex-wrap">
          <h3 class="text-base font-bold text-ink">Order #${o.order_id}</h3>
          <span class="rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge}">${statusLabel(o.status)}</span>
        </div>
        <p class="mt-1 text-sm text-ink/70">
          ${esc(o.customer_name || "Customer")}
          ${o.ordered_at ? ` · <span class="text-ink/50">${esc(formatDate(o.ordered_at))}</span>` : ""}
        </p>
      </div>
      <div class="text-left sm:text-right">
        ${hasItems
      ? `<p class="text-lg font-bold text-olive">${price(total)}</p>
               <p class="text-xs text-ink/55">Items ${price(o.items_total)} + Delivery ${price(o.delivery_fee)}</p>`
      : `<p class="text-sm font-semibold text-olive">Delivery ${price(o.delivery_fee)}</p>`
    }
      </div>
    </div>

    ${itemsHtml}

    <div class="mt-3 pt-3 border-t border-cream-dark flex flex-wrap items-center justify-between gap-3">
      <label class="flex items-center gap-2 text-sm text-ink/70">
        <span class="font-medium">Status:</span>
        <select data-action="order-status" data-id="${o.order_id}" class="field w-44 py-1.5" aria-label="Order ${o.order_id} status">
          ${statusOptions}
        </select>
      </label>

      ${canDelete
      ? `<button type="button" data-action="delete-order" data-id="${o.order_id}" class="btn-danger">Delete order</button>`
      : `<span class="text-xs text-ink/45">Only pending or cancelled orders can be deleted</span>`
    }
    </div>
  </li>`;
}

function archivedOrderCard(item) {
  const o = item.data || {};
  const items = Array.isArray(o.items) ? o.items : [];
  const itemsTotal = items.reduce(
    (sum, i) => sum + Number(i.unit_price || 0) * Number(i.quantity || 0),
    0
  );
  const deliveryFee = Number(o.delivery_fee || 0);
  const total = itemsTotal + deliveryFee;

  const itemsHtml = items.length
    ? `<ul class="mt-3 divide-y divide-cream-dark rounded-xl bg-cream/60 px-3 py-1.5 text-sm">
        ${items
      .map((i) => {
        const prod = state.catalogProducts.find(
          (p) => p.product_id === i.product_id
        );
        const label = prod ? prod.name : `Product #${i.product_id}`;
        const lineTotal = Number(i.unit_price || 0) * Number(i.quantity || 0);
        return `<li class="py-1.5 flex items-center justify-between gap-2">
              <span class="text-ink/80">${esc(label)} <span class="text-ink/50">× ${i.quantity}</span></span>
              <span class="font-medium text-ink/70 shrink-0">${price(lineTotal)}</span>
            </li>`;
      })
      .join("")}
      </ul>`
    : "";

  return `<li class="card p-4 sm:p-5 opacity-75 bg-cream/50">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div class="flex items-center gap-2 flex-wrap">
          <h3 class="text-base font-bold text-ink">Order #${o.order_id ?? item.entity_id}</h3>
          <span class="rounded-full border border-stone-300 bg-stone-200 px-2.5 py-0.5 text-xs font-semibold text-stone-700">Archived</span>
          ${o.status ? `<span class="text-xs text-ink/55">Was ${esc(statusLabel(o.status))}</span>` : ""}
        </div>
        <p class="mt-1 text-sm text-ink/60">
          Customer #${o.customer_id ?? "?"}
          ${o.ordered_at ? ` · Ordered ${esc(formatDate(o.ordered_at))}` : ""}
        </p>
        ${item.deleted_at ? `<p class="mt-0.5 text-xs text-ink/50">Removed ${esc(formatDate(item.deleted_at))}</p>` : ""}
      </div>
      <div class="text-left sm:text-right">
        <p class="text-lg font-bold text-ink/60 line-through">${price(total)}</p>
        <p class="text-xs text-ink/50">Items ${price(itemsTotal)} + Delivery ${price(deliveryFee)}</p>
      </div>
    </div>
    ${itemsHtml}
  </li>`;
}

// ---------- Home Page ----------
function homeView() {
  const featured = state.catalogProducts.slice(0, 8);
  const inStockCount = state.catalogProducts.filter(
    (p) => p.stock_quantity > 0
  ).length;

  return `
  <!-- Hero Section -->
  <section class="relative overflow-hidden bg-olive-dark text-white">
    <img src="${HERO_IMAGE}" alt="" aria-hidden="true" onerror="this.remove()"
      class="absolute inset-0 h-full w-full object-cover object-center">
    <div class="absolute inset-0 bg-gradient-to-r from-olive-dark/90 via-olive-dark/65 to-olive-dark/25"></div>

    <div class="relative max-w-6xl mx-auto px-4 py-16 sm:py-24 lg:py-28">
      <div class="max-w-xl">
        <span class="inline-block rounded-full bg-brass px-3.5 py-1 text-xs font-semibold tracking-wide text-white shadow-sm">
          Your neighbourhood grocery store
        </span>
        <h1 class="mt-4 text-4xl sm:text-5xl font-bold leading-tight drop-shadow">
          Fresh groceries, straight from our shelves.
        </h1>
        <p class="mt-3 text-cream/90 text-sm sm:text-base max-w-md drop-shadow">
          Handpicked basmati rice, chakki atta, spices, tea, dairy and everyday kitchen staples delivered to your door.
        </p>

        <form id="hero-search" class="mt-6 grid gap-2.5 sm:grid-cols-[1fr_11.5rem_auto] rounded-2xl bg-cream/95 backdrop-blur p-3 text-ink shadow-xl border border-wood/40">
          <input id="hero-q" type="search" placeholder="Search rice, tea, ghee..." class="field" aria-label="Search products">
          <select id="hero-cat" class="field" aria-label="Category">${categoryOptions("")}</select>
          <button class="btn whitespace-nowrap" type="submit">Search</button>
        </form>
      </div>
    </div>
  </section>

  <!-- Store highlights -->
  <section class="bg-cream-dark/60 border-b border-wood/30">
    <div class="max-w-6xl mx-auto px-4 py-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-center sm:text-left text-sm">
      <div class="flex items-center justify-center sm:justify-start gap-2.5">
        <span class="text-xl">🧺</span>
        <span><strong class="text-olive-dark">${state.categories.length} Categories</strong> · Everyday pantry staples</span>
      </div>
      <div class="flex items-center justify-center sm:justify-start gap-2.5">
        <span class="text-xl">✅</span>
        <span><strong class="text-olive-dark">${inStockCount} Products ready</strong> · Fresh stock updated live</span>
      </div>
      <div class="flex items-center justify-center sm:justify-start gap-2.5">
        <span class="text-xl">🚚</span>
        <span><strong class="text-olive-dark">Fast delivery</strong> · Track orders from pending to delivered</span>
      </div>
    </div>
  </section>

  <!-- Categories -->
  <section class="max-w-6xl mx-auto px-4 py-10">
    <div class="flex items-end justify-between mb-5 gap-2">
      <div>
        <h2 class="text-2xl font-bold text-olive-dark">Shop by category</h2>
        <p class="text-sm text-ink/60">Explore aisles stocked with local favourites</p>
      </div>
      <a href="#/categories" class="text-sm font-semibold text-brick hover:underline whitespace-nowrap">View all →</a>
    </div>
    ${state.categories.length
      ? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">${state.categories
        .slice(0, 8)
        .map(categoryCard)
        .join("")}</div>`
      : emptyBox("No categories yet", "Add categories from the Categories page.")
    }
  </section>

  <!-- Popular Products -->
  <section class="max-w-6xl mx-auto px-4 pb-14">
    <div class="flex items-end justify-between mb-5 gap-2">
      <div>
        <h2 class="text-2xl font-bold text-olive-dark">Popular products</h2>
        <p class="text-sm text-ink/60">Fresh picks from across the store</p>
      </div>
      <a href="#/products" class="text-sm font-semibold text-brick hover:underline whitespace-nowrap">Browse all →</a>
    </div>
    ${featured.length
      ? `<ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">${featured
        .map((p) => productCard(p, { showDelete: false }))
        .join("")}</ul>`
      : emptyBox("No products yet", "Add products from the Products page.")
    }
  </section>`;
}

function wireHome() {
  const form = document.querySelector("#hero-search");
  if (!form) return;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    const search = document.querySelector("#hero-q").value.trim();
    const categoryId = document.querySelector("#hero-cat").value;
    if (search) params.set("search", search);
    if (categoryId) params.set("category_id", categoryId);
    location.hash = "#/products" + (params.toString() ? "?" + params : "");
  });
}

// ---------- Categories Page ----------
function categoriesView() {
  return `<section class="max-w-6xl mx-auto px-4 py-8">
    ${pageHeading("Categories", `${state.categories.length} categories available in Noor Foods`)}

    <form id="category-form" class="card p-4 sm:p-5 mb-6">
      <h2 class="text-base font-bold text-olive-dark mb-3">Add a new category</h2>
      <div class="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
        <div>
          <label for="cat-name" class="label">Category name *</label>
          <input id="cat-name" name="name" type="text" required minlength="2" placeholder="e.g. Bakery" class="field">
        </div>
        <div>
          <label for="cat-img" class="label">Picture URL (optional)</label>
          <input id="cat-img" name="img_url" type="text" placeholder="https://... or categories/1.jpg" class="field">
        </div>
        <button id="cat-submit" type="submit" class="btn h-[38px] whitespace-nowrap">Add category</button>
      </div>
      <div id="category-feedback" class="mt-3"></div>
    </form>

    <div class="mb-5">
      <input id="cat-search" type="search" placeholder="Filter categories by name..." class="field sm:max-w-sm" aria-label="Search categories">
    </div>

    <div id="category-grid"></div>
  </section>`;
}

function wireCategories() {
  const form = document.querySelector("#category-form");
  const feedback = document.querySelector("#category-feedback");
  const submitBtn = document.querySelector("#cat-submit");
  const searchInput = document.querySelector("#cat-search");
  const grid = document.querySelector("#category-grid");

  function drawGrid() {
    const q = searchInput.value.trim().toLowerCase();
    const items = state.categories.filter((c) =>
      c.name.toLowerCase().includes(q)
    );
    grid.innerHTML = items.length
      ? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">${items
        .map(categoryCard)
        .join("")}</div>`
      : emptyBox(
        "No categories found",
        q ? "Try a different search word." : "Use the form above to add your first category."
      );
  }

  searchInput.addEventListener("input", drawGrid);
  drawGrid();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    feedback.innerHTML = "";
    const name = document.querySelector("#cat-name").value.trim();
    const imgUrl = document.querySelector("#cat-img").value.trim();

    submitBtn.disabled = true;
    submitBtn.textContent = "Adding...";

    try {
      const created = await api("POST", "/categories", {
        name,
        img_url: imgUrl || null,
      });
      await loadCatalog(true);
      form.reset();
      drawGrid();
      feedback.innerHTML = alertBox(
        `Added category "${created.name}" (#${created.category_id}).`,
        "success"
      );
    } catch (error) {
      feedback.innerHTML = alertBox(error.message, "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Add category";
    }
  });
}

// ---------- Products Page ----------
function productsView(query) {
  const search = query.get("search") || query.get("q") || "";
  const categoryId = query.get("category_id") || query.get("cat") || "";
  const inStock = query.get("in_stock") || "";

  return `<section class="max-w-6xl mx-auto px-4 py-8">
    ${pageHeading("Products", "Search, filter by category or stock, and manage store items")}

    <!-- Collapsible Add Product Form -->
    <details class="card mb-6 group">
      <summary class="cursor-pointer list-none px-4 sm:px-5 py-3.5 flex items-center justify-between font-bold text-olive-dark select-none">
        <span>+ Add a new product</span>
        <span class="text-xs font-medium text-ink/50 group-open:hidden">Click to expand</span>
        <span class="text-xs font-medium text-ink/50 hidden group-open:inline">Click to hide</span>
      </summary>
      <form id="product-form" class="px-4 sm:px-5 pb-5 pt-2 border-t border-cream-dark grid gap-3 sm:grid-cols-3">
        <div>
          <label for="prod-name" class="label">Product name *</label>
          <input id="prod-name" name="name" required minlength="2" placeholder="e.g. Basmati Rice 5 kg" class="field">
        </div>
        <div>
          <label for="prod-sku" class="label">SKU *</label>
          <input id="prod-sku" name="sku" required minlength="3" placeholder="e.g. RIC-099" class="field">
        </div>
        <div>
          <label for="prod-cat" class="label">Category *</label>
          <select id="prod-cat" name="category_id" required class="field">${categoryOptions("", "")}</select>
        </div>
        <div>
          <label for="prod-sup" class="label">Supplier ID *</label>
          <input id="prod-sup" name="supplier_id" type="number" min="1" value="1" required class="field">
        </div>
        <div>
          <label for="prod-price" class="label">Unit price (Rs) *</label>
          <input id="prod-price" name="unit_price" type="number" min="0.01" step="0.01" required placeholder="450.00" class="field">
        </div>
        <div>
          <label for="prod-stock" class="label">Stock quantity *</label>
          <input id="prod-stock" name="stock_quantity" type="number" min="0" value="10" required class="field">
        </div>
        <div class="sm:col-span-3 flex items-center gap-3 pt-1">
          <button id="prod-submit" type="submit" class="btn-olive">Save product</button>
        </div>
        <div id="product-form-feedback" class="sm:col-span-3"></div>
      </form>
    </details>

    <!-- Filter bar -->
    <div class="card p-4 mb-5 grid gap-3 sm:grid-cols-[1fr_13rem_11rem]">
      <div>
        <label for="filter-search" class="label">Search</label>
        <input id="filter-search" type="search" value="${esc(search)}" placeholder="Search products..." class="field">
      </div>
      <div>
        <label for="filter-category" class="label">Category</label>
        <select id="filter-category" class="field">${categoryOptions(categoryId)}</select>
      </div>
      <div>
        <label for="filter-stock" class="label">Availability</label>
        <select id="filter-stock" class="field">
          <option value="" ${inStock === "" ? "selected" : ""}>All stock</option>
          <option value="true" ${inStock === "true" ? "selected" : ""}>In stock only</option>
          <option value="false" ${inStock === "false" ? "selected" : ""}>Out of stock</option>
        </select>
      </div>
    </div>

    <div id="products-feedback" class="mb-4"></div>
    <p id="products-summary" class="mb-3 text-sm text-ink/60"></p>
    <div id="products-list"></div>

    <div class="mt-6 flex items-center justify-between gap-3">
      <button id="products-prev" type="button" class="btn-sm px-4 py-2 text-sm">← Previous</button>
      <span id="products-page-info" class="text-sm text-ink/60"></span>
      <button id="products-next" type="button" class="btn-sm px-4 py-2 text-sm">Next →</button>
    </div>

    <!-- Previously Available (Archived Products) -->
    <div id="archived-products-section" class="mt-12 pt-8 border-t border-wood/35 hidden">
      <div class="mb-4">
        <h2 class="text-xl font-bold text-olive-dark">Previously Available</h2>
        <p class="text-sm text-ink/60">Items that are no longer on our shelves</p>
      </div>
      <div id="archived-products-list"></div>
    </div>
  </section>`;
}

function wireProducts() {
  const form = document.querySelector("#product-form");
  const formFeedback = document.querySelector("#product-form-feedback");
  const submitBtn = document.querySelector("#prod-submit");

  const searchInput = document.querySelector("#filter-search");
  const categorySelect = document.querySelector("#filter-category");
  const stockSelect = document.querySelector("#filter-stock");
  const feedback = document.querySelector("#products-feedback");
  const summary = document.querySelector("#products-summary");
  const listEl = document.querySelector("#products-list");
  const prevBtn = document.querySelector("#products-prev");
  const nextBtn = document.querySelector("#products-next");
  const pageInfo = document.querySelector("#products-page-info");
  const archivedSection = document.querySelector("#archived-products-section");
  const archivedListEl = document.querySelector("#archived-products-list");

  state.productsOffset = 0;
  let timer = null;

  async function fetchArchivedProducts() {
    try {
      const archived = await api("GET", "/soft-deleted-items?entity_type=product&limit=100");
      if (!archived.length) {
        archivedSection.classList.add("hidden");
        archivedListEl.innerHTML = "";
        return;
      }
      archivedSection.classList.remove("hidden");
      archivedListEl.innerHTML = `<ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">${archived
        .map(archivedProductCard)
        .join("")}</ul>`;
    } catch {
      archivedSection.classList.add("hidden");
    }
  }

  async function fetchProducts() {
    const reqId = ++productsReqId;
    feedback.innerHTML = "";
    summary.textContent = "";
    listEl.innerHTML = loadingBox("Loading products...");

    const params = new URLSearchParams();
    const search = searchInput.value.trim();
    const categoryId = categorySelect.value;
    const inStock = stockSelect.value;

    if (search) params.set("search", search);
    if (categoryId) params.set("category_id", categoryId);
    if (inStock) params.set("in_stock", inStock);
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", String(state.productsOffset));

    try {
      const products = await api("GET", `/products?${params.toString()}`);
      if (reqId !== productsReqId) return;

      const start = state.productsOffset + 1;
      const end = state.productsOffset + products.length;
      summary.textContent = products.length
        ? `Showing ${start}–${end} product${products.length === 1 ? "" : "s"}`
        : "0 products found";

      listEl.innerHTML = products.length
        ? `<ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">${products
          .map((p) => productCard(p, { showDelete: true }))
          .join("")}</ul>`
        : emptyBox(
          "No products found",
          "Try clearing your search or choosing a different category or stock filter."
        );

      pageInfo.textContent = `Page ${Math.floor(state.productsOffset / PAGE_SIZE) + 1}`;
      prevBtn.disabled = state.productsOffset === 0;
      nextBtn.disabled = products.length < PAGE_SIZE;
    } catch (error) {
      if (reqId !== productsReqId) return;
      feedback.innerHTML = alertBox(error.message, "error");
      listEl.innerHTML = "";
      prevBtn.disabled = true;
      nextBtn.disabled = true;
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    formFeedback.innerHTML = "";
    submitBtn.disabled = true;
    submitBtn.textContent = "Saving...";

    try {
      const created = await api("POST", "/products", {
        name: form.name.value.trim(),
        sku: form.sku.value.trim(),
        category_id: Number(form.category_id.value),
        supplier_id: Number(form.supplier_id.value),
        unit_price: form.unit_price.value,
        stock_quantity: Number(form.stock_quantity.value),
      });
      form.reset();
      formFeedback.innerHTML = alertBox(
        `Added product "${created.name}" (${created.sku}).`,
        "success"
      );
      await loadCatalog(true);
      await fetchProducts();
    } catch (error) {
      formFeedback.innerHTML = alertBox(error.message, "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Save product";
    }
  });

  listEl.addEventListener("click", async (e) => {
    const btn = e.target.closest('button[data-action="delete-product"]');
    if (!btn) return;
    const productId = Number(btn.dataset.id);
    if (!window.confirm(`Delete product #${productId}?`)) return;

    feedback.innerHTML = "";
    btn.disabled = true;
    btn.textContent = "Deleting...";
    try {
      await api("DELETE", `/products/${productId}`);
      await loadCatalog(true);
      await fetchProducts();
      await fetchArchivedProducts();
      feedback.innerHTML = alertBox(`Deleted product #${productId}.`, "success");
    } catch (error) {
      btn.disabled = false;
      btn.textContent = "Delete";
      feedback.innerHTML = alertBox(error.message, "error");
    }
  });

  searchInput.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.productsOffset = 0;
      fetchProducts();
    }, 250);
  });

  categorySelect.addEventListener("change", () => {
    state.productsOffset = 0;
    fetchProducts();
  });

  stockSelect.addEventListener("change", () => {
    state.productsOffset = 0;
    fetchProducts();
  });

  prevBtn.addEventListener("click", () => {
    state.productsOffset = Math.max(0, state.productsOffset - PAGE_SIZE);
    fetchProducts();
  });

  nextBtn.addEventListener("click", () => {
    state.productsOffset += PAGE_SIZE;
    fetchProducts();
  });

  fetchProducts();
  fetchArchivedProducts();
}

// ---------- Orders Page ----------
function productOptionsHtml() {
  return state.catalogProducts
    .map(
      (p) =>
        `<option value="${p.product_id}">${esc(p.name)} — ${price(p.unit_price)} (${p.stock_quantity} in stock)</option>`
    )
    .join("");
}

function orderItemRowHtml(removable = false) {
  return `<div class="order-item-row grid gap-2 sm:grid-cols-[1fr_6.5rem_auto] items-end">
    <div>
      <label class="label">Product</label>
      <select class="field item-product" required>${productOptionsHtml()}</select>
    </div>
    <div>
      <label class="label">Qty</label>
      <input type="number" min="1" value="1" required class="field item-qty">
    </div>
    <button type="button" class="btn-sm remove-item h-[38px] ${removable ? "" : "hidden"}">Remove</button>
  </div>`;
}

function ordersView() {
  const statusOptions =
    `<option value="">All statuses</option>` +
    ORDER_STATUSES.map(
      (s) =>
        `<option value="${s}" ${s === state.ordersStatus ? "selected" : ""}>${statusLabel(s)}</option>`
    ).join("");

  return `<section class="max-w-5xl mx-auto px-4 py-8">
    ${pageHeading("Orders", "Place new orders, update delivery statuses, and manage pending or cancelled orders")}

    <!-- Create Order Form -->
    <form id="order-form" class="card p-4 sm:p-5 mb-6">
      <h2 class="text-base font-bold text-olive-dark mb-3">Place a new order</h2>
      <div class="grid gap-4">
        <div class="sm:max-w-xs">
          <label for="order-customer" class="label">Customer ID *</label>
          <input id="order-customer" type="number" min="1" value="1" required class="field">
        </div>
        <div id="order-items" class="grid gap-3">${orderItemRowHtml(false)}</div>
        <div class="flex flex-wrap items-center gap-3">
          <button id="add-item-btn" type="button" class="btn-sm px-3.5 py-2 text-sm">+ Add product</button>
          <button id="order-submit" type="submit" class="btn">Place order</button>
        </div>
      </div>
      <div id="order-form-feedback" class="mt-3"></div>
    </form>

    <!-- Filter Bar -->
    <form id="orders-filter" class="card p-4 mb-5 grid gap-3 sm:grid-cols-[12rem_12rem_auto_auto] items-end">
      <div>
        <label for="filter-status" class="label">Status</label>
        <select id="filter-status" class="field">${statusOptions}</select>
      </div>
      <div>
        <label for="filter-customer" class="label">Customer ID</label>
        <input id="filter-customer" type="number" min="1" value="${esc(state.ordersCustomerId)}" placeholder="Any customer" class="field">
      </div>
      <button type="submit" class="btn-olive h-[38px]">Filter</button>
      <button id="orders-reset" type="button" class="btn-sm h-[38px] px-4 text-sm">Reset</button>
    </form>

    <div id="orders-feedback" class="mb-4"></div>
    <p id="orders-summary" class="mb-3 text-sm text-ink/60"></p>
    <div id="orders-list"></div>

    <div class="mt-6 flex items-center justify-between gap-3">
      <button id="orders-prev" type="button" class="btn-sm px-4 py-2 text-sm">← Previous</button>
      <span id="orders-page-info" class="text-sm text-ink/60"></span>
      <button id="orders-next" type="button" class="btn-sm px-4 py-2 text-sm">Next →</button>
    </div>

    <!-- Archived Orders -->
    <div id="archived-orders-section" class="mt-12 pt-8 border-t border-wood/35 hidden">
      <div class="mb-4">
        <h2 class="text-xl font-bold text-olive-dark">Archived Orders</h2>
        <p class="text-sm text-ink/60">Orders that were deleted and kept in the archive</p>
      </div>
      <div id="archived-orders-list"></div>
    </div>
  </section>`;
}

function wireOrders() {
  const orderForm = document.querySelector("#order-form");
  const itemsEl = document.querySelector("#order-items");
  const addItemBtn = document.querySelector("#add-item-btn");
  const submitBtn = document.querySelector("#order-submit");
  const formFeedback = document.querySelector("#order-form-feedback");

  const filterForm = document.querySelector("#orders-filter");
  const statusSelect = document.querySelector("#filter-status");
  const customerInput = document.querySelector("#filter-customer");
  const resetBtn = document.querySelector("#orders-reset");

  const feedback = document.querySelector("#orders-feedback");
  const summary = document.querySelector("#orders-summary");
  const listEl = document.querySelector("#orders-list");
  const prevBtn = document.querySelector("#orders-prev");
  const nextBtn = document.querySelector("#orders-next");
  const pageInfo = document.querySelector("#orders-page-info");
  const archivedSection = document.querySelector("#archived-orders-section");
  const archivedListEl = document.querySelector("#archived-orders-list");

  async function fetchArchivedOrders() {
    try {
      const archived = await api("GET", "/soft-deleted-items?entity_type=order&limit=100");
      if (!archived.length) {
        archivedSection.classList.add("hidden");
        archivedListEl.innerHTML = "";
        return;
      }
      archivedSection.classList.remove("hidden");
      archivedListEl.innerHTML = `<ul class="grid gap-4">${archived
        .map(archivedOrderCard)
        .join("")}</ul>`;
    } catch {
      archivedSection.classList.add("hidden");
    }
  }

  function syncRemoveButtons() {
    const rows = itemsEl.querySelectorAll(".order-item-row");
    rows.forEach((row) => {
      row.querySelector(".remove-item").classList.toggle("hidden", rows.length === 1);
    });
  }

  addItemBtn.addEventListener("click", () => {
    itemsEl.insertAdjacentHTML("beforeend", orderItemRowHtml(true));
    syncRemoveButtons();
  });

  itemsEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".remove-item");
    if (!btn) return;
    btn.closest(".order-item-row").remove();
    syncRemoveButtons();
  });

  function drawOrders() {
    if (!state.orders.length) {
      summary.textContent = "0 orders found";
      listEl.innerHTML = emptyBox(
        "No orders found",
        "Place a new order above or adjust your status and customer filters."
      );
      return;
    }
    const start = state.ordersOffset + 1;
    const end = state.ordersOffset + state.orders.length;
    summary.textContent = `Showing orders ${start}–${end}`;
    listEl.innerHTML = `<ul class="grid gap-4">${state.orders
      .map(orderCard)
      .join("")}</ul>`;
  }

  async function fetchOrders() {
    const reqId = ++ordersReqId;
    feedback.innerHTML = "";
    summary.textContent = "";
    listEl.innerHTML = loadingBox("Loading orders...");

    const params = new URLSearchParams();
    if (state.ordersStatus) params.set("status", state.ordersStatus);
    if (state.ordersCustomerId) params.set("customer_id", state.ordersCustomerId);
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", String(state.ordersOffset));

    try {
      const list = await api("GET", `/orders?${params.toString()}`);
      if (reqId !== ordersReqId) return;

      const detailed = await Promise.all(
        list.map((o) =>
          api("GET", `/orders/${o.order_id}`).catch(() => o)
        )
      );
      if (reqId !== ordersReqId) return;

      state.orders = detailed;
      drawOrders();

      pageInfo.textContent = `Page ${Math.floor(state.ordersOffset / PAGE_SIZE) + 1}`;
      prevBtn.disabled = state.ordersOffset === 0;
      nextBtn.disabled = list.length < PAGE_SIZE;
    } catch (error) {
      if (reqId !== ordersReqId) return;
      feedback.innerHTML = alertBox(error.message, "error");
      listEl.innerHTML = "";
      prevBtn.disabled = true;
      nextBtn.disabled = true;
    }
  }

  orderForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    formFeedback.innerHTML = "";
    const customerId = Number(document.querySelector("#order-customer").value);
    const items = [...itemsEl.querySelectorAll(".order-item-row")].map(
      (row) => ({
        product_id: Number(row.querySelector(".item-product").value),
        quantity: Number(row.querySelector(".item-qty").value),
      })
    );

    submitBtn.disabled = true;
    submitBtn.textContent = "Placing...";
    try {
      const created = await api("POST", "/orders", {
        customer_id: customerId,
        items,
      });
      formFeedback.innerHTML = alertBox(
        `Created Order #${created.order_id} for ${created.customer_name}.`,
        "success"
      );
      itemsEl.innerHTML = orderItemRowHtml(false);
      state.ordersOffset = 0;
      await fetchOrders();
    } catch (error) {
      formFeedback.innerHTML = alertBox(error.message, "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Place order";
    }
  });

  listEl.addEventListener("change", async (e) => {
    const sel = e.target.closest('select[data-action="order-status"]');
    if (!sel) return;
    const orderId = Number(sel.dataset.id);
    const existing = state.orders.find((o) => o.order_id === orderId);
    const prevStatus = existing?.status;

    feedback.innerHTML = "";
    sel.disabled = true;
    try {
      const updated = await api("PATCH", `/orders/${orderId}`, {
        status: sel.value,
      });
      state.orders = state.orders.map((o) =>
        o.order_id === orderId ? updated : o
      );
      drawOrders();
      feedback.innerHTML = alertBox(
        `Order #${orderId} updated to ${statusLabel(updated.status)}.`,
        "success"
      );
    } catch (error) {
      if (prevStatus) sel.value = prevStatus;
      sel.disabled = false;
      feedback.innerHTML = alertBox(error.message, "error");
    }
  });

  listEl.addEventListener("click", async (e) => {
    const btn = e.target.closest('button[data-action="delete-order"]');
    if (!btn) return;
    const orderId = Number(btn.dataset.id);
    if (!window.confirm(`Delete Order #${orderId}? This cannot be undone.`)) {
      return;
    }

    feedback.innerHTML = "";
    btn.disabled = true;
    btn.textContent = "Deleting...";
    try {
      await api("DELETE", `/orders/${orderId}`);
      state.orders = state.orders.filter((o) => o.order_id !== orderId);
      drawOrders();
      await fetchArchivedOrders();
      feedback.innerHTML = alertBox(`Deleted Order #${orderId}.`, "success");
    } catch (error) {
      btn.disabled = false;
      btn.textContent = "Delete order";
      feedback.innerHTML = alertBox(error.message, "error");
    }
  });

  filterForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.ordersStatus = statusSelect.value;
    state.ordersCustomerId = customerInput.value.trim();
    state.ordersOffset = 0;
    fetchOrders();
  });

  resetBtn.addEventListener("click", () => {
    state.ordersStatus = "";
    state.ordersCustomerId = "";
    state.ordersOffset = 0;
    statusSelect.value = "";
    customerInput.value = "";
    fetchOrders();
  });

  prevBtn.addEventListener("click", () => {
    state.ordersOffset = Math.max(0, state.ordersOffset - PAGE_SIZE);
    fetchOrders();
  });

  nextBtn.addEventListener("click", () => {
    state.ordersOffset += PAGE_SIZE;
    fetchOrders();
  });

  fetchOrders();
  fetchArchivedOrders();
}

// ---------- Router ----------
function parseRoute() {
  const [rawPath, search = ""] = (location.hash.slice(1) || "/").split("?");
  const page = rawPath.replace(/^\/+/, "") || "home";
  return { page, query: new URLSearchParams(search) };
}

async function render() {
  const { page, query } = parseRoute();

  document.querySelectorAll("[data-nav]").forEach((a) => {
    a.classList.toggle("active", a.dataset.nav === page);
  });
  window.scrollTo(0, 0);

  if (!state.catalogLoaded) {
    app.innerHTML = `<div class="max-w-xl mx-auto px-4 py-12">${loadingBox("Loading Noor Foods...")}</div>`;
    await loadCatalog();
  }

  if (state.catalogError) {
    app.innerHTML = `<div class="max-w-xl mx-auto px-4 py-12 space-y-4">
      ${alertBox(state.catalogError, "error")}
      <div class="text-center">
        <button id="retry-btn" type="button" class="btn-olive">Try again</button>
      </div>
    </div>`;
    document.querySelector("#retry-btn")?.addEventListener("click", async () => {
      await loadCatalog(true);
      render();
    });
    return;
  }

  if (page === "categories") {
    app.innerHTML = categoriesView();
    wireCategories();
  } else if (page === "products") {
    app.innerHTML = productsView(query);
    wireProducts();
  } else if (page === "orders") {
    app.innerHTML = ordersView();
    wireOrders();
  } else {
    app.innerHTML = homeView();
    wireHome();
  }
}

window.addEventListener("hashchange", render);
render();
