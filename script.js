'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const CART_KEY = 'free360_cart';
const MAX_QTY = 5;

const money = value =>
₹${Number(value || 0).toLocaleString('en-IN')};

function escapeHTML(value) {
return String(value).replace(/[&<>"']/g, char => ({
'&': '&',
'<': '<',
'>': '>',
'"': '"',
"'": '''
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
$('#cartDrawer')?.classList.add('open');
$('#backdrop')?.classList.add('active');
}

function closeCart() {
document.body.classList.remove('cart-open');
$('#cartDrawer')?.classList.remove('open');
$('#backdrop')?.classList.remove('active');
}

// =====================================
// NAVIGATION
// =====================================

$('#cartOpen')?.addEventListener('click', openCart);
$('#cartClose')?.addEventListener('click', closeCart);
$('#backdrop')?.addEventListener('click', closeCart);

$('#menuBtn')?.addEventListener('click', () => {
$('#nav')?.classList.toggle('active');
});

$('#nav')?.addEventListener('click', event => {
if (event.target.closest('a')) {
$('#nav')?.classList.remove('active');
}
});

// =====================================
// ADD PRODUCTS
// =====================================

\[
('.add-btn').forEach(button => {  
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
        : '₹30 Advance + COD';  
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
        ? 'Your ₹30 advance payment has been verified. Remaining balance is payable at delivery, subject to COD confirmation.'  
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
  
  if (!value.includes('@')) {  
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
  
      handler: async function(paymentResponse) {  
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
            'Payment verification could not be completed. Please contact support@free360.in. Order reference: ' +  
            order.orderId  
          ));  
        }  
      },  
  
      modal: {  
        ondismiss: function() {  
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
  
      razorpay.on('payment.failed', function() {  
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
  
// -------------------------------------  
// SUPPORTED BRANDS  
// -------------------------------------  
  
const phoneBrands = [  
  'Apple',  
  'Samsung',  
  'OnePlus',  
  'Vivo',  
  'Oppo',  
  'Google',  
  'Motorola',  
  'Realme',  
  'HMD',  
  'Infinix',  
  'Boltt',  
  'Tecno',  
  'AI+',  
  'Poco',  
  'Nothing',  
  'Lava',  
  'Mivi'  
];  
  
// -------------------------------------  
// PHONE MODELS DATABASE  
// -------------------------------------  
  
const phoneModelsByBrand = {  
  
  Apple: [  
    'iPhone 17 Pro Max',  
    'iPhone 17 Pro',  
    'iPhone 17',  
    'iPhone 17 Air',  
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
    'iPhone SE (2022)',  
    'iPhone SE (2020)'  
  ],  
  
  Samsung: [  
    'Galaxy S25 Ultra',  
    'Galaxy S25+',  
    'Galaxy S25',  
    'Galaxy S24 Ultra',  
    'Galaxy S24+',  
    'Galaxy S24',  
    'Galaxy S23 Ultra',  
    'Galaxy S23+',  
    'Galaxy S23',  
    'Galaxy S22 Ultra',  
    'Galaxy S22+',  
    'Galaxy S22',  
    'Galaxy S21 Ultra',  
    'Galaxy S21+',  
    'Galaxy S21',  
    'Galaxy S20 Ultra',  
    'Galaxy S20+',  
    'Galaxy S20',  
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
    'Galaxy A06',  
    'Galaxy A05',  
    'Galaxy M56',  
    'Galaxy M55',  
    'Galaxy M54',  
    'Galaxy M35',  
    'Galaxy M34',  
    'Galaxy M15',  
    'Galaxy F55',  
    'Galaxy F54',  
    'Galaxy F34',  
    'Galaxy F15'  
  ],  
  
  OnePlus: [  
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
    'OnePlus 9RT',  
    'OnePlus 8 Pro',  
    'OnePlus 8T',  
    'OnePlus 8',  
    'OnePlus Nord 5',  
    'OnePlus Nord 4',  
    'OnePlus Nord 3',  
    'OnePlus Nord 2T',  
    'OnePlus Nord CE5',  
    'OnePlus Nord CE4',  
    'OnePlus Nord CE4 Lite',  
    'OnePlus Nord CE3',  
    'OnePlus Nord CE 3 Lite',  
    'OnePlus Nord CE 2 Lite',  
    'OnePlus Nord CE 2'  
  ],  
  
  Vivo: [  
    'Vivo X200 Pro',  
    'Vivo X200',  
    'Vivo X100 Pro',  
    'Vivo X100',  
    'Vivo X90 Pro',  
    'Vivo X90',  
    'Vivo V50',  
    'Vivo V40 Pro',  
    'Vivo V40',  
    'Vivo V30 Pro',  
    'Vivo V30',  
    'Vivo V29 Pro',  
    'Vivo V29',  
    'Vivo V27 Pro',  
    'Vivo V27',  
    'Vivo V25 Pro',  
    'Vivo V25',  
    'Vivo T4',  
    'Vivo T3 Ultra',  
    'Vivo T3 Pro',  
    'Vivo T3',  
    'Vivo T2 Pro',  
    'Vivo T2',  
    'Vivo Y400',  
    'Vivo Y300',  
    'Vivo Y200',  
    'Vivo Y100',  
    'Vivo Y56',  
    'Vivo Y36',  
    'Vivo Y28',  
    'Vivo Y27',  
    'Vivo Y22',  
    'Vivo Y21'  
  ],  
  
  Oppo: [  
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
    'Oppo Reno 8 Pro',  
    'Oppo Reno 8',  
    'Oppo F29 Pro',  
    'Oppo F27 Pro+',  
    'Oppo F27',  
    'Oppo F25 Pro',  
    'Oppo F23',  
    'Oppo A5 Pro',  
    'Oppo A3 Pro',  
    'Oppo A3',  
    'Oppo A78',  
    'Oppo A58',  
    'Oppo A38',  
    'Oppo A18'  
  ],  
  
  Google: [  
    'Pixel 10 Pro XL',  
    'Pixel 10 Pro',  
    'Pixel 10',  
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
    'Pixel 5a',  
    'Pixel 4a'  
  ],  
  
  Motorola: [  
    'Motorola Edge 60 Pro',  
    'Motorola Edge 60 Fusion',  
    'Motorola Edge 60',  
    'Motorola Edge 50 Ultra',  
    'Motorola Edge 50 Pro',  
    'Motorola Edge 50 Fusion',  
    'Motorola Edge 50',  
    'Motorola Edge 40 Pro',  
    'Motorola Edge 40',  
    'Motorola Edge 30 Ultra',  
    'Motorola Edge 30',  
    'Motorola Razr 60 Ultra',  
    'Motorola Razr 60',  
    'Motorola Razr 50 Ultra',  
    'Motorola Razr 50',  
    'Moto G86',  
    'Moto G85',  
    'Moto G75',  
    'Moto G64',  
    'Moto G55',  
    'Moto G54',  
    'Moto G45',  
    'Moto G34',  
    'Moto G84',  
    'Moto G73',  
    'Moto G72',  
    'Moto G62',  
    'Moto G52',  
    'Moto G42',  
    'Moto G32'  
  ],  
  
  Realme: [  
    'Realme GT 7 Pro',  
    'Realme GT 7',  
    'Realme GT 6',  
    'Realme GT 6T',  
    'Realme GT 5 Pro',  
    'Realme GT 2 Pro',  
    'Realme 14 Pro+',  
    'Realme 14 Pro',  
    'Realme 14',  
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
    'Realme P3 Pro',  
    'Realme P3',  
    'Realme P2 Pro',  
    'Realme Narzo 70 Pro',  
    'Realme Narzo 70',  
    'Realme Narzo 60 Pro',  
    'Realme Narzo 60',  
    'Realme C75',  
    'Realme C67',  
    'Realme C65',  
    'Realme C55',  
    'Realme C53'  
  ],  
  
  HMD: [  
    'HMD Skyline',  
    'HMD Fusion',  
    'HMD Pulse Pro',  
    'HMD Pulse+',  
    'HMD Pulse'  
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
    'Infinix Hot 50 Pro',  
    'Infinix Hot 50',  
    'Infinix Hot 40 Pro',  
    'Infinix Hot 40',  
    'Infinix Smart 9',  
    'Infinix Smart 8'  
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
    'Tecno Spark 10'  
  ],  
  
  'AI+': [],  
  
  Poco: [  
    'Poco F7 Ultra',  
    'Poco F7 Pro',  
    'Poco F7',  
    'Poco F6',  
    'Poco F6 Pro',  
    'Poco F5',  
    'Poco F5 Pro',  
    'Poco F4',  
    'Poco X7 Pro',  
    'Poco X7',  
    'Poco X6 Pro',  
    'Poco X6',  
    'Poco X5 Pro',  
    'Poco X5',  
    'Poco X4 Pro',  
    'Poco M7 Pro',  
    'Poco M7',  
    'Poco M6 Pro',  
    'Poco M6',  
    'Poco M5',  
    'Poco C75',  
    'Poco C65',  
    'Poco C55'  
  ],  
  
  Nothing: [  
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
    'Lava Agni 3',  
    'Lava Agni 2',  
    'Lava Agni 5G',  
    'Lava Blaze Curve 5G',  
    'Lava Blaze X',  
    'Lava Blaze 5G',  
    'Lava Blaze 2',  
    'Lava Storm 5G',  
    'Lava Storm Play',  
    'Lava Yuva 5G',  
    'Lava Yuva 3',  
    'Lava O2'  
  ],  
  
  Mivi: []  
  
};  
  
// -------------------------------------  
// CREATE / FIND DATALISTS  
// -------------------------------------  
  
function getOrCreateDatalist(id) {  
  let list = document.getElementById(id);  
  
  if (!list) {  
    list = document.createElement('datalist');  
    list.id = id;  
    document.body.appendChild(list);  
  }  
  
  return list;  
}  
  
const phoneBrandOptions = getOrCreateDatalist(  
  'phoneBrandOptions'  
);  
  
const phoneModelOptions = getOrCreateDatalist(  
  'phoneModelOptions'  
);  
  
// -------------------------------------  
// POPULATE BRAND SUGGESTIONS  
// -------------------------------------  
  
function updateBrandSuggestions() {  
  if (!phoneBrandOptions) return;  
  
  phoneBrandOptions.innerHTML = phoneBrands  
    .map(brand =>  
      `<option value="${escapeHTML(brand)}">`  
    )  
    .join('');  
}  
  
// -------------------------------------  
// FIND EXACT BRAND  
// -------------------------------------  
  
function getSelectedBrand(value) {  
  const entered = String(value || '').trim().toLowerCase();  
  
  if (!entered) return null;  
  
  return phoneBrands.find(  
    brand => brand.toLowerCase() === entered  
  ) || null;  
}  
  
// -------------------------------------  
// UPDATE MODEL SUGGESTIONS  
// -------------------------------------  
  
function updateModelSuggestions(brand) {  
  if (!phoneModelOptions) return;  
  
  const models = phoneModelsByBrand[brand] || [];  
  
  phoneModelOptions.innerHTML = models  
    .map(model =>  
      `<option value="${escapeHTML(model)}">`  
    )  
    .join('');  
}  
  
// -------------------------------------  
// RESET MODEL FIELD  
// -------------------------------------  
  
function resetModelField() {  
  if (!phoneModel) return;  
  
  phoneModel.value = '';  
  phoneModel.disabled = true;  
  
  phoneModel.placeholder = 'Select brand first';  
  
  if (phoneModelOptions) {  
    phoneModelOptions.innerHTML = '';  
  }  
}  
  
// -------------------------------------  
// ENABLE MODEL FIELD  
// -------------------------------------  
  
function enableModelField(brand) {  
  if (!phoneModel) return;  
  
  updateModelSuggestions(brand);  
  
  phoneModel.disabled = false;  
  
  phoneModel.placeholder = 'Search or enter your phone model';  
}  
  
// -------------------------------------  
// BRAND INPUT EVENTS  
// -------------------------------------  
  
let previousBrand = '';  
  
function handleBrandInput() {  
  if (!phoneBrand || !phoneModel) return;  
  
  const selectedBrand = getSelectedBrand(phoneBrand.value);  
  
  if (!selectedBrand) {  
    previousBrand = '';  
  
    resetModelField();  
  
    if (deviceMessage) {  
      deviceMessage.textContent = '';  
    }  
  
    return;  
  }  
  
  if (selectedBrand !== previousBrand) {  
    previousBrand = selectedBrand;  
  
    resetModelField();  
    enableModelField(selectedBrand);  
  }  
}  
  
phoneBrand?.addEventListener('input', handleBrandInput);  
  
phoneBrand?.addEventListener('change', handleBrandInput);  
  
// -------------------------------------  
// MODEL INPUT EVENTS  
// -------------------------------------  
  
phoneModel?.addEventListener('input', () => {  
  if (!deviceMessage) return;  
  
  deviceMessage.textContent = '';  
});  
  
// -------------------------------------  
// DEVICE FINDER SUBMISSION  
// -------------------------------------  
  
deviceFinder?.addEventListener('submit', event => {  
  event.preventDefault();  
  
  const selectedBrand = getSelectedBrand(  
    phoneBrand?.value  
  );  
  
  const selectedModel = String(  
    phoneModel?.value || ''  
  ).trim();  
  
  if (!selectedBrand) {  
    if (deviceMessage) {  
      deviceMessage.textContent =  
        'Please select a valid phone brand from the suggestions.';  
    }  
  
    phoneBrand?.focus();  
  
    return;  
  }  
  
  if (!selectedModel) {  
    if (deviceMessage) {  
      deviceMessage.textContent =  
        'Please enter or select your phone model.';  
    }  
  
    phoneModel?.focus();  
  
    return;  
  }  
  
  if (deviceMessage) {  
    deviceMessage.textContent =  
      `Selected device: ${selectedBrand} ${selectedModel}. Please confirm your phone model before ordering.`;  
  }  
});  
  
// -------------------------------------  
// INITIALIZE DEVICE FINDER  
// -------------------------------------  
  
function initializeDeviceFinder() {  
  if (!phoneBrand || !phoneModel) return;  
  
  phoneBrand.setAttribute('list', 'phoneBrandOptions');  
  
  phoneModel.setAttribute('list', 'phoneModelOptions');  
  
  phoneBrand.setAttribute(  
    'autocomplete',  
    'off'  
  );  
  
  phoneModel.setAttribute(  
    'autocomplete',  
    'off'  
  );  
  
  updateBrandSuggestions();  
  
  const initialBrand = getSelectedBrand(  
    phoneBrand.value  
  );  
  
  if (initialBrand) {  
    previousBrand = initialBrand;  
  
    enableModelField(initialBrand);  
  } else {  
    resetModelField();  
  }  
}  
  
// =====================================  
// INITIAL RENDER  
// =====================================  
  
renderCart();  
updateCitySuggestions();  
initializeDeviceFinder();
\]
