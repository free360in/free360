document.addEventListener('click', event => {
  if (!event.target.closest('#saveAddressButton')) return;

  const form = document.querySelector('#checkoutForm');
  if (!form) return;

  const saved = {};

  [
    'phone',
    'houseFlat',
    'area',
    'landmark',
    'state',
    'city',
    'pincode'
  ].forEach(name => {
    const input = form.querySelector(`[name="${name}"]`);
    if (input) saved[name] = input.value.trim();
  });

  localStorage.setItem(
    'free360_saved_checkout_address',
    JSON.stringify(saved)
  );

  const box = document.querySelector('#savedAddressBox');
  const text = document.querySelector('#savedAddressText');

  if (box && text) {
    text.textContent = [
      saved.houseFlat,
      saved.area,
      saved.landmark,
      saved.city,
      saved.state,
      saved.pincode
    ].filter(Boolean).join(', ');

    box.hidden = false;
  }

  const message = document.querySelector('#checkoutMessage');

  if (message) {
    message.textContent =
      'Delivery address saved successfully.';

    message.dataset.state = 'success';
  }
});
