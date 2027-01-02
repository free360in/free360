(function(){
'use strict';

if (window.__FREE360_SHOPFRONT_STORE_LOADED__) return;
window.__FREE360_SHOPFRONT_STORE_LOADED__ = true;

// =========================================
// FREE360 SHOPFRONT STORE JAVASCRIPT
// Functional cart, search, account and checkout logic
// =========================================

const $ = (selector, root = document) =>
  root.querySelector(selector);

const $$ = (selector, root = document) =>
  [...root.querySelectorAll(selector)];

const CART_KEY = 'free360_cart';
const RECENT_KEY = 'free360_recent_devices';
const MAX_QTY = 5;

const money = value =>
  `₹${Number(value || 0).toLocaleString('en-IN')}`;

let selectedDevice = '';
try { selectedDevice = sessionStorage.getItem('free360_selected_device') || ''; } catch {}

// =========================================
// HTML SECURITY
// =========================================

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

// =========================================
// CART STORAGE
// =========================================

function readCart() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(CART_KEY) || '[]'
    );

    if (!Array.isArray(saved)) return [];

    return saved
      .filter(item =>
        item &&
        typeof item.name === 'string' &&
        Number.isFinite(Number(item.price)) &&
        Number.isInteger(Number(item.qty)) &&
        Number(item.qty) > 0
      )
      .map(item => ({
        name: item.name,
        price: Math.max(0, Number(item.price)),
        qty: Math.min(MAX_QTY, Number(item.qty))
      }));

  } catch {
    return [];
  }
}

let cart = readCart();

function cartSubtotal() {
  return cart.reduce(
    (sum, item) => sum + item.price * item.qty,
    0
  );
}

function cartQuantity() {
  return cart.reduce(
    (sum, item) => sum + item.qty,
    0
  );
}

function saveCart() {
  try {
    localStorage.setItem(
      CART_KEY,
      JSON.stringify(cart)
    );
    window.dispatchEvent(new Event('free360-cart-updated'));
  } catch {}
}

// =========================================
// CART RENDERING
// =========================================

function renderCart() {

  const count = $('#cartCount');
  const total = $('#cartTotal');
  const items = $('#cartItems');

  if (count) {
    const quantity = cartQuantity();
    count.textContent = String(quantity);
    count.hidden = quantity === 0;
    count.setAttribute('aria-hidden', quantity === 0 ? 'true' : 'false');

    const cartButton = $('#cartBtn');
    if (cartButton) {
      cartButton.setAttribute(
        'aria-label',
        quantity > 0
          ? `Shopping cart, ${quantity} items`
          : 'Shopping cart, empty'
      );
    }
  }

  if (total) {
    total.textContent = money(cartSubtotal());
  }

  if (items) {

    items.innerHTML = cart.length
      ? cart.map((item, index) => `

        <div class="cart-row">

          <div>

            <strong>${escapeHTML(item.name)}</strong>

            <p>
              ${money(item.price)} × ${item.qty}
            </p>

            <div class="quantity-controls">

              <button
                type="button"
                data-minus="${index}"
                aria-label="Decrease quantity">
                −
              </button>

              <span>${item.qty}</span>

              <button
                type="button"
                data-plus="${index}"
                aria-label="Increase quantity">
                +
              </button>

            </div>

          </div>

          <div>

            <strong>
              ${money(item.price * item.qty)}
            </strong>

            <br><br>

            <button
              type="button"
              class="remove-btn"
              data-remove="${index}">
              Remove
            </button>

          </div>

        </div>

      `).join('')

      : '<p class="cart-empty">Your cart is currently empty.</p>';
  }

  saveCart();
}

// =========================================
// CART DRAWER
// =========================================

function syncBodyScroll() {

  const cartOpen =
    $('#cartDrawer')?.classList.contains('open');

  const claimOpen =
    $('#claimModal') &&
    !$('#claimModal').hidden;

  const checkoutOpen =
    $('#checkoutModal') &&
    !$('#checkoutModal').hidden;

  document.body.style.overflow =
    cartOpen || claimOpen || checkoutOpen
      ? 'hidden'
      : '';
}

function openCart() {

  const drawer = $('#cartDrawer');
  const backdrop = $('#backdrop');

  if (!drawer) return;

  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');

  backdrop?.classList.add('open');

  syncBodyScroll();
}

function closeCart() {

  $('#cartDrawer')?.classList.remove('open');

  $('#cartDrawer')?.setAttribute(
    'aria-hidden',
    'true'
  );

  $('#backdrop')?.classList.remove('open');

  syncBodyScroll();
}

$('#cartOpen')?.addEventListener(
  'click',
  openCart
);

$('#cartClose')?.addEventListener(
  'click',
  closeCart
);

$('#backdrop')?.addEventListener(
  'click',
  closeCart
);

// =========================================
// ADD TO CART
// =========================================

document.addEventListener('click', event => {

  const button = event.target.closest('.add-btn,[data-free360-add]');

  if (!button) return;

  const name = button.dataset.name;
  const price = Number(button.dataset.price);

  if (
    !name ||
    !Number.isFinite(price) ||
    price < 0
  ) return;

  const existing = cart.find(
    item => item.name === name
  );

  if (existing) {

    if (existing.qty >= MAX_QTY) {

      alert(
        'Maximum 5 of this item can be added.'
      );

      return;
    }

    existing.qty += 1;

  } else {

    cart.push({
      name,
      price,
      qty: 1
    });

  }

  renderCart();
  openCart();

});

// =========================================
// CART QUANTITY AND REMOVE
// =========================================

$('#cartItems')?.addEventListener(
  'click',
  event => {

    const button = event.target.closest(
      '[data-remove],[data-plus],[data-minus]'
    );

    if (!button) return;

    const index = Number(
      button.dataset.remove ??
      button.dataset.plus ??
      button.dataset.minus
    );

    if (
      !Number.isInteger(index) ||
      !cart[index]
    ) return;

    if (button.hasAttribute('data-remove')) {

      cart.splice(index, 1);

    } else if (
      button.hasAttribute('data-plus')
    ) {

      cart[index].qty = Math.min(
        MAX_QTY,
        cart[index].qty + 1
      );

    } else {

      cart[index].qty = Math.max(
        1,
        cart[index].qty - 1
      );

    }

    renderCart();

  }
);

// =========================================
// MOBILE NAVIGATION
// =========================================

const menuButton = $('#menuBtn');
const navigation = $('#nav');

function closeNavigation() {

  navigation?.classList.remove('show');

  menuButton?.setAttribute(
    'aria-expanded',
    'false'
  );
}

menuButton?.addEventListener('click', () => {

  if (!navigation) return;

  const opened =
    navigation.classList.toggle('show');

  menuButton.setAttribute(
    'aria-expanded',
    String(opened)
  );

});

navigation?.addEventListener('click', event => {

  if (event.target.closest('a')) {
    closeNavigation();
  }

});

document.addEventListener('click', event => {

  if (
    !event.target.closest('.header')
  ) {
    closeNavigation();
  }

});

// =========================================
// PRODUCT FILTERS
// =========================================

$$('.filter').forEach(button => {

  button.addEventListener('click', () => {

    const category = button.dataset.filter;

    $$('.filter').forEach(item => {

      item.classList.toggle(
        'active',
        item === button
      );

    });

    $$('.product').forEach(product => {

      product.hidden =
        category !== 'all' &&
        product.dataset.category !== category;
      product.classList.toggle('is-hidden', product.hidden);

    });

  });

});

// =========================================
// PHONE DATABASE
// =========================================

