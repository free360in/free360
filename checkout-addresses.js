(() => {
  'use strict';

  const endpoint = '/api/auth/addresses';

  function initAddressSystem() {
    const form = document.querySelector('#checkoutForm');
    const box = document.querySelector('#savedAddressBox');
    const list = document.querySelector('#savedAddressList');
    const message = document.querySelector('#checkoutMessage');
    const saveButton = document.querySelector('#saveAddressButton');
    const useButton = document.querySelector('#useSavedAddress');
    const addButton = document.querySelector('#addNewAddress');

    if (!form || !box || !list) {
      return;
    }

    const fieldNames = [
      'name',
      'phone',
      'houseFlat',
      'area',
      'landmark',
      'state',
      'city',
      'pincode'
    ];

    function input(name) {
      return form.querySelector(`[name="${name}"]`);
    }

    function showMessage(text, state = 'info') {
      if (!message) return;

      message.textContent = text;
      message.dataset.state = state;
      message.className = state;
    }

    function clearFields() {
      fieldNames.forEach(name => {
        const field = input(name);

        if (field) {
          field.value = '';
        }
      });

      const advance = input('advance');

      if (advance) {
        advance.value = '30';
      }
    }

    function fillAddress(address) {
      const values = {
        name: address.fullName,
        phone: address.phone,
        houseFlat: address.houseFlat,
        area: address.area,
        landmark: address.landmark,
        state: address.state,
        city: address.city,
        pincode: address.pincode
      };

      Object.entries(values).forEach(([name, value]) => {
        const field = input(name);

        if (field) {
          field.value = value || '';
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
          credentials: 'include',
          headers: {
            Accept: 'application/json'
          },
          cache: 'no-store'
        });

        const data = await response
          .json()
          .catch(() => ({}));

        if (!response.ok) {
          if (response.status === 401) {
            box.hidden = false;
            list.replaceChildren();
            showMessage(
              'Please login first to use saved addresses.',
              'error'
            );
            return;
          }

          throw new Error(
            data.error || 'Saved addresses could not be loaded.'
          );
        }

        const addresses = Array.isArray(data.addresses)
          ? data.addresses
          : [];

        list.replaceChildren();

        if (!addresses.length) {
          box.hidden = false;

          const empty = document.createElement('p');
          empty.textContent =
            'No saved address yet. Fill the form and tap Save Address.';
          list.append(empty);

          return;
        }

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

          button.addEventListener('click', () => {
            fillAddress(address);
          });

          list.append(button);
        });

        box.hidden = false;

      } catch (error) {
        box.hidden = false;
        list.replaceChildren();

        showMessage(
          error.message ||
          'Saved addresses could not be loaded.',
          'error'
        );
      }
    }

    saveButton?.addEventListener('click', async () => {
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const body = {
        action: 'add',
        fullName: input('name')?.value.trim() || '',
        phone: input('phone')?.value.trim() || '',
        houseFlat: input('houseFlat')?.value.trim() || '',
        area: input('area')?.value.trim() || '',
        landmark: input('landmark')?.value.trim() || '',
        state: input('state')?.value.trim() || '',
        city: input('city')?.value.trim() || '',
        pincode: input('pincode')?.value.trim() || '',
        isDefault: true
      };

      saveButton.disabled = true;
      showMessage('Saving address...', 'info');

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          credentials: 'include',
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
      } finally {
        saveButton.disabled = false;
      }
    });

    useButton?.addEventListener('click', () => {
      const firstAddress =
        list.querySelector('.saved-address-choice');

      if (firstAddress) {
        firstAddress.click();
      } else {
        showMessage(
          'No saved address found.',
          'error'
        );
      }
    });

    addButton?.addEventListener('click', () => {
      clearFields();

      showMessage(
        'Enter a new delivery address.',
        'info'
      );

      input('name')?.focus();
    });

    document
      .querySelector('#checkout')
      ?.addEventListener('click', () => {
        window.setTimeout(loadAddresses, 700);
      });

    loadAddresses();
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      initAddressSystem,
      { once: true }
    );
  } else {
    initAddressSystem();
  }
})();
