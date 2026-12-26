/* FREE360 shared Shopfront layout helper.
   New pages should be copied from templates/shopfront-page.html.
   This fallback keeps the common header/footer available if a page leaves
   either placeholder out. Pages can opt out with data-shopfront-custom. */
(function () {
  const custom = document.body && document.body.hasAttribute("data-shopfront-custom");
  if (custom) return;

  const headerHTML = "<header class=\"site-header\" data-shopfront-header>\n  <a href=\"/\" class=\"brand\" aria-label=\"FREE360 home\">FREE360</a>\n  <nav class=\"site-nav\" aria-label=\"Main navigation\">\n    <a href=\"/\">Home</a>\n    <a href=\"/shop\">Shop</a>\n    <a href=\"/brands.html\">Brands</a>\n    <a href=\"/about.html\">About</a>\n    <a href=\"/contact.html\">Contact</a>\n    <a href=\"/privacy-policy.html\">Privacy Policy</a>\n    <details class=\"profile-menu\">\n      <summary>Profile</summary>\n      <div class=\"profile-menu-panel\">\n        <a href=\"/cart.html\">Cart</a>\n        <a href=\"/login.html\">Login</a>\n        <a href=\"/dashboard.html\">Dashboard</a>\n        <a href=\"/track-order.html\">Track order</a>\n      </div>\n    </details>\n  </nav>\n</header>";
  const footerHTML = "<footer class=\"site-footer\" data-shopfront-footer>\n  <div class=\"shell\">\n    <div class=\"footer-top\">\n      <div class=\"footer-brand\">\n        <a class=\"brand\" href=\"/\">FREE360</a>\n        <p>Make every angle yours. FREE360 is operated by Mobile Access.</p>\n      </div>\n      <div class=\"footer-col\">\n        <h4>Shop</h4>\n        <ul>\n          <li><a href=\"/shop\">Shop cases</a></li>\n          <li><a href=\"/#find-device\">Find your phone</a></li>\n          <li><a href=\"/brands.html\">Browse brands</a></li>\n        </ul>\n      </div>\n      <div class=\"footer-col\">\n        <h4>Help</h4>\n        <ul>\n          <li><a href=\"/track-order.html\">Track order</a></li>\n          <li><a href=\"/contact.html\">Contact</a></li>\n          <li><a href=\"mailto:support@free360.in\">support@free360.in</a></li>\n        </ul>\n      </div>\n      <div class=\"footer-col\">\n        <h4>Company</h4>\n        <ul>\n          <li><a href=\"/about.html\">About us</a></li>\n          <li><a href=\"/privacy-policy.html\">Privacy policy</a></li>\n          <li><a href=\"/login.html\">Login</a></li>\n        </ul>\n      </div>\n    </div>\n    <div class=\"footer-bottom\">© 2026 FREE360. All rights reserved.</div>\n  </div>\n</footer>";

  if (!document.querySelector("[data-shopfront-header]")) {
    document.body.insertAdjacentHTML("afterbegin", headerHTML);
  }

  if (!document.querySelector("[data-shopfront-footer]")) {
    document.body.insertAdjacentHTML("beforeend", footerHTML);
  }
})();
