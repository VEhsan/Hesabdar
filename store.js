// ================== دیتابیس محلی ==================
const DB_KEY = 'shop_accounting_v4';
const DEFAULT_SETTINGS = {
  vatRate: 10, groqKey: '', model: '', modelsCache: [], notifyBrowser: false,
  storeName: 'فروشگاه ودودیان', storePhone: '', storeAddress: '',
  showInvoiceLogo: true, showStampSignature: true
};
let DB = JSON.parse(
  localStorage.getItem(DB_KEY) ||
  localStorage.getItem('shop_accounting_v3') ||
  'null'
) || {};
['products','customers','suppliers','sales','purchases','checks','journal','saleReturns','purchaseReturns','allocations'].forEach(k=>{
  if(!Array.isArray(DB[k])) DB[k] = [];
});
DB.settings = Object.assign({}, DEFAULT_SETTINGS, DB.settings || {});
if(!Array.isArray(DB.settings.modelsCache)) DB.settings.modelsCache = [];
function save(){
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); }
  catch(e){ alert('❌ ذخیره نشد! حافظهٔ مرورگر پر یا غیرفعال است. فوراً پشتیبان بگیرید.'); throw e; }
}
// ردیف‌هایی که دستی تایپ شده‌اند به کالا وصل می‌شوند تا انبار و بهای تمام‌شده درست بماند
function linkProducts(items, isSale){
  return (items||[]).map(it=>{
    if(it.productId || !it.description) return it;
    let p = DB.products.find(x=>x.name===it.description);
    if(!p){
      p = {id:uid(), name:it.description, unit:it.unit||'عدد', price:it.price||0, cost:isSale?0:(it.price||0), stock:0};
      DB.products.push(p);
    }
    return {...it, productId:p.id};
  });
}

const ACCOUNT_NAMES = {
  '1010':'صندوق',
  '1020':'بانک',
  '1031':'مشتریان',
  '1041':'چک‌های دریافتنی',
  '1050':'موجودی کالا',
  '1060':'مالیات خرید',
  '2011':'تأمین‌کنندگان',
  '2021':'چک‌های پرداختنی',
  '2030':'مالیات فروش',
  '3000':'سرمایه',
  '4010':'فروش کالا',
  '4900':'سایر درآمدها',
  '5010':'بهای تمام شده',
  '5900':'سایر هزینه‌ها'
};

// ================== ابزارها ==================
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function num(v){ return Number(String(v).replace(/[^\d.-]/g,'')) || 0; }
function fmt(v){ return (Number(v)||0).toLocaleString('fa-IR'); }
function esc(s){
  return String(s??'').replace(/[&<>"']/g, c => (
    {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]
  ));
}
function getAccountBalance(code){
  let dr=0,cr=0;
  DB.journal.forEach(l=>{ if(l.accountCode===code){ dr+=l.debit||0; cr+=l.credit||0; } });
  return dr - cr;
}

