// ================== Groq API ==================
const FALLBACK_MODELS = [
  'qwen/qwen3.8-27b',
  'qwen/qwen3-32b',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant'
];

async function fetchGroqModels(key){
  const res = await fetch('https://api.groq.com/openai/v1/models', {
    headers: { 'Authorization': 'Bearer ' + key }
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('پاسخ نامعتبر از سرور: ' + text.slice(0,150)); }
  if(!res.ok || data.error){
    throw new Error(data.error?.message || data.message || 'HTTP ' + res.status);
  }
  const all = (data.data || []).map(m => m.id);
  const chat = all.filter(id => !/guard|whisper|tts|embed|moderation/i.test(id));
  return { all, chat };
}

async function callGroqWithModel(messages, model){
  const key = DB.settings.groqKey;
  if(!key) throw new Error('کلید Groq وارد نشده. به تنظیمات بروید و کلید را وارد کنید.');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + key
    },
    body: JSON.stringify({ model, messages, temperature: 0.1 })
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('پاسخ نامعتبر از سرور: ' + text.slice(0,150)); }
  if(!res.ok || data.error){
    const msg = data.error?.message || data.message || 'HTTP ' + res.status;
    const e = new Error(msg);
    e.isModelError = /model|decommission|not found|does not exist|not_found|invalid_model|خالی/i.test(msg);
    throw e;
  }
  const msg = data.choices?.[0]?.message;
  const content = msg?.content || msg?.reasoning_content;
  if(!content){
    const e = new Error('پاسخ خالی از AI');
    e.isModelError = true;
    throw e;
  }
  return content;
}

async function callGroq(messages){
  const key = DB.settings.groqKey;
  if(!key) throw new Error('کلید Groq وارد نشده. به تنظیمات بروید و کلید را وارد کنید.');

  if(!DB.settings.model && !(DB.settings.modelsCache && DB.settings.modelsCache.length)){
    try {
      const {chat} = await fetchGroqModels(key);
      if(chat.length){
        DB.settings.modelsCache = chat;
        DB.settings.model = chat[0];
        save();
      }
    } catch(_e){}
  }

  const candidates = [...new Set([
    DB.settings.model,
    ...(DB.settings.modelsCache || []),
    ...FALLBACK_MODELS
  ].filter(Boolean))];

  let lastErr = null;
  for(const model of candidates){
    try {
      const content = await callGroqWithModel(messages, model);
      DB.settings.model = model;
      save();
      return content;
    } catch(e){
      lastErr = e;
      if(!e.isModelError) throw e;
    }
  }

  try {
    const {chat} = await fetchGroqModels(key);
    if(chat.length){
      DB.settings.modelsCache = chat;
      save();
      for(const model of chat){
        try {
          const content = await callGroqWithModel(messages, model);
          DB.settings.model = model;
          save();
          return content;
        } catch(e){
          lastErr = e;
          if(!e.isModelError) throw e;
        }
      }
    }
  } catch(_e){}

  throw lastErr || new Error('هیچ مدلی پاسخ نداد');
}

function cleanAIJson(raw){
  let s = String(raw || '');
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : s;
}

// ================== نمایش نتیجه استخراج ==================
function renderSalePurchaseParseResult(obj, type){
  const pay = obj.payment_type === 'credit' ? 'نسیه' : obj.payment_type === 'check' ? 'چک' : 'نقدی';
  let checkHtml = '';
  if(obj.payment_type === 'check' && obj.check){
    checkHtml = `<br>🧾 چک: شماره <b>${esc(obj.check.number||'—')}</b>، صیادی <b>${esc(obj.check.sayad||'—')}</b>، بانک <b>${esc(obj.check.bank||'—')}</b>، سررسید <b>${obj.check._dueJalali || '—'}</b>`;
  }
  return `<div class="ai-result">
    <b>✅ نتیجه استخراج:</b><br>
    📅 تاریخ: <b>${obj._jalali}</b>${dateWarn(obj._badDate)}${obj._badDue?'<br>⚠️ سررسید چک نامشخص بود و خالی ماند.':''} <span class="muted">(${esc(obj.date_text||'امروز')})</span><br>
    👤 طرف حساب: <b>${esc(obj.party_name||'—')}</b><br>
    💳 نوع پرداخت: <b>${pay}</b>${checkHtml}<br>
    📦 اقلام:
    ${(obj.items||[]).map(i=>`<br>  • ${esc(i.description)} — ${fmt(i.quantity)} ${esc(i.unit||'عدد')} × ${fmt(i.unit_price)}`).join('')}
    <br><br>
    <button class="success sm" onclick='aiExecute(window._lastParsed, window._lastType)'>✅ ثبت نهایی</button>
  </div>`;
}

