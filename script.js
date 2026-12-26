(() => {
"use strict";
const pageNames=["hero","about","company","certificates","location","contact"];
let activePage="hero",toastTimer=null;
function activatePage(name){
 if(!pageNames.includes(name)||name===activePage)return;
 const current=document.querySelector('.pg[data-page="'+activePage+'"]');
 const next=document.querySelector('.pg[data-page="'+name+'"]');
 if(!next)return;
 if(current){current.classList.add("leaving");current.setAttribute("aria-hidden","true");window.setTimeout(()=>current.classList.remove("on","leaving"),260)}
 next.classList.add("on");next.setAttribute("aria-hidden","false");activePage=name;
 if(name==="contact"){readDailyScreenshot();refreshDailyScreenshotIfNeeded()}
}
document.addEventListener("click",event=>{
 const target=event.target.closest("[data-go]");
 if(target){event.preventDefault();activatePage(target.getAttribute("data-go"))}
 const placeholder=event.target.closest("[data-placeholder-link]");
 if(placeholder)event.preventDefault();
});
function updateClock(){
 const now=new Date(),clock=document.getElementById("lClk"),greeting=document.getElementById("gTx");
 if(clock)clock.textContent=new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true}).format(now);
 if(greeting){const h=now.getHours();greeting.textContent=h<12?"Good Morning":h<17?"Good Afternoon":"Good Evening"}
}
updateClock();window.setInterval(updateClock,1000);
const taglineSets=[["Dreaming big. Building bigger.","Turning visions into reality.","Innovation is my language."],["Where passion meets purpose.","Crafting experiences that inspire.","Let's create something extraordinary."],["Dreaming big. Building bigger.","Turning visions into reality.","Innovation is my language."]];
let taglineIndex=0;
function rotateTaglines(){
 const nodes=[document.getElementById("twA"),document.getElementById("twB"),document.getElementById("twC")];
 nodes.forEach(node=>node&&node.classList.add("is-changing"));
 window.setTimeout(()=>{taglineIndex=(taglineIndex+1)%taglineSets.length;nodes.forEach((node,index)=>{if(!node)return;node.textContent=taglineSets[taglineIndex][index];node.classList.remove("is-changing")})},360);
}
window.setInterval(rotateTaglines,5500);
const gear=document.getElementById("aGear"),overlay=document.getElementById("adminOverlay"),password=document.getElementById("adminPassword"),error=document.getElementById("adminError");
function openAdmin(){overlay.classList.add("vis");overlay.setAttribute("aria-hidden","false");if(error)error.textContent="";window.setTimeout(()=>password&&password.focus(),100)}
function closeAdmin(){overlay.classList.remove("vis");overlay.setAttribute("aria-hidden","true");if(password)password.value="";if(error)error.textContent="";gear&&gear.focus()}
gear&&gear.addEventListener("click",openAdmin);
document.getElementById("adminClose").addEventListener("click",closeAdmin);
document.getElementById("adminCancel").addEventListener("click",closeAdmin);
overlay.addEventListener("click",event=>{if(event.target===overlay)closeAdmin()});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&overlay.classList.contains("vis"))closeAdmin()});
document.getElementById("adminForm").addEventListener("submit",event=>{event.preventDefault();if(error)error.textContent="Invalid password";if(password)password.select()});
function showToast(message){
 const toast=document.getElementById("toast");if(!toast)return;toast.textContent=message;toast.classList.add("show");window.clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>toast.classList.remove("show"),2400);
}
async function copyText(value){
 try{
  if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(value);
  else{const t=document.createElement("textarea");t.value=value;t.style.position="fixed";t.style.opacity="0";document.body.appendChild(t);t.select();document.execCommand("copy");t.remove()}
  showToast("Phone auto-copied ✓");
 }catch(e){showToast("Could not copy — please select the text")}
}
document.querySelectorAll("[data-copy]").forEach(button=>button.addEventListener("click",()=>copyText(button.getAttribute("data-copy"))));
function setDailyPlaceholder(visible){const p=document.getElementById("contact-daily-placeholder");if(p)p.hidden=!visible}
function applyDailyScreenshot(daily,screenshots){
 const image=document.getElementById("contact-daily-shot"),pageLabel=document.getElementById("contact-daily-page"),updatedLabel=document.getElementById("contact-daily-updated");
 if(!image)return;
 const fallback=screenshots&&screenshots["altuvera-home"],fallbackUrl=fallback&&(fallback.desktop&&fallback.desktop.url||fallback.desktopUrl||fallback.url);
 const url=daily&&daily.url?daily.url:fallbackUrl;
 if(!url||image.dataset.liveUrl===url){if(!url)setDailyPlaceholder(true);return}
 const preload=new Image();preload.decoding="async";
 preload.onload=()=>{
  image.src=url;image.hidden=false;image.dataset.liveUrl=url;
  image.alt="Daily Altuvera Safaris "+(daily&&(daily.pageLabel||daily.pageKey)||"website")+" screenshot";setDailyPlaceholder(false);
  if(pageLabel)pageLabel.textContent=daily?(daily.pageLabel||daily.pageKey||"Altuvera website"):"Latest Altuvera preview";
  if(updatedLabel){const raw=daily&&(daily.updatedAt||daily.day),date=raw?new Date(raw):null;updatedLabel.textContent=date&&!Number.isNaN(date.getTime())?"Updated "+new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",year:"numeric"}).format(date):"Daily preview"}
 };
 preload.onerror=()=>{if(!image.dataset.liveUrl)setDailyPlaceholder(true);console.warn("The daily Altuvera screenshot could not be displayed.")};
 preload.src=url;
}
async function readDailyScreenshot(){
 try{const response=await fetch("/api/workshots/manifest",{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Snapshot manifest unavailable");const manifest=await response.json();applyDailyScreenshot(manifest.contactDaily,manifest.screenshots);return manifest}
 catch(e){console.warn("The latest Altuvera preview is not available yet.",e);return null}
}
async function refreshDailyScreenshotIfNeeded(){
 try{
  let manifest=await readDailyScreenshot();const today=new Date().toISOString().slice(0,10);
  if(manifest&&manifest.contactDaily&&manifest.contactDaily.day===today&&manifest.contactDaily.url)return;
  const response=await fetch("/api/workshots/contact-daily/refresh",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
  const result=await response.json().catch(()=>({}));if(!response.ok&&response.status!==202)throw new Error(result.error||"Daily capture could not be started");
  if(result.contactDaily)applyDailyScreenshot(result.contactDaily,manifest&&manifest.screenshots);
  for(let attempt=0;attempt<24;attempt++){await new Promise(resolve=>window.setTimeout(resolve,2500));manifest=await readDailyScreenshot();if(manifest&&manifest.contactDaily&&manifest.contactDaily.day===today&&manifest.contactDaily.url)return;if(manifest&&manifest.contactDailyStatus&&manifest.contactDailyStatus.state==="failed")break}
 }catch(e){console.warn("Daily Altuvera screenshot refresh did not complete.",e)}
}
const cursor=document.getElementById("fishCursor");
if(cursor&&window.matchMedia("(hover:hover) and (pointer:fine)").matches){
 document.body.classList.add("has-fish-cursor");let x=-100,y=-100,tx=-100,ty=-100;
 document.addEventListener("pointermove",event=>{tx=event.clientX;ty=event.clientY;cursor.style.opacity="1"});
 document.addEventListener("pointerleave",()=>cursor.style.opacity="0");
 function follow(){x+=(tx-x)*.22;y+=(ty-y)*.22;cursor.style.left=x+"px";cursor.style.top=y+"px";requestAnimationFrame(follow)}follow();
}
const loader=document.getElementById("loader"),loaderPhoto=document.getElementById("loader-image"),loaderInitials=document.querySelector(".loader-initials"),loaderProgress=document.getElementById("loader-progress"),loaderCount=document.getElementById("loader-count");
let photoReady=false;
if(loaderPhoto){loaderPhoto.addEventListener("load",()=>{photoReady=true});loaderPhoto.addEventListener("error",()=>{loaderPhoto.hidden=true;if(loaderInitials){loaderInitials.hidden=false;loaderInitials.style.display="flex"}photoReady=true});if(loaderPhoto.complete)photoReady=true}
const loadStarted=performance.now();
function animateLoader(){const elapsed=performance.now()-loadStarted,progress=Math.min(100,Math.round(elapsed/1450*100));if(loaderProgress)loaderProgress.style.width=progress+"%";if(loaderCount)loaderCount.textContent=String(Math.max(0,5-Math.floor(progress/20))).padStart(2,"0");if(progress<100)requestAnimationFrame(animateLoader)}
requestAnimationFrame(animateLoader);
let loaderFinished=false;
function finishLoader(){if(loaderFinished)return;loaderFinished=true;const wait=Math.max(0,980-(performance.now()-loadStarted));window.setTimeout(()=>{if(loaderProgress)loaderProgress.style.width="100%";if(loaderCount)loaderCount.textContent="00";window.setTimeout(()=>loader&&loader.classList.add("done"),280)},wait)}
Promise.race([Promise.allSettled([document.fonts?document.fonts.ready:Promise.resolve(),new Promise(resolve=>{if(photoReady)resolve();else if(loaderPhoto){loaderPhoto.addEventListener("load",resolve,{once:true});loaderPhoto.addEventListener("error",resolve,{once:true})}else resolve()})]),new Promise(resolve=>window.setTimeout(resolve,1800))]).then(finishLoader);
window.addEventListener("load",()=>window.setTimeout(finishLoader,100));
})();