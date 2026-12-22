'use strict';

// =========================================
// FREE360 - COMPLETE WEBSITE JAVASCRIPT
// PART 1/2
// =========================================

const $ = (selector, root = document) =>
  root.querySelector(selector);

const $$ = (selector, root = document) =>
  [...root.querySelectorAll(selector)];

const CART_KEY = 'free360_cart';
const MAX_QTY = 5;

const money = value =>
  `₹${Number(value || 0).toLocaleString('en-IN')}`;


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
// CART DATA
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
  } catch (error) {
    console.error('FREE360: Cart could not be saved.', error);
  }
}


// =========================================
// CART OPEN / CLOSE - FIXED
// =========================================

function openCart() {
  const drawer = $('#cartDrawer');
  const backdrop = $('#backdrop');

  if (!drawer || !backdrop) {
    console.error(
      'FREE360: Cart drawer or backdrop element missing.'
    );
    return;
  }

  drawer.classList.add('open');
  backdrop.classList.add('show');

  document.body.style.overflow = 'hidden';

  drawer.setAttribute('aria-hidden', 'false');
}

function closeCart() {
  const drawer = $('#cartDrawer');
  const backdrop = $('#backdrop');

  drawer?.classList.remove('open');
  backdrop?.classList.remove('show');

  drawer?.setAttribute('aria-hidden', 'true');

  document.body.style.overflow = '';
}


// Cart buttons

$('#cartOpen')?.addEventListener('click', event => {
  event.preventDefault();
  renderCart();
  openCart();
});

$('#cartClose')?.addEventListener('click', event => {
  event.preventDefault();
  closeCart();
});

$('#backdrop')?.addEventListener('click', closeCart);


// =========================================
// CART RENDER
// =========================================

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

  if (!items) {
    saveCart();
    return;
  }

  if (!cart.length) {
    items.innerHTML = `
      <p class="empty">
        Your bag is waiting for something good.
      </p>
    `;

    saveCart();
    return;
  }

  items.innerHTML = cart.map((item, index) => `
    <div class="cart-item">
      <div>
        <h4>${escapeHTML(item.name)}</h4>
        <p>
          ${money(item.price)} × ${item.qty}
        </p>
      </div>

      <div>
        <strong>
          ${money(item.price * item.qty)}
        </strong>

        <button
          type="button"
          data-remove="${index}"
          aria-label="Remove ${escapeHTML(item.name)}">
          Remove
        </button>
      </div>
    </div>
  `).join('');

  saveCart();
}


// =========================================
// ADD TO CART / REMOVE
// =========================================

