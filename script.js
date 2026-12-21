'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const CART_KEY = 'free360_cart';

const money = value => `₹${Number(value || 0).toLocaleString('en-IN')}`;

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]');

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
        qty: Math.min(5, Number(item.qty))
      }));

  } catch {
    return [];
  }
}

let cart = readCart();

function cartSubtotal() {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function cartQuantity() {
  return cart.reduce((sum, item) => sum + item.qty, 0);
}

function saveCart() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    // Storage may be unavailable.
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function renderCart() {
  const count = $('#cartCount');
  const total = $('#cartTotal');
  const items = $('#cartItems');

  if (count) count.textContent = String(cartQuantity());

  if (total) total.textContent = money(cartSubtotal());

  if (items) {
    items.innerHTML = cart.length
      ? cart.map((item, index) => `
        <div class="cart-row">
          <div>
            <b>${escapeHTML(item.name)}</b><br>
            <small>${money(item.price)} × ${item.qty}</small>
          </div>
          <div>
            <b>${money(item.price * item.qty)}</b><br>
            <button
              type="button"
              data-remove="${index}"
              aria-label="Remove ${escapeHTML(item.name)}">
              Remove
            </button>
          </div>
        </div>
      `).join('')
      : '<p class="empty">Your bag is waiting for something good.</p>';
  }

  saveCart();
}

function openCart() {
  document.body.classList.add('cart-open');
}

function closeCart() {
  document.body.classList.remove('cart-open');
}

// CART CONTROLS

$('#cartOpen')?.addEventListener('click', openCart);

$('#cartClose')?.addEventListener('click', closeCart);

$('#backdrop')?.addEventListener('click', closeCart);

$('#menuBtn')?.addEventListener('click', () => {
  $('#nav')?.classList.toggle('show');
});

$('#nav')?.addEventListener('click', event => {
  if (event.target.closest('a')) {
    $('#nav').classList.remove('show');
  }
});

// ADD PRODUCTS

$$('.add-btn').forEach(button => {
  button.addEventListener('click', () => {

    const name = button.dataset.name;
    const price = Number(button.dataset.price);

    if (!name || !Number.isFinite(price) || price < 0) return;

    const existing = cart.find(item => item.name === name);

    if (existing) {
      if (existing.qty >= 5) {
        alert('Maximum 5 of this item can be added.');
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
});

// REMOVE PRODUCTS

$('#cartItems')?.addEventListener('click', event => {

  const removeButton = event.target.closest('[data-remove]');

  if (!removeButton) return;

  const index = Number(removeButton.dataset.remove);

  if (
    Number.isInteger(index) &&
    index >= 0 &&
    index < cart.length
  ) {
    cart.splice(index, 1);
  }

  renderCart();

});

// PRODUCT FILTERS

$$('.filter').forEach(button => {

  button.addEventListener('click', () => {

    $$('.filter').forEach(item => {
      item.classList.toggle('active', item === button);
    });

    $$('.product').forEach(product => {
      product.hidden =
        button.dataset.filter !== 'all' &&
        product.dataset.category !== button.dataset.filter;
    });

  });

});

// CHECKOUT

const checkoutModal = $('#checkoutModal');
const checkoutForm = $('#checkoutForm');
const checkoutButton = $('#payNow');
const checkoutMessage = $('#checkoutMessage');

function setCheckoutMessage(message, type = 'info') {

  if (!checkoutMessage) return;

  checkoutMessage.textContent = message;
  checkoutMessage.dataset.state = type;

}

function setPayButtonBusy(busy, label) {

  if (!checkoutButton) return;

  checkoutButton.disabled = busy;

  checkoutButton.textContent =
    label || (
      busy
        ? 'Please wait…'
        : 'Pay advance & place order →'
    );

}

// OPEN CHECKOUT

$('#checkout')?.addEventListener('click', () => {

  if (!cart.length || cartSubtotal() <= 0) {
    alert('Please add a mobile case to your bag before checkout.');
    return;
  }

  if (checkoutModal) checkoutModal.hidden = false;

  setCheckoutMessage(
    'Your remaining product balance is payable at delivery (COD).'
  );

});

// CLOSE CHECKOUT

$('#checkoutClose')?.addEventListener('click', () => {

  if (checkoutModal) checkoutModal.hidden = true;

});

checkoutModal?.addEventListener('click', event => {

  if (event.target === checkoutModal) {
    checkoutModal.hidden = true;
  }

});

// CHECKOUT FORM SUBMISSION

checkoutForm?.addEventListener('submit', async event => {

  event.preventDefault();

  if (!cart.length) {
    setCheckoutMessage(
      'Your bag is empty. Add a case before continuing.',
      'error'
    );
    return;
  }

  if (!window.Razorpay) {
    setCheckoutMessage(
      'Secure payment could not load. Check your internet connection and refresh the page.',
      'error'
    );
    return;
  }