function renderCheckParseResult(c){
  const typeTxt = c.type === 'payable' ? 'پرداختنی' : 'دریافتنی';
  return `<div class="ai-result">
    <b>✅ نتیجه استخراج چک:</b><br>
    نوع: <b>${typeTxt}</b><br>
    شماره چک: <b>${esc(c.number||'—')}</b><br>
    شماره صیادی: <b>${esc(c.sayad||'—')}</b><br>
    بانک: <b>${esc(c.bank||'—')}</b><br>
    مبلغ: <b class="num">${fmt(c.amount||0)}</b> تومان<br>
    تاریخ ثبت: <b>${c._jalali}</b>${dateWarn(c._badDate)}<br>
    تاریخ سررسید: <b>${c._dueJalali || '—'}</b><br>
    طرف حساب: <b>${esc(c.party_name||'—')}</b><br>
    توضیح: ${esc(c.description||'—')}<br><br>
    <button class="success sm" onclick='aiExecute(window._lastParsed, window._lastType)'>✅ ثبت چک</button>
  </div>`;
}

function renderTreasuryParseResult(t){
  const dirTxt = t.direction === 'out' ? 'پرداخت' : 'دریافت';
  const accTxt = t.account === 'bank' ? 'بانک' : 'صندوق';
  const partyTxt = t.party_name
    ? `${t.party_name} (${t.party_type==='customer'?'مشتری':t.party_type==='supplier'?'تأمین‌کننده':'سایر'})`
    : 'سایر';
  return `<div class="ai-result">
    <b>✅ نتیجه استخراج دریافت/پرداخت:</b><br>
    نوع: <b>${dirTxt}</b><br>
    محل: <b>${accTxt}</b><br>
    مبلغ: <b class="num">${fmt(t.amount||0)}</b> تومان<br>
    تاریخ: <b>${t._jalali}</b>${dateWarn(t._badDate)}<br>
    طرف حساب: <b>${esc(partyTxt)}</b><br>
    توضیح: ${esc(t.description||'—')}<br><br>
    <button class="success sm" onclick='aiExecute(window._lastParsed, window._lastType)'>✅ ثبت</button>
  </div>`;
}

function aiNum(v){
  return Number(toEnDigits(String(v??'')).replace(/[^\d.]/g,'')) || 0;
}
function dateWarn(bad){
  return bad ? '<br>⚠️ <b>تاریخ متن را متوجه نشدم و «امروز» گذاشتم؛ قبل از ثبت بررسی کنید.</b>' : '';
}

