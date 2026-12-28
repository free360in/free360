/* FREE360 canonical header/footer loader. */
(function(){
  'use strict';
  var body=document.body;
  if(!body)return;
  body.classList.add('free360-shared-page');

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
  ensureStyle('/shared-layout.css?v=global-2');
  ensureStyle('/profile-menu.css?v=global-2');
  ensureStyle('/category-search.css?v=global-2');
  ensureStyle('/components/reference-footer.css?v=26');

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
    if(beforeNode)document.body.insertBefore(fragment,beforeNode);
    else document.body.appendChild(fragment);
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
  function removeLegacyLayout(){
    document.querySelectorAll('header').forEach(function(node){node.remove();});
    document.querySelectorAll('footer').forEach(function(node){node.remove();});
    document.querySelectorAll('.announce').forEach(function(node){node.remove();});
    document.querySelectorAll('#drawer,#drawerBackdrop').forEach(function(node){node.remove();});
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

  var hasCanonicalHeader=!!document.querySelector('header[data-free360-shared-header]');
  var hasCanonicalFooter=!!document.querySelector('footer[data-free360-shared-footer]');
  Promise.all([fetchText('/components/shared-header.html'),fetchText('/components/shared-footer.html')])
    .then(function(parts){
      if(!hasCanonicalHeader){
        removeLegacyLayout();
        var main=document.querySelector('main');
        insertMarkup(parts[0],main||null);
      }
      if(!hasCanonicalFooter){
        document.querySelectorAll('footer').forEach(function(node){node.remove();});
        insertMarkup(parts[1],null);
      }
      initFooterGroups();
      initOfferOpening();
      var scripts=[];
      if(!hasCanonicalHeader||!hasCanonicalFooter)scripts.push(loadScriptOnce('/shopfront-assets/js/main.js'));
      scripts.push(loadScriptOnce('/profile-menu.js?v=global-2'));
      scripts.push(loadScriptOnce('/category-search.js?v=global-2'));
      return Promise.all(scripts);
    })
    .catch(function(error){console.error('[FREE360 shared layout]',error);});
})();
