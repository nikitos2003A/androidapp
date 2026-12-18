const {readFileSync}=require('node:fs');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const path=require('node:path');
const origin='https://appassets.androidplatform.net';
async function create(mock) {
 const portable=process.env.SMENLO_CHROMIUM_MODULE?(await import(process.env.SMENLO_CHROMIUM_MODULE)).default:null;
 const browser=await chromium.launch({executablePath:portable?await portable.executablePath():process.env.SMENLO_CHROMIUM_EXECUTABLE,args:portable?.args??['--no-sandbox'],headless:true});
 const context=await browser.newContext({viewport:{width:Number(process.env.SMENLO_WIDTH)||411,height:Number(process.env.SMENLO_HEIGHT)||864},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block'});
 const calls=[],errors=[];
 await context.addInitScript(()=>{window.bridgeLog=[];window.Device={exportCSV(t){bridgeLog.push(['csv',t])},copy(t){bridgeLog.push(['copy',t])}}});
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin) {calls.push(u.pathname);if(mock&&u.hostname.endsWith('.supabase.co'))return mock(r,u);return r.abort();}
  const p=decodeURIComponent(u.pathname).slice(1)||'index.html';
  if(!/^[a-zA-Z0-9._/-]+$/.test(p)||p.includes('..'))return r.abort();
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
  try{return r.fulfill({body:readFileSync(path.join(__dirname,'../Smenlo/Web',p)),contentType:mime[path.extname(p)]||'application/octet-stream'});}catch{return r.fulfill({status:404});}
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 return {browser,context,page,calls,errors,origin};
}
module.exports={create};
