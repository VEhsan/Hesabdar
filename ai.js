// ================== Groq API ==================
const FALLBACK_MODELS = [
  'qwen/qwen3.8-27b',
  'qwen/qwen3-32b',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant'
];

// دریافت لیست واقعی مدل‌های حساب کاربر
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
  // حذف مدل‌های guard/safety/whisper/tts/embed/moderation
  const chat = all.filter(id => !/guard|whisper|tts|embed|moderation/i.test(id));
  return { all, chat };
}

// یک درخواست به Groq با یک مدل خاص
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
    // خطاهایی که با تغییر مدل قابل حل هستند
    e.isModelError = /model|decommission|not found|does not exist|not_found|invalid_model|خالی/i.test(msg);
    throw e;
  }
  const msg = data.choices?.[0]?.message;
  // برخی مدل‌های استدلالی (مثل qwen) ممکن است content خالی و reasoning_content داشته باشند
  const content = msg?.content || msg?.reasoning_content;
  if(!content) {
    const e = new Error('پاسخ خالی از AI');
    e.isModelError = true;
    throw e;
  }
  return content;
}

// فراخوانی هوشمند: مدل فعلی → لیست کش → لیست تازه از سرور → fallback
async function callGroq(messages){
  const key = DB.settings.groqKey;
  if(!key) throw new Error('کلید Groq وارد نشده. به تنظیمات بروید و کلید را وارد کنید.');

  // اگر مدل و کش نداریم، اول لیست را بگیر
  if(!DB.settings.model && !(DB.settings.modelsCache && DB.settings.modelsCache.length)){
    try {
      const {chat} = await fetchGroqModels(key);
      if(chat.length){
        DB.settings.modelsCache = chat;
        DB.settings.model = chat[0];
        save();
      }
    } catch(_e){ /* با fallback ادامه می‌دهیم */ }
  }

  // ترتیب امتحان: مدل فعلی → کش → fallback
  const candidates = [...new Set([
    DB.settings.model,
    ...(DB.settings.modelsCache || []),
    ...FALLBACK_MODELS
  ].filter(Boolean))];

  let lastErr = null;
  for(const model of candidates){
    try {
      const content = await callGroqWithModel(messages, model);
      // مدل موفق را ذخیره کن
      DB.settings.model = model;
      save();
      return content;
    } catch(e){
      lastErr = e;
      if(!e.isModelError) throw e; // خطای غیرمدل (شبکه/کلید) → ادامه نده
    }
  }

  // همه شکست خوردند - یک بار لیست تازه بگیر و دوباره امتحان کن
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
  } catch(_e){ /* ignore */ }

  throw lastErr || new Error('هیچ مدلی پاسخ نداد');
}

// پاکسازی پاسخ AI از تگ‌های <think> و استخراج JSON
function cleanAIJson(raw){
  let s = String(raw || '');
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : s;
}