// ================== تحلیل متن ==================
async function aiParse(){
  const type = document.getElementById('aiType').value;
  const text = document.getElementById('aiText').value.trim();
  if(!text){ showAlert('متن را وارد کنید'); return; }
  const out = document.getElementById('aiOut');
  out.innerHTML = '<div class="ai-result"><span class="spinner"></span> در حال تحلیل...</div>';

  let prompt;
  if(type==='sale' || type==='purchase'){
    prompt = `شما یک دستیار حسابداری فارسی هستید. این متن مربوط به یک ${type==='sale'?'فروش':'خرید'} است:
«${text}»
اطلاعات را دقیقاً به صورت JSON خالص برگردان (فقط JSON، بدون هیچ متن اضافه):
{
  "date_text": "عبارت تاریخ به همان شکل در متن، اگر نبود: امروز",
  "party_name": "نام مشتری/تأمین‌کننده یا null",
  "payment_type": "cash|credit|check",
  "check": { "number": "شماره چک یا خالی", "bank": "نام بانک یا خالی", "sayad": "شماره صیادی یا خالی", "due_date_text": "عبارت تاریخ سررسید یا خالی", "description": "توضیح چک یا خالی" } یا null,
  "items": [{"description":"شرح کالا","unit":"عدد یا کیلوگرم","quantity":عدد یا وزن,"unit_price":عدد}]
}
قوانین: اعداد فارسی به انگلیسی. نقدی=cash، نسیه=credit، چک=check. اگر کالا با وزن/کیلوگرم فروخته یا خریده می‌شود unit را "کیلوگرم" بگذار و quantity همان وزن به کیلوگرم است و unit_price فی هر کیلوگرم است. در غیر این صورت unit را "عدد" بگذار. اگر پرداخت چک است، اطلاعات چک را استخراج کن. پیش‌فرض cash.`;
  } else if(type==='check'){
    prompt = `شما یک دستیار حسابداری فارسی هستید. این متن مربوط به ثبت یک چک است:
«${text}»
اطلاعات را دقیقاً به صورت JSON خالص برگردان (فقط JSON، بدون هیچ متن اضافه):
{
  "check": {
    "type": "receivable|payable",
    "number": "شماره چک",
    "sayad": "شماره صیادی یا خالی",
    "bank": "نام بانک",
    "amount": عدد,
    "date_text": "تاریخ ثبت چک یا امروز",
    "due_date_text": "تاریخ سررسید یا خالی",
    "party_name": "نام طرف حساب یا null",
    "party_type": "customer|supplier|other",
    "description": "توضیح"
  }
}
قوانین: چک دریافتی/گرفتم = receivable؛ چک پرداختنی/دادم = payable. اعداد فارسی به انگلیسی. اگر طرف مشتری است party_type=customer و اگر تأمین‌کننده است supplier.`;
  } else {
    prompt = `شما یک دستیار حسابداری فارسی هستید. این متن مربوط به دریافت یا پرداخت نقدی/بانکی است:
«${text}»
اطلاعات را دقیقاً به صورت JSON خالص برگردان (فقط JSON، بدون هیچ متن اضافه):
{
  "treasury": {
    "direction": "in|out",
    "account": "cash|bank",
    "amount": عدد,
    "date_text": "تاریخ یا امروز",
    "party_type": "customer|supplier|other",
    "party_name": "نام طرف حساب یا null",
    "description": "توضیح"
  }
}
قوانین: دریافت/گرفتم = in؛ پرداخت/دادم = out. صندوق = cash، بانک/کارت = bank. اعداد فارسی به انگلیسی.`;
  }

  let raw;
  try {
    raw = await callGroq([{role:'user', content:prompt}]);
  } catch(e){
    out.innerHTML = '<div class="ai-error">❌ خطا در ارتباط با هوش مصنوعی:\n' + esc(e.message) +
      '\n\nراهنما:\n• کلید Groq در تنظیمات ذخیره شده باشد\n• اینترنت فعال باشد\n• در تنظیمات «تست اتصال» را بزنید</div>';
    return;
  }

  let obj;
  try {
    obj = JSON.parse(cleanAIJson(raw));
  } catch(e){
    out.innerHTML = '<div class="ai-error">❌ پاسخ AI قابل خواندن نبود:\n' + esc(raw.slice(0,300)) + '</div>';
    return;
  }

  if(type==='sale' || type==='purchase'){
    const dateInfo = resolvePersianDate(obj.date_text || 'امروز');
    obj._jalali = dateInfo.jalali;
    obj._iso = dateInfo.gregorian;
    obj._badDate = dateInfo.unknown;
    (obj.items||[]).forEach(it=>{
      if(!it.unit) it.unit = 'عدد';
      it.quantity = aiNum(it.quantity) || 1;
      it.unit_price = aiNum(it.unit_price);
    });
    if(obj.check){
      const dueInfo = resolvePersianDate(obj.check.due_date_text || obj.date_text || 'امروز');
      obj.check._dueISO = obj.check.due_date_text ? dueInfo.gregorian : '';
      obj.check._dueJalali = obj.check._dueISO ? gregorianToJalali(obj.check._dueISO) : '';
      if(!obj.check.number) obj.check.number = '';
      if(obj.check.due_date_text && dueInfo.unknown){ obj.check._dueISO=''; obj.check._dueJalali=''; obj._badDue = true; }
    }
    window._lastParsed = obj;
    window._lastType = type;
    out.innerHTML = renderSalePurchaseParseResult(obj, type);
  } else if(type==='check'){
    const c = obj.check || {};
    const dateInfo = resolvePersianDate(c.date_text || 'امروز');
    c._iso = dateInfo.gregorian;
    c._jalali = dateInfo.jalali;
    c.amount = aiNum(c.amount);
    c._badDate = dateInfo.unknown;
    const dueInfo = resolvePersianDate(c.due_date_text || c.date_text || 'امروز');
    c._dueISO = c.due_date_text ? dueInfo.gregorian : '';
    c._dueJalali = c._dueISO ? gregorianToJalali(c._dueISO) : '';
    if(c.due_date_text && dueInfo.unknown){ c._dueISO=''; c._dueJalali=''; c._badDate = true; }
    c.type = c.type === 'payable' ? 'payable' : 'receivable';
    window._lastParsed = c;
    window._lastType = 'check';
    out.innerHTML = renderCheckParseResult(c);
  } else {
    const t = obj.treasury || {};
    const dateInfo = resolvePersianDate(t.date_text || 'امروز');
    t._iso = dateInfo.gregorian;
    t._jalali = dateInfo.jalali;
    t.amount = aiNum(t.amount);
    t._badDate = dateInfo.unknown;
    t.direction = t.direction === 'out' ? 'out' : 'in';
    t.account = t.account === 'bank' ? 'bank' : 'cash';
    window._lastParsed = t;
    window._lastType = 'treasury';
    out.innerHTML = renderTreasuryParseResult(t);
  }
}

