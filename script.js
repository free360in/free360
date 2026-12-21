'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const CART_KEY = 'free360_cart';
const MAX_QTY = 5;

const money = value =>
  `₹${Number(value || 0).toLocaleString('en-IN')}`;

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

// =====================================
// CART
// =====================================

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
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {}
}

function renderCart() {
  const count = $('#cartCount');
  const total = $('#cartTotal');
  const items = $('#cartItems');

  if (count) {
    count.textContent = String(cartQuantity());
  }

  if (total) {
    total.textContent = money(cartSubtotal());
  }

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

// =====================================
// CART CONTROLS
// =====================================

$('#cartOpen')?.addEventListener('click', openCart);
$('#cartClose')?.addEventListener('click', closeCart);
$('#backdrop')?.addEventListener('click', closeCart);

$('#menuBtn')?.addEventListener('click', () => {
  $('#nav')?.classList.toggle('show');
});

$('#nav')?.addEventListener('click', event => {
  if (event.target.closest('a')) {
    $('#nav')?.classList.remove('show');
  }
});

// =====================================
// ADD PRODUCTS
// =====================================

$$('.add-btn').forEach(button => {
  button.addEventListener('click', () => {
    const name = button.dataset.name;
    const price = Number(button.dataset.price);

    if (!name || !Number.isFinite(price) || price <= 0) return;

    const existing = cart.find(item => item.name === name);

    if (existing) {
      if (existing.qty >= MAX_QTY) {
        alert('Maximum 5 of this item can be added.');
        return;
      }

      existing.qty++;
    } else {
      cart.push({ name, price, qty: 1 });
    }

    renderCart();
    openCart();
  });
});

// =====================================
// REMOVE PRODUCTS
// =====================================

$('#cartItems')?.addEventListener('click', event => {
  const button = event.target.closest('[data-remove]');

  if (!button) return;

  const index = Number(button.dataset.remove);

  if (
    Number.isInteger(index) &&
    index >= 0 &&
    index < cart.length
  ) {
    cart.splice(index, 1);
  }

  renderCart();
});

// =====================================
// PRODUCT FILTERS
// =====================================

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

// =====================================
// THANK YOU PAGE
// =====================================

const thankYouPage = $('#thankYouPage');
const mainContent = $('main');

const thankYouOrderId = $('#thankYouOrderId');
const thankYouStatus = $('#thankYouStatus');
const thankYouPaymentMode = $('#thankYouPaymentMode');

const thankYouTotal = $('#thankYouTotal');
const thankYouPaid = $('#thankYouPaid');
const thankYouBalance = $('#thankYouBalance');

const thankYouMessage = $('#thankYouMessage');

function showThankYouPage(order) {

  if (!thankYouPage || !mainContent) {
    throw new Error('Thank You Page HTML is missing.');
  }

  if (!order || !order.success || !order.orderId) {
    throw new Error('Verified order information is incomplete.');
  }

  const totalPaise = Number(order.totalPaise);
  const paidPaise = Number(order.paidPaise);
  const balancePaise = Number(order.balancePaise);

  if (
    !Number.isSafeInteger(totalPaise) ||
    !Number.isSafeInteger(paidPaise) ||
    !Number.isSafeInteger(balancePaise) ||
    totalPaise <= 0 ||
    paidPaise < 0 ||
    balancePaise < 0 ||
    paidPaise + balancePaise !== totalPaise
  ) {
    throw new Error('Verified payment amounts are invalid.');
  }

  if (thankYouOrderId) {
    thankYouOrderId.textContent = order.orderId;
  }

  if (thankYouStatus) {
    thankYouStatus.textContent = 'Confirmed';
  }

  if (thankYouPaymentMode) {
    thankYouPaymentMode.textContent =
      order.paymentMode === 'full'
        ? 'Full Payment'
        : 'Advance + COD';
  }

  if (thankYouTotal) {
    thankYouTotal.textContent = money(totalPaise / 100);
  }

  if (thankYouPaid) {
    thankYouPaid.textContent = money(paidPaise / 100);
  }

  if (thankYouBalance) {
    thankYouBalance.textContent = money(balancePaise / 100);
  }

  if (thankYouMessage) {
    thankYouMessage.textContent =
      balancePaise > 0
        ? 'Your advance payment has been verified. Remaining balance is payable at delivery, subject to COD confirmation.'
        : 'Your full payment has been verified successfully. Thank you for shopping with FREE360.';
  }

  mainContent.querySelectorAll(':scope > section').forEach(section => {
    section.hidden = true;
  });

  thankYouPage.hidden = false;

  closeCart();

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });

  document.title = 'Order Confirmed | FREE360';
}

