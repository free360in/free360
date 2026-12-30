document.addEventListener('DOMContentLoaded',()=>{
  const input=document.querySelector('#brandModelSearch');
  const cards=[...document.querySelectorAll('[data-model-card]')];

  input?.addEventListener('input',()=>{
    const q=input.value.trim().toLowerCase();
    cards.forEach(card=>{
      card.hidden=!!q&&!card.dataset.modelCard.toLowerCase().includes(q);
    });
  });

  const labels={
    apple:'Apple', samsung:'Samsung', oneplus:'OnePlus', oppo:'Oppo',
    vivo:'Vivo', motorola:'Motorola', realme:'Realme', google:'Google',
    poco:'Poco', 'redmi-xiaomi-mi':'Redmi', hmd:'HMD', infinix:'Infinix',
    tecno:'Tecno', lava:'Lava', aiplus:'AI+', nothing:'Nothing',
    boltt:'Boltt', mivi:'Mivi'
  };
  const path=window.location.pathname.replace(/\\/g,'/');
  const brandMatch=path.match(/^\\/brands\\/([^/]+)\\.html$/i);
  const currentBrand=brandMatch
    ? (labels[brandMatch[1].toLowerCase()]||brandMatch[1].replace(/-/g,' '))
    : '';

  // Every model card now enters one consistent Cases-first flow.
  cards.forEach(card=>{
    try{
      const target=new URL(card.href,window.location.href);
      const brand=target.searchParams.get('brand')||currentBrand;
      const model=target.searchParams.get('model')||card.dataset.modelCard;
      if(brand&&model){
        const params=new URLSearchParams({brand:brand,model:model});
        card.href='/index.html?'+params.toString()+'#collection';
      }
    }catch(error){}
  });

  const params=new URLSearchParams(window.location.search);
  const brand=params.get('brand');
  const model=params.get('model');
  if(brand && typeof window.showBrand==='function'){
    window.setTimeout(()=>{
      window.showBrand(brand);
      if(model && typeof window.chooseDevice==='function'){
        window.chooseDevice(brand,model);
      }
    },250);
  }
});
