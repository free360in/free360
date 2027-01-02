'use strict';

// FREE360 Bangalore-first delivery options.
// This is a customer-facing estimate. The payment API independently validates
// address eligibility, selling prices, discounts and the Razorpay amount.
(() => {
  const form = document.getElementById('checkoutForm');
  const select = document.getElementById('deliveryModeSelect');
  const hint = document.getElementById('bengaluruOfferHint');
  const summary = document.getElementById('bengaluruOrderEstimate');
  const modal = document.getElementById('checkoutModal');
  if (!form || !select || !hint || !summary) return;

  const options = [
    { value: 'standard', label: 'Standard Home Delivery' },
    { value: 'pickup', label: 'Bengaluru Store Pickup — Extra 20% Off' },
    { value: 'instant', label: 'Bengaluru Instant Delivery — Extra 7% Off + ₹100 Flat' }
  ];

  function isBengaluru() {
    const city = (form.elements.namedItem('city')?.value || '')
      .trim().toLowerCase().replace(/\s+/g, ' ');
    const state = (form.elements.namedItem('state')?.value || '')
      .trim().toLowerCase();
    const pin = (form.elements.namedItem('pincode')?.value || '').trim();
    return ['bengaluru', 'bangalore'].includes(city) &&
      ['karnataka', 'ka'].includes(state) && /^560\d{3}$/.test(pin);
  }

  function updateDeliveryOptions() {
    const eligible = isBengaluru();
    const prior = select.value || 'standard';
    const choices = eligible ? options : options.slice(0, 1);

    select.replaceChildren(...choices.map(choice => {
      const option = document.createElement('option');
      option.value = choice.value;
      option.textContent = choice.label;
      return option;
    }));
    select.value = choices.some(c => c.value === prior) ? prior : 'standard';

    hint.textContent = eligible
      ? 'Bengaluru offer unlocked! Pickup saves 20%; standard or instant delivery saves 7%. Instant delivery is a flat ₹100 extra per order. Store pickup address will be confirmed after ordering. Launch offer and local savings do not stack.'
      : 'Enter your Bengaluru city, Karnataka state and eligible PIN to unlock local discounts and store pickup. All-India standard delivery remains available.';

    // The original cart is the only source for displayed basket values.
    // Final price is recomputed from the trusted backend product catalog.
    const subtotalRupees = typeof cartSubtotal === 'function'
      ? cartSubtotal() : 0;
    if (!Number.isFinite(subtotalRupees) || subtotalRupees <= 0) {
      summary.textContent = '';
      return;
    }

    const subtotalPaise = Math.round(subtotalRupees * 100);
    const mode = select.value;
    const localPct = eligible ? (mode === 'pickup' ? 20 : 7) : 0;
    const pct = Math.max(localPct, subtotalPaise >= 100000 ? 20 : 0);
    const discountPaise = Math.round(subtotalPaise * pct / 100);
    const shippingPaise = eligible && mode === 'instant' ? 10000 : 0;
    const totalPaise = subtotalPaise - discountPaise + shippingPaise;
    const rupees = amount => '₹' + (amount / 100).toLocaleString('en-IN', {
      minimumFractionDigits: 2, maximumFractionDigits: 2
    });
    summary.textContent = 'Items: ' + rupees(subtotalPaise) +
      ' · Offer saving: −' + rupees(discountPaise) +
      ' · Instant fee: ' + rupees(shippingPaise) +
      ' · Estimated total: ' + rupees(totalPaise);
  }

  form.addEventListener('input', updateDeliveryOptions);
  form.addEventListener('change', updateDeliveryOptions);
  select.addEventListener('change', updateDeliveryOptions);
  if (modal) {
    new MutationObserver(() => {
      if (!modal.hidden) {
        updateDeliveryOptions();
        // Saved-address restoration can populate fields asynchronously.
        setTimeout(updateDeliveryOptions, 500);
      }
    }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  }

  updateDeliveryOptions();
})();
