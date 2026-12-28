'use strict';

// Preserve the phone selection while navigating between product pages.
if (typeof selectedDevice === 'string' && selectedDevice) {
  const selected = document.getElementById('selectedDevice');
  const name = document.getElementById('selectedDeviceName');
  const search = document.getElementById('universalSearch');
  const clear = document.getElementById('searchClear');
  if (selected && name) {
    name.textContent = selectedDevice + ' — compatibility not yet verified';
    selected.hidden = false;
  }
  if (search) search.value = selectedDevice;
  if (clear) clear.hidden = false;
}

// The product scripts use the hidden attribute. This adapter only keeps
// the Shopfront accessibility state in sync.
for (const id of ['claimModal', 'checkoutModal']) {
  const modal = document.getElementById(id);
  if (!modal) continue;
  const update = () => {
    modal.classList.toggle('is-open', !modal.hidden);
    modal.setAttribute('aria-hidden', String(modal.hidden));
  };
  new MutationObserver(update).observe(modal, {
    attributes: true,
    attributeFilter: ['hidden']
  });
  update();
}

// Search and model buttons are built by the existing FREE360 script.
for (const id of ['searchResults', 'recentDeviceList', 'modelGrid']) {
  const container = document.getElementById(id);
  if (!container) continue;
  const update = () => {
    container.querySelectorAll('button').forEach(button => {
      button.classList.remove('m-1');
      button.classList.add('chip');
    });
  };
  new MutationObserver(update).observe(container, { childList: true });
  update();
}

const cartItems = document.getElementById('cartItems');
if (cartItems) {
  const update = () => {
    cartItems.querySelectorAll('.cart-row').forEach(row => {
      row.classList.remove('d-flex', 'justify-content-between', 'gap-3', 'border-bottom', 'py-3');
      row.classList.add('shopfront-cart-row');
    });
    cartItems.querySelectorAll('.quantity-controls button, .remove-btn').forEach(button => {
      button.classList.add('chip');
    });
  };
  new MutationObserver(update).observe(cartItems, { childList: true });
  update();
}