// =====================================
// CHECKOUT
// =====================================

const checkoutModal = $('#checkoutModal');
const checkoutForm = $('#checkoutForm');
const checkoutButton = $('#payNow');
const checkoutMessage = $('#checkoutMessage');

let paymentInProgress = false;

function setCheckoutMessage(message, type = 'info') {
  if (!checkoutMessage) return;

  checkoutMessage.textContent = message;
  checkoutMessage.dataset.state = type;
}

function setPayButtonBusy(busy, label) {
  if (!checkoutButton) return;

  checkoutButton.disabled = busy;

  checkoutButton.textContent = label || (
    busy
      ? 'Please wait…'
      : 'Continue to secure payment →'
  );
}

// OPEN CHECKOUT

$('#checkout')?.addEventListener('click', () => {
  if (!cart.length || cartSubtotal() <= 0) {
    alert('Please add a mobile case before checkout.');
    return;
  }

  if (checkoutModal) {
    checkoutModal.hidden = false;
  }

  setCheckoutMessage(
    'Enter your delivery details and select a payment option.'
  );
});

// CLOSE CHECKOUT

$('#checkoutClose')?.addEventListener('click', () => {
  if (!paymentInProgress && checkoutModal) {
    checkoutModal.hidden = true;
  }
});

checkoutModal?.addEventListener('click', event => {
  if (
    event.target === checkoutModal &&
    !paymentInProgress
  ) {
    checkoutModal.hidden = true;
  }
});

// =====================================
// EMAIL SUGGESTIONS
// =====================================

const emailInput = $('input[name="email"]');
const emailSuggestions = $('#emailSuggestions');

emailInput?.addEventListener('input', () => {
  if (!emailSuggestions) return;

  const value = emailInput.value.trim();
  const atIndex = value.indexOf('@');

  if (atIndex < 0) {
    emailSuggestions.innerHTML = `
      <option value="${escapeHTML(value + '@gmail.com')}">
      <option value="${escapeHTML(value + '@outlook.com')}">
      <option value="${escapeHTML(value + '@yahoo.com')}">
    `;
  }
});

// =====================================
// INDIAN STATES AND CITIES
// =====================================

const stateCities = {
  'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Tirupati'],
  'Arunachal Pradesh': ['Itanagar', 'Naharlagun'],
  'Assam': ['Guwahati', 'Dibrugarh', 'Silchar'],
  'Bihar': ['Patna', 'Gaya', 'Muzaffarpur'],
  'Chhattisgarh': ['Raipur', 'Bhilai', 'Bilaspur'],
  'Goa': ['Panaji', 'Margao', 'Vasco da Gama'],
  'Gujarat': ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot'],
  'Haryana': ['Gurugram', 'Faridabad', 'Panipat'],
  'Himachal Pradesh': ['Shimla', 'Dharamshala', 'Manali'],
  'Jharkhand': ['Ranchi', 'Jamshedpur', 'Dhanbad'],
  'Karnataka': ['Bengaluru', 'Bangalore', 'Mysuru', 'Mangaluru', 'Hubballi'],
  'Kerala': ['Kochi', 'Thiruvananthapuram', 'Kozhikode'],
  'Madhya Pradesh': ['Bhopal', 'Indore', 'Jabalpur', 'Gwalior'],
  'Maharashtra': ['Mumbai', 'Pune', 'Nagpur', 'Nashik'],
  'Manipur': ['Imphal'],
  'Meghalaya': ['Shillong'],
  'Mizoram': ['Aizawl'],
  'Nagaland': ['Kohima', 'Dimapur'],
  'Odisha': ['Bhubaneswar', 'Cuttack', 'Rourkela'],
  'Punjab': ['Ludhiana', 'Amritsar', 'Jalandhar'],
  'Rajasthan': ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota'],
  'Sikkim': ['Gangtok'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Salem'],
  'Telangana': ['Hyderabad', 'Warangal', 'Karimnagar'],
  'Tripura': ['Agartala'],
  'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Noida', 'Agra', 'Varanasi'],
  'Uttarakhand': ['Dehradun', 'Haridwar', 'Rishikesh'],
  'West Bengal': ['Kolkata', 'Howrah', 'Durgapur'],
  'Delhi': ['New Delhi', 'Delhi'],
  'Jammu and Kashmir': ['Srinagar', 'Jammu'],
  'Ladakh': ['Leh', 'Kargil'],
  'Puducherry': ['Puducherry'],
  'Chandigarh': ['Chandigarh'],
  'Andaman and Nicobar Islands': ['Port Blair'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Daman', 'Silvassa'],
  'Lakshadweep': ['Kavaratti']
};