// ================== تحلیل متن و استخراج داده ==================
async function aiParse(){
  const text = document.getElementById('aiText').value.trim();
  const type = document.getElementById('aiType').value;
  if(!text){ showAlert('متن را وارد کنید'); return; }
  const out = document.getElementById('aiOut');
  out.innerHTML = '<div class="ai-result"><span class="spinner"></span> در حال تحلیل...</div>';

  const prompt = `شما یک دستیار حسابداری فارسی هستید. این متن مربوط به یک ${type==='sale'?'فروش':'خرید'} است:
«${text}»
اطلاعات را دقیقاً به صورت JSON خالص برگردان (فقط JSON، بدون هیچ متن اضافه):
{
  "date_text": "عبارت تاریخ به همان شکل در متن (مثلاً امروز، دیروز، هفته آینده، ۱۴ روز دیگر). اگر نبود: امروز",
  "party_name": "نام مشتری یا تأمین‌کننده یا null",
  "payment_type": "cash|credit|check",
  "items": [{"description":"شرح کالا","quantity":عدد,"unit_price":عدد}]
}
قوانین: اعداد فارسی را به انگلیسی تبدیل کن. نقدی=cash، نسیه=credit، چک=check. پیش‌فرض cash.`;

  let raw;
  try {
    raw = await callGroq([{role:'user', content:prompt}]);
  } catch(e){
    out.innerHTML = '<div class="ai-error">❌ خطا در ارتباط با هوش مصنوعی:\n' + esc(e.message) +
      '\n\nراهنما:\n• کلید Groq در «تنظیمات» وارد و ذخیره شده باشد\n• اتصال اینترنت فعال باشد\n• در صفحهٔ «تنظیمات» دکمهٔ «تست اتصال» را بزنید</div>';
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(cleanAIJson(raw));
  } catch(e){
    out.innerHTML = '<div class="ai-error">❌ پاسخ AI قابل خواندن نبود:\n' + esc(raw.slice(0,300)) + '</div>';
    return;
  }

  const dateInfo = resolvePersianDate(parsed.date_text || 'امروز');
  parsed._jalali = dateInfo.jalali;
  parsed._iso = dateInfo.gregorian;
  window._lastParsed = parsed;
  window._lastType = type;

  out.innerHTML = `
    <div class="ai-result">
      <b>✅ نتیجه استخراج:</b><br>
      📅 تاریخ: <b>${parsed._jalali}</b> <span style="color:#666">(${esc(parsed.date_text || 'امروز')})</span><br>
      👤 طرف حساب: <b>${esc(parsed.party_name || '—')}</b><br>
      💳 نوع پرداخت: <b>${parsed.payment_type === 'credit' ? 'نسیه' : parsed.payment_type === 'check' ? 'چک' : 'نقدی'}</b><br>
      📦 اقلام:
      ${(parsed.items||[]).map(i=>`<br>  • ${esc(i.description)} — ${fmt(i.quantity)} × ${fmt(i.unit_price)}`).join('')}
      <br><br>
      <button class="success sm" onclick='aiExecute(window._lastParsed, window._lastType)'>✅ ثبت نهایی</button>
    </div>`;
}

// ================== ثبت نتیجه در دیتابیس ==================
async function aiExecute(parsed, type){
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
    if(!prod){
      prod = {id:uid(), name:it.description, price:it.unit_price||0, cost:it.unit_price||0, stock:0};
      DB.products.push(prod);
    }
    return {productId:prod.id, description:it.description, qty:it.quantity||1, price:it.unit_price||0};
  });

  if(type==='sale'){
    recordSale({date:parsed._iso, customerId:partyId, payment:parsed.payment_type||'cash', discount:0, items});
  } else {
    recordPurchase({date:parsed._iso, supplierId:partyId, payment:parsed.payment_type||'cash', items});
  }
  showAlert('✅ ثبت شد! سند حسابداری ایجاد شد.');
  document.getElementById('aiOut').innerHTML = '';
  render();
}

// ================== پرسش از AI ==================
async function aiAsk(){
  const q = document.getElementById('aiQ').value.trim();
  if(!q) return;
  const box = document.getElementById('aiAnswer');
  box.innerHTML = '<div class="ai-result"><span class="spinner"></span> در حال پاسخ...</div>';

  const context = {
    customers: DB.customers.map(c=>({name:c.name, balance:customerBalance(c.id)})),
    suppliers: DB.suppliers.map(s=>({name:s.name, balance:supplierBalance(s.id)})),
    cash: (()=>{let d=0,c=0;DB.journal.forEach(l=>{if(l.accountCode==='1010'){d+=l.debit||0;c+=l.credit||0;}});return d-c;})(),
    bank: (()=>{let d=0,c=0;DB.journal.forEach(l=>{if(l.accountCode==='1020'){d+=l.debit||0;c+=l.credit||0;}});return d-c;})(),
    totalSales: DB.sales.reduce((s,x)=>s+(x.total||0),0),
    totalPurchases: DB.purchases.reduce((s,x)=>s+(x.total||0),0)
  };

  const prompt = `با توجه به داده‌های زیر به سؤال کاربر پاسخ کوتاه و دقیق فارسی بده.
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

// ================== تست سریع AI (برای عیب‌یابی) ==================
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