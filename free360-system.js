/* FREE360 Bold Offer system loader. */
/* Independent shared shell and theme system. */
(function(){
  'use strict';
  var body=document.body;
  if(!body)return;
  body.classList.add('free360-shared-page');
  body.classList.add('free360-menu-page');

  /* Keep the checkout route from briefly painting the home page before auth/modal resolution. */
  var checkoutRoutePending=/[?&]checkout=1(?:&|$)/.test(location.search);
  if(checkoutRoutePending){
    document.documentElement.classList.add('checkout-route-pending');
    var checkoutRouteStyle=document.createElement('style');
    checkoutRouteStyle.setAttribute('data-free360-checkout-route','1');
    checkoutRouteStyle.textContent='html.checkout-route-pending body>*{visibility:visible!important}html.checkout-route-pending #free360CheckoutRouteLoading{display:none!important}';
    document.head.appendChild(checkoutRouteStyle);
    var checkoutRouteLoading=document.createElement('div');
    checkoutRouteLoading.id='free360CheckoutRouteLoading';
    checkoutRouteLoading.textContent='Opening secure checkout…';
    document.body.appendChild(checkoutRouteLoading);
  }

  var normalizedPath=location.pathname.replace(/\/+$/,'').replace(/\.html$/,'')||'/';
  var isHomePage = body.classList.contains('home-page') || normalizedPath==='/' || normalizedPath==='/index';
  /* Non-home navigation must always start at the top. The shared shell is injected asynchronously;
   * without this guard, browser history restoration and scroll anchoring can preserve a stale
   * offset while the header/footer are being inserted. Home keeps its existing behavior. */
  var shouldResetNonHomeScroll=!isHomePage && !location.hash;
  function resetNonHomeScroll(){
    if(!shouldResetNonHomeScroll)return;
    window.scrollTo(0,0);
  }
  if(!isHomePage){
    if('scrollRestoration' in history)history.scrollRestoration='manual';
    document.documentElement.style.overflowAnchor='none';
    body.style.overflowAnchor='none';
    resetNonHomeScroll();
    window.addEventListener('pageshow',resetNonHomeScroll);
    window.addEventListener('load',resetNonHomeScroll);
  }
  var corePageSlugs=['/about','/contact','/login','/dashboard','/cart','/track-order','/privacy-policy','/shipping-policy','/refund-policy'];
  // The homepage has its own Bold Offer shell and must not receive core-page overrides.
  var isCorePage=!isHomePage && corePageSlugs.indexOf(normalizedPath)!==-1;
  if(isCorePage){
    body.classList.remove('shopfront-core-page');
    body.classList.add('free360-core-page');
    var coreGuard=document.createElement('style');
    coreGuard.setAttribute('data-free360-core-guard','1');
    coreGuard.textContent='body.free360-core-page>header:not([data-free360-shared-header]),body.free360-core-page main>header:not([data-free360-shared-header]),body.free360-core-page>footer:not([data-free360-shared-footer]),body.free360-core-page main>footer:not([data-free360-shared-footer]),body.free360-core-page .announce{display:none!important}';
    document.head.appendChild(coreGuard);
    var footerVisibilityGuard=document.createElement('style');
    footerVisibilityGuard.setAttribute('data-free360-footer-visibility','1');
    footerVisibilityGuard.textContent='body.free360-core-page>footer[data-free360-shared-footer].f360r{display:block!important;visibility:visible!important;opacity:1!important}';
    document.head.appendChild(footerVisibilityGuard);
  }
  if (/(?:^|\/)[^/]+-test(?:\.html)?\/?$/i.test(location.pathname)) {
    body.classList.add('free360-test-page');
  }

  function removeLegacyThemeLayers(){
    if(isHomePage)return;
        var legacyThemeFiles=/(?:^|\/)(?:styles|brand-pages|free360-theme|site-layout-fix|shopfront-theme|soft-navy-mint|contact-theme|site-defaults|style)\.css(?:[?#]|$)|(?:^|\/)css\/(?:vendor\/bootstrap\.min|style)\.css(?:[?#]|$)/i;
    Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"][href]'),function(link){
      var href=link.getAttribute('href')||'';
      if(!/\/free360-base\.css(?:[?#]|$)/i.test(href) && legacyThemeFiles.test(href))link.remove();
    });
  }
  removeLegacyThemeLayers();

  function ensureStyle(href){
    var found=Array.prototype.some.call(document.querySelectorAll('link[rel="stylesheet"]'),function(link){
      return link.href===new URL(href,location.href).href;
    });
    if(found)return;
    var link=document.createElement('link');
    link.rel='stylesheet';
    link.href=href;
    link.dataset.free360LayoutStyle='1';
    document.head.appendChild(link);
  }
  ensureStyle('/free360-system.css?v=bold-offer-system-1');
  function setCanonicalStyle(pattern, href, beforeNode){
    var links=Array.prototype.filter.call(document.querySelectorAll('link[rel="stylesheet"][href]'),function(link){
      return pattern.test(link.getAttribute('href')||'');
    });
    if(links.length){
      links[0].href=href;
      for(var i=1;i<links.length;i++)links[i].remove();
      return;
    }
    var link=document.createElement('link');
    link.rel='stylesheet';
    link.href=href;
    link.dataset.free360LayoutStyle='1';
    if(beforeNode && beforeNode.parentNode)beforeNode.parentNode.insertBefore(link,beforeNode);
    else document.head.appendChild(link);
  }
  if(isCorePage){
    setCanonicalStyle(/\/free360-core-pages\.css(?:[?#]|$)/i,'/free360-core-pages.css?v=13');
  }
  var sharedStyle = document.querySelector('link[rel="stylesheet"][href*="/free360-layout.css"]');
  setCanonicalStyle(/\/(?:free360-base|shopfront-assets\/css\/style)\.css(?:[?#]|$)/i,'/free360-base.css?v=bold-offer-v2',sharedStyle);
  setCanonicalStyle(/\/(?:free360-layout|shared-layout)\.css(?:[?#]|$)/i,'/free360-layout.css?v=bold-offer-v2');
  setCanonicalStyle(/\/(?:free360-menu|main-menu)\.css(?:[?#]|$)/i,'/free360-menu.css?v=compact-nav-20270102');

  function findCanonicalStyle(pattern){
    var found=null;
    Array.prototype.some.call(document.querySelectorAll('link[rel="stylesheet"][href]'),function(link){
      if(pattern.test(link.getAttribute('href')||'')){
        found=link;
        return true;
      }
      return false;
    });
    return found;
  }

  function normalizeCanonicalCascade(){
    var theme=findCanonicalStyle(/\/free360-base\.css(?:[?#]|$)/i);
    var core=findCanonicalStyle(/\/free360-core-pages\.css(?:[?#]|$)/i);
    var shared=findCanonicalStyle(/\/free360-layout\.css(?:[?#]|$)/i);
    if(theme && shared)shared.parentNode.insertBefore(theme,core||shared);
    if(core && shared)shared.parentNode.insertBefore(core,shared);

    var tail=shared;
    [findCanonicalStyle(/\/profile-menu\.css(?:[?#]|$)/i),
     findCanonicalStyle(/\/category-search\.css(?:[?#]|$)/i),
     findCanonicalStyle(/\/components\/reference-footer\.css(?:[?#]|$)/i)]
      .forEach(function(style){
        if(style && tail && tail.parentNode){
          tail.parentNode.insertBefore(style,tail.nextSibling);
          tail=style;
        }
      });
  }

  // One cascade for every page: base theme -> core page rules -> shared shell -> menu/footer layers.
  normalizeCanonicalCascade();
  if (!document.querySelector('link[href*="local-fonts.css"]')) {
    ensureStyle('/assets/fonts/local-fonts.css?v=local-fonts-1');
  }
  setCanonicalStyle(/\/profile-menu\.css(?:[?#]|$)/i,'/profile-menu.css?v=global-4');
  setCanonicalStyle(/\/category-search\.css(?:[?#]|$)/i,'/category-search.css?v=global-3');
  setCanonicalStyle(/\/components\/reference-footer\.css(?:[?#]|$)/i,'/components/reference-footer.css?v=49-no-divider');

  /*
   * The shared header/footer are static markup. Cache them locally so a
   * navigation does not wait for two origin requests on every page load.
   * A background refresh keeps the cache current without blocking the shell.
   */
  var SHELL_CACHE_VERSION='2026-12-31-global-seller';

  function readShellCache(url){
    try{
      var stored=JSON.parse(localStorage.getItem(
        'free360-shell:'+SHELL_CACHE_VERSION+':'+url
      )||'null');
      if(stored && stored.version===SHELL_CACHE_VERSION &&
        typeof stored.markup==='string' && stored.markup){
        return stored.markup;
      }
    }catch(error){}
    return null;
  }

  function writeShellCache(url,markup){
    try{
      localStorage.setItem(
        'free360-shell:'+SHELL_CACHE_VERSION+':'+url,
        JSON.stringify({version:SHELL_CACHE_VERSION,markup:markup})
      );
    }catch(error){}
  }

  function fetchShellFromNetwork(url){
    return fetch(url,{credentials:'same-origin',cache:'force-cache'}).then(function(response){
      if(!response.ok)throw new Error('Unable to load '+url+' ('+response.status+')');
      return response.text();
    }).then(function(markup){
      writeShellCache(url,markup);
      return markup;
    });
  }

  function fetchText(url){
    var cached=readShellCache(url);
    var refresh=fetchShellFromNetwork(url).catch(function(error){
      if(cached)return cached;
      throw error;
    });

    if(cached){
      refresh.catch(function(error){
        console.warn('[FREE360 shared layout refresh]',error);
      });
      return Promise.resolve(cached);
    }

    return refresh;
  }
  function insertMarkup(markup, beforeNode){
    var range=document.createRange();
    range.selectNode(document.body);
    var fragment=range.createContextualFragment(markup);
    if(beforeNode && beforeNode.parentNode)beforeNode.parentNode.insertBefore(fragment,beforeNode);
    else document.body.appendChild(fragment);
  }
  function topLevelNode(node){
    var current=node;
    while(current && current.parentNode && current.parentNode!==document.body)current=current.parentNode;
    return current && current.parentNode===document.body ? current : null;
  }
  function loadScriptOnce(src){
    var absolute=new URL(src,location.href).href;
    var exists=Array.prototype.some.call(document.scripts,function(script){
      return script.src===absolute;
    });
    if(exists)return Promise.resolve();
    return new Promise(function(resolve,reject){
      var script=document.createElement('script');
      script.src=src;
      script.dataset.free360LayoutScript='1';
      script.onload=resolve;
      script.onerror=reject;
      document.body.appendChild(script);
    });
  }
  function removeLegacyHeader(){
    document.querySelectorAll('header').forEach(function(node){
      if (body.classList.contains('free360-test-page') && node.closest('main, .container')) return;
      node.remove();
    });
    document.querySelectorAll('.announce').forEach(function(node){node.remove();});
    document.querySelectorAll('#drawer,#drawerBackdrop').forEach(function(node){node.remove();});
  }
  function removeLegacyFooter(){
    document.querySelectorAll('footer').forEach(function(node){
      if (body.classList.contains('free360-test-page') && node.closest('main, .container')) return;
      node.remove();
    });
  }
  function initFooterGroups(){
    var groups=Array.prototype.slice.call(document.querySelectorAll('.f360r .f360r-group'));
    if(!groups.length)return;
    var media=window.matchMedia('(max-width:699px)');
    var update=function(){groups.forEach(function(group){group.open=!media.matches;});};
    update();
    if(media.addEventListener)media.addEventListener('change',update);
    else if(media.addListener)media.addListener(update);
  }
  function initBrandAndProductTrust(){
    var path=location.pathname.replace(/\\/g,'/').toLowerCase();
    if(path.indexOf('/brands')===0){
      if(!document.querySelector('.free360-brand-trust')){
        var brandTarget=document.querySelector('.brand-page-shell')||document.querySelector('.page-content')||document.querySelector('main');
        if(brandTarget){
          var brandNote=document.createElement('div');
          brandNote.className='free360-brand-trust';
          brandNote.setAttribute('role','note');
          brandNote.setAttribute('aria-label','FREE360 seller and complimentary skin information');
          brandNote.innerHTML='<strong>Sold by Mobile Access</strong><span class="free360-divider" aria-hidden="true">|</span><span class="seller-brand-accent">FREE360</span><span class="free360-divider" aria-hidden="true">|</span><span class="seller-brand-accent">HAMDANIT®</span>';
          brandTarget.insertBefore(brandNote,brandTarget.firstChild);
        }
      }
    }
    document.querySelectorAll('.product-grid .card-p-body').forEach(function(cardBody){
      if(cardBody.querySelector('.free360-card-seller'))return;
      var heading=cardBody.querySelector('h3');
      if(!heading)return;
      var seller=document.createElement('p');
      seller.className='free360-card-seller';
      seller.innerHTML='<strong>Sold by Mobile Access</strong><span>|</span>FREE360';
      var offer=document.createElement('p');
      offer.className='free360-card-offer';
      offer.textContent='Complimentary 360° phone skin included with eligible orders.';
      heading.insertAdjacentElement('afterend',seller);
      seller.insertAdjacentElement('afterend',offer);
    });
  }

  function initOfferOpening(){
    document.querySelectorAll('.f360r-offer,.drawer-offer').forEach(function(card){
      if(card.dataset.free360OfferBound)return;
      card.dataset.free360OfferBound='1';
      card.addEventListener('click',function(event){
        if(event.defaultPrevented || (event.button!==0 && event.button!==undefined) ||
          event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
        var href=card.href;
        if(!href)return;
        event.preventDefault();
        if(card.classList.contains('is-opening'))return;
        card.classList.add('is-opening');
        window.location.href=href;
      });
    });
  }

  /* Fallback delegated drawer binding. This keeps the home page responsive even if the
   * dynamically loaded Bold Offer bundle arrives after the first user tap. */
  function initSharedMobileMenuFallback(){
    if(document.documentElement.getAttribute('data-free360-menu-fallback')==='1')return;
    document.documentElement.setAttribute('data-free360-menu-fallback','1');
    function setOpen(open){
      var drawer=document.getElementById('drawer');
      var backdrop=document.getElementById('drawerBackdrop');
      var toggle=document.getElementById('navToggle');
      if(!drawer||!backdrop)return;
      drawer.classList.toggle('open',open);
      backdrop.classList.toggle('open',open);
      drawer.setAttribute('aria-hidden',open?'false':'true');
      if(toggle)toggle.setAttribute('aria-expanded',open?'true':'false');
      document.body.style.overflow=open?'hidden':'';
    }
    document.addEventListener('click',function(event){
      var target=event.target;
      if(!target||!target.closest)return;
      if(target.closest('#navToggle')){
        event.preventDefault();
        setOpen(true);
        return;
      }
      if(target.closest('#drawerClose')||target.closest('#drawerBackdrop')){
        event.preventDefault();
        setOpen(false);
        return;
      }
      if(target.closest('#drawer a'))setOpen(false);
    });
    document.addEventListener('keydown',function(event){
      if(event.key==='Escape')setOpen(false);
    });
  }

  /* Always rebuild the shared shell from the canonical Home components. */
  var hasCanonicalHeader=false;
  var hasCanonicalFooter=false;
  Promise.all([fetchText('/components/shared-header.html?v=neat-offer-5'),fetchText('/components/shared-footer.html?v=footer-wordmark-3')])
    .then(function(parts){
      if(!hasCanonicalHeader){
        var main=document.querySelector('main') || document.querySelector('body > .container');
        var beforeNode=topLevelNode(main);
        removeLegacyHeader();

        // Never use a legacy header as the anchor after removing it. On the
        // dashboard that used to append the canonical header below the content.
        if(!beforeNode || !beforeNode.parentNode){
          beforeNode=Array.prototype.slice.call(document.body.children).find(function(node){
            return node.tagName!=='FOOTER';
          }) || null;
        }
        insertMarkup(parts[0],beforeNode);
        var canonicalHeader=document.querySelector('header[data-free360-shared-header]');
        if(canonicalHeader && canonicalHeader.parentNode===document.body){
          var skipLink=document.querySelector('body > .skip-link');
          var headerAnchor=skipLink && skipLink.nextSibling ? skipLink.nextSibling : document.body.firstChild;
          if(headerAnchor!==canonicalHeader)document.body.insertBefore(canonicalHeader,headerAnchor);
        }
        // Keep the one common launch banner immediately after the navigation header.
        var launchBanner=document.querySelector('.f360-launch-announcement');
        if(canonicalHeader&&launchBanner)canonicalHeader.insertAdjacentElement('afterend',launchBanner);
        initSharedMobileMenuFallback();
        hasCanonicalHeader=true;
      }
      if(!hasCanonicalFooter){
        removeLegacyFooter();
        insertMarkup(parts[1],null);
        hasCanonicalFooter=true;
      }
      resetNonHomeScroll();
      initFooterGroups();
      initBrandAndProductTrust();
      initOfferOpening();
        /* Restore the checkout shell for the cart -> index.html?checkout=1 route. */
  function ensureCheckoutRouteShell(){
    if(!/[?&]checkout=1(?:&|$)/.test(location.search) || document.getElementById('checkoutModal'))return;
    var wrap=document.createElement('div');
    wrap.innerHTML='<div id="checkoutModal" hidden aria-hidden="true" style="position:fixed;inset:0;z-index:9998;overflow:auto;background:rgba(20,20,20,.58);padding:18px 14px;font-family:inherit"><section style="max-width:620px;margin:3vh auto;background:#fffaf7;border:1px solid #f0ddd5;border-radius:24px;padding:22px;box-shadow:0 24px 70px rgba(22,22,22,.24)"><button id="checkoutClose" type="button" style="float:right;border:0;background:transparent;color:#171717;font-size:26px;cursor:pointer" aria-label="Close checkout">×</button><h2 style="margin:0;color:#171717;font-size:28px;line-height:1.15">Complete your order</h2><div style="width:52px;height:3px;background:#ff6245;border-radius:99px;margin:10px 0 12px"></div><p style="color:#6c625d;margin:8px 0 18px">Choose a saved delivery address or add a new one.</p><form id="checkoutForm"><input type="hidden" name="name"><input type="hidden" name="email"><input type="hidden" name="phone"><input type="hidden" name="houseFlat"><input type="hidden" name="area"><input type="hidden" name="landmark"><input type="hidden" name="city"><input type="hidden" name="state"><input type="hidden" name="pincode"><div id="savedAddressBox" hidden style="margin:14px 0 10px;padding:14px;border:1px solid #ead8d0;border-radius:16px;background:#fff"><div style="font-weight:800;color:#171717;margin-bottom:8px">Select a saved address</div><div id="savedAddressList"></div><button id="addNewAddress" type="button" style="width:100%;margin-top:10px;padding:12px;border:1px solid #ff6245;border-radius:12px;background:#fff;color:#d23e28;font-weight:800;cursor:pointer">＋ Add new address</button></div><div id="addressActionPanel" hidden style="margin:12px 0;padding:14px;border:1px solid #ead8d0;border-radius:16px;background:#fff"></div><div id="newAddressFields"><input data-address-field="name" placeholder="Full name" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="email" type="email" placeholder="Email address" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="phone" inputmode="numeric" placeholder="Mobile number" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="houseFlat" placeholder="House / flat" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="area" placeholder="Area / locality" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="landmark" placeholder="Landmark (optional)" style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="city" placeholder="City" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="state" placeholder="State" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><input data-address-field="pincode" inputmode="numeric" placeholder="PIN code" required style="width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><button id="saveAddressEdit" type="button" hidden style="width:100%;margin-top:10px;padding:12px;border:1px solid #ff6245;border-radius:12px;background:#ff6245;color:#fff;font-weight:800;cursor:pointer">Save address changes</button></div><select name="deliveryMode" style="width:100%;padding:13px 14px;margin:10px 0;border:1px solid #ead8d0;border-radius:12px;background:#fff"><option value="standard">Standard Home Delivery</option></select><fieldset style="border:0;padding:10px 0"><legend style="font-weight:800;color:#171717">Payment option</legend><label><input type="radio" name="advance" value="30" checked> ₹30 advance + remaining balance on delivery</label><br><label><input type="radio" name="advance" value="full"> Pay full amount online</label></fieldset><p id="checkoutMessage" role="status"></p><button id="payNow" type="submit" style="width:100%;padding:14px;border:0;border-radius:14px;background:#ff6245;color:#fff;font-weight:800;cursor:pointer">Continue to Payment →</button></form></section></div><button id="checkout" type="button" hidden aria-hidden="true">Checkout</button>';
    document.body.appendChild(wrap.firstElementChild);
    document.body.appendChild(wrap.lastElementChild);
  }
  ensureCheckoutRouteShell();
  if(checkoutRoutePending){
    /* Keep the checkout shell hidden until checkout-runtime confirms the session.
     * This prevents the address form from flashing before the login redirect. */
    var checkoutShell=document.getElementById('checkoutModal');
    if(checkoutShell){
      checkoutShell.hidden=true;
      checkoutShell.setAttribute('aria-hidden','true');
    }
  }
  if(checkoutRoutePending){
    window.setTimeout(function(){
      if(typeof window.free360FinishCheckoutRoute==='function') window.free360FinishCheckoutRoute();
    },5000);
  }
var scripts=[];
      scripts.push(loadScriptOnce('/free360-store-ui.js?v=cart-open-3').catch(function(error){ console.warn('[FREE360 store UI]', error); }));
      var checkoutMode=/[?&]checkout=1(?:&|$)/.test(location.search);
      var checkoutStorePromise=checkoutMode ? loadScriptOnce('/checkout-runtime.js?v=launch-offer-1') : Promise.resolve();
      if(checkoutMode){
        checkoutStorePromise.then(function(){
          window.setTimeout(function(){
            var checkoutStart=typeof window.free360OpenCheckout==='function'
              ? window.free360OpenCheckout()
              : (document.getElementById('checkout') && document.getElementById('checkout').click());
            Promise.resolve(checkoutStart).finally(function(){
              if(typeof window.free360FinishCheckoutRoute==='function'){
                window.free360FinishCheckoutRoute();
              }
            });
          }, 600);
        }).catch(function(error){
          console.error('[FREE360 checkout]', error);
          if(typeof window.free360FinishCheckoutRoute==='function'){
            window.free360FinishCheckoutRoute();
          }
        });
      }
      scripts.push(loadScriptOnce('/profile-menu.js?v=global-5').catch(function(error){ console.warn('[FREE360 profile]', error); }));
      scripts.push(loadScriptOnce('/category-search.js?v=brand-scope-4').catch(function(error){ console.warn('[FREE360 search]', error); }));
      scripts.push(loadScriptOnce('/brand-case-flow.js?v=cases-flow-3').catch(function(error){ console.warn('[FREE360 brands]', error); }));
      scripts.push(loadScriptOnce('/website-chat.js?v=chat-1').catch(function(error){ console.warn('[FREE360 chat]', error); }));
      return Promise.all(scripts).then(function(result){
        resetNonHomeScroll();
        return result;
      });
    })
    .catch(function(error){console.error('[FREE360 shared layout]',error);});
})();


/* Cart open-after-add guard. */
(function(){
  'use strict';
  document.addEventListener('click', function(event){
    var button=event.target && event.target.closest ? event.target.closest('.add-btn[data-add]') : null;
    if(!button || button.disabled) return;
    window.setTimeout(function(){
      if(location.pathname!='/cart.html' && location.pathname!='/cart'){
        location.href='/cart.html';
      }
    }, 450);
  }, true);
})();

/* FREE360 themed replacement for the legacy native empty-cart alert. */
(function(){
  'use strict';
  var nativeAlert=window.alert.bind(window);
  window.alert=function(message){
    var text=String(message||'');
    if(!/mobile case before checkout/i.test(text)) return nativeAlert(message);
    var modal=document.getElementById('free360CheckoutNotice');
    if(!modal){
      modal=document.createElement('div');
      modal.id='free360CheckoutNotice';
      modal.innerHTML='<div class="f360-notice-backdrop" data-close="1"></div><section class="f360-notice-card" role="alertdialog" aria-modal="true" aria-labelledby="f360NoticeTitle"><div class="f360-notice-kicker">FREE360 CHECKOUT</div><h2 id="f360NoticeTitle">Your cart is empty</h2><p class="f360-notice-message"></p><button type="button" class="f360-notice-button" data-close="1">Continue shopping</button></section>';
      var style=document.createElement('style');
      style.textContent='#free360CheckoutNotice{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:18px}#free360CheckoutNotice[hidden]{display:none}.f360-notice-backdrop{position:absolute;inset:0;background:rgba(22,22,22,.42);backdrop-filter:blur(3px)}.f360-notice-card{position:relative;width:min(100%,430px);box-sizing:border-box;background:#fff;border:1px solid #eadfd8;border-radius:16px;padding:26px 24px 22px;box-shadow:0 18px 55px rgba(22,22,22,.22);text-align:center;font-family:inherit}.f360-notice-kicker{color:#d23e28;font-size:11px;font-weight:800;letter-spacing:.12em;margin-bottom:8px}.f360-notice-card h2{margin:0;color:#161616;font-size:24px;line-height:1.15}.f360-notice-message{margin:12px 0 20px;color:#6c625d;font-size:15px;line-height:1.5}.f360-notice-button{min-height:46px;width:100%;border:1px solid #ff6245;border-radius:10px;background:#ff6245;color:#fff;font:800 14px inherit;cursor:pointer}.f360-notice-button:hover{background:#d23e28;border-color:#d23e28}';
      document.head.appendChild(style);
      document.body.appendChild(modal);
      var close=function(){modal.hidden=true;document.body.style.overflow='';};
      modal.querySelectorAll('[data-close]').forEach(function(button){button.addEventListener('click',close);});
    }
    modal.querySelector('.f360-notice-message').textContent='Please add a product before checkout.';
    modal.hidden=false;
    document.body.style.overflow='hidden';
    modal.querySelector('.f360-notice-button').focus();
  };
})();


/* Universal empty-cart checkout notice. */
(function(){
  var hasItems=function(){try{var v=JSON.parse(localStorage.getItem('free360_cart')||'[]');return Array.isArray(v)&&v.length>0;}catch(e){return false;}};
  var check=function(){if(/[?&]checkout=1(?:&|$)/.test(location.search)&&!hasItems())setTimeout(function(){if(!hasItems()&&typeof window.alert==='function')window.alert('Please add a mobile case before checkout.');},900);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',check);else check();
})();

/* Universal category navigation; preserve the dedicated populated Vivo V29 listing. */
(function(){
 const match=location.pathname.match(/^\/brands\/([a-z0-9-]+)(?:\.html)?\/?$/i);
 if(!match||/^(model-category|vivo-v29|vivo-v29-cases-covers)$/.test(match[1]))return;
 const source=match[1], labels={apple:'Apple',samsung:'Samsung',vivo:'Vivo',oppo:'Oppo',oneplus:'OnePlus',xiaomi:'Xiaomi',iqoo:'iQOO',pixel:'Google Pixel',motorola:'Motorola',realme:'Realme',nothing:'Nothing',infinix:'Infinix',tecno:'Tecno',nokia:'Nokia',honor:'Honor',huawei:'Huawei',itel:'itel'};
 if(!labels[source])return;
 function navigate(card){
 const title=card.querySelector('strong')||card.querySelector('h3');
 const model=(title?.textContent||card.dataset.modelCard||card.dataset.model||'').trim();
 if(!model)return false;
 if(source==='vivo'&&/^(vivo\s+)?v29$/i.test(model)){location.href='/brands/vivo-v29-cases-covers.html';return true;}
 const q=new URLSearchParams({source,brand:labels[source],model});
 const img=card.querySelector('img:not([hidden])');
 if(img){try{const u=new URL(img.currentSrc||img.getAttribute('src')||'',location.href);if(u.origin===location.origin&&u.pathname.startsWith('/assets/'))q.set('image',u.pathname+u.search);}catch(e){}}
 location.href='/brands/model-category.html?'+q.toString();return true;
 }
 document.addEventListener('click',function(e){
 const card=e.target.closest('button[data-model],a[data-model-card],button[data-model-card]');
 if(card&&navigate(card)){e.preventDefault();e.stopImmediatePropagation();}
 },true);
})();
