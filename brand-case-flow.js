/* FREE360 brand-to-cases flow. */
(function(){
  'use strict';

  const BRAND_LABELS = {
    apple: 'Apple', samsung: 'Samsung', oneplus: 'OnePlus', oppo: 'Oppo',
    vivo: 'Vivo', motorola: 'Motorola', realme: 'Realme', google: 'Google',
    poco: 'Xiaomi / Redmi / Mi / Poco', redmi: 'Xiaomi / Redmi / Mi / Poco',
    xiaomi: 'Xiaomi / Redmi / Mi / Poco', hmd: 'HMD', infinix: 'Infinix',
    tecno: 'Tecno', lava: 'Lava', aiplus: 'AI+', nothing: 'Nothing',
    boltt: 'Boltt', mivi: 'Mivi'
  };

  function casesUrl(brand, model){
    const params = new URLSearchParams({brand, model});
    return '/index.html?' + params.toString() + '#collection';
  }

  function addDedicatedModelCasesLink(){
    const parts = window.location.pathname.split('/').filter(Boolean);
    if(parts.length !== 3 || parts[0] !== 'brands' || !parts[2].endsWith('.html')) return;
    if(document.querySelector('[data-free360-model-cases-link]')) return;

    const title = document.querySelector('.brand-page-title, h1');
    if(!title) return;

    let model = title.textContent.trim();
    const marker = ' phone cases';
    const markerIndex = model.toLowerCase().indexOf(marker);
    if(markerIndex >= 0) model = model.slice(0, markerIndex).trim();

    const brand = BRAND_LABELS[parts[1].toLowerCase()] || parts[1].replaceAll('-', ' ');
    if(!model) return;

    const link = document.createElement('a');
    link.className = 'btn-e btn-cobalt';
    link.href = casesUrl(brand, model);
    link.textContent = 'View Cases for ' + model;
    link.setAttribute('data-free360-model-cases-link', '1');
    link.setAttribute('aria-label', 'View cases for ' + model);

    const note = document.querySelector('.brand-page-note');
    const target = note || document.querySelector('.brand-model-grid') || title;
    if(target && target.parentNode) target.parentNode.insertBefore(link, target);
  }

  function showSelectedCases(){
    const path = window.location.pathname;
    if(path !== '/' && path !== '/index.html') return;

    const params = new URLSearchParams(window.location.search);
    const brand = params.get('brand');
    const model = params.get('model');
    if(!brand || !model) return;

    const selectedDevice = model.toLowerCase().startsWith(brand.toLowerCase())
      ? model
      : brand + ' ' + model;

    try { window.sessionStorage.setItem('free360_selected_device', selectedDevice); } catch (error) {}

    const collection = document.querySelector('#collection');
    if(!collection) return;

    const heading = collection.querySelector('h2');
    if(heading) heading.textContent = 'Cases for ' + model;

    const intro = collection.querySelector('.section-head p');
    if(intro) intro.textContent = 'Showing phone case options for ' + selectedDevice + '. Please confirm compatibility before ordering.';

    if(!collection.querySelector('[data-free360-selected-device]')){
      const notice = document.createElement('div');
      notice.className = 'card-p';
      notice.setAttribute('data-free360-selected-device', '1');
      notice.setAttribute('role', 'status');
      notice.textContent = 'Selected phone: ' + selectedDevice + '. Compatible case availability will be confirmed before checkout.';
      const sectionHead = collection.querySelector('.section-head');
      if(sectionHead && sectionHead.parentNode) sectionHead.parentNode.insertBefore(notice, sectionHead.nextSibling);
    }

    collection.querySelectorAll('[data-category]').forEach(card=>{
      card.hidden = card.getAttribute('data-category') !== 'cases';
    });

    if(window.location.hash === '#collection'){
      window.setTimeout(()=>collection.scrollIntoView({behavior:'smooth', block:'start'}), 150);
    }
  }

  function run(){
    addDedicatedModelCasesLink();
    showSelectedCases();
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