// ================== پنجره‌های داخلی ==================
function closeModal(){
  const r = document.getElementById('modalRoot');
  r.style.display = 'none';
  r.innerHTML = '';
  window._promptCb = null;
  window._confirmCb = null;
  window._alertCb = null;
  window._invoiceCtx = null;
  window._statementCtx = null;
}
function showPrompt(title, initial, cb){
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <h4>${esc(title)}</h4>
        <input id="modalInput" value="${esc(initial||'')}" placeholder="اینجا وارد کنید...">
        <div class="modal-actions">
          <button class="success" onclick="submitPrompt()">تأیید</button>
          <button class="ghost" onclick="closeModal()">انصراف</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
  window._promptCb = cb;
  setTimeout(()=>{
    const inp = document.getElementById('modalInput');
    if(inp){
      inp.focus();
      inp.onkeydown = (e)=>{ if(e.key==='Enter') submitPrompt(); };
    }
  }, 50);
}
function submitPrompt(){
  const val = document.getElementById('modalInput').value.trim();
  const cb = window._promptCb;
  closeModal();
  if(cb) cb(val);
}
function showConfirm(msg, cb){
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <h4>تأیید</h4>
        <p style="line-height:1.8">${esc(msg)}</p>
        <div class="modal-actions">
          <button class="danger" onclick="submitConfirm()">بله</button>
          <button class="ghost" onclick="closeModal()">خیر</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
  window._confirmCb = cb;
}
function submitConfirm(){
  const cb = window._confirmCb;
  closeModal();
  if(cb) cb();
}
function showAlert(msg, cb){
  window._alertCb = cb || null;
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <p style="line-height:1.9;white-space:pre-line">${esc(msg)}</p>
        <div class="modal-actions">
          <button class="success" onclick="submitAlert()">باشه</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function submitAlert(){
  const cb = window._alertCb;
  closeModal();
  if(cb) cb();
}

// ================== نام طرف حساب ==================
function partyName(type,id){
  if(type==='customer'){
    const c = DB.customers.find(x=>x.id===id);
    return c ? c.name : 'مشتری حذف‌شده';
  }
  if(type==='supplier'){
    const s = DB.suppliers.find(x=>x.id===id);
    return s ? s.name : 'تأمین‌کننده حذف‌شده';
  }
  return 'سایر';
}

// ================== محاسبه مانده ==================
function customerBalance(cid){
  let dr=0, cr=0;
  DB.journal.forEach(l=>{
    if(l.accountCode==='1031' && l.subsidiaryType==='customer' && l.subsidiaryId===cid){ dr+=l.debit||0; cr+=l.credit||0; }
  });
  return dr - cr;
}
function supplierBalance(sid){
  let dr=0, cr=0;
  DB.journal.forEach(l=>{
    if(l.accountCode==='2011' && l.subsidiaryType==='supplier' && l.subsidiaryId===sid){ dr+=l.debit||0; cr+=l.credit||0; }
  });
  return cr - dr;
}

// ================== ثبت سند ==================
function addJournalEntry(lines, desc, source, ref){
  const eid = uid();
  lines.forEach(l=>{
    DB.journal.push({
      id: uid(), entryId: eid, date: l.date || todayISO(),
      description: desc, source, ref: ref||null, accountCode: l.accountCode,
      subsidiaryType: l.subsidiaryType || null,
      subsidiaryId: l.subsidiaryId || null,
      debit: l.debit || 0, credit: l.credit || 0
    });
  });
  save();
  return eid;
}

// ================== شماره فاکتور ==================
function nextSaleNo(){
  const max = DB.sales.reduce((m,s)=>Math.max(m, Number(s.no)||1000), 1000);
  return max + 1;
}
function nextPurchaseNo(){
  const max = DB.purchases.reduce((m,p)=>Math.max(m, Number(p.no)||2000), 2000);
  return max + 1;
}

// ================== ثبت فروش ==================
function recordSale(sale){
  const vatRate = DB.settings.vatRate / 100;
  const applyVat = sale.applyVat !== false;
  const cashAccount = sale.cashAccount === 'bank' ? 'bank' : 'cash';

  const saleItems = linkProducts(sale.items, true).map(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    return {
      ...it,
      unit: it.unit || (prod && prod.unit) || 'عدد',
      cost: it.cost != null ? it.cost : (prod ? (prod.cost||0) : 0)
    };
  });
  let gross = 0;
  saleItems.forEach(it=>{ gross += it.qty * it.price; });
  const discount = sale.discount || 0;
  const netSales = Math.max(gross - discount, 0);
  const vatTotal = applyVat ? (netSales * vatRate) : 0;
  const total = netSales + vatTotal;

  let debitAcc, subsidiary = {};
  if(sale.payment==='cash') debitAcc = cashAccount === 'bank' ? '1020' : '1010';
  else if(sale.payment==='check'){
    debitAcc='1041';
    if(sale.customerId) subsidiary={subsidiaryType:'customer',subsidiaryId:sale.customerId};
  } else {
    debitAcc='1031';
    if(sale.customerId) subsidiary={subsidiaryType:'customer',subsidiaryId:sale.customerId};
  }

  const lines = [
    {accountCode:debitAcc, debit:total, credit:0, date:sale.date, ...subsidiary},
    {accountCode:'4010', debit:0, credit:netSales, date:sale.date}
  ];
  if(vatTotal > 0){
    lines.push({accountCode:'2030', debit:0, credit:vatTotal, date:sale.date});
  }

  saleItems.forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(prod){
      const cogs = (it.cost||0) * it.qty;
      if(cogs > 0){
        lines.push({accountCode:'5010', debit:cogs, credit:0, date:sale.date});
        lines.push({accountCode:'1050', debit:0, credit:cogs, date:sale.date});
      }
      prod.stock = (prod.stock||0) - it.qty;
    }
  });

  const saleId = sale.id || uid();
  const saleNo = sale.no || nextSaleNo();
  const journalEntryId = addJournalEntry(lines, 'فروش #'+saleNo, 'sale');

  let checkId = null;
  if(sale.payment==='check' && total > 0){
    const ci = sale.checkInfo || {};
    checkId = uid();
    DB.checks.push({
      id: checkId,
      number: ci.number || ('چک فروش-'+saleNo),
      bank: ci.bank || '',
      sayad: ci.sayad || '',
      dueDate: ci.dueDate || '',
      amount: total, type: 'receivable',
      partyType: sale.customerId ? 'customer' : null,
      partyId: sale.customerId || null,
      status: 'pending', date: sale.date,
      description: ci.description || ''
    });
  }

  DB.sales.push({
    ...sale, items: saleItems, id: saleId, no: saleNo,
    journalEntryId, checkId,
    payment: sale.payment||'cash',
    cashAccount: sale.payment==='cash' ? cashAccount : null,
    applyVat,
    subtotal: netSales, gross, discount, vat: vatTotal, total, vatRate
  });
  save();
}

// ================== ثبت خرید ==================
function recordPurchase(pur){
  const vatRate = DB.settings.vatRate / 100;
  const applyVat = pur.applyVat !== false;
  const cashAccount = pur.cashAccount === 'bank' ? 'bank' : 'cash';

  const purItems = linkProducts(pur.items, false).map(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    return {
      ...it,
      unit: it.unit || (prod && prod.unit) || 'عدد'
    };
  });
  let subtotal = 0;
  purItems.forEach(it=>{ subtotal += it.qty*it.price; });
  const vatTotal = applyVat ? (subtotal * vatRate) : 0;
  const total = subtotal + vatTotal;

  let creditAcc, subsidiary = {};
  if(pur.payment==='cash') creditAcc = cashAccount === 'bank' ? '1020' : '1010';
  else if(pur.payment==='check'){
    creditAcc='2021';
    if(pur.supplierId) subsidiary={subsidiaryType:'supplier',subsidiaryId:pur.supplierId};
  } else {
    creditAcc='2011';
    if(pur.supplierId) subsidiary={subsidiaryType:'supplier',subsidiaryId:pur.supplierId};
  }

  const lines = [
    {accountCode:'1050', debit:subtotal, credit:0, date:pur.date}
  ];
  if(vatTotal > 0){
    lines.push({accountCode:'1060', debit:vatTotal, credit:0, date:pur.date});
  }
  lines.push({accountCode:creditAcc, debit:0, credit:total, date:pur.date, ...subsidiary});

  purItems.forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(prod){
      const oldQty = prod.stock||0, oldCost = prod.cost||0;
      const base = Math.max(oldQty, 0);
      if(base + it.qty > 0) prod.cost = (base*oldCost + it.qty*it.price)/(base + it.qty);
      prod.stock = oldQty + it.qty;
    }
  });

  const purId = pur.id || uid();
  const purNo = pur.no || nextPurchaseNo();
  const journalEntryId = addJournalEntry(lines, 'خرید #'+purNo, 'purchase');

  let checkId = null;
  if(pur.payment==='check' && total > 0){
    const ci = pur.checkInfo || {};
    checkId = uid();
    DB.checks.push({
      id: checkId,
      number: ci.number || ('چک خرید-'+purNo),
      bank: ci.bank || '',
      sayad: ci.sayad || '',
      dueDate: ci.dueDate || '',
      amount: total, type: 'payable',
      partyType: pur.supplierId ? 'supplier' : null,
      partyId: pur.supplierId || null,
      status: 'pending', date: pur.date,
      description: ci.description || ''
    });
  }

  DB.purchases.push({
    ...pur, items: purItems, id: purId, no: purNo,
    journalEntryId, checkId,
    payment: pur.payment||'cash',
    cashAccount: pur.payment==='cash' ? cashAccount : null,
    applyVat,
    subtotal, vat: vatTotal, total, vatRate
  });
  save();
}

