// ================== دیتابیس محلی ==================
const DB_KEY = 'shop_accounting_v4';
let DB = JSON.parse(
  localStorage.getItem(DB_KEY) ||
  localStorage.getItem('shop_accounting_v3') ||
  'null'
) || {
  products: [], customers: [], suppliers: [],
  sales: [], purchases: [], checks: [], journal: [],
  settings: { vatRate: 10, groqKey: '', model: '', modelsCache: [] }
};
if(!DB.settings) DB.settings = { vatRate: 10, groqKey: '', model: '', modelsCache: [] };
if(!DB.settings.modelsCache) DB.settings.modelsCache = [];
function save(){ localStorage.setItem(DB_KEY, JSON.stringify(DB)); }

// ================== ابزارها ==================
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function num(v){ return Number(String(v).replace(/[^\d.-]/g,'')) || 0; }
function fmt(v){ return (Number(v)||0).toLocaleString('fa-IR'); }
function esc(s){
  return String(s??'').replace(/[&<>"']/g, c => (
    {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]
  ));
}

// ================== پنجره‌های داخلی (جایگزین prompt/alert/confirm) ==================
function closeModal(){
  const r = document.getElementById('modalRoot');
  r.style.display = 'none';
  r.innerHTML = '';
  window._promptCb = null;
  window._confirmCb = null;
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
function showAlert(msg){
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <p style="line-height:1.9;white-space:pre-line">${esc(msg)}</p>
        <div class="modal-actions">
          <button class="success" onclick="closeModal()">باشه</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}

// ================== محاسبه مانده ==================
function customerBalance(cid){
  let dr=0, cr=0;
  DB.journal.forEach(l=>{
    if(l.subsidiaryType==='customer' && l.subsidiaryId===cid){ dr+=l.debit||0; cr+=l.credit||0; }
  });
  return dr - cr;
}
function supplierBalance(sid){
  let dr=0, cr=0;
  DB.journal.forEach(l=>{
    if(l.subsidiaryType==='supplier' && l.subsidiaryId===sid){ dr+=l.debit||0; cr+=l.credit||0; }
  });
  return cr - dr;
}

// ================== ثبت سند ==================
function addJournalEntry(lines, desc, source){
  const eid = uid();
  lines.forEach(l=>{
    DB.journal.push({
      id: uid(), entryId: eid, date: l.date || todayISO(),
      description: desc, source, accountCode: l.accountCode,
      subsidiaryType: l.subsidiaryType || null,
      subsidiaryId: l.subsidiaryId || null,
      debit: l.debit || 0, credit: l.credit || 0
    });
  });
  save();
  return eid;
}

// ================== ثبت فروش ==================
function recordSale(sale){
  const vatRate = DB.settings.vatRate / 100;
  let gross = 0;
  sale.items.forEach(it=>{ gross += it.qty * it.price; });
  const discount = sale.discount || 0;
  const netSales = Math.max(gross - discount, 0);
  const vatTotal = netSales * vatRate;
  const total = netSales + vatTotal;

  let debitAcc, subsidiary = {};
  if(sale.payment==='cash') debitAcc='1010';
  else if(sale.payment==='check'){
    debitAcc='1041';
    if(sale.customerId) subsidiary={subsidiaryType:'customer',subsidiaryId:sale.customerId};
  } else {
    debitAcc='1031';
    if(sale.customerId) subsidiary={subsidiaryType:'customer',subsidiaryId:sale.customerId};
  }

  const lines = [
    {accountCode:debitAcc, debit:total, credit:0, date:sale.date, ...subsidiary},
    {accountCode:'4010', debit:0, credit:netSales, date:sale.date},
    {accountCode:'2030', debit:0, credit:vatTotal, date:sale.date}
  ];

  sale.items.forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(prod){
      const cogs = (prod.cost||0) * it.qty;
      if(cogs > 0){
        lines.push({accountCode:'5010', debit:cogs, credit:0, date:sale.date});
        lines.push({accountCode:'1050', debit:0, credit:cogs, date:sale.date});
      }
      prod.stock = (prod.stock||0) - it.qty;
    }
  });

  const saleId = uid();
  addJournalEntry(lines, 'فروش', 'sale');

  if(sale.payment==='check' && total > 0){
    DB.checks.push({
      id: uid(), number: 'چک فروش-'+saleId.slice(-4),
      amount: total, type: 'receivable',
      partyType: sale.customerId ? 'customer' : null,
      partyId: sale.customerId || null,
      status: 'pending', date: sale.date
    });
  }

  DB.sales.push({...sale, id: saleId, subtotal: netSales, gross, discount, vat: vatTotal, total});
  save();
}

