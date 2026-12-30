document.addEventListener('DOMContentLoaded',()=>{
  const input=document.querySelector('#brandModelSearch');
  const cards=[...document.querySelectorAll('[data-model-card]')];
  input?.addEventListener('input',()=>{
    const q=input.value.trim().toLowerCase();
    cards.forEach(card=>{card.hidden=!!q&&!card.dataset.modelCard.toLowerCase().includes(q)});
  });

  // Model cards that already point to the homepage now land on the Cases collection.
  cards.forEach(card=>{
    try{
      const target=new URL(card.href,window.location.href);
      const targetBrand=target.searchParams.get('brand');
      const targetModel=target.searchParams.get('model');
      if(targetBrand && targetModel){
        target.hash='collection';
        card.href=target.pathname+'?'+target.searchParams.toString()+'#collection';
      }
    }catch(error){}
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