document.addEventListener('click', event => {

  const addButton = event.target.closest(
    '.add-btn, [data-add-to-cart]'
  );

  if (addButton) {
    event.preventDefault();

    const name = String(
      addButton.dataset.name || ''
    ).trim();

    const price = Number(
      addButton.dataset.price
    );

    if (
      !name ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      alert(
        'Product details missing. Please refresh the page.'
      );
      return;
    }

    const existing = cart.find(
      item => item.name === name
    );

    if (existing) {
      if (existing.qty >= MAX_QTY) {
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

    return;
  }

  const removeButton = event.target.closest(
    '[data-remove]'
  );

  if (removeButton) {
    const index = Number(
      removeButton.dataset.remove
    );

    if (
      Number.isInteger(index) &&
      index >= 0 &&
      index < cart.length
    ) {
      cart.splice(index, 1);
      renderCart();
    }
  }

});


// =========================================
// MOBILE NAVIGATION
// =========================================

$('#menuBtn')?.addEventListener('click', () => {
  $('#nav')?.classList.toggle('show');
});

$('#nav')?.addEventListener('click', event => {
  if (event.target.closest('a')) {
    $('#nav')?.classList.remove('show');
  }
});


// =========================================
// PRODUCT FILTERS
// =========================================

$$('.filter').forEach(button => {

  button.addEventListener('click', () => {

    $$('.filter').forEach(item => {
      item.classList.toggle(
        'active',
        item === button
      );
    });

    $$('.product').forEach(product => {

      product.hidden =
        button.dataset.filter !== 'all' &&
        product.dataset.category !== button.dataset.filter;

    });

  });

});


// =========================================
// CHECKOUT MODAL
// =========================================

const checkoutModal = $('#checkoutModal');
const checkoutForm = $('#checkoutForm');
const checkoutButton = $('#payNow');
const checkoutMessage = $('#checkoutMessage');

function setCheckoutMessage(
  message,
  type = 'info'
) {
  if (!checkoutMessage) return;

  checkoutMessage.textContent = message;
  checkoutMessage.dataset.state = type;
}

function setPayButtonBusy(busy, label) {
  if (!checkoutButton) return;

  checkoutButton.disabled = busy;

  checkoutButton.textContent =
    label ||
    (
      busy
        ? 'Please wait…'
        : 'Pay advance & place order →'
    );
}

function openCheckout() {

  if (!cart.length || cartSubtotal() <= 0) {
    alert(
      'Please add a mobile case to your bag before checkout.'
    );
    return;
  }

  if (!checkoutModal) {
    alert(
      'Checkout window is unavailable. Please refresh the page.'
    );
    return;
  }

  closeCart();

  checkoutModal.hidden = false;

  checkoutModal.removeAttribute('hidden');

  checkoutModal.setAttribute(
    'aria-hidden',
    'false'
  );

  checkoutModal.classList.add('open', 'active', 'show');

  checkoutModal.style.display = 'flex';

  document.body.style.overflow = 'hidden';

  setCheckoutMessage(
    'Your remaining product balance is payable at delivery (COD).'
  );
}

function closeCheckout() {

  if (!checkoutModal) return;

  checkoutModal.hidden = true;

  checkoutModal.setAttribute(
    'aria-hidden',
    'true'
  );

  checkoutModal.classList.remove(
    'open',
    'active',
    'show'
  );

  checkoutModal.style.display = 'none';

  document.body.style.overflow = '';
}


// Checkout click

document.addEventListener('click', event => {

  if (event.target.closest('#checkout')) {
    event.preventDefault();
    openCheckout();
  }

  if (event.target.closest('#checkoutClose')) {
    event.preventDefault();
    closeCheckout();
  }

});

checkoutModal?.addEventListener('click', event => {

  if (event.target === checkoutModal) {
    closeCheckout();
  }

});


// =========================================
// RAZORPAY PAYMENT
// =========================================

checkoutForm?.addEventListener(
  'submit',
  async event => {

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

    const form = new FormData(checkoutForm);

    // HTML field names ke according address collect karna

    const houseFlat = String(
      form.get('houseFlat') || ''
    ).trim();

    const area = String(
      form.get('area') || ''
    ).trim();

    const landmark = String(
      form.get('landmark') || ''
    ).trim();

    const customer = {

      name: String(
        form.get('name') || ''
      ).trim(),

      email: String(
        form.get('email') || ''
      ).trim(),

      phone: String(
        form.get('phone') || ''
      ).replace(/\D/g, ''),

      phoneModel: String(
        form.get('phoneModel') || ''
      ).trim(),

      houseFlat,
      area,
      landmark,

      address: [
        houseFlat,
        area,
        landmark
      ].filter(Boolean).join(', '),

      city: String(
        form.get('city') || ''
      ).trim(),

      state: String(
        form.get('state') || ''
      ).trim(),

      pincode: String(
        form.get('pincode') || ''
      ).trim()

    };

    const items = cart.map(item => ({
      name: item.name,
      qty: item.qty
    }));

    const advance = String(
      form.get('advance') || ''
    );

    setPayButtonBusy(
      true,
      'Creating secure payment…'
    );

    setCheckoutMessage(
      'Connecting securely to Razorpay. Please do not close this window.'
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
            advance
          })
        }
      );

      const data = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error ||
          'Checkout could not start. Please try again.'
        );
      }

      if (
        !data.keyId ||
        !data.razorpayOrderId ||
        !data.orderId ||
        !Number.isInteger(Number(data.amount))
      ) {
        throw new Error(
          'Payment service returned incomplete details. Please contact support.'
        );
      }

      const options = {

        key: data.keyId,

        amount: Number(data.amount),

        currency: data.currency || 'INR',

        name: 'FREE360',

        description:
          'Advance payment — remaining balance COD',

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
          color: '#073B4C'
        },

        modal: {

          ondismiss: () => {

            setCheckoutMessage(
              'Payment was not completed. Your order is not confirmed. You can try again.'
            );

            setPayButtonBusy(false);

          }

        },

        handler: async paymentResponse => {

          setPayButtonBusy(
            true,
            'Verifying payment…'
          );

          setCheckoutMessage(
            'Payment received by the gateway. Verifying it securely…'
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

            const verification = await verifyResponse
              .json()
              .catch(() => ({}));

            if (
              !verifyResponse.ok ||
              !verification.success
            ) {
              throw new Error(
                verification.error ||
                'Payment verification could not be completed. Please contact support before paying again.'
              );
            }

            setCheckoutMessage(
              verification.message ||
              'Your advance payment is verified.',
              'success'
            );

            // Cart clear only after verified payment

            cart = [];

            renderCart();

            checkoutForm.reset();

            setPayButtonBusy(
              false,
              'Payment verified'
            );

            showThankYouPage(
              verification,
              data
            );

          } catch (error) {

            setCheckoutMessage(
              error.message ||
              'Payment status is being checked. Please contact support before retrying.',
              'error'
            );

            setPayButtonBusy(false);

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
            'Payment failed. Please try again.',
            'error'
          );

          setPayButtonBusy(false);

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
// THANK YOU PAGE
// =========================================

function showThankYouPage(verification, orderData) {

  const page = $('#thankYouPage');

  if (!page) {
    closeCheckout();
    return;
  }

  const orderId =
    verification.orderId ||
    orderData.orderId ||
    '';

  const status =
    verification.status ||
    'Payment verified';

  const paymentMode =
    verification.paymentMode ||
    'Advance payment + COD';

  const total =
    verification.total ||
    orderData.total ||
    '';

  const paid =
    verification.paid ||
    orderData.amount ||
    '';

  const balance =
    verification.balance ||
    '';

  if ($('#thankYouOrderId')) {
    $('#thankYouOrderId').textContent = orderId;
  }

  if ($('#thankYouStatus')) {
    $('#thankYouStatus').textContent = status;
  }

  if ($('#thankYouPaymentMode')) {
    $('#thankYouPaymentMode').textContent = paymentMode;
  }

  if ($('#thankYouTotal')) {
    $('#thankYouTotal').textContent =
      total === '' ? '—' : money(total);
  }

  if ($('#thankYouPaid')) {
    $('#thankYouPaid').textContent =
      paid === '' ? '—' : money(paid);
  }

  if ($('#thankYouBalance')) {
    $('#thankYouBalance').textContent =
      balance === '' ? '—' : money(balance);
  }

  if ($('#thankYouMessage')) {
    $('#thankYouMessage').textContent =
      verification.message ||
      'Thank you for shopping with FREE360.';
  }

  closeCheckout();

  page.hidden = false;

  page.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });

}