// ================== ثبت نتیجه در دیتابیس ==================
async function aiExecute(parsed, type){
  if(!parsed) return;
  if((type==='check' || type==='treasury') && !(parsed.amount > 0)){ showAlert('مبلغ مشخص نیست'); return; }
  if((type==='sale' || type==='purchase') && !(parsed.items||[]).some(i=>i.description)){ showAlert('هیچ کالایی در متن پیدا نشد'); return; }
  if(type==='sale' || type==='purchase'){
    if((parsed.payment_type==='credit' || parsed.payment_type==='check') && !parsed.party_name){
      showAlert('برای نسیه یا چک باید نام طرف حساب در متن باشد'); return;
    }
    let partyId = null;
    if(parsed.party_name){
      if(type==='sale'){
        let c = DB.customers.find(x=>x.name===parsed.party_name);
        if(!c){ c={id:uid(), name:parsed.party_name}; DB.customers.push(c); }
        partyId = c.id;
      } else {
        let s = DB.suppliers.find(x=>x.name===parsed.party_name);
        if(!s){ s={id:uid(), name:parsed.party_name}; DB.suppliers.push(s); }
        partyId = s.id;
      }
    }
    const items = (parsed.items||[]).map(it=>{
      let prod = DB.products.find(p=>p.name===it.description);
      const unit = it.unit || 'عدد';
      if(!prod){
        prod = {id:uid(), name:it.description, unit, price:it.unit_price||0, cost:it.unit_price||0, stock:0};
        DB.products.push(prod);
      } else if(!prod.unit){
        prod.unit = unit;
      }
      return {
        productId:prod.id, description:it.description,
        unit: unit, qty:it.quantity||1, price:it.unit_price||0
      };
    });

    let checkInfo = null;
    if(parsed.payment_type === 'check' && parsed.check){
      checkInfo = {
        number: parsed.check.number || '',
        bank: parsed.check.bank || '',
        sayad: parsed.check.sayad || '',
        dueDate: parsed.check._dueISO || '',
        description: parsed.check.description || ''
      };
    }

    if(type==='sale'){
      recordSale({date:parsed._iso, customerId:partyId, payment:parsed.payment_type||'cash', discount:0, items, checkInfo});
    } else {
      recordPurchase({date:parsed._iso, supplierId:partyId, payment:parsed.payment_type||'cash', items, checkInfo});
    }
  } else if(type==='check'){
    const c = parsed;
    let partyId = null, partyType = null;
    if(c.party_name){
      if(c.type === 'payable'){
        let s = DB.suppliers.find(x=>x.name===c.party_name);
        if(!s){ s={id:uid(), name:c.party_name}; DB.suppliers.push(s); }
        partyId = s.id; partyType = 'supplier';
      } else {
        let cu = DB.customers.find(x=>x.name===c.party_name);
        if(!cu){ cu={id:uid(), name:c.party_name}; DB.customers.push(cu); }
        partyId = cu.id; partyType = 'customer';
      }
    }
    const check = addManualCheck({
      type: c.type, number: c.number||'', bank: c.bank||'', sayad: c.sayad||'',
      amount: c.amount||0, dueDate: c._dueISO||'', partyType, partyId,
      description: c.description||'', date: c._iso || todayISO()
    });
    if(c.type !== 'payable' && partyType === 'customer' && partyId){
      allocateCustomerPayment(partyId, check.amount, 'check', check.id, check.date, 'چک #'+check.number);
    }
  } else if(type==='treasury'){
    const t = parsed;
    let partyId = null, partyType = 'other';
    if(t.party_name && (t.party_type === 'customer' || t.party_type === 'supplier')){
      if(t.party_type === 'customer'){
        let cu = DB.customers.find(x=>x.name===t.party_name);
        if(!cu){ cu={id:uid(), name:t.party_name}; DB.customers.push(cu); }
        partyId = cu.id; partyType = 'customer';
      } else {
        let s = DB.suppliers.find(x=>x.name===t.party_name);
        if(!s){ s={id:uid(), name:t.party_name}; DB.suppliers.push(s); }
        partyId = s.id; partyType = 'supplier';
      }
    }
    const eid = postTreasury({
      direction: t.direction, account: t.account, amount: t.amount||0,
      date: t._iso||todayISO(), partyType, partyId, description: t.description||''
    });
    if(t.direction === 'in' && partyType === 'customer' && partyId){
      allocateCustomerPayment(partyId, t.amount||0, 'treasury', eid, t._iso||todayISO(), t.description||'دریافت از مشتری');
    }
  }
  window._lastParsed = null; // جلوگیری از ثبت دوباره
  showAlert('✅ ثبت شد! سند حسابداری ایجاد شد.');
  const aiOut = document.getElementById('aiOut');
  if(aiOut) aiOut.innerHTML = '';
  render();
}

