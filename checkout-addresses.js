(() => {
  const endpoint = '/api/auth/addresses';

  const form = document.querySelector('#checkoutForm');
  const box = document.querySelector('#savedAddressBox');
  const list = document.querySelector('#savedAddressList');
  const message = document.querySelector('#checkoutMessage');

  if (!form || !box || !list) return;

  const fields = [
    'fullName',
    'phone',
    'houseFlat',
    'area',
    'landmark',
    'state',
    'city',
    'pincode'
  ];

  function getInput(name) {
    const fieldName = name === 'fullName' ? 'name' : name;
    return form.querySelector(`[name="${fieldName}"]`);
  }

  function showMessage(text, state = 'info') {
    if (!message) return;

    message.textContent = text;
    message.dataset.state = state;
  }

  function fillAddress(address) {
    fields.forEach(name => {
      const field = getInput(name);

      if (field) {
        field.value = address[name] || '';
      }
    });

    box.hidden = false;

    showMessage(
      'Saved delivery address selected.',
      'success'
    );
  }

  async function loadAddresses() {
    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json'
        },
        cache: 'no-store'
      });

      if (!response.ok) return;

      const data = await response.json();

      const addresses = Array.isArray(data.addresses)
        ? data.addresses
        : [];

      list.replaceChildren();

      addresses.forEach(address => {
        const button = document.createElement('button');

        button.type = 'button';
        button.className = 'saved-address-choice';

        button.textContent = [
          address.fullName,
          address.houseFlat,
          address.area,
          address.city,
          address.state,
          address.pincode
        ]
          .filter(Boolean)
          .join(' — ');

        button.addEventListener(
          'click',
          () => fillAddress(address)
        );

        list.append(button);
      });

      box.hidden = addresses.length === 0;

    } catch {
      box.hidden = true;
    }
  }

  document
    .querySelector('#saveAddressButton')
    ?.addEventListener('click', async () => {

      const body = {
        action: 'add',

        fullName:
          getInput('fullName')?.value.trim() || '',

        phone:
          getInput('phone')?.value.trim() || '',

        houseFlat:
          getInput('houseFlat')?.value.trim() || '',

        area:
          getInput('area')?.value.trim() || '',

        landmark:
          getInput('landmark')?.value.trim() || '',

        state:
          getInput('state')?.value.trim() || '',

        city:
          getInput('city')?.value.trim() || '',

        pincode:
          getInput('pincode')?.value.trim() || '',

        isDefault: true
      };

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify(body)
        });

        const data = await response
          .json()
          .catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.error ||
            'Address could not be saved.'
          );
        }

        showMessage(
          'Address saved to your account.',
          'success'
        );

        await loadAddresses();

      } catch (error) {
        showMessage(
          error.message ||
          'Address could not be saved.',
          'error'
        );
      }
    });

  document
    .querySelector('#checkout')
    ?.addEventListener('click', () => {
      window.setTimeout(
        loadAddresses,
        700
      );
    });

})();
