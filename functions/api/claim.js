export async function onRequestPost({request,env}) {
  try {
    if (!env.DB) return json({error:"Claim service is not configured yet."},503);
    const body=await request.json();
    const name=String(body?.name||"").trim();
    const email=String(body?.email||"").trim().toLowerCase();
    if(name.length<2||name.length>80) return json({error:"Enter a valid name."},400);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>160) return json({error:"Enter a valid email address."},400);
    if(body?.privacyConsent!==true) return json({error:"Please agree to the Privacy Policy to submit the claim."},400);
    const id=crypto.randomUUID();
    await env.DB.prepare("INSERT INTO skin_claims (id,customer_name,email,privacy_consent,marketing_consent) VALUES(?,?,?,?,?)")
      .bind(id,name,email,1,body?.marketingConsent===true?1:0).run();
    return json({success:true,claimId:id});
  } catch(e) { return json({error:"Could not submit your claim. Please try again later."},500); }
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