const phoneModelsByBrand = {

  Apple: [
    'iPhone 18 Pro Max',
    'iPhone 18 Pro',
    'iPhone Air',
    'iPhone 17 Pro Max',
    'iPhone 17 Pro',
    'iPhone 17',
    'iPhone 17e',
    'iPhone 16 Pro Max',
    'iPhone 16 Pro',
    'iPhone 16 Plus',
    'iPhone 16',
    'iPhone 16e',
    'iPhone 15 Pro Max',
    'iPhone 15 Pro',
    'iPhone 15 Plus',
    'iPhone 15',
    'iPhone 14 Pro Max',
    'iPhone 14 Pro',
    'iPhone 14 Plus',
    'iPhone 14',
    'iPhone SE (2022)',
    'iPhone 13 Pro Max',
    'iPhone 13 Pro',
    'iPhone 13',
    'iPhone 13 mini',
    'iPhone 12 Pro Max',
    'iPhone 12 Pro',
    'iPhone 12',
    'iPhone 12 mini',
    'iPhone 11 Pro Max',
    'iPhone 11 Pro',
    'iPhone 11',
    'iPhone XR',
    'iPhone XS',
    'iPhone X'
  ],

  Samsung: [
    'Galaxy S26 Ultra',
    'Galaxy S26+',
    'Galaxy S26',
    'Galaxy S25 Ultra',
    'Galaxy S25+',
    'Galaxy S25',
    'Galaxy S24 Ultra',
    'Galaxy S24+',
    'Galaxy S24',
    'Galaxy S24 FE',
    'Galaxy S23 Ultra',
    'Galaxy S23+',
    'Galaxy S23',
    'Galaxy S23 FE',
    'Galaxy S22 Ultra',
    'Galaxy S22+',
    'Galaxy S22',
    'Galaxy S21 FE',
    'Galaxy A56',
    'Galaxy A55',
    'Galaxy A54',
    'Galaxy A53',
    'Galaxy A52',
    'Galaxy A36',
    'Galaxy A35',
    'Galaxy A34',
    'Galaxy A33',
    'Galaxy A26',
    'Galaxy A25',
    'Galaxy A24',
    'Galaxy A23',
    'Galaxy A16',
    'Galaxy A15',
    'Galaxy A14',
    'Galaxy A13',
    'Galaxy M56',
    'Galaxy M55',
    'Galaxy M35',
    'Galaxy M34',
    'Galaxy M33',
    'Galaxy M15',
    'Galaxy M14',
    'Galaxy F56',
    'Galaxy F55',
    'Galaxy F34'
  ],

  Nothing: [
    'Nothing Phone (4)',
    'Nothing Phone (3)',
    'Nothing Phone (3a) Pro',
    'Nothing Phone (3a)',
    'Nothing Phone (2a) Plus',
    'Nothing Phone (2a)',
    'Nothing Phone (2)',
    'Nothing Phone (1)',
    'CMF Phone 2 Pro',
    'CMF Phone 1'
  ],

  OnePlus: [
    'OnePlus 15',
    'OnePlus 15R',
    'OnePlus 13',
    'OnePlus 13R',
    'OnePlus 13s',
    'OnePlus 12',
    'OnePlus 12R',
    'OnePlus 11',
    'OnePlus 11R',
    'OnePlus 10 Pro',
    'OnePlus 10T',
    'OnePlus 10R',
    'OnePlus 9 Pro',
    'OnePlus 9',
    'OnePlus 9R',
    'OnePlus 8T',
    'OnePlus 8',
    'OnePlus Nord 6',
    'OnePlus Nord 5',
    'OnePlus Nord 4',
    'OnePlus Nord 3',
    'OnePlus Nord 2T',
    'OnePlus Nord CE5',
    'OnePlus Nord CE4',
    'OnePlus Nord CE4 Lite',
    'OnePlus Nord CE3',
    'OnePlus Nord CE 3 Lite'
  ],

  Oppo: [
    'Oppo Find X9 Pro',
    'Oppo Find X9',
    'Oppo Find X8 Pro',
    'Oppo Find X8',
    'Oppo Find X7 Ultra',
    'Oppo Find X7',
    'Oppo Reno 14 Pro',
    'Oppo Reno 14',
    'Oppo Reno 13 Pro',
    'Oppo Reno 13',
    'Oppo Reno 12 Pro',
    'Oppo Reno 12',
    'Oppo Reno 11 Pro',
    'Oppo Reno 11',
    'Oppo Reno 10 Pro+',
    'Oppo Reno 10 Pro',
    'Oppo Reno 10',
    'Oppo F29 Pro',
    'Oppo F29',
    'Oppo F27 Pro+',
    'Oppo F27',
    'Oppo F25 Pro',
    'Oppo F23',
    'Oppo F21 Pro',
    'Oppo A5 Pro',
    'Oppo A5',
    'Oppo A3 Pro',
    'Oppo A3',
    'Oppo A78',
    'Oppo A77s',
    'Oppo A57'
  ],

  Vivo: [
    'Vivo X300 Pro',
    'Vivo X300',
    'Vivo X200 Pro',
    'Vivo X200',
    'Vivo X200 FE',
    'Vivo X100 Pro',
    'Vivo X100',
    'Vivo X90 Pro',
    'Vivo X90',
    'Vivo V60',
    'Vivo V60e',
    'Vivo V50',
    'Vivo V50e',
    'Vivo V40 Pro',
    'Vivo V40',
    'Vivo V40e',
    'Vivo V30 Pro',
    'Vivo V30',
    'Vivo V29 Pro',
    'Vivo V29',
    'Vivo V27 Pro',
    'Vivo V27',
    'Vivo T4 Ultra',
    'Vivo T4',
    'Vivo T4x',
    'Vivo T3 Ultra',
    'Vivo T3 Pro',
    'Vivo T3',
    'Vivo T3x',
    'Vivo Y400',
    'Vivo Y300',
    'Vivo Y200',
    'Vivo Y100',
    'Vivo Y56',
    'Vivo Y36',
    'Vivo Y28',
    'Vivo Y27',
    'Vivo Y21'
  ],

  Motorola: [
    'Motorola Edge 70',
    'Motorola Edge 60 Pro',
    'Motorola Edge 60 Fusion',
    'Motorola Edge 50 Pro',
    'Motorola Edge 50 Fusion',
    'Motorola Edge 40 Neo',
    'Motorola Razr 60 Ultra',
    'Motorola Razr 50',
    'Moto G96',
    'Moto G86',
    'Moto G85',
    'Moto G75',
    'Moto G73',
    'Moto G64',
    'Moto G54',
    'Moto G45',
    'Moto G34',
    'Moto G84',
    'Moto G82',
    'Moto G72',
    'Moto G62',
    'Moto G52',
    'Moto G42',
    'Moto G32',
    'Moto G31',
    'Moto G22',
    'Moto G14',
    'Moto G13',
    'Moto E13'
  ],

  Realme: [
    'Realme GT 8 Pro',
    'Realme GT 7 Pro',
    'Realme GT 7',
    'Realme GT 7T',
    'Realme GT 6',
    'Realme GT 6T',
    'Realme 15 Pro',
    'Realme 15',
    'Realme 14 Pro+',
    'Realme 14 Pro',
    'Realme 14x',
    'Realme 13 Pro+',
    'Realme 13 Pro',
    'Realme 13+',
    'Realme 13',
    'Realme 12 Pro+',
    'Realme 12 Pro',
    'Realme 12+',
    'Realme 12',
    'Realme 11 Pro+',
    'Realme 11 Pro',
    'Realme 11',
    'Realme 10 Pro+',
    'Realme 10 Pro',
    'Realme 10',
    'Realme Narzo 80 Pro',
    'Realme Narzo 80x',
    'Realme Narzo 70 Pro',
    'Realme Narzo 70',
    'Realme Narzo 60 Pro',
    'Realme Narzo 60',
    'Realme P4 Pro',
    'Realme P4',
    'Realme P3 Pro',
    'Realme P3',
    'Realme P2 Pro',
    'Realme P1 Pro',
    'Realme P1',
    'Realme C75',
    'Realme C65',
    'Realme C63',
    'Realme C55',
    'Realme C53'
  ],

  Google: [
    'Pixel 10 Pro Fold',
    'Pixel 10 Pro XL',
    'Pixel 10 Pro',
    'Pixel 10',
    'Pixel 9 Pro Fold',
    'Pixel 9 Pro XL',
    'Pixel 9 Pro',
    'Pixel 9',
    'Pixel 9a',
    'Pixel 8 Pro',
    'Pixel 8',
    'Pixel 8a',
    'Pixel 7 Pro',
    'Pixel 7',
    'Pixel 7a',
    'Pixel 6 Pro',
    'Pixel 6',
    'Pixel 6a',
    'Pixel 5',
    'Pixel 4a'
  ],

  Xiaomi: [
    'Poco F8 Ultra', 'Poco F8 Pro', 'Poco F7 Ultra', 'Poco F7 Pro', 'Poco F7',
    'Poco F6 Pro', 'Poco F6', 'Poco F5 Pro', 'Poco F5', 'Poco F4', 'Poco F3 GT', 'Poco F1',
    'Poco X8 Pro Max', 'Poco X8 Pro', 'Poco X7 Pro', 'Poco X7', 'Poco X6 Pro', 'Poco X6',
    'Poco X5 Pro', 'Poco X5', 'Poco X4 Pro', 'Poco X3 Pro', 'Poco M8', 'Poco M7 Pro',
    'Poco M6 Pro', 'Poco M6', 'Poco M5', 'Poco C85', 'Poco C75', 'Poco C65',
    'Redmi Note 15 Pro+', 'Redmi Note 15 Pro', 'Redmi Note 15', 'Redmi Note 14 Pro+',
    'Redmi Note 14 Pro', 'Redmi Note 14', 'Redmi Note 13 Pro+', 'Redmi Note 13 Pro',
    'Redmi Note 13', 'Redmi Note 12 Pro+', 'Redmi Note 12 Pro', 'Redmi Note 12',
    'Redmi Note 11 Pro+', 'Redmi Note 11 Pro', 'Redmi Note 11', 'Redmi Note 10 Pro Max',
    'Redmi Note 10 Pro', 'Redmi Note 10', 'Redmi 15', 'Redmi 14C', 'Redmi 13C', 'Redmi 13',
    'Redmi 12 5G', 'Redmi 12', 'Redmi 10 Prime', 'Redmi 10', 'Redmi A5', 'Redmi A4', 'Redmi A3',
    'Xiaomi 17 Ultra', 'Xiaomi 17 Pro Max', 'Xiaomi 17 Pro', 'Xiaomi 17', 'Xiaomi 15 Ultra',
    'Xiaomi 15', 'Xiaomi 14 Ultra', 'Xiaomi 14', 'Xiaomi 13 Pro', 'Xiaomi 13', 'Xiaomi 12 Pro',
    'Xiaomi 12', 'Xiaomi 11T Pro', 'Xiaomi 11 Lite NE 5G', 'Xiaomi 11i HyperCharge',
    'Mi 11 Ultra', 'Mi 11X Pro', 'Mi 11X', 'Mi 10T Pro', 'Mi 10T', 'Mi 10', 'Mi 10i',
    'Mi A3', 'Mi A2', 'Mi A1'
  ],

  HMD: [
    'HMD Skyline',
    'HMD Fusion',
    'HMD Crest Max',
    'HMD Crest',
    'HMD Pulse Pro',
    'HMD Pulse+',
    'HMD Pulse',
    'HMD Vibe',
    'HMD Arc'
  ],

  Infinix: [
    'Infinix GT 30 Pro',
    'Infinix GT 20 Pro',
    'Infinix GT 10 Pro',
    'Infinix Note 50 Pro+',
    'Infinix Note 50 Pro',
    'Infinix Note 50',
    'Infinix Note 40 Pro+',
    'Infinix Note 40 Pro',
    'Infinix Note 40',
    'Infinix Note 30 Pro',
    'Infinix Note 30',
    'Infinix Zero 40',
    'Infinix Zero 30',
    'Infinix Hot 60 Pro+',
    'Infinix Hot 60 Pro',
    'Infinix Hot 50 Pro+',
    'Infinix Hot 50',
    'Infinix Hot 40 Pro',
    'Infinix Hot 30',
    'Infinix Smart 10',
    'Infinix Smart 9',
    'Infinix Smart 8'
  ],

  Tecno: [
    'Tecno Phantom V Fold2',
    'Tecno Phantom V Flip2',
    'Tecno Phantom V Fold',
    'Tecno Phantom V Flip',
    'Tecno Camon 40 Pro',
    'Tecno Camon 40',
    'Tecno Camon 30 Pro',
    'Tecno Camon 30',
    'Tecno Camon 20 Pro',
    'Tecno Camon 20',
    'Tecno Pova 7 Pro',
    'Tecno Pova 7',
    'Tecno Pova 6 Pro',
    'Tecno Pova 6',
    'Tecno Pova 5 Pro',
    'Tecno Pova 5',
    'Tecno Spark 30 Pro',
    'Tecno Spark 30',
    'Tecno Spark 20 Pro',
    'Tecno Spark 20',
    'Tecno Spark 10 Pro',
    'Tecno Spark 10',
    'Tecno Pop 9',
    'Tecno Pop 8'
  ],

  Lava: [
    'Lava Agni 4',
    'Lava Agni 3',
    'Lava Agni 2',
    'Lava Agni 5G',
    'Lava Blaze AMOLED 2',
    'Lava Blaze Curve 5G',
    'Lava Blaze X',
    'Lava Blaze 5G',
    'Lava Blaze 3',
    'Lava Blaze 2',
    'Lava Storm Play',
    'Lava Storm 5G',
    'Lava Yuva 5G',
    'Lava Yuva 3',
    'Lava Yuva 2',
    'Lava O3',
    'Lava O2'
  ],

  'AI+': [
    'AI+ Nova 5G',
    'AI+ Nova 4G'
  ],

  Boltt: [],

  Mivi: []

};