// ================== یافتن چک مرتبط با فاکتور ==================
function getSaleCheckRecord(sale){
  if(!sale || sale.payment !== 'check') return null;
  if(sale.checkId){
    const c = DB.checks.find(x=>x.id===sale.checkId);
    if(c) return c;
  }
  if(sale.checkInfo && sale.checkInfo.number){
    const c = DB.checks.find(x=>x.number===sale.checkInfo.number && x.type==='receivable' && x.amount===sale.total);
    if(c) return c;
  }
  return DB.checks.find(x=>x.number==='چک فروش-'+(sale.no||'') && x.type==='receivable') || null;
}
function getPurchaseCheckRecord(pur){
  if(!pur || pur.payment !== 'check') return null;
  if(pur.checkId){
    const c = DB.checks.find(x=>x.id===pur.checkId);
    if(c) return c;
  }
  if(pur.checkInfo && pur.checkInfo.number){
    const c = DB.checks.find(x=>x.number===pur.checkInfo.number && x.type==='payable' && x.amount===pur.total);
    if(c) return c;
  }
  return DB.checks.find(x=>x.number==='چک خرید-'+(pur.no||'') && x.type==='payable') || null;
}

// ================== یافتن فاکتور از روی سند حسابداری ==================
function getSaleByJournal(entryId, desc){
  let sale = DB.sales.find(s=>s.journalEntryId===entryId);
  if(sale) return sale;
  const m = String(desc||'').match(/فروش\s*#(\d+)/);
  if(m){
    const no = Number(m[1]);
    sale = DB.sales.find(s=>Number(s.no)===no);
    if(sale) return sale;
  }
  return null;
}
function getPurchaseByJournal(entryId, desc){
  let pur = DB.purchases.find(p=>p.journalEntryId===entryId);
  if(pur) return pur;
  const m = String(desc||'').match(/خرید\s*#(\d+)/);
  if(m){
    const no = Number(m[1]);
    pur = DB.purchases.find(p=>Number(p.no)===no);
    if(pur) return pur;
  }
  return null;
}

// ================== چک مربوط به یک سند ==================
function findCheckForEntry(lines){
  const l = lines[0];
  if(l.ref) return DB.checks.find(c=>c.id===l.ref) || null;
  const num = ((l.description||'').match(/#(.*)/)||[])[1];
  if(num === undefined) return null;
  const want = l.source==='check_clear' ? 'cleared' : l.source==='check_bounce' ? 'bounced' : 'pending';
  const amt = l.debit||l.credit||0;
  const same = DB.checks.filter(c=>c.number===num.trim() && c.amount===amt);
  return same.find(c=>c.status===want) || same[0] || null;
}

// ================== دلیل ممنوعیت حذف سند ==================
function getJournalDeleteBlockReason(entryId){
  const lines = DB.journal.filter(l=>l.entryId===entryId);
  if(!lines.length) return 'سند پیدا نشد';
  const src = lines[0].source;
  const desc = lines[0].description || '';

  if(src === 'sale'){
    if(getSaleByJournal(entryId, desc))
      return 'این سند مربوط به فاکتور فروش است؛ از صفحهٔ فروش حذف یا ویرایش کنید.';
  }
  if(src === 'purchase'){
    if(getPurchaseByJournal(entryId, desc))
      return 'این سند مربوط به فاکتور خرید است؛ از صفحهٔ خرید حذف یا ویرایش کنید.';
  }
  if(src === 'sale_return'){
    const exists = (DB.saleReturns||[]).some(r=> r.saleNo && new RegExp('#\\s*'+r.saleNo+'(?!\\d)').test(desc));
    if(exists) return 'این سند مربوط به برگشت از فروش است؛ امکان حذف مستقیم وجود ندارد.';
  }
  if(src === 'purchase_return'){
    const exists = (DB.purchaseReturns||[]).some(r=> r.purchaseNo && new RegExp('#\\s*'+r.purchaseNo+'(?!\\d)').test(desc));
    if(exists) return 'این سند مربوط به برگشت از خرید است؛ امکان حذف مستقیم وجود ندارد.';
  }
  if(src === 'check_create'){
    const c = findCheckForEntry(lines);
    if(c && c.status !== 'pending') return 'این چک تسویه یا برگشت شده است؛ اول سند تسویه/برگشت آن را حذف کنید.';
  }
  return null;
}

// ================== حذف / اصلاح فروش و خرید ==================
function deleteSaleRecord(saleId){
  const sale = DB.sales.find(s=>s.id===saleId);
  if(!sale) return;

  const rets = (DB.saleReturns||[]).filter(r=>r.saleId===saleId);
  if(rets.length) throw new Error('برای این فاکتور برگشت از فروش ثبت شده است؛ امکان حذف/ویرایش مستقیم وجود ندارد.');

  if(getSaleAllocatedTotal(saleId) > 0.01)
    throw new Error('این فاکتور پرداخت/تسویه ثبت‌شده دارد؛ امکان حذف/ویرایش مستقیم وجود ندارد.');

  const chk = getSaleCheckRecord(sale);
  if(chk && chk.status !== 'pending')
    throw new Error('چک این فاکتور قبلاً تسویه یا برگشت شده است؛ امکان حذف/ویرایش مستقیم وجود ندارد.');

  const eids = new Set();
  if(sale.journalEntryId) eids.add(sale.journalEntryId);
  DB.journal.forEach(l=>{
    if(l.source==='sale'){
      if(sale.journalEntryId && l.entryId===sale.journalEntryId) eids.add(l.entryId);
      else if(l.description==='فروش #'+(sale.no||'')) eids.add(l.entryId);
    }
  });
  if(eids.size){
    DB.journal = DB.journal.filter(l=>!eids.has(l.entryId));
  }

  if(chk && chk.status==='pending'){
    DB.checks = DB.checks.filter(c=>c.id!==chk.id);
  }

  (sale.items||[]).forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(prod) prod.stock = (prod.stock||0) + (it.qty||0);
  });

  DB.allocations = (DB.allocations||[]).filter(a=>a.saleId!==saleId);
  DB.sales = DB.sales.filter(s=>s.id!==saleId);
  save();
}

function deletePurchaseRecord(purId){
  const pur = DB.purchases.find(p=>p.id===purId);
  if(!pur) return;

  const rets = (DB.purchaseReturns||[]).filter(r=>r.purchaseId===purId);
  if(rets.length) throw new Error('برای این خرید برگشت از خرید ثبت شده است؛ امکان حذف/ویرایش مستقیم وجود ندارد.');

  const chk = getPurchaseCheckRecord(pur);
  if(chk && chk.status !== 'pending')
    throw new Error('چک این خرید قبلاً تسویه یا برگشت شده است؛ امکان حذف/ویرایش مستقیم وجود ندارد.');

  const eids = new Set();
  if(pur.journalEntryId) eids.add(pur.journalEntryId);
  DB.journal.forEach(l=>{
    if(l.source==='purchase'){
      if(pur.journalEntryId && l.entryId===pur.journalEntryId) eids.add(l.entryId);
      else if(l.description==='خرید #'+(pur.no||'')) eids.add(l.entryId);
    }
  });
  if(eids.size){
    DB.journal = DB.journal.filter(l=>!eids.has(l.entryId));
  }

  if(chk && chk.status==='pending'){
    DB.checks = DB.checks.filter(c=>c.id!==chk.id);
  }

  (pur.items||[]).forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(!prod) return;
    const stock = prod.stock||0, left = stock - (it.qty||0);
    if(left > 0){
      const c = (stock*(prod.cost||0) - (it.qty||0)*(it.price||0))/left;
      if(c > 0) prod.cost = c;
    }
    prod.stock = left;
  });

  DB.purchases = DB.purchases.filter(p=>p.id!==purId);
  save();
}

