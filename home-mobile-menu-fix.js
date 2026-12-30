(function(){
  'use strict';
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
})();