// POCO, Redmi, Xiaomi and Mi are presented as one combined brand.
const BRAND_ALIASES = {
  Poco: 'Xiaomi',
  Redmi: 'Xiaomi',
  Mi: 'Xiaomi',
  MI: 'Xiaomi'
};

const COMBINED_XIAOMI_PREFIXES = ['poco', 'redmi', 'xiaomi', 'mi'];

function canonicalBrand(brand) {
  return BRAND_ALIASES[brand] || brand;
}

// =========================================
// UNIVERSAL SEARCH DATABASE
// =========================================

const phoneBrands =
  Object.keys(phoneModelsByBrand);

const searchInput = $('#universalSearch');
const searchDropdown = $('#searchDropdown');
const searchResults = $('#searchResults');
const searchClear = $('#searchClear');

const normalize = value =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9+]/g, '');

const searchEntries = phoneBrands.flatMap(
  brand => [

    {
      brand,
      label: brand,
      type: 'Brand'
    },

    ...phoneModelsByBrand[brand].map(
      model => ({
        brand,
        label: model,
        type: 'Model'
      })
    )

  ]
);

const productEntries = $$('.product').map(
  element => ({
    label:
      element.querySelector('h3')?.textContent || '',
    type: 'Product',
    element
  })
);

// =========================================
// SEARCH HELPERS
// =========================================

function makeButton(label, callback) {

  const button =
    document.createElement('button');

  button.type = 'button';
  button.textContent = label;

  button.addEventListener(
    'click',
    callback
  );

  return button;
}

function setDeviceMessage(text, state = '') {

  const message = $('#deviceMessage');

  if (!message) return;

  message.textContent = text;
  message.dataset.state = state;
}

function hideSearch() {

  if (searchDropdown) {
    searchDropdown.hidden = true;
  }

  searchInput?.setAttribute(
    'aria-expanded',
    'false'
  );
}

// =========================================
// RECENTLY SEARCHED DEVICES
// =========================================

function readRecentDevices() {

  try {

    const saved = JSON.parse(
      localStorage.getItem(RECENT_KEY) || '[]'
    );

    return Array.isArray(saved)
      ? saved.filter(
          item => typeof item === 'string'
        ).slice(0, 6)
      : [];

  } catch {
    return [];
  }
}

function saveRecentDevice(device) {

  const recent = [
    device,
    ...readRecentDevices().filter(
      item => item !== device
    )
  ].slice(0, 6);

  try {

    localStorage.setItem(
      RECENT_KEY,
      JSON.stringify(recent)
    );

  } catch {}

}

function renderRecentDevices() {

  const wrapper = $('#recentDevices');
  const list = $('#recentDeviceList');

  if (!wrapper || !list) return;

  list.replaceChildren();

  const recent = readRecentDevices();

  wrapper.hidden = !recent.length;

  recent.forEach(device => {

    list.append(
      makeButton(device, () => {
        chooseDevice('', device);
      })
    );

  });

}

// =========================================
// SELECT PHONE MODEL
// =========================================

function chooseDevice(brand, model) {

  brand = canonicalBrand(brand);

  const normalizedModel = normalize(model);
  const isCombinedXiaomiModel =
    brand === 'Xiaomi' &&
    COMBINED_XIAOMI_PREFIXES.some(prefix => normalizedModel.startsWith(prefix));

  selectedDevice =
    brand &&
    !normalizedModel.startsWith(normalize(brand)) &&
    !isCombinedXiaomiModel
      ? `${brand} ${model}`
      : model;
  try { sessionStorage.setItem('free360_selected_device', selectedDevice); } catch {}

  if (searchInput) {
    searchInput.value = selectedDevice;
  }

  if (searchClear) {
    searchClear.hidden = false;
  }

  saveRecentDevice(selectedDevice);

  const selected = $('#selectedDevice');
  const name = $('#selectedDeviceName');

  if (selected) {
    selected.hidden = false;
  }

  if (name) {

    name.textContent =
      selectedDevice +
      ' — compatibility not yet verified';

  }

  setDeviceMessage(
    `Selected device: ${selectedDevice}. Please confirm case compatibility before ordering.`,
    'success'
  );

  hideSearch();

  $('#shop')?.scrollIntoView({
    behavior: 'smooth'
  });

}

// =========================================
// BRAND MODEL COLLECTION
// =========================================

function showBrand(brand) {

  brand = canonicalBrand(brand);

  hideSearch();

  const panel = $('#modelCollection');
  const grid = $('#modelGrid');
  const title = $('#selectedBrandTitle');

  if (!panel || !grid) return;

  panel.hidden = false;

  if (title) {
    title.textContent = `${brand} Models`;
  }

  grid.replaceChildren();

  $$('.brand-card').forEach(button => {

    button.classList.toggle(
      'active',
      button.dataset.brand === brand
    );

  });

  const models =
    phoneModelsByBrand[brand] || [];

  models.forEach(model => {

    const button = makeButton(
      model,
      () => chooseDevice(brand, model)
    );

    button.className = 'model-card';

    grid.append(button);

  });

  if (!models.length) {

    const message =
      document.createElement('p');

    message.textContent =
      'No models listed for this brand yet. Contact support for availability.';

    grid.append(message);

  }

  panel.scrollIntoView({
    behavior: 'smooth',
    block: 'nearest'
  });

}

// =========================================
// UNIVERSAL LIVE SEARCH
// =========================================

function renderSearch() {

  if (
    !searchInput ||
    !searchResults ||
    !searchDropdown
  ) return;

  const query =
    normalize(searchInput.value);

  searchResults.replaceChildren();

  const allEntries = [
    ...searchEntries,
    ...productEntries
  ];

  const matches = query

    ? allEntries.filter(entry =>

        normalize(entry.label).includes(query) ||

        normalize(
          `${entry.brand || ''} ${entry.label}`
        ).includes(query)

      )

    : searchEntries.filter(
        entry => entry.type === 'Brand'
      );

  matches.sort((a, b) => {

    const score = entry => {

      const label = normalize(entry.label);

      if (label === query) return 0;
      if (label.startsWith(query)) return 1;

      return 2;
    };

    return score(a) - score(b);

  });

  matches.slice(0, 100).forEach(entry => {

    const button = makeButton(
      entry.label,
      () => {

        if (entry.type === 'Brand') {

          showBrand(entry.brand);

        } else if (entry.type === 'Model') {

          chooseDevice(
            entry.brand,
            entry.label
          );

        } else {

          hideSearch();

          $('.filter[data-filter="all"]')?.click();

          entry.element?.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
          });

        }

      }
    );

    button.className = 'search-result';

    const label =
      document.createElement('span');

    const strong =
      document.createElement('strong');

    strong.textContent = entry.label;

    const small =
      document.createElement('small');

    small.textContent =
      entry.type === 'Model'
        ? `${entry.brand} · Phone Model`
        : entry.type;

    label.append(strong, small);

    button.replaceChildren(label);

    searchResults.append(button);

  });

  if (!matches.length) {

    const empty =
      document.createElement('div');

    empty.className = 'search-empty';

    empty.textContent =
      'No matching brand, model or product found.';

    searchResults.append(empty);

  }

  renderRecentDevices();

  if (query && $('#recentDevices')) {

    $('#recentDevices').hidden = true;

  }

  searchDropdown.hidden = false;

  searchInput.setAttribute(
    'aria-expanded',
    'true'
  );

  if (searchClear) {

    searchClear.hidden =
      !searchInput.value;

  }

}

// =========================================
// SEARCH EVENTS
// =========================================

function clearSelectedDevice() {
  selectedDevice = '';
  try { sessionStorage.removeItem('free360_selected_device'); } catch {}
  const selected = $('#selectedDevice');
  if (selected) selected.hidden = true;
  setDeviceMessage('');
}

searchInput?.addEventListener('input', () => {
  if (selectedDevice && searchInput.value !== selectedDevice) clearSelectedDevice();
  renderSearch();
});

searchInput?.addEventListener(
  'focus',
  renderSearch
);

$('#deviceFinder')?.addEventListener(
  'submit',
  event => {

    event.preventDefault();

    searchResults
      ?.querySelector('button')
      ?.click();

  }
);