// ================== ثبت دستی چک ==================
function addManualCheck(data){
  const check = {
    id: uid(),
    number: data.number || '',
    bank: data.bank || '',
    sayad: data.sayad || '',
    dueDate: data.dueDate || '',
    amount: data.amount || 0,
    type: data.type === 'payable' ? 'payable' : 'receivable',
    partyType: data.partyType || null,
    partyId: data.partyId || null,
    status: 'pending',
    date: data.date || todayISO(),
    description: data.description || ''
  };
  const lines = [];
  if(check.type === 'receivable'){
    lines.push({accountCode:'1041', debit:check.amount, credit:0, date:check.date});
    if(check.partyType === 'customer' && check.partyId){
      lines.push({accountCode:'1031', debit:0, credit:check.amount, date:check.date, subsidiaryType:'customer', subsidiaryId:check.partyId});
    } else {
      lines.push({accountCode:'4900', debit:0, credit:check.amount, date:check.date});
    }
  } else {
    lines.push({accountCode:'2021', debit:0, credit:check.amount, date:check.date});
    if(check.partyType === 'supplier' && check.partyId){
      lines.push({accountCode:'2011', debit:check.amount, credit:0, date:check.date, subsidiaryType:'supplier', subsidiaryId:check.partyId});
    } else {
      lines.push({accountCode:'5900', debit:check.amount, credit:0, date:check.date});
    }
  }
  DB.checks.push(check);
  addJournalEntry(lines, 'ثبت چک #'+check.number, 'check_create', check.id);
  save();
  return check;
}

// ================== تسویه / برگشت چک ==================
function clearCheck(cid){
  const c = DB.checks.find(x=>x.id===cid);
  if(!c || c.status!=='pending') return;
  c.status = 'cleared';
  let lines;
  if(c.type==='payable'){
    lines = [
      {accountCode:'2021', debit:c.amount, credit:0, date:todayISO()},
      {accountCode:'1020', debit:0, credit:c.amount, date:todayISO()}
    ];
  } else {
    lines = [
      {accountCode:'1020', debit:c.amount, credit:0, date:todayISO()},
      {accountCode:'1041', debit:0, credit:c.amount, date:todayISO()}
    ];
  }
  addJournalEntry(lines, 'تسویه چک #'+c.number, 'check_clear', c.id);
  save(); render();
}

