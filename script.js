'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const CART_KEY = 'free360_cart';
const money = value => `₹${Number(value || 0).toLocaleString('en-IN')}`;

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(item => item && typeof item.name === 'string' && Number.isFinite(Number(item.price)) && Number.isInteger(Number(item.qty)) && Number(item.qty) > 0)
      .map(item => ({ name: item.name, price: Math.max(0, Number(item.price)), qty: Math.min(5, Number(item.qty)) }));
  } catch { return []; }
}
let cart = readCart();

function cartSubtotal() { return cart.reduce((sum, item) => sum + item.price * item.qty, 0); }
function cartQuantity() { return cart.reduce((sum, item) => sum + item.qty, 0); }
function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* Storage may be unavailable; cart still works for this page view. */ }
}
function renderCart() {
  const count = $('#cartCount');
  const total = $('#cartTotal');
  const items = $('#cartItems');
  if (count) count.textContent = String(cartQuantity());
  if (total) total.textContent = money(cartSubtotal());
  if (items) {
    items.innerHTML = cart.length ? cart.map((item, index) => `
      <div class="cart-row">
        <div><b>${escapeHTML(item.name)}</b><br><small>${money(item.price)} × ${item.qty}</small></div>
        <div><b>${money(item.price * item.qty)}</b><br><button type="button" data-remove="${index}" aria-label="Remove ${escapeHTML(item.name)}">Remove</button></div>
      </div>`).join('') : '<p class="empty">Your bag is waiting for something good.</p>';
  }
  saveCart();
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function openCart() { document.body.classList.add('cart-open'); }
function closeCart() { document.body.classList.remove('cart-open'); }

$('#cartOpen')?.addEventListener('click', openCart);
$('#cartClose')?.addEventListener('click', closeCart);
$('#backdrop')?.addEventListener('click', closeCart);
$('#menuBtn')?.addEventListener('click', () => $('#nav')?.classList.toggle('show'));
$('#nav')?.addEventListener('click', event => { if (event.target.closest('a')) $('#nav').classList.remove('show'); });

$$('.add-btn').forEach(button => button.addEventListener('click', () => {
  const name = button.dataset.name;
  const price = Number(button.dataset.price);
  if (!name || !Number.isFinite(price) || price < 0) return;
  const existing = cart.find(item => item.name === name);
  if (existing) {
    if (existing.qty >= 5) { alert('Maximum 5 of this item can be added.'); return; }
    existing.qty += 1;
  } else cart.push({ name, price, qty: 1 });
  renderCart();
  openCart();
}));
$('#cartItems')?.addEventListener('click', event => {
  const removeButton = event.target.closest('[data-remove]');
  if (!removeButton) return;
  const index = Number(removeButton.dataset.remove);
  if (Number.isInteger(index) && index >= 0 && index < cart.length) cart.splice(index, 1);
  renderCart();
});

$$('.filter').forEach(button => button.addEventListener('click', () => {
  $$('.filter').forEach(item => item.classList.toggle('active', item === button));
  $$('.product').forEach(product => { product.hidden = button.dataset.filter !== 'all' && product.dataset.category !== button.dataset.filter; });
}));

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
  checkoutButton.textContent = label || (busy ? 'Please wait…' : 'Pay advance & place order →');
}
$('#checkout')?.addEventListener('click', () => {
  if (!cart.length || cartSubtotal() <= 0) { alert('Please add a mobile case to your bag before checkout.'); return; }
  if (checkoutModal) checkoutModal.hidden = false;
  setCheckoutMessage('Your remaining product balance is payable at delivery (COD).');
});
$('#checkoutClose')?.addEventListener('click', () => { if (checkoutModal) checkoutModal.hidden = true; });
checkoutModal?.addEventListener('click', event => { if (event.target === checkoutModal) checkoutModal.hidden = true; });

checkoutForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!cart.length) { setCheckoutMessage('Your bag is empty. Add a case before continuing.', 'error'); return; }
  if (!window.Razorpay) { setCheckoutMessage('Secure payment could not load. Check your internet connection and refresh the page.', 'error'); return; }

  const form = new FormData(checkoutForm);
  const customer = {
    name: String(form.get('name') || '').trim(),
    email: String(form.get('email') || '').trim(),
    phone: String(form.get('phone') || '').replace(/\D/g, ''),
    phoneModel: String(form.get('phoneModel') || '').trim(),
    address: String(form.get('address') || '').trim(),
    city: String(form.get('city') || '').trim(),
    state: String(form.get('state') || '').trim(),
    pincode: String(form.get('pincode') || '').trim()
  };
  const items = cart.map(item => ({ name: item.name, qty: item.qty }));
  const advance = String(form.get('advance') || '');
  setPayButtonBusy(true, 'Creating secure payment…');
  setCheckoutMessage('Connecting securely to Razorpay. Please do not close this window.');

  try {
    const response = await fetch('/api/payment/create-order', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer, items, advance })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Checkout could not start. Please try again.');
    if (!data.keyId || !data.razorpayOrderId || !data.orderId || !Number.isInteger(Number(data.amount))) {
      throw new Error('The payment service returned incomplete details. Please contact support.');
    }

    const options = {
      key: data.keyId,
      amount: Number(data.amount),
      currency: data.currency || 'INR',
      name: 'FREE360',
      description: 'Advance payment — remaining balance COD',
      order_id: data.razorpayOrderId,
      prefill: { name: customer.name, email: customer.email, contact: customer.phone },
      notes: { free360_order_id: data.orderId },
      theme: { color: '#087F83' },
      modal: {
        ondismiss: () => {
          setCheckoutMessage('Payment was not completed. Your order is not confirmed. You can try again.');
          setPayButtonBusy(false);
        }
      },
      handler: async paymentResponse => {
        setPayButtonBusy(true, 'Verifying payment…');
        setCheckoutMessage('Payment received by the gateway. Verifying it securely…');
        try {
          const verifyResponse = await fetch('/api/payment/verify', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...paymentResponse, orderId: data.orderId })
          });
          const verification = await verifyResponse.json().catch(() => ({}));
          if (!verifyResponse.ok || !verification.success) throw new Error(verification.error || 'Payment verification could not be completed. Please contact support before paying again.');
          setCheckoutMessage(`${verification.message || 'Your advance payment is verified.'} Order reference: ${verification.orderId || data.orderId}.`, 'success');
          cart = [];
          renderCart();
          closeCart();
          checkoutForm.reset();
          // Keep the success message visible and allow the customer to close the checkout dialog.
          setPayButtonBusy(false, 'Payment verified');
        } catch (error) {
          setCheckoutMessage(error.message || 'Payment status is being checked. Please contact support before retrying.', 'error');
          setPayButtonBusy(false);
        }
      }
    };
    const razorpayCheckout = new window.Razorpay(options);
    razorpayCheckout.on('payment.failed', failure => {
      setCheckoutMessage(failure?.error?.description || 'Payment failed. No order confirmation was issued. Please try again.', 'error');
      setPayButtonBusy(false);
    });
    razorpayCheckout.open();
  } catch (error) {
    setCheckoutMessage(error.message || 'Something went wrong. Please try again.', 'error');
    setPayButtonBusy(false);
  }
});

// Free 360° skin claim popup
const claimModal = $('#claimModal');
function openClaim() {
  if (!claimModal) return;
  claimModal.hidden = false;
  claimModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  $('#claimForm input[name="claimName"]')?.focus();
}
function closeClaim() {
  if (!claimModal) return;
  claimModal.hidden = true;
  claimModal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}
$('#freeSkinOpen')?.addEventListener('click', openClaim);
// Show the offer popup once per browser tab after the homepage has loaded.
if (claimModal && !claimModal.hidden) claimModal.hidden = true;
try {
  if (!sessionStorage.getItem('free360_claim_popup_seen')) {
    window.setTimeout(() => {
      if (claimModal && !document.hidden) openClaim();
      sessionStorage.setItem('free360_claim_popup_seen', '1');
    }, 1800);
  }
} catch { /* Popup still remains available from the announcement bar. */ }

$('#claimClose')?.addEventListener('click', closeClaim);
claimModal?.addEventListener('click', event => { if (event.target === claimModal) closeClaim(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (claimModal && !claimModal.hidden) closeClaim();
    if (checkoutModal && !checkoutModal.hidden) checkoutModal.hidden = true;
    closeCart();
  }
});
$('#claimForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const status = $('#claimStatus');
  const submit = $('button[type="submit"]', formElement);
  if (submit) submit.disabled = true;
  if (status) status.textContent = 'Submitting your claim…';
  try {
    const response = await fetch('/api/claim', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: String(form.get('claimName') || '').trim(),
        email: String(form.get('claimEmail') || '').trim(),
        privacyConsent: form.get('privacyConsent') === 'on',
        marketingConsent: form.get('marketingConsent') === 'on'
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not submit your claim. Please try again.');
    if (status) status.textContent = 'Thank you! Your free skin claim request has been received.';
    formElement.reset();
  } catch (error) {
    if (status) status.textContent = error.message === 'Failed to fetch' ? 'Claim registration will activate after the website backend is deployed.' : (error.message || 'Could not submit your claim.');
  } finally {
    if (submit) submit.disabled = false;
  }
});

// Phone finder stores a browsing-session preference only; it does not guarantee compatibility.
$('#deviceFinder')?.addEventListener('submit', event => {
  event.preventDefault();
  const brand = $('#phoneBrand')?.value || '';
  const model = $('#phoneModel')?.value.trim() || '';
  if (!brand || !model) return;
  try { sessionStorage.setItem('free360_phone_model', `${brand} ${model}`); } catch { /* Optional convenience only. */ }
  const message = $('#deviceMessage');
  if (message) message.textContent = `Selected: ${brand} ${model}. Please confirm exact model compatibility on each product before ordering.`;
  $('#shop')?.scrollIntoView({ behavior: 'smooth' });
});

renderCart();
