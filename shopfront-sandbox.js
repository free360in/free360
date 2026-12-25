'use strict';

// Isolated preview only: never send test orders, claims or addresses to an API.
sessionStorage.setItem('free360_claim_popup_seen', '1');
const previewFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) {
    return previewFetch(input, init);
  }
  let data = { success: true };
  if (url.pathname === '/api/auth/me') {
    data = location.pathname.includes('shopfront-preview-login')
      ? { authenticated: false }
      : { authenticated: true, user: { id: 'preview-only', name: 'Preview Customer', fullName: 'Preview Customer', email: 'preview@example.com', phone: '9876543210' } };
  } else if (url.pathname === '/api/auth/addresses') {
    data = { addresses: [] };
  } else if (url.pathname === '/api/payment/create-order') {
    try {
      const request = JSON.parse(init?.body || '{}');
      window.__previewOrderCheck = {
        phoneModel: request.customer?.phoneModel || '',
        deliveryMode: request.deliveryMode || '',
        items: request.items || []
      };
    } catch {}
    data = { keyId: 'rzp_test_preview', razorpayOrderId: 'order_preview', orderId: 'FREE360-PREVIEW', amount: 3000 };
  }
  return Promise.resolve(new Response(JSON.stringify(data), {
    status: 200, headers: { 'Content-Type': 'application/json' }
  }));
};
window.Razorpay = function (options) {
  this.open = () => {
    alert('Preview only: no order or payment has been made.');
    options.modal?.ondismiss?.();
  };
  this.on = () => {};
};
window.openMobileSignupOTP = (onSuccess, onError) => {
  if (onError) onError('Mobile verification is unavailable in this preview.');
};