// =========================================
// PART 1 ENDS HERE
// PART 2 WILL CONTINUE
// =========================================
// =========================================
// FREE360 CLAIM POPUP
// =========================================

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


// Open claim popup

$('#freeSkinOpen')?.addEventListener('click', () => {

  try {
    sessionStorage.setItem(
      'free360_claim_popup_seen',
      '1'
    );
  } catch {}

  openClaim();

});


// Close claim popup

$('#claimClose')?.addEventListener('click', () => {

  try {
    sessionStorage.setItem(
      'free360_claim_popup_seen',
      '1'
    );
  } catch {}

  closeClaim();

});


// Automatic popup

if (claimModal && $('#freeSkinOpen')) {

  let popupAlreadySeen = false;

  try {
    popupAlreadySeen =
      sessionStorage.getItem(
        'free360_claim_popup_seen'
      ) === '1';
  } catch {}

  if (!popupAlreadySeen) {

    window.setTimeout(() => {

      let stillUnseen = false;

      try {
        stillUnseen =
          sessionStorage.getItem(
            'free360_claim_popup_seen'
          ) !== '1';
      } catch {
        stillUnseen = true;
      }

      if (stillUnseen) {

        try {
          sessionStorage.setItem(
            'free360_claim_popup_seen',
            '1'
          );
        } catch {}

        openClaim();

      }

    }, 2200);

  }

}


// Close popup by clicking outside

claimModal?.addEventListener('click', event => {

  if (event.target === claimModal) {
    closeClaim();
  }

});


// =========================================
// CLAIM FORM SUBMISSION
// =========================================

