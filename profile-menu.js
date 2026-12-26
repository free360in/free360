(function(){'use strict';
  var wrap=document.getElementById('profileMenu');
  var toggle=document.getElementById('profileMenuToggle');
  var panel=document.getElementById('profileMenuPanel');
  if(!wrap||!toggle||!panel)return;
  function close(){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}
  function open(){panel.hidden=false;toggle.setAttribute('aria-expanded','true');}
  toggle.addEventListener('click',function(e){e.stopPropagation();panel.hidden?open():close();});
  document.addEventListener('click',function(e){if(!wrap.contains(e.target))close();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
  panel.querySelectorAll('a').forEach(function(a){a.addEventListener('click',close);});
})();