// ================== ثبت خرید ==================
function recordPurchase(pur){
  const vatRate = DB.settings.vatRate / 100;
  let subtotal = 0;
  pur.items.forEach(it=>{ subtotal += it.qty*it.price; });
  const vatTotal = subtotal * vatRate;
  const total = subtotal + vatTotal;

  let creditAcc, subsidiary = {};
  if(pur.payment==='cash') creditAcc='1010';
  else if(pur.payment==='check'){
    creditAcc='2021';
    if(pur.supplierId) subsidiary={subsidiaryType:'supplier',subsidiaryId:pur.supplierId};
  } else {
    creditAcc='2011';
    if(pur.supplierId) subsidiary={subsidiaryType:'supplier',subsidiaryId:pur.supplierId};
  }

  const lines = [
    {accountCode:'1050', debit:subtotal, credit:0, date:pur.date},
    {accountCode:'1060', debit:vatTotal, credit:0, date:pur.date},
    {accountCode:creditAcc, debit:0, credit:total, date:pur.date, ...subsidiary}
  ];

  pur.items.forEach(it=>{
    const prod = DB.products.find(p=>p.id===it.productId);
    if(prod){
      const oldQty = prod.stock||0, oldCost = prod.cost||0;
      const newQty = oldQty + it.qty;
      if(newQty>0) prod.cost = (oldQty*oldCost + it.qty*it.price)/newQty;
      prod.stock = newQty;
    }
  });

  const purId = uid();
  addJournalEntry(lines, 'خرید', 'purchase');

  if(pur.payment==='check' && total > 0){
    DB.checks.push({
      id: uid(), number: 'چک خرید-'+purId.slice(-4),
      amount: total, type: 'payable',
      partyType: pur.supplierId ? 'supplier' : null,
      partyId: pur.supplierId || null,
      status: 'pending', date: pur.date
    });
  }

  DB.purchases.push({...pur, id: purId, subtotal, vat: vatTotal, total});
  save();
}

// ================== تسویه چک ==================
function clearCheck(cid){
  const c = DB.checks.find(x=>x.id===cid);
  if(!c || c.status==='cleared') return;
  c.status = 'cleared';
  let lines;
  if(c.type==='payable'){
    lines = [
      {accountCode:'2021', debit:c.amount, credit:0},
      {accountCode:'1020', debit:0, credit:c.amount}
    ];
  } else {
    lines = [
      {accountCode:'1020', debit:c.amount, credit:0},
      {accountCode:'1041', debit:0, credit:c.amount}
    ];
  }
  addJournalEntry(lines, 'تسویه چک #'+c.number, 'check_clear');
  save(); render();
}

// ================== تراز آزمایشی ==================
function trialBalance(){
  const accounts = {
    '1010':'صندوق','1020':'بانک','1031':'مشتریان','1041':'چک‌های دریافتنی',
    '1050':'موجودی کالا','1060':'مالیات خرید','2011':'تأمین‌کنندگان',
    '2021':'چک‌های پرداختنی','2030':'مالیات فروش','3000':'سرمایه',
    '4010':'فروش کالا','5010':'بهای تمام شده'
  };
  const map = {};
  Object.keys(accounts).forEach(k=>map[k]={name:accounts[k],dr:0,cr:0});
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