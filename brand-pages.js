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
    poco:'Xiaomi / Redmi / Mi / Poco', redmi:'Xiaomi / Redmi / Mi / Poco',
    xiaomi:'Xiaomi / Redmi / Mi / Poco', hmd:'HMD', infinix:'Infinix',
    tecno:'Tecno', lava:'Lava', aiplus:'AI+', nothing:'Nothing',
    boltt:'Boltt', mivi:'Mivi'
  };
  const parts=window.location.pathname.split('/').filter(Boolean);
  const brandSlug=parts[0]==='brands' && parts[1] ? parts[1].replace('.html','') : '';
  const currentBrand=labels[brandSlug.toLowerCase()] || brandSlug.replaceAll('-', ' ');

  cards.forEach(card=>{
    try{
      const target=new URL(card.href,window.location.href);
      const brand=target.searchParams.get('brand')||currentBrand;
      const model=target.searchParams.get('model')||card.dataset.modelCard;
      if(brand&&model){
        const params=new URLSearchParams({brand,model});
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
      if(model && typeof window.chooseDevice==='function') window.chooseDevice(brand,model);
    },250);
  }
});
