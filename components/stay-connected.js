/* FREE360 reusable Stay Connected footer block.
   Usage: <free360-stay-connected></free360-stay-connected>
   Edit the heading and URLs here once for all instances.
   Social accounts without verified profile URLs stay non-clickable. */
(function () {
  'use strict';
  if (customElements.get('free360-stay-connected')) return;
  class Free360StayConnected extends HTMLElement {
    connectedCallback() {
      if (this.dataset.rendered === 'true') return;
      this.dataset.rendered = 'true';
      this.classList.add('free360-footer-social','free360-stay-connected');
      this.setAttribute('aria-label', 'Stay connected with FREE360');
      this.innerHTML = `
        <div class="free360-stay-connected-copy">
          <p class="free360-stay-connected-heading">
            <svg class="free360-offer-decor" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="18" height="12" rx="2"/><path d="M2 9h20M12 9v12M12 9H7.5A2.5 2.5 0 0 1 5 6.5C5 4.6 7 4 8.1 4.8L12 9Zm0 0h4.5A2.5 2.5 0 0 0 19 6.5c0-1.9-2-2.5-3.1-1.7L12 9Z"/></svg>
            <span>EXCLUSIVE OFFERS</span>
            <svg class="free360-offer-decor" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9L12 3ZM20 18l.8 2.2L23 21l-2.2.8L20 24l-.8-2.2L17 21l2.2-.8L20 18Z"/></svg>
          </p>
          <p class="free360-stay-connected-subheading">New Designs &amp; Latest Updates — Follow Us!</p>
        </div>
        <div class="free360-stay-connected-icons" aria-label="FREE360 social media">
            <a class="free360-social-icon free360-social-whatsapp" href="https://wa.me/918660531550?text=Hi%20FREE360%2C%20I%20have%20a%20query." target="_blank" rel="noopener noreferrer" aria-label="WhatsApp FREE360">
              <svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#fff" d="M16 3.2C9 3.2 3.3 8.8 3.3 15.8c0 2.2.6 4.4 1.7 6.3L3.3 29l7-1.8c1.8 1 3.8 1.5 5.9 1.5 7 0 12.7-5.7 12.7-12.7C28.9 8.9 23.1 3.2 16 3.2Zm0 23.2a10.5 10.5 0 0 1-5.4-1.5l-.4-.3-4.1 1.1 1.1-4-.3-.4a10.4 10.4 0 1 1 9.1 5.1Zm5.8-7.7c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2s-.8 1-1 1.2c-.2.2-.4.3-.7.1a8.6 8.6 0 0 1-4.2-3.7c-.2-.3 0-.5.1-.7l.5-.6.3-.5c.1-.2 0-.5 0-.7l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.2-1.2 2.9s1.2 3.3 1.4 3.5c.2.2 2.4 3.7 5.8 5.1.8.4 1.4.6 1.9.7.8.2 1.6.2 2.2.1.7-.1 1.8-.7 2.1-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.2-.6-.4Z"/></svg>
            </a>
            <span class="free360-social-icon free360-social-instagram free360-social-pending" role="img" aria-label="Instagram icon — official profile link pending" title="Instagram profile link pending">
              <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="6.2" y="6.2" width="19.6" height="19.6" rx="6" fill="none" stroke="#fff" stroke-width="2.3"/><circle cx="16" cy="16" r="4.8" fill="none" stroke="#fff" stroke-width="2.3"/><circle cx="22.6" cy="9.6" r="1.5" fill="#fff"/></svg>
            </span>
            <span class="free360-social-icon free360-social-facebook free360-social-pending" role="img" aria-label="Facebook icon — official page link pending" title="Facebook page link pending">
              <svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#fff" d="M19 28V17.6h3.5l.5-4.1h-4V11c0-1.2.3-2 2-2h2.2V5.4c-.4-.1-1.8-.2-3.3-.2-3.4 0-5.7 2.1-5.7 5.9v2.4h-3.6v4.1h3.6V28H19Z"/></svg>
            </span>
            <span class="free360-social-icon free360-social-youtube free360-social-pending" role="img" aria-label="YouTube icon — official channel link pending" title="YouTube channel link pending">
              <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="8" width="24" height="16" rx="5" fill="#fff"/><path d="m14 12 7 4-7 4z" fill="#ff0033"/></svg>
            </span>
        </div>`;
    }
  }
  customElements.define('free360-stay-connected', Free360StayConnected);
})();