searchInput?.addEventListener(
  'keydown',
  event => {

    if (event.key === 'Escape') {

      hideSearch();

    }

    if (event.key === 'ArrowDown') {

      event.preventDefault();

      searchResults
        ?.querySelector('button')
        ?.focus();

    }

  }
);

searchDropdown?.addEventListener(
  'keydown',
  event => {

    const buttons =
      $$('button', searchDropdown);

    const index =
      buttons.indexOf(document.activeElement);

    if (event.key === 'ArrowDown') {

      event.preventDefault();

      buttons[
        Math.min(index + 1, buttons.length - 1)
      ]?.focus();

    }

    if (event.key === 'ArrowUp') {

      event.preventDefault();

      if (index <= 0) {

        searchInput?.focus();

      } else {

        buttons[index - 1]?.focus();

      }

    }

    if (event.key === 'Escape') {

      searchInput?.focus();
      hideSearch();

    }

  }
);

searchClear?.addEventListener(
  'click',
  () => {

    if (!searchInput) return;

    clearSelectedDevice();
    searchInput.value = '';
    searchInput.focus();

    renderSearch();

  }
);

document.addEventListener(
  'click',
  event => {

    if (
      !event.target.closest('.universal-search')
    ) {

      hideSearch();

    }

  }
);

// =========================================
// BRAND CAROUSEL
// =========================================

$$('.brand-card').forEach(button => {

  button.addEventListener(
    'click',
    () => {

      showBrand(button.dataset.brand);

    }
  );

});

$('#brandPrev')?.addEventListener(
  'click',
  () => {

    $('#brandCarousel')?.scrollBy({
      left: -300,
      behavior: 'smooth'
    });

  }
);

$('#brandNext')?.addEventListener(
  'click',
  () => {

    $('#brandCarousel')?.scrollBy({
      left: 300,
      behavior: 'smooth'
    });

  }
);

$('#closeModels')?.addEventListener(
  'click',
  () => {

    if ($('#modelCollection')) {

      $('#modelCollection').hidden = true;

    }

    $$('.brand-card').forEach(button => {

      button.classList.remove('active');

    });

  }
);

$('#changeDevice')?.addEventListener(
  'click',
  () => {

    clearSelectedDevice();

    if (searchInput) {

      searchInput.value = '';

      searchInput.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });

      searchInput.focus();

    }

    setDeviceMessage('');

    renderSearch();

  }
);

// =========================================
// FREE SKIN CLAIM POPUP
// =========================================

const claimModal = $('#claimModal');
const claimForm = $('#claimForm');

function openClaim() {

  if (!claimModal) return;

  claimModal.hidden = false;

  claimModal.setAttribute(
    'aria-hidden',
    'false'
  );

  syncBodyScroll();

  $('#claimName')?.focus();

}

function closeClaim() {

  if (!claimModal) return;

  claimModal.hidden = true;

  claimModal.setAttribute(
    'aria-hidden',
    'true'
  );

  syncBodyScroll();

}

function markClaimSeen() {

  try {

    sessionStorage.setItem(
      'free360_claim_popup_seen',
      '1'
    );

  } catch {}

}

$('#freeSkinOpen')?.addEventListener(
  'click',
  () => {

    markClaimSeen();
    openClaim();

  }
);

$('#claimClose')?.addEventListener(
  'click',
  () => {

    markClaimSeen();
    closeClaim();

  }
);

claimModal?.addEventListener(
  'click',
  event => {

    if (event.target === claimModal) {

      closeClaim();

    }

  }
);

// =========================================
// AUTOMATIC POPUP
// =========================================

if (claimModal && $('#freeSkinOpen')) {

  let popupSeen = false;

  try {

    popupSeen =
      sessionStorage.getItem(
        'free360_claim_popup_seen'
      ) === '1';

  } catch {}

  if (!popupSeen) {

    window.setTimeout(() => {

      let seen = false;

      try {

        seen =
          sessionStorage.getItem(
            'free360_claim_popup_seen'
          ) === '1';

      } catch {}

      const cartOpened =
        $('#cartDrawer')
          ?.classList.contains('open');

      const checkoutOpened =
        $('#checkoutModal') &&
        !$('#checkoutModal').hidden;

      const searching =
        document.activeElement === searchInput;

      if (
        !seen &&
        !cartOpened &&
        !checkoutOpened &&
        !searching
      ) {

        markClaimSeen();
        openClaim();

      }

    }, 2200);

  }

}

// =========================================
// CLAIM FORM SUBMISSION
// =========================================

claimForm?.addEventListener(
  'submit',
  async event => {

    event.preventDefault();

    const form =
      new FormData(claimForm);

    const status = $('#claimStatus');

    const submit =
      $('button[type="submit"]', claimForm);

    if (submit?.disabled) return;

    if (submit) {
      submit.disabled = true;
    }

    if (status) {

      status.textContent =
        'Submitting your claim...';

      status.dataset.state = '';

    }

    try {

      const response = await fetch(
        '/api/claim',
        {

          method: 'POST',

          headers: {
            'Content-Type': 'application/json'
          },

          body: JSON.stringify({

            name: String(
              form.get('name') ||
              form.get('claimName') ||
              ''
            ).trim(),

            email: String(
              form.get('email') ||
              form.get('claimEmail') ||
              ''
            ).trim(),

            privacyConsent:
              form.get('privacyConsent') === 'on',

            marketingConsent:
              form.get('marketingConsent') === 'on'

          })

        }
      );

      const result =
        await response.json().catch(() => ({}));

      if (!response.ok) {

        throw new Error(
          result.error ||
          'Could not submit your claim.'
        );

      }

      if (status) {

        status.textContent =
          'Thank you! Your free skin claim request has been received.';

        status.dataset.state = 'success';

      }

      claimForm.reset();

    } catch (error) {

      if (status) {

        status.textContent =
          error.message ||
          'Please try again.';

        status.dataset.state = 'error';

      }

    } finally {

      if (submit) {

        submit.disabled = false;

      }

    }

  }
);

// =========================================
// CHECKOUT MODAL
// =========================================

const checkoutModal = $('#checkoutModal');
const checkoutForm = $('#checkoutForm');
const checkoutButton = $('#payNow');
const checkoutMessage = $('#checkoutMessage');

// Keep the visible address fields synchronized with the form values used by payment.
document.querySelectorAll('[data-address-field]').forEach(input => {
  input.addEventListener('input', () => {
    const hidden = checkoutForm?.querySelector(`[name="${input.dataset.addressField}"]`);
    if (hidden) hidden.value = input.value;
  });
});

function renderLaunchCheckoutEstimate() {
  if (!checkoutForm || !checkoutButton) return;
  let line = document.getElementById('launchCheckoutEstimate');
  if (!line) {
    line = document.createElement('p');
    line.id = 'launchCheckoutEstimate';
    line.style.cssText = 'padding:10px;border-radius:10px;background:#e9f7ee;color:#176439;font-weight:700;font-size:13px';
    checkoutButton.before(line);
  }
  const subtotal = Math.round(cartSubtotal() * 100);
  const discount = subtotal >= 100000 ? Math.round(subtotal * 20 / 100) : 0;
  line.hidden = !discount;
  line.textContent = 'Launch offer: −' + money(discount / 100) + ' · Estimated total ' + money((subtotal - discount) / 100) + ' (before applicable delivery charges)';
}
let paymentBusy = false;
let verificationPending = false;

function setCheckoutMessage(
  message,
  state = 'info'
) {

  if (!checkoutMessage) return;

  checkoutMessage.textContent = message;
  checkoutMessage.dataset.state = state;

}

function setPayButtonBusy(busy, label) {

  paymentBusy = busy;

  if (!checkoutButton) return;

  checkoutButton.disabled =
    busy || verificationPending;

  checkoutButton.textContent =
    label ||
    (busy
      ? 'Please wait...'
      : 'Continue to Payment →');

}

function showCheckoutNotice(message) {

  let modal = document.getElementById('free360CheckoutNotice');

  if (!modal) {

    modal = document.createElement('div');
    modal.id = 'free360CheckoutNotice';
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML =
      '<div class="f360-notice-backdrop" data-close="1"></div>' +
      '<section class="f360-notice-card" role="alertdialog" aria-modal="true" aria-labelledby="f360NoticeTitle">' +
        '<div class="f360-notice-kicker">FREE360 CHECKOUT</div>' +
        '<h2 id="f360NoticeTitle">Your cart is empty</h2>' +
        '<p class="f360-notice-message"></p>' +
        '<button type="button" class="f360-notice-button" data-close="1">Continue shopping</button>' +
      '</section>';

    const style = document.createElement('style');
    style.textContent =
      '#free360CheckoutNotice{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:18px;}' +
      '#free360CheckoutNotice[hidden]{display:none;}' +
      '.f360-notice-backdrop{position:absolute;inset:0;background:rgba(22,22,22,.42);backdrop-filter:blur(3px);}' +
      '.f360-notice-card{position:relative;width:min(100%,430px);box-sizing:border-box;background:#fff;border:1px solid #eadfd8;border-radius:16px;padding:26px 24px 22px;box-shadow:0 18px 55px rgba(22,22,22,.22);text-align:center;font-family:inherit;}' +
      '.f360-notice-kicker{color:#d23e28;font-size:11px;font-weight:800;letter-spacing:.12em;margin-bottom:8px;}' +
      '.f360-notice-card h2{margin:0;color:#161616;font-size:24px;line-height:1.15;}' +
      '.f360-notice-message{margin:12px 0 20px;color:#6c625d;font-size:15px;line-height:1.5;}' +
      '.f360-notice-button{min-height:46px;width:100%;border:1px solid #ff6245;border-radius:10px;background:#ff6245;color:#fff;font:800 14px inherit;cursor:pointer;}' +
      '.f360-notice-button:hover{background:#d23e28;border-color:#d23e28;}';
    document.head.appendChild(style);
    document.body.appendChild(modal);

    const close = () => {
      modal.hidden = true;
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    };
    modal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', close));
    modal.addEventListener('keydown', event => {
      if (event.key === 'Escape') close();
    });
  }

  modal.querySelector('.f360-notice-message').textContent = message;
  modal.hidden = false;
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  modal.querySelector('.f360-notice-button')?.focus();
}