function bounceCheck(cid){
  const c = DB.checks.find(x=>x.id===cid);
  if(!c || c.status!=='pending') return;
  c.status = 'bounced';
  c.removedAllocs = (DB.allocations||[]).filter(a => a.sourceType==='check' && a.sourceId===c.id);
  DB.allocations = (DB.allocations||[]).filter(a => !(a.sourceType==='check' && a.sourceId===c.id));
  const lines = [];
  if(c.type === 'receivable'){
    lines.push({accountCode:'1041', debit:0, credit:c.amount, date:todayISO()});
    if(c.partyType === 'customer' && c.partyId){
      lines.push({accountCode:'1031', debit:c.amount, credit:0, date:todayISO(), subsidiaryType:'customer', subsidiaryId:c.partyId});
    } else {
      lines.push({accountCode:'4900', debit:c.amount, credit:0, date:todayISO()});
    }
  } else {
    lines.push({accountCode:'2021', debit:c.amount, credit:0, date:todayISO()});
    if(c.partyType === 'supplier' && c.partyId){
      lines.push({accountCode:'2011', debit:0, credit:c.amount, date:todayISO(), subsidiaryType:'supplier', subsidiaryId:c.partyId});
    } else {
      lines.push({accountCode:'5900', debit:0, credit:c.amount, date:todayISO()});
    }
  }
  addJournalEntry(lines, 'برگشت چک #'+c.number, 'check_bounce', c.id);
  save(); render();
}

// ================== خزانه‌داری (صندوق و بانک) ==================
function postTreasury(tx){
  const date = tx.date || todayISO();
  const amount = tx.amount || 0;
  const cashAcc = tx.account === 'bank' ? '1020' : '1010';
  const lines = [];
  if(tx.direction === 'in'){
    lines.push({accountCode:cashAcc, debit:amount, credit:0, date});
    if(tx.partyType === 'customer' && tx.partyId){
      lines.push({accountCode:'1031', debit:0, credit:amount, date, subsidiaryType:'customer', subsidiaryId:tx.partyId});
    } else if(tx.partyType === 'supplier' && tx.partyId){
      lines.push({accountCode:'2011', debit:0, credit:amount, date, subsidiaryType:'supplier', subsidiaryId:tx.partyId});
    } else {
      lines.push({accountCode: tx.partyType==='owner' ? '3000' : '4900', debit:0, credit:amount, date});
    }
  } else {
    if(tx.partyType === 'supplier' && tx.partyId){
      lines.push({accountCode:'2011', debit:amount, credit:0, date, subsidiaryType:'supplier', subsidiaryId:tx.partyId});
    } else if(tx.partyType === 'customer' && tx.partyId){
      lines.push({accountCode:'1031', debit:amount, credit:0, date, subsidiaryType:'customer', subsidiaryId:tx.partyId});
    } else {
      lines.push({accountCode: tx.partyType==='owner' ? '3000' : '5900', debit:amount, credit:0, date});
    }
    lines.push({accountCode:cashAcc, debit:0, credit:amount, date});
  }
  const eid = addJournalEntry(lines, tx.description || (tx.direction==='in' ? 'دریافت' : 'پرداخت'), 'treasury');
  save();
  return eid;
}
function postTransfer(tx){
  const date = tx.date || todayISO();
  const amount = tx.amount || 0;
  const fromAcc = tx.from === 'bank' ? '1020' : '1010';
  const toAcc = tx.to === 'bank' ? '1020' : '1010';
  if(fromAcc === toAcc) return null;
  const lines = [
    {accountCode:toAcc, debit:amount, credit:0, date},
    {accountCode:fromAcc, debit:0, credit:amount, date}
  ];
  const eid = addJournalEntry(lines, tx.description || 'انتقال بین صندوق و بانک', 'transfer');
  save();
  return eid;
}

// ================== حذف سند بانکی / روزنامه ==================
function deleteJournalEntry(entryId){
  const lines = DB.journal.filter(l=>l.entryId===entryId);
  if(!lines.length) return;
  const block = getJournalDeleteBlockReason(entryId);
  if(block) throw new Error(block);

  const src = lines[0].source;
  const desc = lines[0].description || '';
  const date = lines[0].date || todayISO();

  if(src === 'settle_invoice'){
    const line1031 = lines.find(l=>l.accountCode==='1031');
    const amt = line1031 ? (line1031.credit||line1031.debit||0) : 0;
    DB.allocations = (DB.allocations||[]).filter(a=>{
      if(a.sourceType==='settle' && (a.sourceId===entryId || (!a.sourceId && a.amount===amt && a.date===date))) return false;
      return true;
    });
  } else if(src === 'treasury'){
    const cashLine = lines.find(l=>l.accountCode==='1010' || l.accountCode==='1020');
    const amt = cashLine ? (cashLine.debit||cashLine.credit||0) : 0;
    DB.allocations = (DB.allocations||[]).filter(a=>{
      if(a.sourceType==='treasury' && (a.sourceId===entryId || (!a.sourceId && a.amount===amt && a.date===date))) return false;
      return true;
    });
  } else if(src === 'check_create' || src === 'check_clear' || src === 'check_bounce'){
    const c = findCheckForEntry(lines);
    if(c && src === 'check_create'){
      DB.checks = DB.checks.filter(x=>x.id!==c.id);
      DB.allocations = (DB.allocations||[]).filter(a=>!(a.sourceType==='check' && a.sourceId===c.id));
    } else if(c){
      c.status = 'pending';
      if(src === 'check_bounce' && c.removedAllocs){
        DB.allocations.push(...c.removedAllocs);
        delete c.removedAllocs;
      }
    }
  }

  DB.journal = DB.journal.filter(l=>l.entryId!==entryId);
  save();
}