$('#claimForm')?.addEventListener(
  'submit',
  async event => {

    event.preventDefault();

    const formElement = event.currentTarget;

    const form = new FormData(formElement);

    const status = $('#claimStatus');

    const submit = $(
      'button[type="submit"]',
      formElement
    );

    if (submit) {
      submit.disabled = true;
    }

    if (status) {
      status.textContent = 'Submitting your claim…';
    }

    try {

      const response = await fetch('/api/claim', {

        method: 'POST',

        headers: {
          'Content-Type': 'application/json'
        },

        body: JSON.stringify({

          name: String(
            form.get('claimName') || ''
          ).trim(),

          email: String(
            form.get('claimEmail') || ''
          ).trim(),

          privacyConsent:
            form.get('privacyConsent') === 'on',

          marketingConsent:
            form.get('marketingConsent') === 'on'

        })

      });

      const result = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.error ||
          'Could not submit your claim. Please try again.'
        );
      }

      if (status) {
        status.textContent =
          'Thank you! Your free skin claim request has been received.';
      }

      formElement.reset();

    } catch (error) {

      if (status) {

        status.textContent =
          error.message === 'Failed to fetch'
            ? 'Claim registration is currently unavailable. Please try again later.'
            : (
              error.message ||
              'Could not submit your claim.'
            );

      }

    } finally {

      if (submit) {
        submit.disabled = false;
      }

    }

  }
);


// =========================================
// DEVICE FINDER DATABASE
// =========================================