let checkoutAddresses = [];
let selectedCheckoutAddressId = '';

function checkoutAddressText(address) {
  return [
    address.houseFlat,
    address.area,
    address.landmark,
    address.city,
    address.state,
    address.pincode
  ].filter(Boolean).join(', ');
}

function setNewAddressFieldsVisible(visible) {
  const fields = $('#newAddressFields');
  const button = $('#addNewAddress');
  const saveButton = $('#saveAddressEdit');
  if (fields) fields.hidden = !visible;
  if (button) button.textContent = visible ? '× Hide address form' : '＋ Add new address';
  if (saveButton) saveButton.hidden = !visible || !selectedCheckoutAddressId;
}

function setCheckoutFieldValue(name, value) {
  const form = $('#checkoutForm');
  const hidden = form?.querySelector(`[name="${name}"]`);
  const visible = form?.querySelector(`[data-address-field="${name}"]`);
  if (hidden) hidden.value = value || '';
  if (visible) visible.value = value || '';
}

function fillCheckoutAddress(address) {
  if (!address) return;
  const values = {
    name: address.fullName || address.name || '',
    email: address.email !== undefined ? address.email : String($('#checkoutForm input[name="email"]')?.value || ''),
    phone: String(address.phone || '').replace(/\D/g, '').slice(-10),
    houseFlat: address.houseFlat || '',
    area: address.area || '',
    landmark: address.landmark || '',
    city: address.city || '',
    state: address.state || '',
    pincode: address.pincode || ''
  };
  Object.entries(values).forEach(([name, value]) => setCheckoutFieldValue(name, value));
  updateCitySuggestions();
  setNewAddressFieldsVisible(false);
  const message = $('#checkoutMessage');
  if (message) message.textContent = 'Saved delivery address selected.';
}

function closeCheckoutAddressMenus() {
  document.querySelectorAll('[data-address-menu]').forEach(menu => {
    menu.hidden = true;
    const row = menu.closest('[data-checkout-address-row]');
    if (row) row.style.zIndex = '0';
  });
}

function showAddressActionPanel(address, mode) {
  const panel = $('#addressActionPanel');
  if (!panel || !address) return;

  closeCheckoutAddressMenus();
  panel.replaceChildren();
  panel.hidden = false;
  setNewAddressFieldsVisible(false);

  const heading = document.createElement('strong');
  heading.textContent = mode === 'mobile' ? 'Update mobile number' : 'Update delivery address';
  heading.style.cssText = 'display:block;color:#171717;font-size:16px;margin-bottom:10px';

  if (mode === 'mobile') {
    const input = document.createElement('input');
    input.id = 'checkoutMobileEditInput';
    input.inputMode = 'numeric';
    input.maxLength = 10;
    input.placeholder = 'Enter mobile number';
    input.value = String(address.phone || '').replace(/\D/g, '').slice(-10);
    input.style.cssText = 'width:100%;box-sizing:border-box;padding:13px 14px;border:1px solid #ead8d0;border-radius:12px;background:#fff';
    const save = document.createElement('button');
    save.type = 'button';
    save.id = 'saveCheckoutMobileEdit';
    save.textContent = 'Save mobile number';
    save.style.cssText = 'width:100%;margin-top:10px;padding:12px;border:0;border-radius:12px;background:#ff6245;color:#fff;font-weight:800;cursor:pointer';
    panel.append(heading, input, save);
  } else {
    selectedCheckoutAddressId = String(address.id || '');
    fillCheckoutAddress(address);
    setNewAddressFieldsVisible(true);
    const message = $('#checkoutMessage');
    if (message) message.textContent = 'Edit your delivery address and save the changes.';
    panel.hidden = true;
    document.getElementById('newAddressFields')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

async function saveEditedCheckoutMobile() {
  const addressId = selectedCheckoutAddressId;
  const input = $('#checkoutMobileEditInput');
  if (!addressId || !input) return;

  const phone = input.value.replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(phone)) {
    const message = $('#checkoutMessage');
    if (message) message.textContent = 'Enter a valid 10-digit mobile number.';
    return;
  }

  const current = checkoutAddresses.find(address => String(address.id) === String(addressId)) || {};
  const button = $('#saveCheckoutMobileEdit');
  if (button) button.disabled = true;

  try {
    const response = await fetch('/api/auth/addresses', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'update',
        addressId,
        fullName: current.fullName || current.name || '',
        phone,
        houseFlat: current.houseFlat || '',
        area: current.area || '',
        landmark: current.landmark || '',
        city: current.city || '',
        state: current.state || '',
        pincode: current.pincode || '',
        isDefault: current.isDefault === true
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Mobile number could not be updated.');

    await loadCheckoutAddresses();
    const message = $('#checkoutMessage');
    if (message) message.textContent = 'Mobile number updated successfully.';
  } catch (error) {
    const message = $('#checkoutMessage');
    if (message) message.textContent = error.message || 'Mobile number could not be updated.';
  } finally {
    if (button) button.disabled = false;
  }
}

function renderCheckoutAddresses() {
  const box = $('#savedAddressBox');
  const list = $('#savedAddressList');
  if (!box || !list) return;
  list.replaceChildren();

  if (!checkoutAddresses.length) {
    box.hidden = true;
    setNewAddressFieldsVisible(true);
    return;
  }

  box.hidden = false;
  checkoutAddresses.forEach(address => {
    const row = document.createElement('div');
    row.dataset.checkoutAddressRow = '1';
    row.style.cssText = 'position:relative;display:block;margin:8px 0;z-index:0';

    const selectButton = document.createElement('button');
    selectButton.type = 'button';
    selectButton.dataset.addressId = String(address.id || '');
    selectButton.style.cssText = 'display:block;width:100%;box-sizing:border-box;min-width:0;text-align:left;padding:12px 64px 12px 12px;border:1px solid #ead8d0;border-radius:12px;background:#fff;color:#171717;cursor:pointer';

    const title = document.createElement('strong');
    title.textContent = address.fullName || address.name || 'Saved address';
    const detail = document.createElement('span');
    detail.style.cssText = 'display:block;margin-top:4px;color:#6c625d;font-size:13px;line-height:1.45';
    detail.textContent = `${address.phone ? '+91 ' + String(address.phone).replace(/^\+?91/, '') + ' · ' : ''}${checkoutAddressText(address)}`;
    selectButton.append(title, detail);

    selectButton.addEventListener('click', () => {
      closeCheckoutAddressMenus();
      selectedCheckoutAddressId = String(address.id || '');
      list.querySelectorAll('[data-address-id]').forEach(item => {
        item.style.borderColor = item === selectButton ? '#ff6245' : '#ead8d0';
        item.style.background = item === selectButton ? '#fff1ec' : '#fff';
      });
      fillCheckoutAddress(address);
    });

    const menuWrap = document.createElement('div');
    menuWrap.style.cssText = 'position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:100';
    const menuButton = document.createElement('button');
    menuButton.type = 'button';
    menuButton.textContent = '⋯';
    menuButton.setAttribute('aria-label', 'Address options');
    menuButton.style.cssText = 'width:42px;height:42px;border:1px solid #ead8d0;border-radius:12px;background:#fff;color:#171717;font-size:22px;line-height:1;cursor:pointer;display:grid;place-items:center'
    const menu = document.createElement('div');
    menu.hidden = true;
    menu.dataset.addressMenu = '1';
    menu.style.cssText = 'position:absolute;right:0;bottom:48px;top:auto;z-index:1000;width:210px;padding:6px;border:1px solid #ead8d0;border-radius:12px;background:#fff;box-shadow:0 12px 28px rgba(22,22,22,.16);pointer-events:auto';

    const mobileAction = document.createElement('button');
    mobileAction.type = 'button';
    mobileAction.textContent = 'Update mobile number';
    mobileAction.style.cssText = 'display:block;width:100%;padding:10px;border:0;border-radius:8px;background:#fff;text-align:left;color:#171717;cursor:pointer;position:relative;z-index:1001;pointer-events:auto';
    mobileAction.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      selectedCheckoutAddressId = String(address.id || '');
      showAddressActionPanel(address, 'mobile');
    });

    const addressAction = document.createElement('button');
    addressAction.type = 'button';
    addressAction.textContent = 'Update delivery address';
    addressAction.style.cssText = 'display:block;width:100%;padding:10px;border:0;border-radius:8px;background:#fff;text-align:left;color:#171717;cursor:pointer;position:relative;z-index:1001;pointer-events:auto';
    addressAction.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      selectedCheckoutAddressId = String(address.id || '');
      showAddressActionPanel(address, 'address');
    });

    menu.append(mobileAction, addressAction);
    menuButton.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const shouldOpen = menu.hidden;
      closeCheckoutAddressMenus();
      menu.hidden = !shouldOpen;
      row.style.zIndex = shouldOpen ? '50' : '0';
    });
    menu.addEventListener('click', event => {
      event.stopPropagation();
    });
    menuWrap.append(menuButton, menu);
    row.append(selectButton, menuWrap);
    list.append(row);
  });

  const preferred = checkoutAddresses.find(address => address.isDefault) || checkoutAddresses[0];
  const preferredButton = list.querySelector(`[data-address-id="${String(preferred.id || '')}"]`);
  if (preferredButton) preferredButton.click();
}

function fetchCheckoutWithTimeout(url, options = {}) {
  return fetch(url, options);
}

