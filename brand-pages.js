document.addEventListener('DOMContentLoaded',()=>{
  const input=document.querySelector('#brandModelSearch');
  const cards=[...document.querySelectorAll('[data-model-card]')];
  input?.addEventListener('input',()=>{
    const q=input.value.trim().toLowerCase();
    cards.forEach(card=>{card.hidden=!!q&&!card.dataset.modelCard.toLowerCase().includes(q)});
  });

  const params=new URLSearchParams(window.location.search);
  const brand=params.get('brand');
  const model=params.get('model');
  if(brand && typeof window.showBrand==='function'){
    window.setTimeout(()=>{
      window.showBrand(brand);
      if(model && typeof window.chooseDevice==='function') window.chooseDevice(brand,model);
    },250);
  }
});
