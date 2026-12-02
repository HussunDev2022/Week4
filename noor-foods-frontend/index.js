const API_URL = "http://127.0.0.1:8000";
const LOW_STOCK = 50;
const ORDERS_TO_SHOW = 20;

const state = { categories: [], products: [], orders: null, error: null };
const app = document.querySelector("#app");

// ---------- Helpers ----------
function esc(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML.replaceAll('"', "&quot;");
}

function price(value) {
  return "Rs " + Number(value).toLocaleString("en-PK", { maximumFractionDigits: 2 });
}

function statusLabel(status) {
  const text = status.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const STATUS_STYLES = {
  delivered: "bg-green-100 text-green-800",
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  out_for_delivery: "bg-violet-100 text-violet-800",
  cancelled: "bg-red-100 text-red-800",
};

// Emoji shown behind a picture, and when the picture fails to load
function emojiFor(name = "") {
  const n = name.toLowerCase();
  const map = [
    ["rice", "🍚"], ["flour", "🌾"], ["oil", "🫒"], ["spice", "🌶️"], ["masala", "🌶️"],
    ["lentil", "🫘"], ["dal", "🫘"], ["tea", "🍵"], ["dairy", "🥛"], ["snack", "🍪"],
    ["beverage", "🥤"], ["household", "🧼"], ["frozen", "🧊"], ["ghee", "🧈"], ["grain", "🌾"],
  ];
  const hit = map.find(([key]) => n.includes(key));
  return hit ? hit[1] : "🛒";
}

// Picture with an emoji placeholder behind it
function picture(url, name, heightClass) {
  const img = url
    ? `<img src="${esc(url)}" alt="${esc(name)}" loading="lazy" onerror="this.remove()" class="absolute inset-0 h-full w-full object-cover">`
    : "";
  return `<div class="relative ${heightClass} overflow-hidden rounded-lg bg-brand-soft flex items-center justify-center text-5xl">
    <span aria-hidden="true">${emojiFor(name)}</span>${img}
  </div>`;
}

function stockInfo(p) {
  if (p.is_discontinued) return { text: "Discontinued", low: true };
  if (p.stock_quantity === 0) return { text: "Out of stock", low: true };
  if (p.stock_quantity <= LOW_STOCK) return { text: `Only ${p.stock_quantity} left`, low: true };
  return { text: "In stock", low: false };
}

function categoryOf(id) {
  return state.categories.find((c) => c.category_id === id);
}

function categoryOptions(selected) {
  return (
    `<option value="">All categories</option>` +
    state.categories
      .map((c) => `<option value="${c.category_id}" ${String(c.category_id) === String(selected) ? "selected" : ""}>${esc(c.name)}</option>`)
      .join("")
  );
}

function pageTitle(title, subtitle = "") {
  return `<div class="mb-6"><h1 class="text-3xl font-bold text-brand">${title}</h1>${
    subtitle ? `<p class="mt-1 text-stone-500">${subtitle}</p>` : ""
  }</div>`;
}

function message(title, body) {
  return `<div class="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center">
    <p class="font-semibold">${title}</p><p class="mt-1 text-stone-500">${body}</p></div>`;
}

// ---------- Card templates ----------
function categoryCard(c) {
  const count = state.products.filter((p) => p.category_id === c.category_id).length;
  return `<a href="#/products?cat=${c.category_id}" class="block rounded-xl border border-stone-200 bg-white p-3 shadow-sm hover:shadow-md transition-shadow">
    ${picture(c.image_url, c.name, "h-32")}
    <h3 class="mt-3 font-semibold">${esc(c.name)}</h3>
    <p class="text-sm text-stone-500">${count} items</p>
  </a>`;
}

function productCard(p) {
  const c = categoryOf(p.category_id);
  const s = stockInfo(p);
  return `<li class="rounded-xl border border-stone-200 bg-white p-3 shadow-sm flex flex-col">
    ${picture(c?.image_url, c?.name || p.name, "h-32")}
    <p class="mt-3 text-xs text-stone-500">${esc(c?.name || "")}</p>
    <h3 class="font-semibold leading-snug">${esc(p.name)}</h3>
    <div class="mt-auto pt-3 flex items-end justify-between">
      <p class="text-xl font-bold text-brand">${price(p.unit_price)}</p>
      <p class="text-sm ${s.low ? "text-amber-700 font-medium" : "text-stone-500"}">${s.text}</p>
    </div>
  </li>`;
}

function orderCard(o) {
  const total = Number(o.items_total || 0) + Number(o.delivery_fee || 0);
  const details = o.items
    ? o.items.map((i) => `${i.product_name} × ${i.quantity}`).join(", ")
    : o.customer_name;
  const badge = STATUS_STYLES[o.status] || "bg-stone-100 text-stone-700";
  return `<li class="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_auto] items-center gap-3 sm:gap-6 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
    <div class="min-w-0">
      <h3 class="font-semibold">Order #${o.order_id}</h3>
      <p class="text-sm text-stone-500 truncate">${esc(details)}</p>
    </div>
    <span class="rounded-full px-3 py-1 text-sm font-semibold ${badge}">${statusLabel(o.status)}</span>
    <p class="col-span-2 sm:col-span-1 font-bold text-brand sm:text-right">${price(total)}</p>
  </li>`;
}

// ---------- Views ----------
function homeView() {
  // Hero collage: pictures come from the category images in the API
  const tiles = state.categories.slice(0, 4);
  const collage = tiles
    .map((c, i) => `<div class="${i % 2 ? "mt-6" : ""}">${picture(c.image_url, c.name, "h-40 sm:h-52")}</div>`)
    .join("");
  const featured = state.products.filter((p) => !p.is_discontinued).slice(0, 8);

  return `
  <section class="bg-brand text-white">
    <div class="max-w-6xl mx-auto px-4 py-12 grid gap-10 lg:grid-cols-2 items-center">
      <div>
        <h1 class="text-4xl sm:text-5xl font-bold leading-tight">Fresh groceries, delivered to your door.</h1>
        <p class="mt-3 text-white/80 max-w-md">Rice, flour, spices, tea and more. Search the shelf or pick a category.</p>
        <form id="hero-search" class="mt-6 grid gap-3 sm:grid-cols-[1fr_auto] bg-white rounded-xl p-3 text-stone-800">
          <input id="hero-q" type="search" placeholder="Search for rice, tea, ghee..." class="field" aria-label="Search products">
          <select id="hero-cat" class="field sm:w-48" aria-label="Category">${categoryOptions("")}</select>
          <button class="btn sm:col-span-2" type="submit">Search products</button>
        </form>
      </div>
      <div class="grid grid-cols-2 gap-4">${collage}</div>
    </div>
  </section>

  <section class="max-w-6xl mx-auto px-4 py-10">
    <div class="flex items-end justify-between mb-5">
      <h2 class="text-2xl font-bold text-brand">Shop by category</h2>
      <a href="#/categories" class="text-sm font-medium text-brand hover:underline">View all categories</a>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">${state.categories.slice(0, 8).map(categoryCard).join("")}</div>
  </section>

  <section class="max-w-6xl mx-auto px-4 pb-12">
    <div class="flex items-end justify-between mb-5">
      <h2 class="text-2xl font-bold text-brand">Popular products</h2>
      <a href="#/products" class="text-sm font-medium text-brand hover:underline">View all products</a>
    </div>
    <ul class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">${featured.map(productCard).join("")}</ul>
  </section>`;
}

function categoriesView() {
  return `<section class="max-w-6xl mx-auto px-4 py-8">
    ${pageTitle("Categories", `${state.categories.length} categories`)}
    ${state.categories.length
      ? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">${state.categories.map(categoryCard).join("")}</div>`
      : message("No categories yet", "Add categories in the database and refresh.")}
  </section>`;
}

function productsView(query) {
  return `<section class="max-w-6xl mx-auto px-4 py-8">
    ${pageTitle("Products")}
    <div class="mb-6 grid gap-3 sm:grid-cols-[1fr_14rem]">
      <input id="filter-q" type="search" value="${esc(query.get("q") || "")}" placeholder="Search products" class="field" aria-label="Search products">
      <select id="filter-cat" class="field" aria-label="Category">${categoryOptions(query.get("cat") || "")}</select>
    </div>
    <p id="product-count" class="mb-3 text-sm text-stone-500"></p>
    <ul id="product-grid" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4"></ul>
  </section>`;
}

function wireProducts() {
  const q = document.querySelector("#filter-q");
  const cat = document.querySelector("#filter-cat");
  const grid = document.querySelector("#product-grid");
  const count = document.querySelector("#product-count");

  function update() {
    const text = q.value.trim().toLowerCase();
    const list = state.products.filter(
      (p) =>
        (!cat.value || String(p.category_id) === cat.value) &&
        (!text || p.name.toLowerCase().includes(text))
    );
    count.textContent = `${list.length} product${list.length === 1 ? "" : "s"}`;
    grid.innerHTML = list.length
      ? list.map(productCard).join("")
      : `<li class="col-span-full">${message("No products found", "Try a different word or choose All categories.")}</li>`;
  }
  q.addEventListener("input", update);
  cat.addEventListener("change", update);
  update();
}

function ordersView() {
  return `<section class="max-w-4xl mx-auto px-4 py-8">
    ${pageTitle("Orders", `Latest ${ORDERS_TO_SHOW} orders`)}
    ${state.orders && state.orders.length
      ? `<ul class="grid gap-3">${state.orders.map(orderCard).join("")}</ul>`
      : message("No orders yet", "New orders will show up here.")}
  </section>`;
}

// ---------- Data ----------
async function getJson(path) {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) throw new Error(`The API answered ${response.status}`);
  return response.json();
}

async function loadCatalog() {
  try {
    const [categories, products] = await Promise.all([
      getJson("/categories"),
      getJson("/products?limit=100"),
    ]);
    state.categories = categories;
    state.products = products;
  } catch (error) {
    console.error("Couldn't load the catalog.", error);
    state.error = "Couldn't reach the API. Check that it is running at " + API_URL + ".";
  }
}

async function loadOrders() {
  if (state.orders) return;
  try {
    const list = await getJson(`/orders?limit=${ORDERS_TO_SHOW}`);
    // The list has no items, so ask for each order's details.
    // If a detail request fails, keep the basic order from the list.
    state.orders = await Promise.all(
      list.map((item) => getJson(`/orders/${item.order_id}`).catch(() => item))
    );
  } catch (error) {
    console.error("Couldn't load orders.", error);
    state.error = "Couldn't load orders. Check that the API is running.";
  }
}

// ---------- Router ----------
function parseRoute() {
  const [path, search = ""] = (location.hash.slice(1) || "/").split("?");
  return { path, query: new URLSearchParams(search) };
}

async function render() {
  const { path, query } = parseRoute();
  const page = path.replace("/", "") || "home";

  document.querySelectorAll("[data-nav]").forEach((a) =>
    a.classList.toggle("active", a.dataset.nav === page)
  );
  window.scrollTo(0, 0);

  state.error = null;
  if (page === "orders") {
    app.innerHTML = `<p class="p-8 text-center text-stone-500">Loading orders...</p>`;
    await loadOrders();
  }
  if (state.error) {
    app.innerHTML = `<div class="max-w-xl mx-auto px-4 py-12">${message("Something went wrong", state.error)}</div>`;
    return;
  }

  if (page === "categories") app.innerHTML = categoriesView();
  else if (page === "products") {
    app.innerHTML = productsView(query);
    wireProducts();
  } else if (page === "orders") app.innerHTML = ordersView();
  else {
    app.innerHTML = homeView();
    document.querySelector("#hero-search").addEventListener("submit", (e) => {
      e.preventDefault();
      const params = new URLSearchParams();
      const q = document.querySelector("#hero-q").value.trim();
      const cat = document.querySelector("#hero-cat").value;
      if (q) params.set("q", q);
      if (cat) params.set("cat", cat);
      location.hash = "#/products" + (params.toString() ? "?" + params : "");
    });
  }
}

async function init() {
  app.innerHTML = `<p class="p-8 text-center text-stone-500">Loading Noor Foods...</p>`;
  await loadCatalog();
  if (state.error) {
    app.innerHTML = `<div class="max-w-xl mx-auto px-4 py-12">${message("Something went wrong", state.error)}</div>`;
  } else {
    render();
  }
  window.addEventListener("hashchange", render);
}

init();