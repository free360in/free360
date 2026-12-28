/* FREE360 canonical header/footer loader. */
(function(){
  'use strict';
  var body=document.body;
  if(!body)return;
  body.classList.add('free360-shared-page');

  var corePageSlugs=['/','/index','/about','/contact','/login','/dashboard','/cart','/track-order','/privacy-policy','/shipping-policy','/refund-policy','/product-lavender','/product-midnight','/product-ocean'];
  var normalizedPath=location.pathname.replace(/\/+$/,'').replace(/\.html$/,'')||'/'
  var isCorePage=corePageSlugs.indexOf(normalizedPath)!==-1;
  if(isCorePage){
    body.classList.add('shopfront-core-page');
    var coreGuard=document.createElement('style');
    coreGuard.setAttribute('data-free360-core-guard','1');
    coreGuard.textContent='body.shopfront-core-page>header:not([data-free360-shared-header]),body.shopfront-core-page main>header:not([data-free360-shared-header]),body.shopfront-core-page>footer:not([data-free360-shared-footer]),body.shopfront-core-page main>footer:not([data-free360-shared-footer]),body.shopfront-core-page footer.f360r,body.shopfront-core-page .announce{display:none!important}';
    document.head.appendChild(coreGuard);
  }
  if (/(?:^|\/)[^/]+-test(?:\.html)?\/?$/i.test(location.pathname)) {
    body.classList.add('free360-test-page');
  }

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
  if(isCorePage)ensureStyle('/shopfront-core-pages.css?v=7');
  var sharedStyle = document.querySelector('link[rel="stylesheet"][href*="/shared-layout.css"]');
  if (!document.querySelector('link[rel="stylesheet"][href*="/shopfront-assets/css/style.css"]')) {
    var themeStyle = document.createElement('link');
    themeStyle.rel = 'stylesheet';
    themeStyle.href = '/shopfront-assets/css/style.css?v=7ddb4ea';
    if (sharedStyle) sharedStyle.parentNode.insertBefore(themeStyle, sharedStyle);
    else document.head.appendChild(themeStyle);
  }
  if (sharedStyle) sharedStyle.href = '/shared-layout.css?v=global-7';
  else ensureStyle('/shared-layout.css?v=global-7');
  if (!document.querySelector('link[href*="fonts.googleapis.com/css2"]')) {
    ensureStyle('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=DM+Mono:wght@400;500&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&display=swap');
  }
  ensureStyle('/profile-menu.css?v=global-3');
  ensureStyle('/category-search.css?v=global-3');
  ensureStyle('/components/reference-footer.css?v=37');

  function fetchText(url){
    return fetch(url,{credentials:'same-origin',cache:'no-store'}).then(function(response){
      if(!response.ok)throw new Error('Unable to load '+url+' ('+response.status+')');
      return response.text();
    });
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
    var requested=new URL(src,location.href);
    var exists=Array.prototype.some.call(document.scripts,function(script){
      if(!script.src)return false;
      var loaded=new URL(script.src,location.href);
      return loaded.origin===requested.origin && loaded.pathname===requested.pathname;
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

  function initSharedScripts(){
    initFooterGroups();
    initOfferOpening();
    return Promise.all([
      loadScriptOnce('/shopfront-assets/js/main.js'),
      loadScriptOnce('/profile-menu.js?v=global-2'),
      loadScriptOnce('/category-search.js?v=global-2')
    ]);
  }

  var hasCanonicalHeader=!!document.querySelector('header[data-free360-shared-header]');
  var hasCanonicalFooter=!!document.querySelector('footer[data-free360-shared-footer]');
  Promise.all([fetchText('/components/shared-header.html'),fetchText('/components/shared-footer.html')])
    .then(function(parts){
      if(!hasCanonicalHeader){
        removeLegacyHeader();
        var main=document.querySelector('main') || document.querySelector('body > .container');
        var beforeNode=document.querySelector('#dashboard') ? document.body.firstElementChild : topLevelNode(main);
        insertMarkup(parts[0],beforeNode);
      }
      if(!hasCanonicalFooter){
        removeLegacyFooter();
        insertMarkup(parts[1],null);
      }
      return initSharedScripts();
    })
    .catch(function(error){
      console.error('[FREE360 shared layout]',error);
      initSharedScripts().catch(function(scriptError){console.error('[FREE360 shared scripts]',scriptError);});
    });
})();
