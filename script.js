const $=s=>document.querySelector(s);const $$=s=>[...document.querySelectorAll(s)];let cart=JSON.parse(localStorage.getItem('free360_cart')||'[]');function money(n){return '₹'+n.toLocaleString('en-IN')}function renderCart(){$('#cartCount').textContent=cart.reduce((a,x)=>a+x.qty,0);$('#cartTotal').textContent=money(cart.reduce((a,x)=>a+x.price*x.qty,0));$('#cartItems').innerHTML=cart.length?cart.map((x,i)=>`<div class="cart-row"><div><b>${x.name}</b><br><small>${money(x.price)} × ${x.qty}</small></div><div><b>${money(x.price*x.qty)}</b><br><button data-remove="${i}">Remove</button></div></div>`).join(''):'<p class="empty">Your bag is waiting for something good.</p>';localStorage.setItem('free360_cart',JSON.stringify(cart));}function openCart() {document.body.classList.add('cart-open')}function closeCart(){document.body.classList.remove('cart-open')}$('#cartOpen')?.addEventListener('click',openCart);$('#cartClose')?.addEventListener('click',closeCart);$('#backdrop')?.addEventListener('click',closeCart);$('#menuBtn')?.addEventListener('click',()=>$('#nav').classList.toggle('show'));$$('.add-btn').forEach(b=>b.addEventListener('click',()=>{const name=b.dataset.name,price=Number(b.dataset.price),item=cart.find(x=>x.name===name);item?item.qty++:cart.push({name,price,qty:1});renderCart();openCart()}));$('#cartItems')?.addEventListener('click',e=>{if(e.target.dataset.remove!==undefined){cart.splice(Number(e.target.dataset.remove),1);renderCart()}});$$('.filter').forEach(b=>b.addEventListener('click',()=>{$$('.filter').forEach(x=>x.classList.remove('active'));b.classList.add('active');$$('.product').forEach(p=>p.hidden=b.dataset.filter!=='all'&&p.dataset.category!==b.dataset.filter)}));$('#checkout')?.addEventListener('click',()=>{if(!cart.length){alert('Your bag is empty.');return;}$('#checkoutModal').hidden=false;});
$('#checkoutClose')?.addEventListener('click',()=>$('#checkoutModal').hidden=true);
$('#checkoutForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 const btn=$('#payNow'),msg=$('#checkoutMessage'),form=new FormData(e.currentTarget);
 btn.disabled=true;msg.textContent='Creating secure payment...';
 const customer={name:form.get('name'),email:form.get('email'),phone:form.get('phone'),phoneModel:form.get('phoneModel'),address:form.get('address'),city:form.get('city'),state:form.get('state'),pincode:form.get('pincode')};
 try{
  const res=await fetch('/api/payment/create-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customer,items:cart.map(x=>({name:x.name,qty:x.qty})),advance:form.get('advance')})});
  const data=await res.json();if(!res.ok)throw new Error(data.error||'Checkout could not start.');
  if(!window.Razorpay)throw new Error('Payment checkout could not load. Please refresh and try again.');
  const checkout=new Razorpay({key:data.keyId,amount:data.amount,currency:data.currency,name:'FREE360',description:'Advance payment - balance COD',order_id:data.razorpayOrderId,
   prefill:{name:customer.name,email:customer.email,contact:customer.phone},
   notes:{free360_order_id:data.orderId},
   theme:{color:'#6d62db'},
   handler:async response=>{
    msg.textContent='Verifying payment...';
    const vr=await fetch('/api/payment/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...response,orderId:data.orderId})});
    const vd=await vr.json();if(!vr.ok)throw new Error(vd.error||'Payment verification failed.');
    msg.textContent=`${vd.message} Order reference: ${vd.orderId}`;
    cart=[];renderCart();closeCart();e.currentTarget.reset();
   },
   modal:{ondismiss:()=>{msg.textContent='Payment was not completed. Your order is not confirmed.';btn.disabled=false;}}
  });
  checkout.on('payment.failed',r=>{msg.textContent=r.error?.description||'Payment failed. Please try again.';btn.disabled=false;});
  checkout.open();
 }catch(err){msg.textContent=err.message;btn.disabled=false;}
});renderCart();
// Free 360 skin claim popup (submits to the included Pages Function when backend is deployed)
const claimModal=$('#claimModal');
function openClaim(){claimModal.hidden=false;claimModal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';$('#claimForm input[name=claimName]')?.focus();}
function closeClaim(){claimModal.hidden=true;claimModal.setAttribute('aria-hidden','true');document.body.style.overflow='';}
$('#freeSkinOpen')?.addEventListener('click',openClaim);
$('#claimClose')?.addEventListener('click',closeClaim);
claimModal?.addEventListener('click',e=>{if(e.target===claimModal)closeClaim()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&claimModal&&!claimModal.hidden)closeClaim()});
$('#claimForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),status=$('#claimStatus');status.textContent='Submitting your claim...';try{const r=await fetch('/api/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.get('claimName'),email:f.get('claimEmail'),privacyConsent:f.get('privacyConsent')==='on',marketingConsent:f.get('marketingConsent')==='on'})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not submit claim.');status.textContent='Thank you! Your free skin claim request has been received.';e.currentTarget.reset();}catch(err){status.textContent=err.message==='Failed to fetch'?'Claim registration will activate after the backend is deployed.':err.message;}});
// Phone finder records a selection for this browsing session and guides the shopper to products.
$('#deviceFinder')?.addEventListener('submit',e=>{e.preventDefault();const brand=$('#phoneBrand').value,model=$('#phoneModel').value.trim();sessionStorage.setItem('free360_phone_model',brand+' '+model);$('#deviceMessage').textContent='Selected: '+brand+' '+model+'. Please confirm exact model compatibility on each product before ordering.';document.querySelector('#shop')?.scrollIntoView({behavior:'smooth'});});