function getTreasuryEntryInfo(entryId){
  const lines = DB.journal.filter(l=>l.entryId===entryId);
  if(!lines.length) return null;
  const date = lines[0].date;
  const description = lines[0].description || '';
  const cashLine = lines.find(l=>l.accountCode==='1010');
  const bankLine = lines.find(l=>l.accountCode==='1020');
  if(cashLine && bankLine){
    const from = (cashLine.credit||0) > 0 ? 'cash' : 'bank';
    const to = (cashLine.debit||0) > 0 ? 'cash' : 'bank';
    return {
      mode:'transfer', date, description,
      amount: cashLine.debit || cashLine.credit,
      from, to
    };
  }
  const cashOrBank = cashLine || bankLine;
  if(!cashOrBank) return null;
  const account = cashLine ? 'cash' : 'bank';
  const isIn = (cashOrBank.debit||0) > 0;
  const amount = isIn ? cashOrBank.debit : cashOrBank.credit;
  const otherLine = lines.find(l=>l!==cashOrBank);
  let partyType = 'other', partyId = null;
  if(otherLine){
    if(otherLine.accountCode==='1031'){ partyType='customer'; partyId=otherLine.subsidiaryId; }
    else if(otherLine.accountCode==='3000'){ partyType='owner'; }
    else if(otherLine.accountCode==='2011'){ partyType='supplier'; partyId=otherLine.subsidiaryId; }
  }
  return {
    mode: isIn ? 'in' : 'out',
    date, description, amount, account, partyType, partyId
  };
}

// ================== تسویه فاکتورهای نسیه ==================
function getSaleReturnedTotal(saleId){
  return (DB.saleReturns||[]).filter(r=>r.saleId===saleId).reduce((a,r)=>a+(r.totalAmount||0),0);
}
function getSaleAllocatedTotal(saleId){
  return (DB.allocations||[]).filter(a=>a.saleId===saleId).reduce((a,x)=>a+(x.amount||0),0);
}
function saleRemaining(sale){
  const ret = getSaleReturnedTotal(sale.id);
  const alloc = getSaleAllocatedTotal(sale.id);
  return Math.max((sale.total||0) - ret - alloc, 0);
}
function getOpenCreditSales(customerId){
  return DB.sales
    .filter(s=>s.payment==='credit' && (!customerId || s.customerId===customerId))
    .map(s=>({
      sale: s,
      remaining: saleRemaining(s),
      returned: getSaleReturnedTotal(s.id),
      allocated: getSaleAllocatedTotal(s.id)
    }))
    .filter(x=>x.remaining > 0.01)
    .sort((a,b)=> (a.sale.date||'').localeCompare(b.sale.date||''));
}
function allocateCustomerPayment(customerId, amount, sourceType, sourceId, date, description){
  let left = amount;
  const open = getOpenCreditSales(customerId);
  const created = [];
  for(const o of open){
    if(left <= 0.01) break;
    const pay = Math.min(left, o.remaining);
    if(pay > 0.01){
      const alloc = {
        id: uid(), saleId: o.sale.id, amount: pay, date: date||todayISO(),
        sourceType: sourceType||'manual', sourceId: sourceId||null,
        description: description||''
      };
      DB.allocations.push(alloc);
      created.push(alloc);
      left -= pay;
    }
  }
  save();
  return created;
}
function settleSaleInvoice(saleId, amount, account, date, description){
  const sale = DB.sales.find(s=>s.id===saleId);
  if(!sale) throw new Error('فاکتور پیدا نشد');
  const remaining = saleRemaining(sale);
  if(remaining <= 0.01) throw new Error('این فاکتور قبلاً تسویه شده');
  if(amount <= 0) throw new Error('مبلغ نامعتبر');
  if(amount > remaining + 0.01) amount = remaining;
  const accCode = account === 'bank' ? '1020' : '1010';
  const lines = [
    {accountCode: accCode, debit: amount, credit: 0, date: date||todayISO()},
    {accountCode:'1031', debit:0, credit:amount, date:date||todayISO(), subsidiaryType:'customer', subsidiaryId:sale.customerId}
  ];
  const eid = addJournalEntry(lines, description || ('تسویه فاکتور ' + (sale.no||'')), 'settle_invoice');
  const alloc = {
    id: uid(), saleId, amount, date: date||todayISO(),
    sourceType:'settle', sourceId:eid, description: description||''
  };
  DB.allocations.push(alloc);
  save();
  return alloc;
}

// مقدار قبلاً برگشت‌شدهٔ یک ردیف (برگشت‌های قدیمی شمارهٔ ردیف ندارند)
function returnedQty(list, key, docId, idx, docItems){
  const src = docItems[idx];
  const same = x => x.productId === (src.productId||null) && x.description === (src.description||'') && x.price === (src.price||0);
  let exact = 0, legacy = 0;
  (list||[]).filter(r=>r[key]===docId).forEach(r=>(r.items||[]).forEach(x=>{
    if(x.line === idx) exact += x.qty||0;
    else if(x.line === undefined && same(x)) legacy += x.qty||0;
  }));
  docItems.slice(0, idx).forEach(p=>{
    if(same({productId:p.productId||null, description:p.description||'', price:p.price||0})) legacy -= Math.min(Math.max(legacy,0), p.qty||0);
  });
  return exact + Math.max(legacy,0);
}

