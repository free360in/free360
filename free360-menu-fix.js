(function(){
  'use strict';
  var lastFocused=null;
  function setOpen(open){
    var drawer=document.getElementById('drawer');
    var backdrop=document.getElementById('drawerBackdrop');
    var toggle=document.getElementById('navToggle');
    if(!drawer||!backdrop)return;
    if(open) lastFocused=document.activeElement;
    drawer.classList.toggle('open',open);
    backdrop.classList.toggle('open',open);
    drawer.setAttribute('aria-hidden',open?'false':'true');
    if(toggle)toggle.setAttribute('aria-expanded',open?'true':'false');
    document.body.style.overflow=open?'hidden':'';
    if(open){
      var first=drawer.querySelector('a,button');
      if(first) window.setTimeout(function(){first.focus();},0);
    }else if(lastFocused && lastFocused.focus){ lastFocused.focus(); lastFocused=null; }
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
    if(event.key==='Tab'){
      var drawer=document.getElementById('drawer');
      if(!drawer || !drawer.classList.contains('open')) return;
      var focusables=[].slice.call(drawer.querySelectorAll('a,button')).filter(function(el){return !el.disabled && el.offsetParent!==null;});
      if(!focusables.length) return;
      var first=focusables[0], last=focusables[focusables.length-1];
      if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
})();