async function loadCheckoutAddresses() {
  const box = $('#savedAddressBox');
  if (box) box.hidden = true;
  setNewAddressFieldsVisible(true);

  try {
    const response = await fetchCheckoutWithTimeout('/api/auth/addresses', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const data = await response.json().catch(() => ({}));
    checkoutAddresses = Array.isArray(data.addresses) ? data.addresses : [];
  } catch {
    checkoutAddresses = [];
  }

  renderCheckoutAddresses();
}

function clearNewAddressFields() {
  ['name', 'email', 'phone', 'houseFlat', 'area', 'landmark', 'city', 'state', 'pincode']
    .forEach(name => setCheckoutFieldValue(name, ''));
  selectedCheckoutAddressId = '';
  setNewAddressFieldsVisible(true);
  const message = $('#checkoutMessage');
  if (message) message.textContent = 'Enter your new delivery address.';
}

async function saveEditedCheckoutAddress() {
  const form = $('#checkoutForm');
  const addressId = selectedCheckoutAddressId;
  if (!form || !addressId) return;

  const get = name => String(form.querySelector(`[name="${name}"]`)?.value || '').trim();
  const button = $('#saveAddressEdit');
  if (button) button.disabled = true;

  try {
    const editedEmail = get('email');
    const current = checkoutAddresses.find(address => String(address.id) === String(addressId)) || {};
    const response = await fetch('/api/auth/addresses', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'update',
        addressId,
        fullName: get('name'),
        phone: get('phone').replace(/\D/g, ''),
        houseFlat: get('houseFlat'),
        area: get('area'),
        landmark: get('landmark'),
        city: get('city'),
        state: get('state'),
        pincode: get('pincode').replace(/\D/g, ''),
        isDefault: current.isDefault === true
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Address could not be updated.');

    await loadCheckoutAddresses();
    setCheckoutFieldValue('email', editedEmail);
    const message = $('#checkoutMessage');
    if (message) message.textContent = 'Address updated successfully.';
  } catch (error) {
    const message = $('#checkoutMessage');
    if (message) message.textContent = error.message || 'Address could not be updated.';
  } finally {
    if (button) button.disabled = false;
  }
}

document.addEventListener('input', event => {
  const field = event.target.closest('[data-address-field]');
  if (!field) return;
  const name = field.dataset.addressField;
  const hidden = $('#checkoutForm')?.querySelector(`[name="${name}"]`);
  if (hidden) hidden.value = field.value;
});

document.addEventListener('click', event => {
  if (event.target.closest('#addNewAddress')) {
    closeCheckoutAddressMenus();
    $('#addressActionPanel').hidden = true;
    clearNewAddressFields();
  }
  if (event.target.closest('#saveAddressEdit')) saveEditedCheckoutAddress();
  if (event.target.closest('#saveCheckoutMobileEdit')) saveEditedCheckoutMobile();
  if (!event.target.closest('[data-address-menu]') && !event.target.closest('[aria-label="Address options"]')) {
    closeCheckoutAddressMenus();
  }
});

async function openCheckout() {
  cart = readCart();
  let session = {};

  if (!cart.length || cartSubtotal() <= 0) {
    finishCheckoutRoute();
    showCheckoutNotice('Please add a product before checkout.');
    return;
  }

  if (!checkoutModal) {
    finishCheckoutRoute();
    return;
  }

  closeCart();
  finishCheckoutRoute();
  /* Do not expose the address form before authentication is confirmed. */
  checkoutModal.hidden = true;
  checkoutModal.setAttribute('aria-hidden', 'true');
  if (!verificationPending) setCheckoutMessage('Checking your account...');

  try {
    const response = await fetchCheckoutWithTimeout('/api/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    session = await response.json().catch(() => ({}));
    const loggedIn = response.ok && session.authenticated !== false && session.user;

    if (!loggedIn) {
      checkoutModal.hidden = true;
      checkoutModal.setAttribute('aria-hidden', 'true');
      syncBodyScroll();
      window.location.href = '/login.html?next=checkout';
      return;
    }
  } catch {
    setCheckoutMessage('Account verification failed. Please refresh and try again.', 'error');
    syncBodyScroll();
    return;
  }

  const user = session.user;
  checkoutModal.hidden = false;
  checkoutModal.setAttribute('aria-hidden', 'false');
  renderLaunchCheckoutEstimate();
  setCheckoutFieldValue('name', user.fullName || user.name || '');
  setCheckoutFieldValue('email', user.email || '');
  setCheckoutFieldValue(
    'phone',
    String(user.phone || '').replace(/^(\+91|91)/, '').replace(/\D/g, '').slice(-10)
  );

  if (!verificationPending) setCheckoutMessage('Loading saved addresses...');

  loadCheckoutAddresses().then(() => {
    if (!verificationPending && !checkoutAddresses.length) {
      setCheckoutMessage('');
    }
  });

  syncBodyScroll();
}

function closeCheckout(force = false) {

  if (
    paymentBusy &&
    !force
  ) return;

  if (!checkoutModal) return;

  if (checkoutReturn && !force) {
    window.location.href = '/cart.html';
    return;
  }

  checkoutModal.hidden = true;

  checkoutModal.setAttribute(
    'aria-hidden',
    'true'
  );

  syncBodyScroll();

}

$('#checkout')?.addEventListener(
  'click',
  openCheckout
);

$('#checkoutClose')?.addEventListener(
  'click',
  () => closeCheckout()
);

checkoutModal?.addEventListener(
  'click',
  event => {

    if (event.target === checkoutModal) {

      closeCheckout();

    }

  }
);

// =========================================
// EMAIL SUGGESTIONS
// =========================================

const emailInput =
  $('#checkoutForm input[name="email"]');

emailInput?.addEventListener(
  'input',
  () => {

    const list = $('#emailSuggestions');

    if (!list) return;

    list.replaceChildren();

    const prefix =
      emailInput.value.split('@')[0];

    if (!prefix) return;

    [
      'gmail.com',
      'outlook.com',
      'yahoo.com',
      'hotmail.com'
    ].forEach(domain => {

      const option =
        document.createElement('option');

      option.value =
        `${prefix}@${domain}`;

      list.append(option);

    });

  }
);

// =========================================
// INDIA STATE AND CITY SUGGESTIONS
// =========================================

const cityMap = {

  'Andhra Pradesh': [
    'Visakhapatnam',
    'Vijayawada',
    'Guntur',
    'Tirupati',
    'Nellore',
    'Kurnool'
  ],

  'Arunachal Pradesh': [
    'Itanagar',
    'Naharlagun',
    'Pasighat'
  ],

  'Assam': [
    'Guwahati',
    'Silchar',
    'Dibrugarh',
    'Jorhat',
    'Tezpur'
  ],

  'Bihar': [
    'Patna',
    'Gaya',
    'Bhagalpur',
    'Muzaffarpur',
    'Darbhanga'
  ],

  'Chhattisgarh': [
    'Raipur',
    'Bilaspur',
    'Durg',
    'Bhilai'
  ],

  'Goa': [
    'Panaji',
    'Margao',
    'Mapusa',
    'Vasco da Gama'
  ],

  'Gujarat': [
    'Ahmedabad',
    'Surat',
    'Vadodara',
    'Rajkot',
    'Gandhinagar',
    'Bhavnagar'
  ],

  'Haryana': [
    'Gurugram',
    'Faridabad',
    'Panipat',
    'Ambala',
    'Karnal',
    'Hisar'
  ],

  'Himachal Pradesh': [
    'Shimla',
    'Solan',
    'Mandi',
    'Dharamshala'
  ],

  'Jharkhand': [
    'Ranchi',
    'Jamshedpur',
    'Dhanbad',
    'Bokaro',
    'Deoghar'
  ],

  'Karnataka': [
    'Bengaluru',
    'Mysuru',
    'Mangaluru',
    'Hubballi',
    'Dharwad',
    'Belagavi',
    'Kalaburagi',
    'Shivamogga',
    'Tumakuru',
    'Udupi',
    'Ballari',
    'Davanagere'
  ],

  'Kerala': [
    'Kochi',
    'Thiruvananthapuram',
    'Kozhikode',
    'Thrissur',
    'Kannur',
    'Kollam',
    'Palakkad',
    'Alappuzha'
  ],

  'Madhya Pradesh': [
    'Bhopal',
    'Indore',
    'Jabalpur',
    'Gwalior',
    'Ujjain',
    'Sagar'
  ],

  'Maharashtra': [
    'Mumbai',
    'Pune',
    'Nagpur',
    'Nashik',
    'Thane',
    'Navi Mumbai',
    'Solapur',
    'Kolhapur',
    'Amravati',
    'Chhatrapati Sambhajinagar'
  ],

  'Manipur': [
    'Imphal',
    'Thoubal'
  ],

  'Meghalaya': [
    'Shillong',
    'Tura'
  ],

  'Mizoram': [
    'Aizawl',
    'Lunglei'
  ],

  'Nagaland': [
    'Kohima',
    'Dimapur'
  ],

  'Odisha': [
    'Bhubaneswar',
    'Cuttack',
    'Rourkela',
    'Puri',
    'Sambalpur'
  ],

  'Punjab': [
    'Ludhiana',
    'Amritsar',
    'Jalandhar',
    'Patiala',
    'Bathinda',
    'Mohali'
  ],

  'Rajasthan': [
    'Jaipur',
    'Jodhpur',
    'Udaipur',
    'Kota',
    'Ajmer',
    'Bikaner',
    'Alwar'
  ],

  'Sikkim': [
    'Gangtok',
    'Namchi'
  ],

  'Tamil Nadu': [
    'Chennai',
    'Coimbatore',
    'Madurai',
    'Tiruchirappalli',
    'Salem',
    'Tiruppur',
    'Erode',
    'Vellore',
    'Tirunelveli',
    'Hosur'
  ],

  'Telangana': [
    'Hyderabad',
    'Warangal',
    'Karimnagar',
    'Nizamabad',
    'Khammam',
    'Secunderabad'
  ],

  'Tripura': [
    'Agartala',
    'Udaipur'
  ],

  'Uttar Pradesh': [
    'Lucknow',
    'Noida',
    'Greater Noida',
    'Kanpur',
    'Agra',
    'Varanasi',
    'Ghaziabad',
    'Meerut',
    'Prayagraj',
    'Bareilly',
    'Aligarh',
    'Gorakhpur'
  ],

  'Uttarakhand': [
    'Dehradun',
    'Haridwar',
    'Haldwani',
    'Rishikesh',
    'Roorkee'
  ],

  'West Bengal': [
    'Kolkata',
    'Howrah',
    'Siliguri',
    'Durgapur',
    'Asansol',
    'Bardhaman'
  ],

  'Delhi': [
    'New Delhi',
    'Delhi'
  ],

  'Chandigarh': [
    'Chandigarh'
  ],

  'Jammu and Kashmir': [
    'Jammu',
    'Srinagar',
    'Anantnag',
    'Baramulla'
  ],

  'Ladakh': [
    'Leh',
    'Kargil'
  ],

  'Puducherry': [
    'Puducherry',
    'Karaikal',
    'Mahe',
    'Yanam'
  ],

  'Lakshadweep': [
    'Kavaratti',
    'Agatti'
  ],

  'Andaman and Nicobar Islands': [
    'Sri Vijaya Puram',
    'Diglipur'
  ],

  'Dadra and Nagar Haveli and Daman and Diu': [
    'Silvassa',
    'Daman',
    'Diu'
  ]

};

const stateInput =
  $('#checkoutForm input[name="state"]');

const cityInput =
  $('#checkoutForm input[name="city"]');

function updateCitySuggestions() {

  const list = $('#citySuggestions');

  if (!list || !stateInput) return;

  list.replaceChildren();

  const state = Object.keys(cityMap).find(
    name =>
      normalize(name) ===
      normalize(stateInput.value)
  );

  const cities = cityMap[state] || [];

  cities.forEach(city => {

    const option =
      document.createElement('option');

    option.value = city;

    list.append(option);

  });

}

stateInput?.addEventListener(
  'input',
  updateCitySuggestions
);

stateInput?.addEventListener(
  'change',
  () => {

    if (cityInput) {
      cityInput.value = '';
    }

    updateCitySuggestions();

  }
);

// =========================================
// PHONE AND PIN CODE INPUT
// =========================================

const phoneInput =
  $('#checkoutForm input[name="phone"]');

phoneInput?.addEventListener(
  'input',
  () => {

    phoneInput.value =
      phoneInput.value
        .replace(/\D/g, '')
        .slice(0, 10);

  }
);

const pincodeInput =
  $('#checkoutForm input[name="pincode"]');

pincodeInput?.addEventListener(
  'input',
  () => {

    pincodeInput.value =
      pincodeInput.value
        .replace(/\D/g, '')
        .slice(0, 6);

  }
);

// =========================================
// PAYMENT SUCCESS PAGE
// =========================================


function renderOrderUpdateChoice() {
  const page = $('#thankYouPage');
  const card = page?.querySelector('.order-confirmation-card');

  if (!card) return;

  $('#thankYouNotifications')?.remove();

  const panel = document.createElement('section');

  panel.id = 'thankYouNotifications';
  panel.className = 'order-updates-choice';
  panel.setAttribute(
    'aria-labelledby',
    'thankYouNotificationsTitle'
  );

  panel.innerHTML = [
    '<span class="eyebrow">Order updates</span>',
    '<h2 id="thankYouNotificationsTitle">Where do you want to receive updates?</h2>',
    '<p>Choose where you want to receive order updates and occasional FREE360 offers. You can change this later from Account &gt; Notifications.</p>',
    '<div class="order-updates-options">',
    '  <label class="order-updates-option" for="thankYouEmailUpdates">',
    '    <input type="checkbox" id="thankYouEmailUpdates">',
    '    <span><strong>Email</strong><small id="thankYouEmailNote">Checking availability...</small></span>',
    '  </label>',
    '  <label class="order-updates-option is-disabled" for="thankYouSmsUpdates">',
    '    <input type="checkbox" id="thankYouSmsUpdates" disabled>',
    '    <span><strong>SMS</strong><small id="thankYouSmsNote">Checking availability...</small></span>',
    '  </label>',
    '  <label class="order-updates-option is-disabled" for="thankYouWhatsAppUpdates">',
    '    <input type="checkbox" id="thankYouWhatsAppUpdates" disabled>',
    '    <span><strong>WhatsApp updates &amp; offers</strong><small id="thankYouWhatsAppNote">Checking availability...</small></span>',
    '  </label>',
    '</div>',
    '<div class="order-updates-actions">',
    '  <button class="btn-e btn-cobalt" id="saveThankYouUpdates" type="button" disabled>Save update preferences</button>',
    '  <p class="order-updates-status" id="thankYouUpdatesStatus" role="status" aria-live="polite"></p>',
    '</div>'
  ].join('');

  const actionRow =
    card.querySelector('a[href="track-order.html"]')?.parentElement;

  if (actionRow) {
    card.insertBefore(panel, actionRow);
  } else {
    card.append(panel);
  }

  const email = $('#thankYouEmailUpdates');
  const sms = $('#thankYouSmsUpdates');
  const whatsapp = $('#thankYouWhatsAppUpdates');

  const emailNote = $('#thankYouEmailNote');
  const smsNote = $('#thankYouSmsNote');
  const whatsappNote = $('#thankYouWhatsAppNote');

  const save = $('#saveThankYouUpdates');
  const status = $('#thankYouUpdatesStatus');

  const setChannel = (
    input,
    note,
    option,
    ready,
    checked,
    readyText,
    unavailableText
  ) => {
    input.disabled = !ready;
    input.checked = ready && checked;
    option.classList.toggle('is-disabled', !ready);
    note.textContent = ready ? readyText : unavailableText;
  };

  let loaded = false;

  fetch('/api/auth/notification-preferences', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json'
    }
  })
    .then(async response => {
      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(
          data.error || 'Notification preferences are unavailable.'
        );
      }

      const preferences = data.preferences || {};
      const eligibility = data.eligibility || {};
      const availability = data.deliveryAvailability || {};

      const emailReady =
        eligibility.email === true &&
        availability.email === true;

      const smsReady =
        eligibility.sms === true &&
        availability.sms === true;

      const whatsappReady =
        eligibility.whatsapp === true &&
        availability.whatsapp === true;

      setChannel(
        email,
        emailNote,
        email.closest('.order-updates-option'),
        emailReady,
        preferences.emailEnabled === true,
        'Verified email · Available',
        eligibility.email === true
          ? 'Email delivery currently unavailable'
          : 'Verified email required'
      );

      setChannel(
        sms,
        smsNote,
        sms.closest('.order-updates-option'),
        smsReady,
        preferences.smsEnabled === true,
        'Verified mobile · Available',
        eligibility.sms === true
          ? 'SMS delivery currently unavailable'
          : 'Verified mobile required'
      );

      setChannel(
        whatsapp,
        whatsappNote,
        whatsapp.closest('.order-updates-option'),
        whatsappReady,
        preferences.whatsappEnabled === true,
        'WhatsApp · Available',
        'WhatsApp verification/provider required'
      );

      loaded = true;
      save.disabled = false;
      status.textContent =
        'Select one or more channels, then save your preference.';
    })
    .catch(() => {
      status.textContent =
        'You can choose update channels later from Account > Notifications.';
    });

  save.addEventListener('click', async () => {
    if (!loaded) return;

    save.disabled = true;
    status.textContent = 'Saving your update preference...';

    try {
      const response = await fetch(
        '/api/auth/notification-preferences',
        {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            emailEnabled:
              !email.disabled && email.checked,
            smsEnabled:
              !sms.disabled && sms.checked,
            whatsappEnabled:
              !whatsapp.disabled && whatsapp.checked
          })
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(
          data.error || 'Could not save update preferences.'
        );
      }

      status.textContent =
        'Saved. Your selected channels will be used for eligible order updates and occasional offers.';

    } catch (error) {
      status.textContent =
        error.message || 'Could not save update preferences.';

    } finally {
      save.disabled = false;
    }
  });
}