// ================== پرسش از AI با دسترسی کامل ==================
async function aiAsk(){
  const q = document.getElementById('aiQ').value.trim();
  if(!q) return;
  const box = document.getElementById('aiAnswer');
  box.innerHTML = '<div class="ai-result"><span class="spinner"></span> در حال پاسخ...</div>';

  const monthRange = getPresetRange('thisMonth');
  const monthReport = computeReport(monthRange.fromISO, monthRange.toISO);

  const context = {
    store: DB.settings.storeName || 'فروشگاه ودودیان',
    today: todayJalali(),
    cash: getAccountBalance('1010'),
    bank: getAccountBalance('1020'),
    customers: DB.customers.map(c=>({name:c.name, phone:c.phone||'', balance:customerBalance(c.id)})),
    suppliers: DB.suppliers.map(s=>({name:s.name, balance:supplierBalance(s.id)})),
    products: DB.products.map(p=>({name:p.name, unit:p.unit||'عدد', price:p.price, cost:p.cost, stock:p.stock||0})),
    checks: DB.checks.slice(-80).map(c=>{
      const diff = c.dueDate ? daysUntil(c.dueDate) : null;
      return {
        number:c.number, sayad:c.sayad||'', bank:c.bank, amount:c.amount, type:c.type, status:c.status,
        dueDate: c.dueDate ? gregorianToJalali(c.dueDate) : '',
        dueInDays: diff,
        party: c.partyId ? partyName(c.partyType, c.partyId) : 'سایر',
        description: c.description || ''
      };
    }),
    dueChecks: getDueChecks().map(c=>({
      number:c.number, sayad:c.sayad||'', bank:c.bank, amount:c.amount, type:c.type,
      dueDate: gregorianToJalali(c.dueDate), dueInDays:c._diff,
      party: c.partyId ? partyName(c.partyType, c.partyId) : 'سایر'
    })),
    openCreditInvoices: getOpenCreditSales().map(o=>({
      invoiceNo: o.sale.no||'',
      date: gregorianToJalali(o.sale.date),
      customer: o.sale.customerId ? partyName('customer', o.sale.customerId) : '—',
      total: o.sale.total||0,
      returned: o.returned,
      paid: o.allocated,
      remaining: o.remaining
    })),
    reportThisMonth: {
      from: gregorianToJalali(monthRange.fromISO),
      to: gregorianToJalali(monthRange.toISO),
      salesNet: monthReport.salesNet,
      cogs: monthReport.cogs,
      grossProfit: monthReport.grossProfit,
      expenses: monthReport.expenses,
      otherIncome: monthReport.otherIncome,
      netProfit: monthReport.netProfit,
      salesByPay: monthReport.salesByPay,
      purchaseTotal: monthReport.purchaseTotal,
      topProducts: monthReport.topProducts.slice(0,5).map(p=>({name:p.name, unit:p.unit, qty:p.qty, revenue:p.revenue}))
    },
    returnsSummary: {
      saleReturnsCount: (DB.saleReturns||[]).length,
      saleReturnsTotal: (DB.saleReturns||[]).reduce((a,r)=>a+(r.totalAmount||0),0),
      purchaseReturnsCount: (DB.purchaseReturns||[]).length,
      purchaseReturnsTotal: (DB.purchaseReturns||[]).reduce((a,r)=>a+(r.totalAmount||0),0)
    },
    totalSales: DB.sales.reduce((s,x)=>s+(x.total||0),0),
    totalPurchases: DB.purchases.reduce((s,x)=>s+(x.total||0),0),
    salesCount: DB.sales.length,
    purchasesCount: DB.purchases.length,
    trialBalance: trialBalance().rows.filter(r=>r.dr||r.cr).map(r=>({code:r.code,name:r.name,debit:r.dr,credit:r.cr})),
    recentSales: DB.sales.slice(-10).reverse().map(s=>({
      no: s.no||'', date:gregorianToJalali(s.date),
      customer: s.customerId ? partyName('customer', s.customerId) : 'نقدی',
      payment:s.payment, total:s.total
    })),
    recentPurchases: DB.purchases.slice(-10).reverse().map(p=>({
      no: p.no||'', date:gregorianToJalali(p.date),
      supplier: p.supplierId ? partyName('supplier', p.supplierId) : 'نقدی',
      payment:p.payment, total:p.total
    }))
  };

  const prompt = `شما دستیار حسابداری فروشگاه هستید و به همهٔ بخش‌های برنامه دسترسی دارید. با توجه به داده‌های JSON زیر به سؤال کاربر پاسخ کوتاه، دقیق و فارسی بده. مبالغ به تومان است و تاریخ‌ها شمسی هستند. اگر کالایی واحد کیلوگرم دارد، مقدار آن وزن است. اگر داده‌ای در دسترس نبود صادقانه بگو.

سؤال: ${q}
داده‌ها: ${JSON.stringify(context)}`;

  try {
    let ans = await callGroq([{role:'user', content:prompt}]);
    ans = String(ans).replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    box.innerHTML = '<div class="ai-success">' + esc(ans) + '</div>';
  } catch(e){
    box.innerHTML = '<div class="ai-error">❌ خطا: ' + esc(e.message) + '</div>';
  }
}

// ================== تست سریع AI ==================
async function quickTestAI(){
  const box = document.getElementById('aiTestOut');
  box.innerHTML = '<div class="ai-result"><span class="spinner"></span> در حال تست...</div>';
  try {
    const r = await callGroq([{role:'user', content:'سلام. فقط کلمهٔ «سلام» را جواب بده.'}]);
    box.innerHTML = '<div class="ai-success">✅ AI جواب داد: ' + esc(r) +
      '<br>مدل: <b>' + esc(DB.settings.model) + '</b></div>';
  } catch(e){
    box.innerHTML = '<div class="ai-error">❌ ' + esc(e.message) + '</div>';
  }
}