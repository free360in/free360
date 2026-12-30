(function(){'use strict';
  var toggle=document.getElementById('profileMenuToggle');
  if(!toggle)return;

  async function isLoggedIn(){
    try{
      var response=await fetch('/api/auth/me',{
        credentials:'same-origin',
        cache:'no-store',
        headers:{Accept:'application/json'}
      });
      var data=await response.json().catch(function(){return {};});
      return Boolean(response.ok && data.authenticated!==false && data.user);
    }catch(error){
      return false;
    }
  }

  toggle.setAttribute('aria-haspopup','false');
  toggle.removeAttribute('aria-expanded');

  toggle.addEventListener('click',async function(event){
    event.preventDefault();
    event.stopPropagation();
    toggle.disabled=true;
    try{
      window.location.href=(await isLoggedIn())?'/dashboard.html':'/login.html';
    }catch(error){
      window.location.href='/login.html';
    }
  });
})();