const stateInput = $('input[name="state"]');
const cityInput = $('input[name="city"]');
const citySuggestions = $('#citySuggestions');

function updateCitySuggestions() {
  if (!citySuggestions || !stateInput) return;

  const selectedState = Object.keys(stateCities).find(
    state =>
      state.toLowerCase() ===
      stateInput.value.trim().toLowerCase()
  );

  const cities = selectedState
    ? stateCities[selectedState]
    : [];

  citySuggestions.innerHTML = cities
    .map(city => `<option value="${escapeHTML(city)}">`)
    .join('');
}

stateInput?.addEventListener('input', updateCitySuggestions);
stateInput?.addEventListener('change', updateCitySuggestions);

// =====================================
// RAZORPAY
// =====================================

let razorpayScriptPromise;

function loadRazorpay() {
  if (window.Razorpay) {
    return Promise.resolve(true);
  }

  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise(resolve => {
    const script = document.createElement('script');

    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;

    script.onload = () => resolve(!!window.Razorpay);

    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };

    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

// =====================================
// API HELPER
// =====================================

async function postJSON(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error('Invalid response from server.');
  }

  if (!response.ok) {
    throw new Error(
      result.error || 'Server request failed.'
    );
  }

  return result;
}

// =====================================
// START PAYMENT
// =====================================

async function startPayment(customer, selectedOption) {
  const razorpayAvailable = await loadRazorpay();

  if (!razorpayAvailable) {
    throw new Error(
      'Unable to load secure payment checkout.'
    );
  }

  setCheckoutMessage(
    'Creating your secure payment order…'
  );

  const items = cart.map(item => ({
    name: item.name,
    qty: item.qty
  }));

  const order = await postJSON(
    '/api/payment/create-order',
    {
      customer,
      items,
      paymentOption: selectedOption
    }
  );

  if (
    !order.keyId ||
    !order.razorpayOrderId ||
    !Number.isInteger(Number(order.amount)) ||
    Number(order.amount) <= 0 ||
    !order.orderId
  ) {
    throw new Error(
      'Payment order response is incomplete.'
    );
  }

  return new Promise((resolve, reject) => {

    let completed = false;

    const options = {
      key: order.keyId,
      amount: Number(order.amount),
      currency: order.currency || 'INR',
      name: 'FREE360',
      description: 'Mobile Case Order',
      order_id: order.razorpayOrderId,

      prefill: {
        name: customer.name,
        email: customer.email,
        contact: customer.phone
      },

      notes: {
        store: 'FREE360',
        order_reference: order.orderId
      },

      theme: {
        color: '#073B4C'
      },

      handler: async function (paymentResponse) {

        try {

          setCheckoutMessage(
            'Payment received. Verifying securely…'
          );

          const verification = await postJSON(
            '/api/payment/verify',
            {
              razorpay_order_id:
                paymentResponse.razorpay_order_id,

              razorpay_payment_id:
                paymentResponse.razorpay_payment_id,

              razorpay_signature:
                paymentResponse.razorpay_signature,

              orderId: order.orderId
            }
          );

          if (!verification.success) {
            throw new Error(
              'Payment verification was not successful.'
            );
          }

          /*
           * IMPORTANT:
           * These amounts must be returned by the
           * server after successful verification.
           */

          const verifiedOrder = {
            success: true,
            orderId: verification.orderId || order.orderId,
            paymentMode: verification.paymentMode,
            totalPaise: Number(verification.totalPaise),
            paidPaise: Number(verification.paidPaise),
            balancePaise: Number(verification.balancePaise)
          };

          completed = true;

          resolve(verifiedOrder);

        } catch {

          completed = true;

          reject(new Error(
            'Payment verification could not be completed. Please contact support@free360.in with your order reference: ' +
            order.orderId
          ));
        }
      },

      modal: {
        ondismiss: function () {

          if (!completed) {
            completed = true;

            reject(new Error(
              'Payment window closed. Your order has not been confirmed.'
            ));
          }
        }
      }
    };

    try {

      const razorpay = new window.Razorpay(options);

      razorpay.on('payment.failed', function () {

        if (!completed) {
          completed = true;

          reject(new Error(
            'Payment was not completed. Please try again.'
          ));
        }
      });

      razorpay.open();

    } catch {

      reject(new Error(
        'Unable to open secure payment checkout.'
      ));
    }
  });
}

// =====================================
// CHECKOUT FORM SUBMISSION
// =====================================

checkoutForm?.addEventListener('submit', async event => {

  event.preventDefault();

  if (paymentInProgress) return;

  if (!cart.length || cartSubtotal() <= 0) {
    setCheckoutMessage(
      'Your bag is empty. Add a case before continuing.',
      'error'
    );
    return;
  }

  if (!checkoutForm.reportValidity()) return;

  const data = new FormData(checkoutForm);

  const phone = String(data.get('phone') || '').trim();
  const pincode = String(data.get('pincode') || '').trim();

  if (!/^[0-9]{10}$/.test(phone)) {
    setCheckoutMessage(
      'Please enter a valid 10-digit mobile number.',
      'error'
    );
    return;
  }

  if (!/^[0-9]{6}$/.test(pincode)) {
    setCheckoutMessage(
      'Please enter a valid 6-digit PIN code.',
      'error'
    );
    return;
  }

  const selectedOption = String(
    data.get('advance') || ''
  );

  if (!['30', 'full'].includes(selectedOption)) {
    setCheckoutMessage(
      'Please select a valid payment option.',
      'error'
    );
    return;
  }

  const customer = {
    name: String(data.get('name') || '').trim(),
    email: String(data.get('email') || '').trim(),
    phone,
    houseFlat: String(data.get('houseFlat') || '').trim(),
    area: String(data.get('area') || '').trim(),
    landmark: String(data.get('landmark') || '').trim(),
    state: String(data.get('state') || '').trim(),
    city: String(data.get('city') || '').trim(),
    pincode
  };

  if (
    !customer.name ||
    !customer.email ||
    !customer.houseFlat ||
    !customer.area ||
    !customer.state ||
    !customer.city
  ) {
    setCheckoutMessage(
      'Please complete all required delivery details.',
      'error'
    );
    return;
  }

  paymentInProgress = true;

  setPayButtonBusy(true, 'Connecting securely…');

  try {

    const result = await startPayment(
      customer,
      selectedOption
    );

    /*
     * Do not clear the cart until the verified
     * order details have been validated.
     */

    showThankYouPage(result);

    cart = [];
    renderCart();

    checkoutForm.reset();
    updateCitySuggestions();

    if (checkoutModal) {
      checkoutModal.hidden = true;
    }

    document.title = 'Order Confirmed | FREE360';

  } catch (error) {

    setCheckoutMessage(
      error.message ||
      'Something went wrong. Please contact support@free360.in.',
      'error'
    );

    setPayButtonBusy(false);

  } finally {

    paymentInProgress = false;
  }
});

// =====================================
// FREE SKIN CLAIM
// =====================================

const claimForm = $('#claimForm');
const claimStatus = $('#claimStatus');

claimForm?.addEventListener('submit', event => {

  event.preventDefault();

  if (claimStatus) {
    claimStatus.textContent =
      'Skin claim service is temporarily unavailable. Please try again later.';

    claimStatus.dataset.state = 'error';
  }
});

// =====================================
// DEVICE FINDER
// =====================================

const deviceFinder = $('#deviceFinder');
const phoneBrand = $('#phoneBrand');
const phoneModel = $('#phoneModel');
const deviceMessage = $('#deviceMessage');

deviceFinder?.addEventListener('submit', event => {

  event.preventDefault();

  if (!phoneBrand?.value || !phoneModel?.value) {

    if (deviceMessage) {
      deviceMessage.textContent =
        'Please select your phone brand and model.';
    }

    return;
  }

  if (deviceMessage) {
    deviceMessage.textContent =
      'Please confirm your selected phone model before ordering.';
  }
});

// =====================================
// INITIAL RENDER
// =====================================

renderCart();
updateCitySuggestions();