function showThankYou(
  verification,
  orderData,
  advance,
  subtotal
) {

  const page = $('#thankYouPage');

  if (!page) return;

  const totalPaise = Number(
    verification.totalPaise ??
    orderData.totalPaise ??
    subtotal * 100
  );

  const paidPaise = Number(
    verification.paidPaise ??
    orderData.amount
  );

  const balancePaise = Number(
    verification.balancePaise ??
    Math.max(0, totalPaise - paidPaise)
  );

  const fullPayment =
    verification.paymentMode === 'full' ||
    advance === 'full';

  const values = {

    thankYouOrderId:
      verification.orderId ||
      orderData.orderId,

    thankYouStatus:
      'Confirmed',

    thankYouPaymentMode:
      fullPayment
        ? 'Full Payment'
        : 'Advance + COD',

    thankYouTotal:
      money(totalPaise / 100),

    thankYouPaid:
      money(paidPaise / 100),

    thankYouBalance:
      money(balancePaise / 100),

    thankYouMessage:
      fullPayment

        ? 'Thank you for shopping with FREE360. Your full payment has been verified.'

        : 'Your advance payment has been verified. The remaining balance is payable on delivery.'

  };

  Object.entries(values).forEach(
    ([id, value]) => {

      const element = $('#' + id);

      if (element) {

        element.textContent = value;

      }

    }
  );

  closeCheckout(true);
  closeCart();
  closeClaim();

  $$('main > section').forEach(section => {

    section.hidden = section !== page;

  });

  page.hidden = false;

  renderOrderUpdateChoice();

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });

}

// =========================================
// RAZORPAY CHECKOUT
// =========================================