// ================== برگشت از فروش ==================
function processSaleReturn(saleId, qtyByIndex, refundType, reason, dateISO){
  const sale = DB.sales.find(s=>s.id===saleId);
  if(!sale) throw new Error('فاکتور پیدا نشد');
  const grossTotal = (sale.items||[]).reduce((a,it)=>a+(it.qty||0)*(it.price||0),0);
  const vatRate = sale.applyVat === false ? 0 : (sale.vatRate != null ? sale.vatRate : (sale.subtotal>0 ? sale.vat/sale.subtotal : DB.settings.vatRate/100));
  let returnGross=0, cogsReturn=0;
  const items=[];
  (sale.items||[]).forEach((it, idx)=>{
    const q = qtyByIndex[idx] || 0;
    if(q<=0) return;
    if(q > (it.qty||0) - returnedQty(DB.saleReturns, 'saleId', saleId, idx, sale.items) + 0.0001) throw new Error('مقدار برگشتی بیشتر از مقدار باقی‌مانده فاکتور است: ' + (it.description||''));
    const gross = q * (it.price||0);
    const costUnit = it.cost != null ? it.cost : (DB.products.find(p=>p.id===it.productId)?.cost||0);
    const costAmt = q * costUnit;
    returnGross += gross;
    cogsReturn += costAmt;
    items.push({
      line: idx, productId: it.productId||null, description: it.description||'',
      unit: it.unit||'عدد',
      qty:q, price:it.price||0, gross, costUnit, costAmount:costAmt
    });
  });
  if(!items.length) throw new Error('هیچ کالایی برای برگشت انتخاب نشده');

  const discountShare = grossTotal>0 ? (sale.discount||0) * (returnGross/grossTotal) : 0;
  const netAmount = returnGross - discountShare;
  const vatAmount = netAmount * vatRate;
  const totalAmount = netAmount + vatAmount;
  const refund = (refundType === 'credit' && sale.customerId) ? 'credit' : (refundType === 'bank' ? 'bank' : 'cash');
  // فاکتور نسیه: فقط بخشی که واقعاً پول گرفته‌ایم نقدی برمی‌گردد
  const toDebt = refund === 'credit' ? totalAmount
    : (sale.payment === 'credit' && sale.customerId ? Math.min(totalAmount, saleRemaining(sale)) : 0);

  const lines = [
    {accountCode:'4010', debit:netAmount, credit:0, date:dateISO}
  ];
  if(vatAmount > 0){
    lines.push({accountCode:'2030', debit:vatAmount, credit:0, date:dateISO});
  }
  if(toDebt > 0){
    lines.push({accountCode:'1031', debit:0, credit:toDebt, date:dateISO, subsidiaryType:'customer', subsidiaryId:sale.customerId});
  }
  if(totalAmount - toDebt > 0.001){
    lines.push({accountCode: refund==='bank'?'1020':'1010', debit:0, credit:totalAmount - toDebt, date:dateISO});
  }
  if(cogsReturn>0){
    lines.push({accountCode:'1050', debit:cogsReturn, credit:0, date:dateISO});
    lines.push({accountCode:'5010', debit:0, credit:cogsReturn, date:dateISO});
  }

  const ret = {
    id: uid(), saleId, saleNo: sale.no||'', date: dateISO, items,
    gross: returnGross, discountShare, netAmount, vatAmount, totalAmount,
    cogsAmount: cogsReturn, refundType: refund, reason: reason||'',
    customerId: sale.customerId||null
  };
  DB.saleReturns.push(ret);
  addJournalEntry(lines, 'برگشت از فروش '+(sale.no?('# '+sale.no):''), 'sale_return');
  items.forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(prod) prod.stock = (prod.stock||0) + it.qty;
  });
  save();
  return ret;
}

// ================== برگشت از خرید ==================
function processPurchaseReturn(purchaseId, qtyByIndex, refundType, reason, dateISO){
  const pur = DB.purchases.find(p=>p.id===purchaseId);
  if(!pur) throw new Error('خرید پیدا نشد');
  const vatRate = pur.applyVat === false ? 0 : (pur.vatRate != null ? pur.vatRate : (pur.subtotal>0 ? pur.vat/pur.subtotal : DB.settings.vatRate/100));
  let retSubtotal=0;
  const items=[];
  (pur.items||[]).forEach((it, idx)=>{
    const q = qtyByIndex[idx] || 0;
    if(q<=0) return;
    if(q > (it.qty||0) - returnedQty(DB.purchaseReturns, 'purchaseId', purchaseId, idx, pur.items) + 0.0001) throw new Error('مقدار برگشتی بیشتر از مقدار باقی‌مانده خرید است: ' + (it.description||''));
    const subtotal = q*(it.price||0);
    retSubtotal += subtotal;
    items.push({line:idx, productId:it.productId||null, description:it.description||'', unit:it.unit||'عدد', qty:q, price:it.price||0, subtotal});
  });
  if(!items.length) throw new Error('هیچ کالایی برای برگشت انتخاب نشده');

  const retVat = retSubtotal * vatRate;
  const totalAmount = retSubtotal + retVat;
  const refund = (refundType === 'credit' && pur.supplierId) ? 'credit' : (refundType === 'bank' ? 'bank' : 'cash');
  const fromDebt = refund === 'credit' ? totalAmount
    : (pur.payment === 'credit' && pur.supplierId ? Math.min(totalAmount, Math.max(supplierBalance(pur.supplierId),0)) : 0);

  const lines = [
    {accountCode:'1050', debit:0, credit:retSubtotal, date:dateISO}
  ];
  if(retVat > 0){
    lines.push({accountCode:'1060', debit:0, credit:retVat, date:dateISO});
  }
  if(fromDebt > 0){
    lines.push({accountCode:'2011', debit:fromDebt, credit:0, date:dateISO, subsidiaryType:'supplier', subsidiaryId:pur.supplierId});
  }
  if(totalAmount - fromDebt > 0.001){
    lines.push({accountCode: refund==='bank'?'1020':'1010', debit:totalAmount - fromDebt, credit:0, date:dateISO});
  }

  const ret = {
    id:uid(), purchaseId, purchaseNo: pur.no||'', date:dateISO, items,
    subtotal:retSubtotal, vat:retVat, totalAmount, refundType:refund,
    reason:reason||'', supplierId: pur.supplierId||null
  };
  DB.purchaseReturns.push(ret);
  addJournalEntry(lines, 'برگشت از خرید '+(pur.no?('# '+pur.no):''), 'purchase_return');
  items.forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(prod){
      const oldQty = prod.stock||0, oldCost = prod.cost||0;
      const newQty = oldQty - it.qty;
      if(newQty > 0){
        const newCost = (oldQty*oldCost - it.qty*it.price)/newQty;
        prod.cost = newCost > 0 ? newCost : oldCost;
      }
      prod.stock = newQty;
    }
  });
  save();
  return ret;
}

