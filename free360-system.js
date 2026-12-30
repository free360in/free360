/* FREE360 Bold Offer system loader. */
/* Independent shared shell and theme system. */
(function(){
  'use strict';
  var body=document.body;
  if(!body)return;
  body.classList.add('free360-shared-page');
  body.classList.add('free360-menu-page');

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
  setCanonicalStyle(/\/(?:free360-menu|main-menu)\.css(?:[?#]|$)/i,'/free360-menu.css?v=bold-offer-v2');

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
  if (!document.querySelector('link[href*="fonts.googleapis.com/css2"]')) {
    ensureStyle('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=DM+Mono:wght@400;500&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&display=swap');
  }
  setCanonicalStyle(/\/profile-menu\.css(?:[?#]|$)/i,'/profile-menu.css?v=global-3');
  setCanonicalStyle(/\/category-search\.css(?:[?#]|$)/i,'/category-search.css?v=global-3');
  setCanonicalStyle(/\/components\/reference-footer\.css(?:[?#]|$)/i,'/components/reference-footer.css?v=44');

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
        var reduced=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.setTimeout(function(){window.location.href=href;},reduced?0:420);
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
  Promise.all([fetchText('/components/shared-header.html'),fetchText('/components/shared-footer.html?v=6')])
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
      var scripts=[];
      scripts.push(loadScriptOnce('/free360-store-ui.js?v=cart-open-2'));
      scripts.push(loadScriptOnce('/profile-menu.js?v=global-2'));
      scripts.push(loadScriptOnce('/category-search.js?v=global-2'));
      scripts.push(loadScriptOnce('/brand-case-flow.js?v=cases-flow-3'));
      scripts.push(loadScriptOnce('/website-chat.js?v=chat-1'));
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
      if(location.pathname.replace(/\\/+$/,'')!='/cart.html' && location.pathname.replace(/\\/+$/,'')!='/cart'){
        location.href='/cart.html';
      }
    }, 450);
  }, true);
})();
