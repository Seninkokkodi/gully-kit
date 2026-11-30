/* Gully Kit admin panel. Loaded only when you open  your-site-address/#manage
   Nothing here can change the live site by itself: edits are saved as a draft in THIS browser,
   then you download an update and upload it to Netlify. */
(function(){
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const rs=n=>"₹"+Number(n||0).toLocaleString("en-IN");
const SIZES=["S","M","L","XL","XXL"];
const SLEEVES=["Half Sleeve","Full Sleeve","Sleeveless"];
const pimg=(ph,w)=>!ph?"":(w>=900?(ph.big||`img/${ph.id}-900.${ph.ext}`):(ph.small||`img/${ph.id}-480.${ph.ext}`));
const FMT=(()=>{const c=document.createElement("canvas");c.width=c.height=1;return c.toDataURL("image/webp").indexOf("data:image/webp")===0?["image/webp","webp",.8]:["image/jpeg","jpg",.82]})();
const DEF={topbar:"All jerseys under ₹350. Dispatch within 2 days across India.",topbarCta:"Shop now",heroTitle:"Match-day jerseys under ₹350",heroSub:"Pick your jersey, pay with UPI, and we dispatch within 2 days across India.",heroCta:"Shop now",heroMicro:"Dispatch in 2 days · Delivery across India · Pay by UPI",bandTitle:"Everyone’s kit. Under ₹350.",bandSub:"Pick your size, pay with UPI, and we’ll dispatch within 2 days.",bandCta:"Shop all jerseys",viewAllLabel:"View all jerseys"};

let busy=false;
let app,live,state,tab="products",editing=null,status="";
const isUnlocked=()=>{try{return Date.now()-Number(localStorage.getItem("gk_admin")||0)<432e5}catch(e){return false}};

/* ---------- draft ---------- */
function loadDraft(){try{const d=JSON.parse(localStorage.getItem("gk_draft")||"null");if(d&&d.data&&(d.baseRev||0)>=(live.rev||0))return d}catch(e){}return null}
function persist(){try{localStorage.setItem("gk_draft",JSON.stringify({baseRev:live.rev||0,data:state}));return true}catch(e){alert("This browser has no space left for your draft. Tap Download update now, then Discard changes, and carry on.");return false}}
const dirty=()=>JSON.stringify(state)!==JSON.stringify(live);
function touch(){persist();updBar()}

/* ---------- PIN gate ---------- */
async function hash(pin){const data=new TextEncoder().encode("gullykit:"+pin);if(window.crypto&&crypto.subtle){const b=await crypto.subtle.digest("SHA-256",data);return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}return btoa("gk"+pin)}
function gate(){
  const has=!!localStorage.getItem("gk_pin");
  app.innerHTML=`<div class="page" style="max-width:460px"><h1 style="font-size:30px;margin-bottom:8px">${has?"Admin login":"Create your admin PIN"}</h1>
  <p class="note">${has?"Enter your PIN to manage the shop.":"Choose a PIN (4 to 8 digits). It is saved on this device only."}</p>
  <form id="gf" style="margin-top:16px" novalidate>
   <label>PIN<input name="pin" type="password" inputmode="numeric" autocomplete="${has?"current-password":"new-password"}" maxlength="8" required></label>
   ${has?"":`<label>Repeat PIN<input name="pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8" required></label>`}
   <div class="err" id="ge" role="alert"></div>
   <button class="btn alt" type="submit">${has?"Unlock":"Save PIN and open admin"}</button></form>
   <p class="note" style="margin-top:14px">This PIN only keeps people on a shared phone out. Nobody can change your live shop from a browser anyway: changes go live only when you upload them to Netlify.</p></div>`;
  $("#gf").onsubmit=async e=>{
    e.preventDefault();const E=e.target.elements,pin=E.pin.value.trim();
    if(!/^\d{4,8}$/.test(pin)){$("#ge").textContent="PIN must be 4 to 8 digits.";return}
    if(has){
      const n=+(sessionStorage.getItem("gk_tries")||0);if(n>=5){$("#ge").textContent="Too many tries. Close this tab and try again.";return}
      if(await hash(pin)!==localStorage.getItem("gk_pin")){sessionStorage.setItem("gk_tries",n+1);$("#ge").textContent="Wrong PIN.";return}
    }else{
      if(pin!==E.pin2.value.trim()){$("#ge").textContent="The two PINs do not match.";return}
      localStorage.setItem("gk_pin",await hash(pin));
    }
    localStorage.setItem("gk_admin",String(Date.now()));sessionStorage.removeItem("gk_tries");
    location.reload();
  };
}

/* ---------- entry ---------- */
function open(ctx){
  app=ctx.app;live=ctx.live;injectStyle();
  const d=loadDraft();if(!d){try{localStorage.removeItem("gk_draft")}catch(e){}}
  state=d?d.data:clone(live);
  state.settings=state.settings||{};state.banners=state.banners||{};state.products=state.products||[];state.reviews=state.reviews||[];
  if(isUnlocked())render();else gate();
}

/* ---------- layout ---------- */
function render(){
  const n=state.products.length;
  app.innerHTML=`<div class="adm"><div class="ah"><h1>Manage shop</h1><div class="arow-btns"><button class="abtn" data-act="back">Back to shop</button><button class="abtn" data-act="lock">Lock</button></div></div>
  <div class="tabs" role="tablist">${[["products",`Products (${n})`],["banners","Banners"],["shop","Payment & delivery"],["reviews",`Reviews (${state.reviews.length})`],["publish","Publish"]].map(([k,l])=>`<button role="tab" class="tab" aria-selected="${tab===k}" data-tab="${k}">${l}</button>`).join("")}</div>
  <div id="apane" class="apane">${tab==="products"?(editing?editor():productsPane()):tab==="banners"?bannersPane():tab==="shop"?shopPane():tab==="publish"?publishPane():reviewsPane()}</div></div>
  <div class="abar" role="region" aria-label="Publish changes"><p id="astat" aria-live="polite"></p><div class="arow-btns"><button class="abtn" data-act="discard" id="bdisc">Discard changes</button><button class="abtn" data-act="download" id="bdl">Download backup</button><button class="abtn pri" data-act="publish" id="bpub">Publish live</button></div></div>`;
  updBar();
}
function updBar(){
  const d=dirty(),st=$("#astat");if(!st)return;
  st.textContent=status||(d?(ghReady()?"Saved as a draft on this device. Tap Publish live to update the website for everyone.":"Saved as a draft on this device. To update the website for everyone, set up Publish (Publish tab) or download a backup update."):"No unpublished changes. What you see here is live.");
  $("#bdisc").disabled=!d;$("#bdl").disabled=!d;$("#bpub").disabled=!d||!!busy;
}
function setStatus(t){status=t;updBar()}

/* ---------- products ---------- */
function productsPane(){
  return `<button class="btn alt" data-act="add" style="margin-bottom:16px">+ Add product</button>
  ${state.products.length?state.products.map((p,i)=>`<div class="arow"><img src="${pimg(p.photos[0],480)}" alt="" width="56" height="75" class="athumb">
   <div class="ainfo"><div class="an">${esc(p.name)} ${p.soldOut?'<span class="pill red">OUT OF STOCK</span>':""}${p.hidden?'<span class="pill">HIDDEN</span>':""}</div>
   <div class="am">${rs(p.price)}${p.mrp>p.price?" · MRP "+rs(p.mrp):""} · ${esc(p.sleeve)} · Sizes: ${(p.sizes||[]).join(", ")||"none"}${p.tag?" · Tag: "+esc(p.tag):""}</div></div>
   <div class="abtns"><button class="abtn" data-act="edit" data-i="${i}">Edit</button>
   <button class="abtn" data-act="stock" data-i="${i}">${p.soldOut?"Mark in stock":"Mark out of stock"}</button>
   <button class="abtn" data-act="hide" data-i="${i}">${p.hidden?"Show":"Hide"}</button>
   <button class="abtn sq" data-act="up" data-i="${i}" aria-label="Move ${esc(p.name)} up" ${i===0?"disabled":""}>↑</button>
   <button class="abtn sq" data-act="down" data-i="${i}" aria-label="Move ${esc(p.name)} down" ${i===state.products.length-1?"disabled":""}>↓</button>
   <button class="abtn del" data-act="del" data-i="${i}">Delete</button></div></div>`).join(""):'<p class="note">No products yet. Tap “Add product”.</p>'}`;
}
function newProduct(){
  const ids=[...state.products.map(p=>p.id),...(live.products||[]).map(p=>p.id)];
  return {id:Math.max(0,...ids)+1,name:"",sleeve:"Half Sleeve",price:349,mrp:599,tag:"New",showDiscount:true,soldOut:false,hidden:false,sizes:["S","M","L","XL","XXL"],photos:[],alt:"",desc:"Light, breathable jersey for everyday wear. Soft on skin and easy to wash.",specs:[["Fabric","Dri-fit polyester"],["Fit","Regular"],["Wash","Machine wash cold"],["Dispatch","Within 2 days"]]};
}
function editor(){
  const e=editing.p;
  return `<form id="pf" novalidate><h2 style="font-size:22px;margin:0 0 12px">${editing.isNew?"Add product":"Edit product"}</h2>
  <label>Product name<input name="name" value="${esc(e.name)}" required></label>
  <div class="two"><label>Sleeve type<select name="sleeve">${SLEEVES.map(s=>`<option ${s===e.sleeve?"selected":""}>${s}</option>`).join("")}</select></label>
  <label>Tag label (shows on the photo)<input name="tag" value="${esc(e.tag)}" placeholder="New, Sale, Best seller. Leave empty for none"></label></div>
  <div class="two"><label>Selling price (₹)<input name="price" type="number" min="1" inputmode="numeric" value="${esc(e.price)}" required></label>
  <label>MRP / original price (₹)<input name="mrp" type="number" min="0" inputmode="numeric" value="${esc(e.mrp)}"></label></div>
  <label class="check"><input type="checkbox" name="showDiscount" ${e.showDiscount?"checked":""}><span>Show the discount tag (for example “42% off”) when MRP is higher than the price</span></label>
  <fieldset class="fs"><legend>Sizes available</legend><div class="szrow">${SIZES.map(s=>`<label class="chip"><input type="checkbox" name="size" value="${s}" ${(e.sizes||[]).includes(s)?"checked":""}><span>${s}</span></label>`).join("")}</div></fieldset>
  <label class="check"><input type="checkbox" name="soldOut" ${e.soldOut?"checked":""}><span>Out of stock (customers see “Sold out” and cannot order)</span></label>
  <label class="check"><input type="checkbox" name="hidden" ${e.hidden?"checked":""}><span>Hide this product from the shop</span></label>
  <fieldset class="fs"><legend>Photos (first one is the main photo)</legend><div id="pmgr">${photoMgr(e)}</div>
   <label class="abtn up">Add photos<input type="file" id="pfile" accept="image/*" multiple hidden></label>
   <p class="note">Photos are cropped to portrait (3:4). Use portrait photos for the best result.</p></fieldset>
  <label>Photo description (for accessibility and Google)<input name="alt" value="${esc(e.alt)}" placeholder="Model in a teal checkerboard polo jersey"></label>
  <label>Description<textarea name="desc" rows="3">${esc(e.desc)}</textarea></label>
  <label>Details (one per line, like  Fabric: Dri-fit polyester)<textarea name="specs" rows="5">${esc((e.specs||[]).map(r=>r[0]+": "+r[1]).join("\n"))}</textarea></label>
  <div class="err" id="pe" role="alert"></div>
  <div class="arow-btns"><button class="btn alt" type="submit">Save product</button><button class="btn line" type="button" data-act="cancel">Cancel</button></div></form>`;
}
function photoMgr(e){
  if(!e.photos.length)return '<p class="note">No photos yet.</p>';
  return `<div class="pgrid">${e.photos.map((ph,i)=>`<div class="pcell"><img src="${pimg(ph,480)}" alt="Photo ${i+1}${i===0?" (main)":""}" width="90" height="120">
   <div class="pb">${i>0?`<button type="button" class="abtn" data-act="pmain" data-i="${i}">Make main</button>`:'<span class="pill">MAIN</span>'}<button type="button" class="abtn del" data-act="pdel" data-i="${i}">Remove</button></div></div>`).join("")}</div>`;
}
function readEditor(){
  const f=$("#pf"),E=f.elements,e=editing.p;
  e.name=E.name.value.trim();e.sleeve=E.sleeve.value;e.tag=E.tag.value.trim();
  e.price=Math.round(+E.price.value||0);e.mrp=Math.round(+E.mrp.value||0);e.showDiscount=E.showDiscount.checked;
  e.sizes=SIZES.filter(s=>$$('input[name="size"]',f).some(x=>x.value===s&&x.checked));
  e.soldOut=E.soldOut.checked;e.hidden=E.hidden.checked;e.alt=E.alt.value.trim()||e.name;e.desc=E.desc.value.trim();
  e.specs=E.specs.value.split("\n").map(l=>l.trim()).filter(Boolean).map(l=>{const i=l.indexOf(":");return i>0?[l.slice(0,i).trim(),l.slice(i+1).trim()]:["",l]}).filter(r=>r[1]);
  return e;
}

/* ---------- images ---------- */
async function bmp(file){try{return await createImageBitmap(file,{imageOrientation:"from-image"})}catch(e){return await createImageBitmap(file)}}
function crop(b,w,h){
  const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d"),tr=w/h;let sw=b.width,sh=b.height,sx=0,sy=0;
  if(sw/sh>tr){const nw=sh*tr;sx=(sw-nw)/2;sw=nw}else{const nh=sw/tr;sy=(sh-nh)/2;sh=nh}
  x.drawImage(b,sx,sy,sw,sh,0,0,w,h);return c.toDataURL(FMT[0],FMT[2]);
}
async function makePhoto(file){
  const b=await bmp(file);
  return {id:"u"+Date.now().toString(36)+Math.random().toString(36).slice(2,5),ext:FMT[1],big:crop(b,900,1200),small:crop(b,480,640)};
}
async function makeQR(file){
  const b=await bmp(file),k=Math.min(1,700/Math.max(b.width,b.height)),c=document.createElement("canvas");c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);
  c.getContext("2d").drawImage(b,0,0,c.width,c.height);return c.toDataURL("image/png");
}

/* ---------- banners ---------- */
function imgPick(key,label,hint){
  const cur=state.banners[key],vis=state.products;
  return `<div class="ipick"><p class="lb">${label}</p><p class="note">${hint}</p>
  ${cur?`<img src="${pimg(cur,480)}" alt="" width="90" height="120" class="athumb">`:'<p class="note">Using the default photo.</p>'}
  <div class="arow-btns"><label class="abtn">Upload new<input type="file" accept="image/*" hidden data-bimg="${key}"></label>
  <select data-bpick="${key}" aria-label="${label}: use a jersey photo"><option value="">Use a jersey photo…</option>${vis.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
  ${cur?`<button type="button" class="abtn" data-act="bclear" data-k="${key}">Use default</button>`:""}</div></div>`;
}
function bannersPane(){
  const B=Object.assign({},DEF,state.banners);
  const fld=(k,l)=>`<label>${l}<input data-b="${k}" value="${esc(B[k])}"></label>`;
  return `<div class="abox"><h2>Top announcement bar</h2>${fld("topbar","Text")}${fld("topbarCta","Link label")}</div>
  <div class="abox"><h2>Home banner (top of the page)</h2>${fld("heroTitle","Headline")}${fld("heroSub","Sub text")}${fld("heroCta","Button label")}${fld("heroMicro","Small line under the button")}
   <label>Featured jersey<select data-bprod="heroProduct"><option value="">First jersey in the list</option>${state.products.filter(p=>!p.hidden).map(p=>`<option value="${p.id}" ${state.banners.heroProduct===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
   ${imgPick("heroImage","Custom banner photo (optional)","Replaces the featured jersey photo. Portrait photos work best.")}</div>
  <div class="abox"><h2>Middle banner</h2>${fld("bandTitle","Headline")}${fld("bandSub","Sub text")}${fld("bandCta","Button label")}${imgPick("bandImage","Banner photo","Shown behind the text.")}</div>
  <div class="abox"><h2>“View all” banner</h2>${fld("viewAllLabel","Button label")}${imgPick("viewAllImage","Banner photo","Lower on the home page.")}</div>`;
}

/* ---------- payment & shop ---------- */
function shopPane(){
  const S=state.settings,v=(k,d)=>esc(S[k]!=null?S[k]:d);
  const upi=`upi://pay?pa=${encodeURIComponent(S.UPI_ID||"")}&pn=${encodeURIComponent(S.PAYEE_NAME||"Gully Kit")}&am=1&cu=INR&tn=Test`;
  return `<div class="abox"><h2>Payment (UPI)</h2>
  <label>UPI ID<input data-s="UPI_ID" value="${v("UPI_ID","")}" placeholder="name@bank" autocapitalize="off"></label>
  <label>Name shown to customers<input data-s="PAYEE_NAME" value="${v("PAYEE_NAME","Gully Kit")}"></label>
  <div class="ipick"><p class="lb">Your own GPay / UPI QR image</p><p class="note">Shown as a backup under the QR that already includes the amount.</p>
   ${S.qrImage?`<img src="${esc(S.qrImage)}" alt="Current QR" width="110" height="110" class="athumb">`:'<p class="note">No QR image yet.</p>'}
   <div class="arow-btns"><label class="abtn">Upload QR<input type="file" accept="image/*" hidden id="qrfile"></label>${S.qrImage?`<button type="button" class="abtn" data-act="qrclear">Remove</button>`:""}</div></div>
  <p class="note"><a href="${upi}" class="ulink">Test payment link (₹1) on your phone</a></p></div>
  <div class="abox"><h2>Delivery</h2>
  <label>Shipping charge per order (₹, 0 = free)<input data-s="SHIPPING" type="number" min="0" inputmode="numeric" value="${v("SHIPPING",0)}"></label></div>
  <div class="abox"><h2>Contact details</h2>
  <label>WhatsApp number for orders (country code, digits only)<input data-s="WHATSAPP_NUMBER" inputmode="numeric" value="${v("WHATSAPP_NUMBER","")}" placeholder="916282743976"></label>
  <label>Email<input data-s="EMAIL" type="email" value="${v("EMAIL","")}"></label>
  <label>Instagram profile link<input data-s="INSTAGRAM_URL" value="${v("INSTAGRAM_URL","https://www.instagram.com/gully.kit/")}"></label>
  <label>Instagram message link<input data-s="INSTAGRAM_DM_URL" value="${v("INSTAGRAM_DM_URL","https://ig.me/m/gully.kit")}"></label>
  <label>Reply time shown to customers<input data-s="RESPONSE_TIME" value="${v("RESPONSE_TIME","usually within 5 minutes")}"></label>
  <div class="err" id="se" role="alert"></div></div>`;
}

/* ---------- reviews ---------- */
function reviewsPane(){
  return `<div class="abox"><h2>Add a review</h2><p class="note">Only add real reviews you received.</p>
  <form id="rf" novalidate><label>Customer name<input name="name"></label>
  <div class="two"><label>Rating<select name="rating"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></label><label>Date (optional)<input name="date" placeholder="Dec 2026"></label></div>
  <label>Review<textarea name="text" rows="3"></textarea></label>
  <label class="check"><input type="checkbox" name="verified" checked><span>Verified buyer</span></label>
  <div class="err" id="re" role="alert"></div><button class="btn alt" type="submit">Add review</button></form></div>
  ${state.reviews.map((r,i)=>`<div class="arow"><div class="ainfo"><div class="an">${"★".repeat(r.rating)}${"☆".repeat(5-r.rating)} ${esc(r.name)}</div><div class="am">${esc(r.text)}</div></div><div class="abtns"><button class="abtn del" data-act="rdel" data-i="${i}">Delete</button></div></div>`).join("")||'<p class="note">No reviews yet.</p>'}`;
}

/* ---------- export ---------- */
function loadScript(src){return new Promise((res,rej)=>{if(window.JSZip)return res();const s=document.createElement("script");s.src=src;s.onload=res;s.onerror=()=>rej(new Error("Could not load "+src));document.head.appendChild(s)})}
function buildUpdate(){
  const data=clone(state);data.rev=(live.rev||0)+1;
  const files={};
  const take=ph=>{if(ph&&ph.big){files[`img/${ph.id}-900.${ph.ext}`]=ph.big;files[`img/${ph.id}-480.${ph.ext}`]=ph.small;delete ph.big;delete ph.small}};
  data.products.forEach(p=>(p.photos||[]).forEach(take));
  ["heroImage","bandImage","viewAllImage"].forEach(k=>take(data.banners[k]));
  if(data.settings.qrImage&&data.settings.qrImage.indexOf("data:")===0){const path=`img/qr-${Date.now().toString(36)}.png`;files[path]=data.settings.qrImage;data.settings.qrImage=path}
  return {data,files,text:"window.GK_DATA="+JSON.stringify(data,null,1)+";\n"};
}
async function download(){
  const btn=$("#bdl");btn.disabled=true;setStatus("Preparing your backup…");
  try{
    await loadScript("jszip.min.js");
    const u=buildUpdate(),zip=new JSZip();
    zip.file("site-data.js",u.text);
    Object.entries(u.files).forEach(([path,d])=>zip.file(path,d.split(",")[1],{base64:true}));
    const blob=await zip.generateAsync({type:"blob"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`gully-kit-update-${u.data.rev}.zip`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    setStatus(`Downloaded gully-kit-update-${u.data.rev}.zip. To use it by hand: unzip, copy site-data.js and the img folder into your site folder, then drag the folder onto Netlify → Deploys.`);
  }catch(err){setStatus("Download failed: "+err.message)}
  btn.disabled=!dirty();
}

/* ---------- publish to GitHub (Netlify redeploys from it) ---------- */
const GHK="gk_gh";
const ghCfg=()=>{try{return JSON.parse(localStorage.getItem(GHK)||"null")||{}}catch(e){return {}}};
const ghReady=()=>{const c=ghCfg();return !!(c.owner&&c.repo&&c.token)};
function ghSet(k,v){const c=ghCfg();c[k]=v;try{localStorage.setItem(GHK,JSON.stringify(c))}catch(e){}}
async function gh(method,path,body){
  const c=ghCfg();
  return fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}${path?"/"+path:""}`,{method,headers:{Authorization:"Bearer "+c.token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},body:body?JSON.stringify(body):undefined});
}
const b64text=t=>btoa(unescape(encodeURIComponent(t)));
function b64buf(buf){let s="";const a=new Uint8Array(buf);for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000));return btoa(s)}
async function putFile(path,b64,msg){
  const c=ghCfg(),br=c.branch||"main";
  const g=await gh("GET",`contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(br)}`);
  let sha;
  if(g.status===200){sha=(await g.json()).sha}else if(g.status!==404){throw new Error(await ghErr(g,"Could not check "+path))}
  const r=await gh("PUT",`contents/${path.split("/").map(encodeURIComponent).join("/")}`,Object.assign({message:msg,content:b64,branch:br},sha?{sha}:{}));
  if(!r.ok)throw new Error(await ghErr(r,"Could not save "+path));
}
async function ghErr(r,pre){let m="";try{m=(await r.json()).message}catch(e){}
  const hint=r.status===401?" Your token is wrong or expired.":r.status===403?" Your token needs Contents: Read and write on this repository.":r.status===404?" Check the username, repository name and branch.":"";
  return `${pre} (${r.status}${m?": "+m:""}).${hint}`}
async function ghTest(){
  if(!ghReady()){ghMsg("Fill in username, repository and token first.");return}
  ghMsg("Checking…");
  try{
    const r=await gh("GET","");
    if(!r.ok){ghMsg(await ghErr(r,"Could not connect"));return}
    const j=await r.json(),br=ghCfg().branch||j.default_branch||"main";
    const b=await gh("GET",`branches/${encodeURIComponent(br)}`);
    ghMsg(b.ok?`Connected to ${j.full_name}, branch “${br}”.`:`Connected to ${j.full_name}, but branch “${br}” was not found. Create the repository with a README file, or fix the branch name.`);
  }catch(e){ghMsg("Could not reach GitHub. Check your internet connection.")}
}
function ghMsg(t){const el=$("#ghm");if(el)el.textContent=t;else setStatus(t)}
function livePaths(){
  const set=new Set(["index.html","admin.js","jszip.min.js","site-data.js","robots.txt","sitemap.xml","favicon.png","apple-touch-icon.png","img/og.jpg"]);
  const add=ph=>{if(ph&&ph.id){set.add(`img/${ph.id}-900.${ph.ext}`);set.add(`img/${ph.id}-480.${ph.ext}`)}};
  (live.products||[]).forEach(p=>(p.photos||[]).forEach(add));["heroImage","bandImage","viewAllImage"].forEach(k=>add((live.banners||{})[k]));
  const q=(live.settings||{}).qrImage;if(q&&q.indexOf("data:")!==0)set.add(q);
  return [...set];
}
async function ghBoot(){
  if(!ghReady()){ghMsg("Fill in username, repository and token first.");return}
  if(busy)return;busy=true;updBar();
  const paths=livePaths();let n=0;
  try{
    for(const p of paths){
      ghMsg(`Copying your site to GitHub… ${++n} of ${paths.length}`);
      const r=await fetch(p,{cache:"no-store"});
      if(!r.ok){ if(p==="img/og.jpg"||p==="admin.js"&&false)continue; throw new Error(`Could not read ${p} from your site (${r.status}).`)}
      await putFile(p,b64buf(await r.arrayBuffer()),"Initial site upload");
    }
    ghMsg(`Done. ${paths.length} files copied. Next: in Netlify, link this repository to your site (step 4 above).`);
  }catch(e){ghMsg(e.message)}
  busy=false;updBar();
}
async function publish(){
  if(!dirty())return;
  if(!ghReady()){tab="publish";editing=null;status="";render();window.scrollTo(0,0);ghMsg("Set up Publish first: fill in the steps below once.");return}
  if(busy)return;busy=true;updBar();
  try{
    const u=buildUpdate(),entries=Object.entries(u.files);let n=0;
    for(const [path,d] of entries){setStatus(`Publishing… uploading photo ${++n} of ${entries.length}`);await putFile(path,d.split(",")[1],`Add ${path}`)}
    setStatus("Publishing… saving your changes");
    await putFile("site-data.js",b64text(u.text),`Update shop data (rev ${u.data.rev})`);
    setStatus("Published! Your website updates for everyone in about a minute. Refresh the site then.");
  }catch(e){setStatus("Publish failed: "+e.message)}
  busy=false;updBar();
}
function publishPane(){
  const c=ghCfg();
  return `<div class="abox"><h2>Publish to your live website</h2>
  <p class="note">Save keeps a draft on this device. <strong>Publish live</strong> sends your changes to the website so every visitor sees them in about a minute. Set it up once:</p>
  <ol class="steps"><li>Create a free GitHub account, then a new repository (for example <em>gully-kit</em>). Tick “Add a README file”.</li>
  <li>GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate. Repository access: only that repository. Permissions: Contents → Read and write.</li>
  <li>Fill in the fields below, tap Test connection, then “Copy my site to GitHub”.</li>
  <li>In Netlify open your site → Site configuration → Build &amp; deploy → Link repository → GitHub → pick the repository. Leave build command and publish directory empty.</li>
  <li>From now on: edit here, then tap Publish live.</li></ol></div>
  <div class="abox"><h2>GitHub connection</h2>
  <label>GitHub username<input data-g="owner" value="${esc(c.owner||"")}" autocapitalize="off" autocomplete="off"></label>
  <label>Repository name<input data-g="repo" value="${esc(c.repo||"")}" autocapitalize="off" autocomplete="off" placeholder="gully-kit"></label>
  <label>Branch<input data-g="branch" value="${esc(c.branch||"main")}" autocapitalize="off" autocomplete="off"></label>
  <label>Access token<input data-g="token" type="password" value="${esc(c.token||"")}" autocomplete="off" placeholder="github_pat_…"></label>
  <p class="note">The token is saved only in this browser and is sent only to GitHub. Limit it to this one repository, and delete it on GitHub if you lose this device.</p>
  <div class="arow-btns"><button type="button" class="abtn" data-act="ghtest">Test connection</button><button type="button" class="abtn" data-act="ghboot">Copy my site to GitHub (first time only)</button></div>
  <p id="ghm" class="note" role="status" aria-live="polite"></p></div>`;
}

/* ---------- events ---------- */
function rerender(){const y=window.scrollY;render();window.scrollTo(0,y)}
function bindOnce(){
  if(app.__bound)return;app.__bound=true;
  app.addEventListener("click",async e=>{
    if(!$(".adm"))return;
    const t=e.target.closest("[data-tab],[data-act]");if(!t)return;
    if(t.dataset.tab){tab=t.dataset.tab;editing=null;status="";render();return}
    const act=t.dataset.act,i=+t.dataset.i,P=state.products;
    if(act==="back"){location.hash="#home";location.reload();return}
    if(act==="lock"){localStorage.removeItem("gk_admin");location.hash="#home";location.reload();return}
    if(act==="add"){editing={p:newProduct(),isNew:true};render();window.scrollTo(0,0);return}
    if(act==="edit"){editing={p:clone(P[i]),isNew:false,idx:i};render();window.scrollTo(0,0);return}
    if(act==="cancel"){editing=null;rerender();return}
    if(act==="stock"){P[i].soldOut=!P[i].soldOut;touch();rerender();return}
    if(act==="hide"){P[i].hidden=!P[i].hidden;touch();rerender();return}
    if(act==="up"&&i>0){[P[i-1],P[i]]=[P[i],P[i-1]];touch();rerender();return}
    if(act==="down"&&i<P.length-1){[P[i+1],P[i]]=[P[i],P[i+1]];touch();rerender();return}
    if(act==="del"){if(confirm(`Delete “${P[i].name}”? It disappears from the shop when you publish. You can still Discard changes before that.`)){P.splice(i,1);touch();rerender()}return}
    if(act==="pmain"){const ph=editing.p.photos.splice(i,1)[0];editing.p.photos.unshift(ph);$("#pmgr").innerHTML=photoMgr(editing.p);return}
    if(act==="pdel"){editing.p.photos.splice(i,1);$("#pmgr").innerHTML=photoMgr(editing.p);return}
    if(act==="bclear"){delete state.banners[t.dataset.k];touch();rerender();return}
    if(act==="qrclear"){delete state.settings.qrImage;touch();rerender();return}
    if(act==="rdel"){state.reviews.splice(i,1);touch();rerender();return}
    if(act==="discard"){if(confirm("Discard all unpublished changes and go back to what is live?")){try{localStorage.removeItem("gk_draft")}catch(er){}state=clone(live);editing=null;status="";render()}return}
    if(act==="download"){download();return}
    if(act==="publish"){publish();return}
    if(act==="ghtest"){ghTest();return}
    if(act==="ghboot"){ghBoot();return}
  });
  app.addEventListener("submit",e=>{
    if(!$(".adm"))return;
    if(e.target.id==="pf"){
      e.preventDefault();
      const p=readEditor(),err=[];
      if(p.name.length<2)err.push("Add a product name.");
      if(!(p.price>0))err.push("Add a selling price.");
      if(!p.photos.length)err.push("Add at least one photo.");
      if(!p.sizes.length&&!p.soldOut)err.push("Pick at least one available size, or mark it out of stock.");
      if(err.length){$("#pe").textContent=err.join(" ");return}
      if(editing.isNew)state.products.push(p);else state.products[editing.idx]=p;
      editing=null;touch();rerender();return;
    }
    if(e.target.id==="rf"){
      e.preventDefault();
      const E=e.target.elements,name=E.name.value.trim(),text=E.text.value.trim();
      if(name.length<2||text.length<5){$("#re").textContent="Add the customer name and the review text.";return}
      state.reviews.unshift({name,rating:+E.rating.value,text,date:E.date.value.trim(),verified:E.verified.checked});touch();rerender();
    }
  });
  app.addEventListener("input",e=>{
    if(!$(".adm"))return;
    const t=e.target;
    if(t.dataset.g){ghSet(t.dataset.g,t.value.trim());updBar();return}
    if(t.dataset.b){const v=t.value;if(v.trim()===""||v===DEF[t.dataset.b])delete state.banners[t.dataset.b];else state.banners[t.dataset.b]=v;touch();return}
    if(t.dataset.s){
      const k=t.dataset.s;let v=t.value.trim();
      if(k==="SHIPPING")v=Math.max(0,Math.round(+v||0));
      state.settings[k]=v;
      const se=$("#se"),msgs=[];
      if(k==="UPI_ID"&&v&&!/^[\w.\-]{2,}@[\w]{2,}$/.test(v)){t.setAttribute("aria-invalid","true")}else t.removeAttribute("aria-invalid");
      if(k==="WHATSAPP_NUMBER"&&v&&!/^\d{10,15}$/.test(v)){if(se)se.textContent="WhatsApp number: digits only, with country code (for example 916282743976).";t.setAttribute("aria-invalid","true")}else if(k==="WHATSAPP_NUMBER"){if(se)se.textContent="";t.removeAttribute("aria-invalid")}
      touch();return;
    }
  });
  app.addEventListener("change",async e=>{
    if(!$(".adm"))return;
    const t=e.target;
    try{
      if(t.id==="pfile"){
        setStatus("Processing photos…");
        for(const f of t.files){editing.p.photos.push(await makePhoto(f))}
        t.value="";$("#pmgr").innerHTML=photoMgr(editing.p);setStatus("");return;
      }
      if(t.dataset.bimg){
        setStatus("Processing photo…");state.banners[t.dataset.bimg]=await makePhoto(t.files[0]);setStatus("");touch();rerender();return;
      }
      if(t.dataset.bpick){
        const p=state.products.find(x=>x.id===+t.value);if(p){state.banners[t.dataset.bpick]=clone(p.photos[0]);touch();rerender()}return;
      }
      if(t.dataset.bprod){
        if(t.value)state.banners.heroProduct=+t.value;else delete state.banners.heroProduct;touch();return;
      }
      if(t.id==="qrfile"){
        setStatus("Processing QR…");state.settings.qrImage=await makeQR(t.files[0]);setStatus("");touch();rerender();return;
      }
    }catch(err){setStatus("Could not read that image: "+err.message)}
  });
}

function injectStyle(){
  if($("#adm-css"))return;
  const st=document.createElement("style");st.id="adm-css";
  st.textContent=`
  .adm{max-width:1000px;margin:auto;padding:24px 16px 150px}
  .ah{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
  .ah h1{font-size:clamp(28px,6vw,40px)}
  .arow-btns{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);overflow-x:auto;margin-bottom:20px}
  .tab{background:none;border:0;border-bottom:3px solid transparent;padding:0 14px;min-height:48px;font-size:16px;cursor:pointer;white-space:nowrap;color:var(--mute)}
  .tab[aria-selected="true"]{color:var(--ink);font-weight:800;border-bottom-color:var(--accent)}
  .arow{display:grid;grid-template-columns:56px 1fr;gap:12px;align-items:center;border:1px solid var(--line);background:var(--card);border-radius:14px;padding:12px;margin-bottom:10px}
  .arow:not(:has(.athumb)){grid-template-columns:1fr}
  .athumb{width:56px;height:75px;object-fit:cover;border-radius:8px;display:block}
  .ipick .athumb{width:90px;height:120px}
  .an{font-weight:700;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .am{color:var(--mute);font-size:14px}
  .abtns{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}
  @media(min-width:760px){.arow{grid-template-columns:56px 1fr auto}.abtns{grid-column:auto;justify-content:flex-end}.arow:not(:has(.athumb)){grid-template-columns:1fr auto}}
  .abtn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border:1px solid var(--mute);border-radius:999px;background:var(--bg);color:var(--ink);font-size:15px;cursor:pointer;font-weight:600}
  .abtn.sq{min-width:44px;padding:0}
  .abtn.del{color:var(--err);border-color:var(--err)}
  .abtn.pri{background:var(--accent);border-color:var(--accent);color:#141414;font-weight:800}
  .abtn[disabled]{opacity:.45;cursor:not-allowed}
  .pill{font-size:11px;font-weight:800;letter-spacing:.05em;padding:3px 9px;border-radius:999px;background:var(--line);color:var(--ink)}
  .steps{margin:0;padding-left:20px;display:grid;gap:8px;color:var(--mute);font-size:15px}
  .pill.red{background:#fde7e4;color:#9b1c10}
  .abox{border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:16px;display:grid;gap:14px}
  .abox h2{font-size:20px;margin:0}
  .lb{font-weight:700;font-size:15px}
  .fs{border:1px solid var(--line);border-radius:12px;padding:14px;display:grid;gap:12px;margin:0}
  .fs legend{font-weight:700;padding:0 6px}
  .szrow{display:flex;gap:8px;flex-wrap:wrap}
  .chip{display:inline-flex!important;position:relative}
  .chip input{position:absolute;opacity:0;width:100%;height:100%;cursor:pointer;left:0;top:0;min-height:0}
  .chip span{display:inline-flex;align-items:center;justify-content:center;min-width:56px;min-height:48px;border:1px solid var(--ink);border-radius:10px;font-weight:700}
  .chip input:checked+span{background:var(--ink);color:var(--bg)}
  .chip input:focus-visible+span{outline:3px solid var(--accent);outline-offset:2px}
  .pgrid{display:flex;gap:12px;flex-wrap:wrap}
  .pcell{display:grid;gap:6px;justify-items:start}
  .pcell img{width:90px;height:120px;object-fit:cover;border-radius:8px}
  .pb{display:flex;gap:6px;flex-wrap:wrap}
  .ipick{display:grid;gap:8px}
  .ipick select{min-height:44px;border-radius:999px;padding:0 12px;width:auto;max-width:100%}
  .ulink{text-decoration:underline}
  .abar{position:fixed;left:0;right:0;bottom:0;background:var(--bg);border-top:1px solid var(--line);padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px));display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;z-index:40}
  .abar p{font-size:14px;color:var(--mute);max-width:560px;margin:0}
  `;
  document.head.appendChild(st);
}

window.GKAdmin={open:function(ctx){open(ctx);if(isUnlocked())bindOnce()}};
})();
