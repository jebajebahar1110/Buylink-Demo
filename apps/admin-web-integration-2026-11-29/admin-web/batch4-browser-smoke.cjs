const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const ledger=JSON.parse(fs.readFileSync(path.join(os.tmpdir(),'buylink-batch4-provision-ledger.json'),'utf8'));
const {password}=JSON.parse(fs.readFileSync(ledger.credentialsPath,'utf8'));
const out=path.join(os.tmpdir(),'buylink-batch4-browser-artifacts');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  const evidence=[];
  try{
    for(const role of ['ASSOCIATION_ADMIN','PURCHASING_OFFICER','FINANCE_OFFICER']){
      const account=ledger.accounts.find(a=>a.role===role&&a.email.includes('_a_'));
      const page=await browser.newPage({viewport:{width:1366,height:900}});
      const responses=[];
      page.on('response',response=>{if(response.url().includes('/api/v1/'))responses.push({url:new URL(response.url()).pathname,status:response.status()})});
      await page.goto('http://localhost:5173/login',{waitUntil:'domcontentloaded'});
      await page.locator('#email').fill(account.email);
      await page.locator('#password').fill(password);
      await page.getByRole('button',{name:'Sign In'}).click();
      await page.waitForURL(url=>!url.pathname.includes('/login'),{timeout:15000});
      await page.screenshot({path:path.join(out,'admin-'+role.toLowerCase()+'.png'),fullPage:true});
      if(role==='FINANCE_OFFICER'){
        await page.goto('http://localhost:5173/payments',{waitUntil:'domcontentloaded'});
        await page.waitForResponse(response=>response.url().includes('/api/v1/finance/shop-payments')&&response.status()===200,{timeout:15000});
        await page.screenshot({path:path.join(out,'admin-finance-payments.png'),fullPage:true});
      }
      assert.ok(responses.some(x=>x.url==='/api/v1/auth/login'&&x.status===200));
      evidence.push({role,url:new URL(page.url()).pathname,responses});
      await page.close();
    }
    const supplier=ledger.accounts.find(a=>a.role==='SUPPLIER'&&a.email.includes('_a_'));
    const page=await browser.newPage({viewport:{width:1366,height:900}});
    const responses=[];page.on('response',response=>{if(response.url().includes('/api/v1/'))responses.push({url:new URL(response.url()).pathname,status:response.status()})});
    await page.goto('http://localhost:5174/',{waitUntil:'domcontentloaded'});
    await page.locator('#email').fill(supplier.email);await page.locator('#password').fill(password);
    await page.locator('form button[type=submit]').click();
    await page.getByText('Product Management',{exact:true}).first().waitFor({timeout:15000});
    await page.getByText('Product Management',{exact:true}).first().click();
    await page.getByText('My Product Proposals').waitFor({timeout:15000});
    await page.screenshot({path:path.join(out,'supplier-product-proposals.png'),fullPage:true});
    evidence.push({role:'SUPPLIER',url:new URL(page.url()).pathname,responses});
    await page.close();
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(evidence,null,2));
    console.log(evidence.map(e=>({role:e.role,url:e.url,login:e.responses.find(r=>r.url.endsWith('/auth/login'))?.status,requests:e.responses.length})));
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