// ================== تراز آزمایشی ==================
function trialBalance(){
  const map = {};
  Object.keys(ACCOUNT_NAMES).forEach(k=>map[k]={name:ACCOUNT_NAMES[k],dr:0,cr:0});
  DB.journal.forEach(l=>{
    if(map[l.accountCode]){ map[l.accountCode].dr += l.debit||0; map[l.accountCode].cr += l.credit||0; }
  });
  let tdr=0,tcr=0;
  const rows = Object.entries(map).map(([code,v])=>{
    const bal = v.dr - v.cr;
    const dr = bal>0?bal:0, cr = bal<0?-bal:0;
    tdr+=dr; tcr+=cr;
    return {code,name:v.name,dr,cr};
  });
  return {rows,totalDr:tdr,totalCr:tcr};
}

// ================== چک‌های نزدیک سررسید ==================
function getDueChecks(){
  const res = [];
  DB.checks.forEach(c=>{
    if(c.status !== 'pending' || !c.dueDate) return;
    const diff = daysUntil(c.dueDate);
    if(diff !== null && diff <= 1) res.push({...c, _diff: diff});
  });
  res.sort((a,b)=> a._diff - b._diff);
  return res;
}

// ================== محاسبه گزارش ==================
function computeReport(fromISO, toISO){
  const inRange = d => (!fromISO || d >= fromISO) && (!toISO || d <= toISO);
  let salesNet=0, cogs=0, otherIncome=0, expenses=0;
  DB.journal.forEach(l=>{
    if(!inRange(l.date)) return;
    const d = l.debit||0, c = l.credit||0;
    if(l.accountCode==='4010') salesNet += (c - d);
    if(l.accountCode==='5010') cogs += (d - c);
    if(l.accountCode==='4900') otherIncome += (c - d);
    if(l.accountCode==='5900') expenses += (d - c);
  });
  const grossProfit = salesNet - cogs;
  const netProfit = grossProfit + otherIncome - expenses;

  const salesIn = DB.sales.filter(s=>inRange(s.date));
  const purchasesIn = DB.purchases.filter(p=>inRange(p.date));
  const saleReturnsIn = (DB.saleReturns||[]).filter(r=>inRange(r.date));
  const purchaseReturnsIn = (DB.purchaseReturns||[]).filter(r=>inRange(r.date));

  const salesByPay = {cash:0, credit:0, check:0};
  salesIn.forEach(s=>{ salesByPay[s.payment] = (salesByPay[s.payment]||0) + (s.total||0); });
  saleReturnsIn.forEach(r=>{
    const s = DB.sales.find(x=>x.id===r.saleId);
    if(s && salesByPay[s.payment] !== undefined) salesByPay[s.payment] -= r.totalAmount;
  });

  const purchaseTotal = purchasesIn.reduce((a,p)=>a+(p.total||0),0)
    - purchaseReturnsIn.reduce((a,r)=>a+(r.totalAmount||0),0);

  const prodMap = new Map();
  salesIn.forEach(s=>{
    (s.items||[]).forEach(it=>{
      const key = it.productId || it.description || '—';
      if(!prodMap.has(key)) prodMap.set(key, {
        name: it.description || (DB.products.find(p=>p.id===it.productId)?.name) || '—',
        unit: it.unit || 'عدد',
        qty:0, revenue:0, cost:0
      });
      const m = prodMap.get(key);
      m.qty += it.qty||0;
      m.revenue += (it.qty||0)*(it.price||0);
      const c = it.cost != null ? it.cost : (DB.products.find(p=>p.id===it.productId)?.cost||0);
      m.cost += (it.qty||0)*c;
    });
  });
  saleReturnsIn.forEach(r=>{
    (r.items||[]).forEach(it=>{
      const key = it.productId || it.description || '—';
      const m = prodMap.get(key);
      if(m){
        m.qty -= it.qty||0;
        m.revenue -= it.gross || (it.qty||0)*(it.price||0);
        m.cost -= it.costAmount || 0;
      }
    });
  });
  const topProducts = [...prodMap.values()]
    .filter(m=>m.qty > 0.0001 || m.revenue > 0)
    .sort((a,b)=> b.revenue - a.revenue)
    .slice(0,10);

  const openInvoices = getOpenCreditSales();
  return {
    fromISO, toISO,
    salesNet, cogs, grossProfit, otherIncome, expenses, netProfit,
    salesIn, purchasesIn, saleReturnsIn, purchaseReturnsIn,
    salesByPay, purchaseTotal, topProducts, openInvoices
  };
}