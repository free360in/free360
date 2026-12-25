/* FREE360 shared defaults: offers below product pricing and reviews site-wide. */
(function () {
  const page = location.pathname.split("/").pop().toLowerCase();
  if (page === "contact.html" || page === "privacy-policy.html") return;

  const footer = document.querySelector("footer");
  if (!footer || document.querySelector("[data-free360-defaults]")) return;

  const make = (tag, className, html) => {
    const el = document.createElement(tag);
    el.className = className;
    el.innerHTML = html;
    return el;
  };

  const offers = make("section", "default-site-section default-offers", `
    <span class="default-site-kicker">BUNDLE &amp; FREE GIFT OFFERS</span>
    <h2>Save more on every order</h2>
    <div class="default-offer-grid">
      <article class="default-offer-card">
        <strong>Buy 2 Cases, Get 1 Free</strong>
        <p>Add eligible cases to your cart and apply the offer code at checkout.</p>
        <span class="default-offer-code">CODE: B2G1</span>
      </article>
      <article class="default-offer-card">
        <strong>5 Items at ₹999</strong>
        <p>Mix eligible cases or accessories and unlock the bundle price automatically.</p>
        <span class="default-offer-code">CODE: COCO999</span>
      </article>
      <article class="default-offer-card">
        <strong>Free Gift on ₹399+</strong>
        <p>Eligible orders receive a complimentary 2-in-1 keychain stand while stocks last.</p>
        <span class="default-offer-code">FREE GIFT</span>
      </article>
    </div>
  `);

  const reviews = make("section", "default-site-section default-reviews", `
    <span class="default-site-kicker">CUSTOMER REVIEWS</span>
    <h2>Loved by FREE360 customers</h2>
    <div class="default-review-grid">
      <article class="default-review-card">
        <div class="default-stars" aria-label="5 out of 5 stars">★★★★★</div>
        <strong>Premium feel and strong grip</strong>
        <p>The case feels solid, fits well and gives the phone a clean protected look.</p>
        <div class="default-review-meta">Verified customer</div>
      </article>
      <article class="default-review-card">
        <div class="default-stars" aria-label="5 out of 5 stars">★★★★★</div>
        <strong>Fast support</strong>
        <p>Compatibility help was clear and the order updates were easy to follow.</p>
        <div class="default-review-meta">Verified customer</div>
      </article>
      <article class="default-review-card">
        <div class="default-stars" aria-label="4 out of 5 stars">★★★★☆</div>
        <strong>Good value bundle</strong>
        <p>The bundle offer made it easier to order a case and accessories together.</p>
        <div class="default-review-meta">Verified customer</div>
      </article>
    </div>
  `);
  offers.dataset.free360Defaults = "offers";
  reviews.dataset.free360Defaults = "reviews";

  const productGrid = document.querySelector(".product-grid");
  if (productGrid) productGrid.insertAdjacentElement("afterend", offers);
  else footer.insertAdjacentElement("beforebegin", offers);
  footer.insertAdjacentElement("beforebegin", reviews);
})();