function loadRazorpaySdk() {
  if (window.Razorpay) return Promise.resolve(true);
  const existing = document.querySelector('script[data-free360-razorpay]');
  if (existing) {
    return new Promise(resolve => {
      const finish = () => resolve(Boolean(window.Razorpay));
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener('error', finish, { once: true });
      window.setTimeout(finish, 8000);
    });
  }
  return new Promise(resolve => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.free360Razorpay = '1';
    const finish = () => resolve(Boolean(window.Razorpay));
    script.addEventListener('load', finish, { once: true });
    script.addEventListener('error', finish, { once: true });
    window.setTimeout(finish, 8000);
    document.head.appendChild(script);
  });
}

checkoutForm?.addEventListener(
  'submit',
  async event => {

    event.preventDefault();

    if (
      paymentBusy ||
      verificationPending
    ) return;

    if (!cart.length || cartSubtotal() <= 0) {

      setCheckoutMessage(
        'Your cart is empty.',
        'error'
      );

      return;

    }

    if (!await loadRazorpaySdk()) {

      setCheckoutMessage(
        'Payment service could not load. Please try again.',
        'error'
      );

      return;

    }

    const form =
      new FormData(checkoutForm);

    const get = name =>
      String(form.get(name) || '').trim();

    const customer = {

      name: get('name'),

      email: get('email'),

      phone: get('phone').replace(/\D/g, ''),

      phoneModel:
        selectedDevice || 'Not provided',

      houseFlat: get('houseFlat'),

      area: get('area'),

      landmark: get('landmark'),

      address: [
        get('houseFlat'),
        get('area'),
        get('landmark')
      ].filter(Boolean).join(', '),

      city: get('city'),

      state: get('state'),

      pincode: get('pincode')

    };

    const deliveryMode = get('deliveryMode') || 'standard';

    const advance = get('advance');

    if (
      !['30', 'full'].includes(advance)
    ) {

      setCheckoutMessage(
        'Please select a valid payment option.',
        'error'
      );

      return;

    }

    if (
      !/^[6-9]\d{9}$/.test(customer.phone)
    ) {

      setCheckoutMessage(
        'Please enter a valid mobile number.',
        'error'
      );

      return;

    }

    if (
      !/^[1-9]\d{5}$/.test(customer.pincode)
    ) {

      setCheckoutMessage(
        'Please enter a valid PIN code.',
        'error'
      );

      return;

    }

    const items = cart.map(item => ({

      name: item.name,

      qty: item.qty

    }));

    const subtotal = cartSubtotal();

    setPayButtonBusy(
      true,
      'Creating secure payment...'
    );

    setCheckoutMessage(
      'Connecting securely to Razorpay.'
    );

    try {

      const response = await fetch(
        '/api/payment/create-order',
        {

          method: 'POST',

          headers: {
            'Content-Type': 'application/json'
          },

          body: JSON.stringify({

            customer,

            items,

            advance,

            paymentOption: advance,

            deliveryMode

          })

        }
      );

      const data =
        await response.json().catch(() => ({}));

      if (!response.ok) {

        throw new Error(
          data.error ||
          'Checkout could not start.'
        );

      }

      if (
        !data.keyId ||
        !data.razorpayOrderId ||
        !data.orderId ||
        !Number.isInteger(Number(data.amount)) ||
        Number(data.amount) <= 0
      ) {

        throw new Error(
          'The payment service returned incomplete details.'
        );

      }

      const options = {

        key: data.keyId,

        amount: Number(data.amount),

        currency: data.currency || 'INR',

        name: 'FREE360',

        description:
          advance === 'full'

            ? 'Full Payment'

            : '₹30 Advance + Balance COD',

        order_id: data.razorpayOrderId,

        prefill: {

          name: customer.name,

          email: customer.email,

          contact: customer.phone

        },

        notes: {

          free360_order_id: data.orderId

        },

        theme: {

          color: '#FF7900'

        },

        modal: {

          ondismiss: () => {

            if (verificationPending) return;

            setCheckoutMessage(
              'Payment was not completed. Your order is not confirmed.'
            );

            setPayButtonBusy(false);

          }

        },

        handler: async paymentResponse => {

          verificationPending = true;

          setPayButtonBusy(
            true,
            'Verifying payment...'
          );

          setCheckoutMessage(
            'Verifying your payment securely.'
          );

          try {

            const verifyResponse = await fetch(
              '/api/payment/verify',
              {

                method: 'POST',

                headers: {
                  'Content-Type': 'application/json'
                },

                body: JSON.stringify({

                  ...paymentResponse,

                  orderId: data.orderId

                })

              }
            );

            const verification =
              await verifyResponse
                .json()
                .catch(() => ({}));

            if (
              !verifyResponse.ok ||
              !verification.success
            ) {

              throw new Error(
                verification.error ||
                'Payment verification could not be completed.'
              );

            }

            verificationPending = false;

            cart = [];

            renderCart();

            checkoutForm.reset();

            setPayButtonBusy(false);

            showThankYou(
              verification,
              data,
              advance,
              subtotal
            );

          } catch (error) {

            setCheckoutMessage(

              `${error.message} Order reference: ${data.orderId}. Contact orders@free360.in before paying again.`,

              'error'

            );

            setPayButtonBusy(
              false,
              'Verification Pending'
            );

          }

        }

      };

      const razorpayCheckout =
        new window.Razorpay(options);

      razorpayCheckout.on(
        'payment.failed',
        failure => {

          setCheckoutMessage(

            failure?.error?.description ||

            'Payment failed. No order confirmation was issued.',

            'error'

          );

        }
      );

      razorpayCheckout.open();

    } catch (error) {

      setCheckoutMessage(

        error.message ||
        'Something went wrong. Please try again.',

        'error'

      );

      setPayButtonBusy(false);

    }

  }
);

// =========================================
// ESCAPE KEY
// =========================================

document.addEventListener(
  'keydown',
  event => {

    if (event.key !== 'Escape') return;

    hideSearch();

    closeNavigation();

    if (claimModal && !claimModal.hidden) {

      closeClaim();

      return;

    }

    if (
      checkoutModal &&
      !checkoutModal.hidden
    ) {

      closeCheckout();

      return;

    }

    closeCart();

  }
);

// =========================================
// INITIALIZE WEBSITE
// =========================================

renderCart();

renderRecentDevices();

updateCitySuggestions();

hideSearch();

syncBodyScroll();

// =========================================
const checkoutReturn = new URLSearchParams(window.location.search).get('checkout') === '1';
function finishCheckoutRoute(){
  document.documentElement.classList.remove('checkout-route-pending');
  document.getElementById('free360CheckoutRouteLoading')?.remove();
}
window.free360OpenCheckout = openCheckout;
window.free360FinishCheckoutRoute = finishCheckoutRoute;  async function updateAccountButton() {   const button = $('#accountButton');   const text = $('#accountButtonText');    if (!button || !text) return;    try {     const response = await fetch('/api/auth/me', {       credentials: 'same-origin',       cache: 'no-store',       headers: {         Accept: 'application/json'       }     });      const session = await response.json().catch(() => ({}));      if (       response.ok &&       session.authenticated !== false &&       session.user     ) {       text.textContent = 'My Account';        button.onclick = () => {         window.location.href = '/dashboard.html';       };     } else {       text.textContent = 'Login';        button.onclick = () => {         window.location.href = '/login.html';       };     }    } catch {     text.textContent = 'Login';      button.onclick = () => {       window.location.href = '/login.html';     };   } }  async function setupAccountMenu() {   const accountButton = $('#accountButton');   const accountMenu = $('#accountMenu');   const dashboardLink = $('#accountDashboardLink');   const loginLink = $('#accountLoginLink');   const logoutButton = $('#accountLogoutButton');    if (!accountButton || !accountMenu) return;    let loggedIn = false;    try {     const response = await fetch('/api/auth/me', {       credentials: 'same-origin',       cache: 'no-store',       headers: {         Accept: 'application/json'       }     });      const session = await response.json().catch(() => ({}));      loggedIn =       response.ok &&       session.authenticated !== false &&       session.user;    } catch {     loggedIn = false;   }    if (loggedIn) {     dashboardLink.hidden = false;     logoutButton.hidden = false;     loginLink.hidden = true;   } else {     dashboardLink.hidden = true;     logoutButton.hidden = true;     loginLink.hidden = false;   }    accountButton.addEventListener('click', event => {     event.stopPropagation();      const isOpen = !accountMenu.hidden;     accountMenu.hidden = isOpen;     accountButton.setAttribute(       'aria-expanded',       String(!isOpen)     );   });    document.addEventListener('click', () => {     accountMenu.hidden = true;     accountButton.setAttribute(       'aria-expanded',       'false'     );   });    logoutButton.addEventListener('click', async () => {     logoutButton.disabled = true;      try {       await fetch('/api/auth/logout', {         method: 'POST',         credentials: 'same-origin',         headers: {           Accept: 'application/json'         }       });        window.location.href = '/index.html';      } catch {       logoutButton.disabled = false;       alert('Logout failed. Please try again.');     }   }); }  setupAccountMenu();  // FREE360 SAVED CHECKOUT ADDRESS
  const SAVED_CHECKOUT_KEY = 'free360_saved_checkout_address';

  function saveCheckoutAddress() {
    const form = $('#checkoutForm');
    if (!form) return;
    const saved = {};
    ['phone', 'houseFlat', 'area', 'landmark', 'state', 'city', 'pincode'].forEach(name => {
      const input = form.querySelector(`[name="${name}"]`);
      if (input) saved[name] = input.value;
    });
    try { localStorage.setItem(SAVED_CHECKOUT_KEY, JSON.stringify(saved)); } catch {}
  }

  $('#checkoutForm')?.addEventListener('input', saveCheckoutAddress);
  $('#checkoutForm')?.addEventListener('change', saveCheckoutAddress);

// END OF FREE360 COMPLETE JAVASCRIPT
// =========================================

})();
