(function(){'use strict';
  var wrap=document.getElementById('profileMenu');
  var toggle=document.getElementById('profileMenuToggle');
  var panel=document.getElementById('profileMenuPanel');
  if(!wrap||!toggle||!panel)return;

  var loginLink=document.getElementById('profileLoginLink');
  var dashboardLink=document.getElementById('profileDashboardLink');
  var logoutButton=document.getElementById('profileLogoutButton');

  function close(){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}
  function open(){panel.hidden=false;toggle.setAttribute('aria-expanded','true');}

  function setAccountState(loggedIn){
    if(loginLink) loginLink.hidden=loggedIn;
    if(dashboardLink) dashboardLink.hidden=!loggedIn;
    if(logoutButton) logoutButton.hidden=!loggedIn;
  }

  async function syncAccountState(){
    try{
      var response=await fetch('/api/auth/me',{
        credentials:'same-origin',
        cache:'no-store',
        headers:{Accept:'application/json'}
      });
      var data=await response.json().catch(function(){return {};});
      setAccountState(Boolean(response.ok && data.authenticated!==false && data.user));
    }catch(error){
      setAccountState(false);
    }
  }

  toggle.addEventListener('click',function(e){e.stopPropagation();panel.hidden?open():close();});
  document.addEventListener('click',function(e){if(!wrap.contains(e.target))close();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
  panel.querySelectorAll('a').forEach(function(a){a.addEventListener('click',close);});

  if(logoutButton){
    logoutButton.addEventListener('click',async function(){
      logoutButton.disabled=true;
      try{
        await fetch('/api/auth/logout',{
          method:'POST',
          credentials:'same-origin',
          headers:{Accept:'application/json'}
        });
        window.location.href='/index.html';
      }catch(error){
        logoutButton.disabled=false;
      }
    });
  }

  setAccountState(false);
  syncAccountState();
})();