const phoneBrands = [
  'Apple',
  'Samsung',
  'Motorola',
  'Vivo',
  'Realme',
  'HMD',
  'Infinix',
  'Google',
  'Boltt',
  'Tecno',
  'AI+',
  'Oppo',
  'OnePlus',
  'Poco',
  'Nothing',
  'Lava',
  'Mivi',
  'Redmi',
  'Xiaomi'
];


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
    'Moto G22',
    'Moto G10',
    'Moto E40',
    'Moto E32'
  ],

  Vivo: [
    'Vivo X300 Pro',
    'Vivo X300',
    'Vivo X200 Pro',
    'Vivo X200',
    'Vivo X100 Pro',
    'Vivo X100',
    'Vivo X90 Pro',
    'Vivo X90',
    'Vivo V60',
    'Vivo V50',
    'Vivo V40 Pro',
    'Vivo V40',
    'Vivo V30 Pro',
    'Vivo V30',
    'Vivo V29',
    'Vivo V27',
    'Vivo V25',
    'Vivo V23',
    'Vivo T4',
    'Vivo T3 Ultra',
    'Vivo T3 Pro',
    'Vivo T3',
    'Vivo T2 Pro',
    'Vivo Y400',
    'Vivo Y300',
    'Vivo Y200',
    'Vivo Y100',
    'Vivo Y56',
    'Vivo Y36',
    'Vivo Y35',
    'Vivo Y27',
    'Vivo Y22',
    'Vivo Y21'
  ],

  Realme: [
    'Realme GT 8 Pro',
    'Realme GT 7 Pro',
    'Realme GT 7',
    'Realme GT 6',
    'Realme GT 6T',
    'Realme 16 Pro+',
    'Realme 16 Pro',
    'Realme 15 Pro',
    'Realme 14 Pro+',
    'Realme 14 Pro',
    'Realme 13 Pro+',
    'Realme 13 Pro',
    'Realme 12 Pro+',
    'Realme 12 Pro',
    'Realme 11 Pro+',
    'Realme 11 Pro',
    'Realme 10 Pro+',
    'Realme 9 Pro+',
    'Realme P4 Pro',
    'Realme P3 Pro',
    'Realme P1 Pro',
    'Realme Narzo 80 Pro',
    'Realme Narzo 70 Pro',
    'Realme Narzo 60 Pro',
    'Realme Narzo 50',
    'Realme C75',
    'Realme C67',
    'Realme C65',
    'Realme C55',
    'Realme C53'
  ],

  HMD: [
    'HMD Skyline',
    'HMD Fusion',
    'HMD Crest Max',
    'HMD Crest',
    'HMD Pulse Pro',
    'HMD Pulse',
    'Nokia X30',
    'Nokia X20',
    'Nokia X10',
    'Nokia XR21',
    'Nokia G60',
    'Nokia G42',
    'Nokia G21',
    'Nokia G20',
    'Nokia G11',
    'Nokia G10',
    'Nokia 8.3 5G',
    'Nokia 8.1',
    'Nokia 7.2',
    'Nokia 6.1 Plus',
    'Nokia 5.4',
    'Nokia 3.4',
    'Nokia 2.4'
  ],

  Infinix: [
    'Infinix GT 30 Pro',
    'Infinix GT 30',
    'Infinix GT 20 Pro',
    'Infinix GT 10 Pro',
    'Infinix Note 50 Pro+',
    'Infinix Note 50 Pro',
    'Infinix Note 50',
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

  Boltt: [],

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

  'AI+': [
    'AI+ Nova 5G',
    'AI+ Nova 4G'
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

  Poco: [
    'Poco F8 Ultra',
    'Poco F8 Pro',
    'Poco F7 Ultra',
    'Poco F7 Pro',
    'Poco F7',
    'Poco F6 Pro',
    'Poco F6',
    'Poco F5 Pro',
    'Poco F5',
    'Poco F4',
    'Poco F3 GT',
    'Poco F1',
    'Poco X8 Pro Max',
    'Poco X8 Pro',
    'Poco X7 Pro',
    'Poco X7',
    'Poco X6 Pro',
    'Poco X6',
    'Poco X5 Pro',
    'Poco X5',
    'Poco X4 Pro',
    'Poco X3 Pro',
    'Poco M8',
    'Poco M7 Pro',
    'Poco M6 Pro',
    'Poco M6',
    'Poco M5',
    'Poco C85',
    'Poco C75',
    'Poco C65'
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

  Mivi: [],

  Redmi: [
    'Redmi Note 15 Pro+',
    'Redmi Note 15 Pro',
    'Redmi Note 15',
    'Redmi Note 14 Pro+',
    'Redmi Note 14 Pro',
    'Redmi Note 14',
    'Redmi Note 13 Pro+',
    'Redmi Note 13 Pro',
    'Redmi Note 13',
    'Redmi Note 12 Pro+',
    'Redmi Note 12 Pro',
    'Redmi Note 12',
    'Redmi Note 11 Pro+',
    'Redmi Note 11 Pro',
    'Redmi Note 11',
    'Redmi Note 10 Pro Max',
    'Redmi Note 10 Pro',
    'Redmi Note 10',
    'Redmi 15',
    'Redmi 14C',
    'Redmi 13C',
    'Redmi 13',
    'Redmi 12 5G',
    'Redmi 12',
    'Redmi 10 Prime',
    'Redmi 10',
    'Redmi A5',
    'Redmi A4',
    'Redmi A3'
  ],

  Xiaomi: [
    'Xiaomi 17 Ultra',
    'Xiaomi 17 Pro Max',
    'Xiaomi 17 Pro',
    'Xiaomi 17',
    'Xiaomi 15 Ultra',
    'Xiaomi 15',
    'Xiaomi 14 Ultra',
    'Xiaomi 14',
    'Xiaomi 13 Pro',
    'Xiaomi 13',
    'Xiaomi 12 Pro',
    'Xiaomi 12',
    'Xiaomi 11T Pro',
    'Xiaomi 11 Lite NE 5G',
    'Xiaomi 11i HyperCharge',
    'Mi 11 Ultra',
    'Mi 11X Pro',
    'Mi 11X',
    'Mi 10T Pro',
    'Mi 10T',
    'Mi 10',
    'Mi 10i',
    'Mi A3',
    'Mi A2',
    'Mi A1'
  ]

};


// =========================================
// ADVANCED DEVICE FINDER
// =========================================

(() => {

  const form = $('#deviceFinder');

  const brandInput = $('#phoneBrand');

  const modelInput = $('#phoneModel');

  const brandMenu = $('#brandDropdown');

  const modelMenu = $('#modelDropdown');

  const brandClear = $('#brandClear');

  const modelClear = $('#modelClear');

  const message = $('#deviceMessage');

  const recentWrap = $('#recentDevices');

  const recentList = $('#recentDeviceList');


  if (
    !form ||
    !brandInput ||
    !modelInput ||
    !brandMenu ||
    !modelMenu
  ) {
    return;
  }


  const RECENT_KEY = 'free360_recent_devices';

  let chosenBrand = '';

  let brandActive = -1;

  let modelActive = -1;


  const norm = value =>
    String(value || '')
      .trim()
      .toLocaleLowerCase();


  // Show message

  function say(text, state = '') {

    if (!message) return;

    message.textContent = text;

    message.dataset.state = state;

  }


  // Hide dropdown

  function hide(menu) {

    menu.hidden = true;

    menu.innerHTML = '';

  }


  // Show dropdown

  function show(menu) {

    menu.hidden = false;

  }


  // Clear buttons visibility

  function clearVisibility() {

    if (brandClear) {
      brandClear.hidden = !brandInput.value;
    }

    if (modelClear) {
      modelClear.hidden = !modelInput.value;
    }

  }


  // Draw dropdown options

  function draw(
    menu,
    values,
    select,
    emptyText,
    which
  ) {

    menu.replaceChildren();

    if (!values.length) {

      const empty = document.createElement('div');

      empty.className = 'finder-empty';

      empty.textContent = emptyText;

      menu.append(empty);

      show(menu);

      return;

    }


    values.slice(0, 60).forEach(value => {

      const option = document.createElement('button');

      option.type = 'button';

      option.className = 'finder-option';

      option.setAttribute('role', 'option');

      option.textContent = value;


      option.addEventListener('mousedown', event => {
        event.preventDefault();
      });


      option.addEventListener('click', () => {
        select(value);
      });


      menu.append(option);

    });


    if (which === 'brand') {
      brandActive = -1;
    } else {
      modelActive = -1;
    }

    show(menu);

  }


  // Select brand

  function selectBrand(brand) {

    chosenBrand = brand;

    brandInput.value = brand;

    modelInput.value = '';

    modelInput.disabled = false;


    modelInput.placeholder =
      (phoneModelsByBrand[brand] || []).length
        ? 'Search your phone model'
        : 'Enter your phone model';


    hide(brandMenu);

    hide(modelMenu);

    clearVisibility();


    say(
      `Now search your ${brand} phone model.`
    );

    modelInput.focus();

  }


  // Search brands

  function searchBrands() {

    const q = norm(brandInput.value);

    chosenBrand = '';

    modelInput.value = '';

    modelInput.disabled = true;

    modelInput.placeholder = 'Select brand first';

    hide(modelMenu);


    const matches = phoneBrands.filter(brand =>
      norm(brand).includes(q)
    );


    draw(
      brandMenu,
      matches,
      selectBrand,
      'No matching brand found.',
      'brand'
    );


    clearVisibility();

  }


  // Search models

  function searchModels() {

    if (!chosenBrand) {

      hide(modelMenu);

      return;

    }


    const q = norm(modelInput.value);

    const models =
      phoneModelsByBrand[chosenBrand] || [];


    const matches = models.filter(model =>
      norm(model).includes(q)
    );


    draw(
      modelMenu,
      matches,

      value => {

        modelInput.value = value;

        hide(modelMenu);

        clearVisibility();

        say(
          `Selected device: ${chosenBrand} ${value}`
        );

      },

      models.length
        ? 'No matching model found. You can enter the model manually.'
        : 'No suggestions for this brand. Enter your model manually.',

      'model'
    );

  }


  // Keyboard navigation

  function keyboard(
    event,
    menu,
    select,
    which
  ) {

    const options = [
      ...menu.querySelectorAll('.finder-option')
    ];


    if (event.key === 'Escape') {

      hide(menu);

      return;

    }


    if (!options.length) return;


    let active =
      which === 'brand'
        ? brandActive
        : modelActive;


    if (event.key === 'ArrowDown') {

      event.preventDefault();

      active = Math.min(
        active + 1,
        options.length - 1
      );

    } else if (event.key === 'ArrowUp') {

      event.preventDefault();

      active = Math.max(
        active - 1,
        0
      );

    } else if (
      event.key === 'Enter' &&
      active >= 0
    ) {

      event.preventDefault();

      select(options[active].textContent);

      return;

    } else {

      return;

    }


    options.forEach((element, index) => {

      element.classList.toggle(
        'active',
        index === active
      );


      if (index === active) {

        element.scrollIntoView({
          block: 'nearest'
        });

      }

    });


    if (which === 'brand') {

      brandActive = active;

    } else {

      modelActive = active;

    }

  }


  // Read recent devices

  function recentRead() {

    try {

      const value = JSON.parse(
        localStorage.getItem(RECENT_KEY) || '[]'
      );

      return Array.isArray(value)
        ? value
        : [];

    } catch {

      return [];

    }

  }


  // Render recent devices

  function renderRecent() {

    if (!recentWrap || !recentList) return;


    const recent = recentRead();

    recentList.replaceChildren();

    recentWrap.hidden = !recent.length;


    recent.forEach(device => {

      const button = document.createElement('button');

      button.type = 'button';

      button.className = 'recent-device';

      button.textContent = device;


      button.addEventListener('click', () => {

        const brand = phoneBrands.find(item =>
          device.startsWith(item + ' ')
        );


        if (!brand) return;


        selectBrand(brand);


        modelInput.value =
          device.slice(brand.length).trim();


        clearVisibility();


        say(`Selected device: ${device}`);

      });


      recentList.append(button);

    });

  }


  // Save recent device

  function saveRecent(device) {

    const next = [

      device,

      ...recentRead().filter(
        item => item !== device
      )

    ].slice(0, 6);


    try {

      localStorage.setItem(
        RECENT_KEY,
        JSON.stringify(next)
      );

    } catch {}


    renderRecent();

  }


  // =======================================
  // BRAND INPUT EVENTS
  // =======================================

  brandInput.addEventListener(
    'input',
    searchBrands
  );

  brandInput.addEventListener(
    'focus',
    searchBrands
  );

  brandInput.addEventListener(
    'keydown',
    event => {

      keyboard(
        event,
        brandMenu,
        selectBrand,
        'brand'
      );

    }
  );


  // =======================================
  // MODEL INPUT EVENTS
  // =======================================

  modelInput.addEventListener(
    'input',
    () => {

      searchModels();

      clearVisibility();

    }
  );


  modelInput.addEventListener(
    'focus',
    () => {

      if (chosenBrand) {
        searchModels();
      }

    }
  );


  modelInput.addEventListener(
    'keydown',
    event => {

      keyboard(
        event,
        modelMenu,

        value => {

          modelInput.value = value;

          hide(modelMenu);

          clearVisibility();

        },

        'model'
      );

    }
  );


  // =======================================
  // CLEAR BRAND
  // =======================================

  brandClear?.addEventListener(
    'click',
    () => {

      brandInput.value = '';

      modelInput.value = '';

      chosenBrand = '';

      modelInput.disabled = true;

      modelInput.placeholder = 'Select brand first';


      hide(brandMenu);

      hide(modelMenu);

      clearVisibility();

      say('');

      brandInput.focus();

    }
  );


  // =======================================
  // CLEAR MODEL
  // =======================================

  modelClear?.addEventListener(
    'click',
    () => {

      modelInput.value = '';

      hide(modelMenu);

      clearVisibility();

      modelInput.focus();

    }
  );


  // =======================================
  // DEVICE FINDER SUBMIT
  // =======================================

  form.addEventListener(
    'submit',
    event => {

      event.preventDefault();


      if (
        !chosenBrand ||
        norm(brandInput.value) !== norm(chosenBrand)
      ) {

        say(
          'Please select a phone brand from the suggestions.',
          'error'
        );

        brandInput.focus();

        return;

      }


      const model = modelInput.value.trim();


      if (!model) {

        say(
          'Please select or enter your phone model.',
          'error'
        );

        modelInput.focus();

        return;

      }


      const device = `${chosenBrand} ${model}`;


      saveRecent(device);


      hide(brandMenu);

      hide(modelMenu);


      say(
        `Selected device: ${device}. Please confirm exact compatibility before ordering.`,
        'success'
      );


      $('#shop')?.scrollIntoView({
        behavior: 'smooth'
      });

    }
  );


  // =======================================
  // CLOSE DROPDOWNS ON OUTSIDE CLICK
  // =======================================

  document.addEventListener(
    'click',
    event => {

      if (!form.contains(event.target)) {

        hide(brandMenu);

        hide(modelMenu);

      }

    }
  );


  // =======================================
  // INITIAL STATE
  // =======================================

  modelInput.disabled = true;

  modelInput.placeholder = 'Select brand first';

  hide(brandMenu);

  hide(modelMenu);

  clearVisibility();

  renderRecent();

})();


// =========================================
// KEYBOARD ESCAPE
// =========================================

document.addEventListener('keydown', event => {

  if (event.key !== 'Escape') return;


  if (claimModal && !claimModal.hidden) {

    closeClaim();

  }


  if (checkoutModal && !checkoutModal.hidden) {

    closeCheckout();

  }


  closeCart();

});


// =========================================
// INITIAL CART RENDER
// =========================================

renderCart();


// =========================================
// FREE360 JAVASCRIPT INITIALIZED
// =========================================

console.log('FREE360 website JavaScript loaded successfully.');
