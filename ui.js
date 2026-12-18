// ================== تم روشن/تاریک ==================
function applyTheme(theme){
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('themeBtn');
  if(btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem('shop_theme', theme);
}
function toggleTheme(){
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}

// ================== رندر صفحات ==================
function render(){
  const hd = document.getElementById('headerDate');
  if(hd) hd.textContent = todayJalali();

  const page = location.hash.replace('#','') || 'dash';
  const mainPages = ['dash','sale','buy','ai'];
  const navKey = mainPages.includes(page) ? page : 'more';
  document.querySelectorAll('.nav a').forEach(a=>a.classList.remove('active'));
  const navEl = document.getElementById('nav-'+navKey);
  if(navEl) navEl.classList.add('active');

  const app = document.getElementById('app');
  if(page==='dash') app.innerHTML = pageDash();
  else if(page==='sale') app.innerHTML = pageSale();
  else if(page==='buy') app.innerHTML = pageBuy();
  else if(page==='ai') app.innerHTML = pageAI();
  else if(page==='more') app.innerHTML = pageMore();
  else if(page==='customers') app.innerHTML = pageCustomers();
  else if(page==='suppliers') app.innerHTML = pageSuppliers();
  else if(page==='products') app.innerHTML = pageProducts();
  else if(page==='checks') app.innerHTML = pageChecks();
  else if(page==='treasury') app.innerHTML = pageTreasury();
  else if(page==='journal') app.innerHTML = pageJournal();
  else if(page==='ledger') app.innerHTML = pageLedger();
  else if(page==='trial') app.innerHTML = pageTrial();
  else if(page==='settings') app.innerHTML = pageSettings();
  else app.innerHTML = '<div class="card">صفحه یافت نشد</div>';

  if(page==='sale'){
    const box = document.getElementById('sItems');
    if(box && !box.querySelector('.sale-row')) addSaleRow();
  }
  if(page==='buy'){
    const box = document.getElementById('bItems');
    if(box && !box.querySelector('.buy-row')) addBuyRow();
  }
  if(page==='treasury'){
    onTreasuryModeChange();
    onTreasuryPartyTypeChange();
  }
  if(page==='journal'){
    renderJournalList();
  }
}
function go(p){ location.hash = p; }
window.addEventListener('hashchange', render);

// ================== افزودن سریع طرف حساب ==================
function addQuickParty(kind){
  const isSale = kind === 'sale';
  const label = isSale ? 'مشتری' : 'تأمین‌کننده';
  showPrompt('نام ' + label + ' جدید:', '', (name)=>{
    if(!name) return;
    const item = {id: uid(), name: name};
    if(isSale){
      DB.customers.push(item);
      save();
      const sel = document.getElementById('sCust');
      if(sel){
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = item.name;
        sel.appendChild(opt);
        sel.value = item.id;
      }
    } else {
      DB.suppliers.push(item);
      save();
      const sel = document.getElementById('bSup');
      if(sel){
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = item.name;
        sel.appendChild(opt);
        sel.value = item.id;
      }
    }
  });
}

// ================== یادآوری چک‌ها ==================
function dueChecksBannerHtml(){
  const due = getDueChecks();
  if(!due.length) return '';
  return `<div class="reminder-card">
    <b>🔔 چک‌های نزدیک سررسید / معوق</b>
    ${due.map(c=>{
      const d = daysUntil(c.dueDate);
      const label = d < 0 ? `${Math.abs(d)} روز معوق` : d === 0 ? 'سررسید امروز' : 'سررسید فردا';
      return `<div class="reminder-item">
        <span>چک #${esc(c.number||'—')} ${c.bank?('('+esc(c.bank)+')'):''} — <span class="num">${fmt(c.amount)}</span> تومان</span>
        <span class="badge bg-${d<0?'danger':'warning'}">${label}</span>
      </div>`;
    }).join('')}
  </div>`;
}

let remindersChecked = false;
function checkReminders(){
  if(remindersChecked) return;
  remindersChecked = true;
  const due = getDueChecks();
  if(!due.length) return;

  if(window.Notification && Notification.permission === 'granted'){
    due.forEach(c=>{
      const d = daysUntil(c.dueDate);
      if(d <= 1){
        const when = d < 0 ? `معوق (${Math.abs(d)} روز گذشته)` : d === 0 ? 'سررسید امروز' : 'سررسید فردا';
        try {
          new Notification('یادآوری چک', {
            body: `چک #${c.number||'—'} ${c.bank?('('+c.bank+')'):''} — ${when}`,
            tag: 'check-'+c.id
          });
        } catch(e){}
      }
    });
  }

  const today = todayISO();
  const last = localStorage.getItem('shop_last_reminder');
  if(last !== today){
    localStorage.setItem('shop_last_reminder', today);
    showAlert('🔔 یادآوری چک‌ها:\n\n' + due.map(c=>{
      const d = daysUntil(c.dueDate);
      const when = d < 0 ? `${Math.abs(d)} روز معوق` : d === 0 ? 'سررسید امروز' : d === 1 ? 'سررسید فردا' : '';
      return `• چک #${c.number||'—'} ${c.bank?('('+c.bank+')'):''} مبلغ ${fmt(c.amount)} تومان — ${when} — ${c.type==='receivable'?'دریافتنی':'پرداختنی'}`;
    }).join('\n'));
  }
}

// ================== داشبورد ==================
function pageDash(){
  const cash = getAccountBalance('1010');
  const bank = getAccountBalance('1020');
  const recv = DB.customers.reduce((s,c)=>s+Math.max(customerBalance(c.id),0),0);
  const pay = DB.suppliers.reduce((s,c)=>s+Math.max(supplierBalance(c.id),0),0);
  const pendingChecks = DB.checks.filter(c=>c.status==='pending').length;
  return `
  ${dueChecksBannerHtml()}
  <div class="row">
    <div class="stat green" onclick="go('treasury')"><small>💰 صندوق</small><b class="num">${fmt(cash)}</b></div>
    <div class="stat" onclick="go('treasury')"><small>🏦 بانک</small><b class="num">${fmt(bank)}</b></div>
  </div>
  <div class="row" style="margin-top:8px">
    <div class="stat red" onclick="go('customers')"><small>📥 مطالبات از مشتریان</small><b class="num">${fmt(recv)}</b></div>
    <div class="stat red" onclick="go('suppliers')"><small>📤 بدهی به تأمین‌کنندگان</small><b class="num">${fmt(pay)}</b></div>
  </div>

  <div class="card" style="margin-top:12px">
    <h3>⚡ عملیات سریع</h3>
    <div class="quick-actions">
      <button class="ghost" onclick="go('sale')">🧾 فروش جدید</button>
      <button class="ghost" onclick="go('buy')">📦 خرید جدید</button>
      <button class="ghost" onclick="go('treasury')">💰 دریافت/پرداخت</button>
      <button class="ghost" onclick="go('checks')">💳 چک جدید</button>
      <button class="ghost" onclick="go('journal')">📘 روزنامه</button>
      <button class="ghost" onclick="go('ai')">🤖 دستیار AI</button>
    </div>
  </div>

  <div class="card">
    <h3>خلاصه وضعیت</h3>
    <p style="margin:6px 0">👥 مشتریان: <b>${DB.customers.length}</b></p>
    <p style="margin:6px 0">🏭 تأمین‌کنندگان: <b>${DB.suppliers.length}</b></p>
    <p style="margin:6px 0">📋 کالاها: <b>${DB.products.length}</b></p>
    <p style="margin:6px 0">💳 چک‌های در جریان: <b>${pendingChecks}</b></p>
    <p style="margin:6px 0">📅 تاریخ امروز: <b>${todayJalali()}</b></p>
  </div>`;
}

// ================== فروش ==================
function toggleCheckFields(prefix){
  const pay = document.getElementById(prefix+'Pay')?.value;
  const box = document.getElementById(prefix+'CheckFields');
  if(box) box.classList.toggle('hidden', pay !== 'check');
}

function pageSale(){
  return `
  <div class="card">
    <h3>🧾 ثبت فروش جدید</h3>
    <div class="row">
      <div><label>تاریخ (شمسی)</label><input id="sDate" value="${todayJalali()}" placeholder="۱۴۰۵/۰۳/۱۵"></div>
      <div>
        <label>مشتری <button class="plus" onclick="addQuickParty('sale')" title="افزودن مشتری جدید">+</button></label>
        <select id="sCust">
          <option value="">— بدون مشتری (فروش نقدی) —</option>
          ${DB.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}
        </select>
      </div>
      <div><label>پرداخت</label><select id="sPay" onchange="toggleCheckFields('s')">
        <option value="cash">نقدی</option><option value="credit">نسیه</option><option value="check">چک</option>
      </select></div>
      <div><label>تخفیف</label><input id="sDisc" type="number" value="0" oninput="calcSaleTotal()"></div>
    </div>
    <div id="sCheckFields" class="check-fields hidden">
      <div class="row">
        <div><label>شماره چک</label><input id="sChkNum" placeholder="مثلاً ۱۲۳۴۵۶"></div>
        <div><label>بانک</label><input id="sChkBank" placeholder="مثلاً ملی"></div>
        <div><label>تاریخ سررسید (شمسی)</label><input id="sChkDue" placeholder="۱۴۰۵/۰۴/۱۰"></div>
      </div>
    </div>
    <div style="margin-top:10px"><label>اقلام</label><div id="sItems"></div>
    <button class="sm ghost" style="margin-top:6px" onclick="addSaleRow()">+ افزودن قلم</button></div>
    <div style="margin-top:12px"><b>جمع کل (با ارزش افزوده ${DB.settings.vatRate}٪): <span id="sTotal">0</span> تومان</b></div>
    <button class="success" style="margin-top:10px;width:100%" onclick="saveSaleForm()">💾 ثبت فروش</button>
  </div>
  <div class="card"><h3>فروش‌های اخیر</h3>
    ${DB.sales.slice().reverse().slice(0,15).map(s=>`
      <div style="border-bottom:1px solid var(--border);padding:8px 0;display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div>
          <b>${gregorianToJalali(s.date)}</b> — ${esc(s.customerId ? partyName('customer', s.customerId) : 'نقدی')} —
          <span class="num">${fmt(s.total)}</span> تومان
          <span class="badge bg-${s.payment==='cash'?'success':'warning'}">${s.payment==='cash'?'نقدی':s.payment==='credit'?'نسیه':'چک'}</span>
        </div>
        <button class="sm danger" onclick="delSale('${s.id}')">حذف</button>
      </div>`).join('') || '<p class="muted">هنوز فروشی ثبت نشده</p>'}
  </div>`;
}
function addSaleRow(){
  const div = document.createElement('div');
  div.className = 'item-row sale-row';
  div.innerHTML = `
    <select class="s-prod" onchange="onSaleProd(this)">
      <option value="">— کالا —</option>
      ${DB.products.map(p=>`<option value="${p.id}" data-price="${p.price}">${esc(p.name)}</option>`).join('')}
    </select>
    <input class="s-desc" placeholder="شرح">
    <input class="s-qty" type="number" value="1" placeholder="تعداد" oninput="calcSaleTotal()" style="max-width:65px">
    <input class="s-price" type="number" value="0" placeholder="فی" oninput="calcSaleTotal()" style="max-width:95px">
    <button class="danger" onclick="this.parentElement.remove();calcSaleTotal()">×</button>`;
  document.getElementById('sItems').appendChild(div);
}
function onSaleProd(sel){
  const opt = sel.options[sel.selectedIndex];
  if(!opt.value) return;
  const row = sel.closest('.sale-row');
  row.querySelector('.s-desc').value = opt.textContent;
  row.querySelector('.s-price').value = opt.dataset.price;
  calcSaleTotal();
}
function calcSaleTotal(){
  let gross=0;
  document.querySelectorAll('.sale-row').forEach(r=>{
    gross += num(r.querySelector('.s-qty').value) * num(r.querySelector('.s-price').value);
  });
  const disc = num(document.getElementById('sDisc')?.value || 0);
  const net = Math.max(gross - disc, 0);
  const total = net + net * DB.settings.vatRate / 100;
  const el = document.getElementById('sTotal');
  if(el) el.textContent = fmt(total);
}
function saveSaleForm(){
  const items = [];
  document.querySelectorAll('.sale-row').forEach(r=>{
    const pid = r.querySelector('.s-prod').value;
    const qty = num(r.querySelector('.s-qty').value);
    const price = num(r.querySelector('.s-price').value);
    if(!pid && !price) return;
    items.push({productId:pid||null, description:r.querySelector('.s-desc').value, qty, price});
  });
  if(!items.length){ showAlert('حداقل یک قلم اضافه کنید'); return; }
  const payment = document.getElementById('sPay').value;
  const customerId = document.getElementById('sCust').value || null;
  if(payment !== 'cash' && !customerId){
    showAlert('برای فروش نسیه یا چکی، ابتدا یک مشتری انتخاب کنید یا با دکمهٔ + بسازید');
    return;
  }
  const iso = parseJalaliInputToISO(document.getElementById('sDate').value) || todayISO();
  let checkInfo = null;
  if(payment === 'check'){
    checkInfo = {
      number: document.getElementById('sChkNum').value.trim(),
      bank: document.getElementById('sChkBank').value.trim(),
      dueDate: parseJalaliInputToISO(document.getElementById('sChkDue').value),
      description: ''
    };
  }
  recordSale({
    date: iso, customerId, payment,
    discount: num(document.getElementById('sDisc').value),
    items, checkInfo
  });
  showAlert(payment === 'check' ? '✅ فروش ثبت شد و چک دریافتنی با مشخصات ثبت شد' : '✅ فروش ثبت شد و سند حسابداری ایجاد شد');
  render();
}
function delSale(id){
  showConfirm('این فاکتور حذف شود؟ (سند حسابداری آن باقی می‌ماند)', ()=>{
    DB.sales = DB.sales.filter(s=>s.id!==id);
    save(); render();
  });
}

// ================== خرید ==================
function pageBuy(){
  return `
  <div class="card">
    <h3>📦 ثبت خرید جدید</h3>
    <div class="row">
      <div><label>تاریخ (شمسی)</label><input id="bDate" value="${todayJalali()}" placeholder="۱۴۰۵/۰۳/۱۵"></div>
      <div>
        <label>تأمین‌کننده <button class="plus" onclick="addQuickParty('buy')" title="افزودن تأمین‌کننده جدید">+</button></label>
        <select id="bSup">
          <option value="">— بدون تأمین‌کننده (خرید نقدی) —</option>
          ${DB.suppliers.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}
        </select>
      </div>
      <div><label>پرداخت</label><select id="bPay" onchange="toggleCheckFields('b')">
        <option value="cash">نقدی</option><option value="credit">نسیه</option><option value="check">چک</option>
      </select></div>
    </div>
    <div id="bCheckFields" class="check-fields hidden">
      <div class="row">
        <div><label>شماره چک</label><input id="bChkNum" placeholder="مثلاً ۱۲۳۴۵۶"></div>
        <div><label>بانک</label><input id="bChkBank" placeholder="مثلاً ملی"></div>
        <div><label>تاریخ سررسید (شمسی)</label><input id="bChkDue" placeholder="۱۴۰۵/۰۴/۱۰"></div>
      </div>
    </div>
    <div style="margin-top:10px"><label>اقلام</label><div id="bItems"></div>
    <button class="sm ghost" style="margin-top:6px" onclick="addBuyRow()">+ افزودن قلم</button></div>
    <div style="margin-top:12px"><b>جمع کل (با ارزش افزوده ${DB.settings.vatRate}٪): <span id="bTotal">0</span> تومان</b></div>
    <button class="success" style="margin-top:10px;width:100%" onclick="saveBuyForm()">💾 ثبت خرید</button>
  </div>
  <div class="card"><h3>خریدهای اخیر</h3>
    ${DB.purchases.slice().reverse().slice(0,15).map(p=>`
      <div style="border-bottom:1px solid var(--border);padding:8px 0">
        <b>${gregorianToJalali(p.date)}</b> — ${esc(p.supplierId ? partyName('supplier', p.supplierId) : 'نقدی')} —
        <span class="num">${fmt(p.total)}</span> تومان
        <span class="badge bg-${p.payment==='cash'?'success':'warning'}">${p.payment==='cash'?'نقدی':p.payment==='credit'?'نسیه':'چک'}</span>
      </div>`).join('') || '<p class="muted">هنوز خریدی ثبت نشده</p>'}
  </div>`;
}
function addBuyRow(){
  const div = document.createElement('div');
  div.className = 'item-row buy-row';
  div.innerHTML = `
    <select class="b-prod" onchange="onBuyProd(this)">
      <option value="">— کالا —</option>
      ${DB.products.map(p=>`<option value="${p.id}" data-cost="${p.cost}">${esc(p.name)}</option>`).join('')}
    </select>
    <input class="b-desc" placeholder="شرح">
    <input class="b-qty" type="number" value="1" placeholder="تعداد" oninput="calcBuyTotal()" style="max-width:65px">
    <input class="b-price" type="number" value="0" placeholder="فی" oninput="calcBuyTotal()" style="max-width:95px">
    <button class="danger" onclick="this.parentElement.remove();calcBuyTotal()">×</button>`;
  document.getElementById('bItems').appendChild(div);
}
function onBuyProd(sel){
  const opt = sel.options[sel.selectedIndex];
  if(!opt.value) return;
  const row = sel.closest('.buy-row');
  row.querySelector('.b-desc').value = opt.textContent;
  row.querySelector('.b-price').value = opt.dataset.cost;
  calcBuyTotal();
}
function calcBuyTotal(){
  let subtotal=0;
  document.querySelectorAll('.buy-row').forEach(r=>{
    subtotal += num(r.querySelector('.b-qty').value) * num(r.querySelector('.b-price').value);
  });
  const total = subtotal + subtotal * DB.settings.vatRate / 100;
  const el = document.getElementById('bTotal');
  if(el) el.textContent = fmt(total);
}
function saveBuyForm(){
  const items = [];
  document.querySelectorAll('.buy-row').forEach(r=>{
    const pid = r.querySelector('.b-prod').value;
    const qty = num(r.querySelector('.b-qty').value);
    const price = num(r.querySelector('.b-price').value);
    if(!pid && !price) return;
    items.push({productId:pid||null, description:r.querySelector('.b-desc').value, qty, price});
  });
  if(!items.length){ showAlert('حداقل یک قلم اضافه کنید'); return; }
  const payment = document.getElementById('bPay').value;
  const supplierId = document.getElementById('bSup').value || null;
  if(payment !== 'cash' && !supplierId){
    showAlert('برای خرید نسیه یا چکی، ابتدا یک تأمین‌کننده انتخاب کنید یا با دکمهٔ + بسازید');
    return;
  }
  const iso = parseJalaliInputToISO(document.getElementById('bDate').value) || todayISO();
  let checkInfo = null;
  if(payment === 'check'){
    checkInfo = {
      number: document.getElementById('bChkNum').value.trim(),
      bank: document.getElementById('bChkBank').value.trim(),
      dueDate: parseJalaliInputToISO(document.getElementById('bChkDue').value),
      description: ''
    };
  }
  recordPurchase({
    date: iso, supplierId, payment, items, checkInfo
  });
  showAlert(payment === 'check' ? '✅ خرید ثبت شد و چک پرداختنی با مشخصات ثبت شد' : '✅ خرید ثبت شد');
  render();
}

// ================== AI ==================
function pageAI(){
  return `
  <div class="card">
    <h3>🤖 دستیار هوشمند (Groq)</h3>
    <div class="row">
      <div><label>نوع عملیات</label><select id="aiType">
        <option value="sale">فروش</option>
        <option value="purchase">خرید</option>
        <option value="check">ثبت چک (دریافتنی/پرداختنی)</option>
        <option value="treasury">دریافت/پرداخت نقدی یا بانکی</option>
      </select></div>
    </div>
    <textarea id="aiText" rows="4" style="margin-top:8px" placeholder="مثال‌ها:&#10;فروش چکی دیروز به علی رضایی: 5 عدد خودکار 2000 تومان، چک شماره 123456 بانک ملی سررسید هفته آینده&#10;چک دریافتنی شماره 987 بانک ملت مبلغ 500000 سررسید ۱۴۰۵/۰۴/۱۰ از علی رضایی&#10;دریافت نقدی از مشتری علی رضایی مبلغ 200000 بابت تسویه حساب"></textarea>
    <button style="margin-top:6px" onclick="aiParse()">🔍 تحلیل و استخراج</button>
    <div id="aiOut"></div>
  </div>
  <div class="card">
    <h3>💬 پرسش از AI</h3>
    <textarea id="aiQ" rows="2" placeholder="مثال: حساب علی رضایی چقدر است؟ / چک‌های نزدیک سررسید کدامند؟ / موجودی کالاها چقدر است؟"></textarea>
    <button class="success" style="margin-top:6px" onclick="aiAsk()">📤 بپرس</button>
    <div id="aiAnswer"></div>
  </div>
  <div class="card">
    <h3>🧪 تست سریع AI</h3>
    <p class="hint">برای عیب‌یابی اتصال AI، این دکمه را بزنید:</p>
    <button class="ghost" style="margin-top:6px" onclick="quickTestAI()">🧪 تست سریع</button>
    <div id="aiTestOut"></div>
  </div>`;
}

// ================== بیشتر ==================
function pageMore(){
  return `
  <div class="card"><h3>مدیریت</h3>
    <div class="quick-actions">
      <button class="ghost" onclick="go('treasury')">💰 صندوق و بانک</button>
      <button class="ghost" onclick="go('journal')">📘 دفتر روزنامه</button>
      <button class="ghost" onclick="go('checks')">💳 چک‌ها</button>
      <button class="ghost" onclick="go('products')">📋 کالاها</button>
      <button class="ghost" onclick="go('customers')">👥 مشتریان</button>
      <button class="ghost" onclick="go('suppliers')">🏭 تأمین‌کنندگان</button>
      <button class="ghost" onclick="go('ledger')">📚 دفتر کل</button>
      <button class="ghost" onclick="go('trial')">⚖️ تراز آزمایشی</button>
      <button class="ghost" onclick="go('settings')">⚙️ تنظیمات</button>
    </div>
  </div>`;
}

// ================== کالاها ==================
function pageProducts(){
  return `
  <div class="card"><h3>📋 کالاها</h3>
    <div class="row">
      <input id="pName" placeholder="نام کالا">
      <input id="pPrice" type="number" placeholder="قیمت فروش">
      <input id="pCost" type="number" placeholder="بهای تمام شده">
      <input id="pStock" type="number" placeholder="موجودی" value="0">
    </div>
    <button class="success" style="margin-top:8px" onclick="addProduct()">+ افزودن</button>
  </div>
  <div class="card">
    ${DB.products.map(p=>`
      <div style="border-bottom:1px solid var(--border);padding:8px 0;display:flex;justify-content:space-between;gap:8px">
        <div><b>${esc(p.name)}</b> — قیمت: <span class="num">${fmt(p.price)}</span> | بهای تمام شده: <span class="num">${fmt(p.cost)}</span> | موجودی: <b>${fmt(p.stock||0)}</b></div>
        <button class="sm danger" onclick="delProduct('${p.id}')">حذف</button>
      </div>`).join('') || '<p class="muted">کالایی نیست</p>'}
  </div>`;
}
function addProduct(){
  const name = document.getElementById('pName').value.trim();
  if(!name) return;
  DB.products.push({
    id:uid(), name,
    price:num(document.getElementById('pPrice').value),
    cost:num(document.getElementById('pCost').value),
    stock:num(document.getElementById('pStock').value)
  });
  save(); render();
}
function delProduct(id){
  showConfirm('حذف شود؟', ()=>{
    DB.products = DB.products.filter(p=>p.id!==id);
    save(); render();
  });
}

// ================== مشتریان ==================
function pageCustomers(){
  return `
  <div class="card"><h3>👥 مشتریان</h3>
    <div class="row">
      <input id="cName" placeholder="نام مشتری">
      <input id="cPhone" placeholder="تلفن">
    </div>
    <button class="success" style="margin-top:8px" onclick="addCustomer()">+ افزودن</button>
  </div>
  <div class="card">
    ${DB.customers.map(c=>`
      <div style="border-bottom:1px solid var(--border);padding:8px 0;display:flex;justify-content:space-between;gap:8px">
        <div><b>${esc(c.name)}</b> — مانده: <span class="num">${fmt(customerBalance(c.id))}</span> تومان ${customerBalance(c.id)>0?'(بدهکار)':customerBalance(c.id)<0?'(بستانکار)':''}</div>
        <button class="sm danger" onclick="delCustomer('${c.id}')">حذف</button>
      </div>`).join('') || '<p class="muted">مشتری نیست</p>'}
  </div>`;
}
function addCustomer(){
  const name = document.getElementById('cName').value.trim();
  if(!name) return;
  DB.customers.push({id:uid(), name, phone:document.getElementById('cPhone').value});
  save(); render();
}
function delCustomer(id){
  showConfirm('حذف شود؟', ()=>{
    DB.customers = DB.customers.filter(c=>c.id!==id);
    save(); render();
  });
}

// ================== تأمین‌کنندگان ==================
function pageSuppliers(){
  return `
  <div class="card"><h3>🏭 تأمین‌کنندگان</h3>
    <div class="row">
      <input id="supName" placeholder="نام تأمین‌کننده">
      <input id="supPhone" placeholder="تلفن">
    </div>
    <button class="success" style="margin-top:8px" onclick="addSupplier()">+ افزودن</button>
  </div>
  <div class="card">
    ${DB.suppliers.map(s=>`
      <div style="border-bottom:1px solid var(--border);padding:8px 0;display:flex;justify-content:space-between;gap:8px">
        <div><b>${esc(s.name)}</b> — بدهی ما: <span class="num">${fmt(supplierBalance(s.id))}</span> تومان</div>
        <button class="sm danger" onclick="delSupplier('${s.id}')">حذف</button>
      </div>`).join('') || '<p class="muted">تأمین‌کننده‌ای نیست</p>'}
  </div>`;
}
function addSupplier(){
  const name = document.getElementById('supName').value.trim();
  if(!name) return;
  DB.suppliers.push({id:uid(), name, phone:document.getElementById('supPhone').value});
  save(); render();
}
function delSupplier(id){
  showConfirm('حذف شود؟', ()=>{
    DB.suppliers = DB.suppliers.filter(s=>s.id!==id);
    save(); render();
  });
}

// ================== چک‌ها ==================
function confirmClearCheck(id){
  showConfirm('این چک تسویه شود؟ سند بانکی ثبت می‌شود.', ()=>clearCheck(id));
}
function confirmBounceCheck(id){
  showConfirm('این چک برگشتی ثبت شود؟ سند اصلاحی ثبت می‌شود.', ()=>bounceCheck(id));
}

function pageChecks(){
  const checks = [...DB.checks].sort((a,b)=>{
    const ap = a.status==='pending' ? 0 : 1;
    const bp = b.status==='pending' ? 0 : 1;
    if(ap !== bp) return ap - bp;
    const ad = a.dueDate || '9999-12-31';
    const bd = b.dueDate || '9999-12-31';
    if(ad !== bd) return ad.localeCompare(bd);
    return (b.date||'').localeCompare(a.date||'');
  });
  return `
  ${dueChecksBannerHtml()}
  <div class="card"><h3>💳 ثبت چک جدید</h3>
    <div class="row">
      <div><label>نوع</label><select id="chType"><option value="receivable">دریافتنی</option><option value="payable">پرداختنی</option></select></div>
      <div><label>شماره چک</label><input id="chNum" placeholder="۱۲۳۴۵۶"></div>
      <div><label>بانک</label><input id="chBank" placeholder="مثلاً ملی"></div>
      <div><label>مبلغ (تومان)</label><input id="chAmt" type="number" min="0"></div>
      <div><label>تاریخ سررسید (شمسی)</label><input id="chDue" placeholder="۱۴۰۵/۰۴/۱۰"></div>
      <div><label>طرف حساب</label><select id="chParty">
        <option value="">— بدون طرف (سایر) —</option>
        ${DB.customers.map(c=>`<option value="c:${c.id}">${esc(c.name)}</option>`).join('')}
        ${DB.suppliers.map(s=>`<option value="s:${s.id}">${esc(s.name)}</option>`).join('')}
      </select></div>
    </div>
    <div style="margin-top:8px"><label>توضیح</label><input id="chDesc" placeholder="اختیاری"></div>
    <button class="success" style="margin-top:10px;width:100%" onclick="saveCheckForm()">💾 ثبت چک</button>
  </div>
  <div class="card"><h3>لیست چک‌ها</h3>
    ${checks.map(c=>{
      const dueTxt = c.dueDate
        ? `${gregorianToJalali(c.dueDate)} <span class="muted">(${relativeDueLabel(c.dueDate)})</span>`
        : '—';
      const statusBadge = c.status==='cleared'
        ? '<span class="badge bg-success">تسویه شده</span>'
        : c.status==='bounced'
          ? '<span class="badge bg-danger">برگشتی</span>'
          : '<span class="badge bg-warning">در جریان</span>';
      const typeBadge = `<span class="badge ${c.type==='receivable'?'bg-info':'bg-warning'}">${c.type==='receivable'?'دریافتنی':'پرداختنی'}</span>`;
      const party = c.partyId ? partyName(c.partyType, c.partyId) : 'سایر';
      return `<div class="journal-entry">
        <div class="journal-head">
          <b>#${esc(c.number||'—')} ${c.bank?('— '+esc(c.bank)):''}</b>
          <span class="num">${fmt(c.amount)} تومان</span>
        </div>
        <div style="font-size:.82rem;line-height:1.9">
          ${typeBadge} ${statusBadge} — سررسید: ${dueTxt} — طرف: ${esc(party)}
          ${c.description?`<br><span class="muted">${esc(c.description)}</span>`:''}
        </div>
        ${c.status==='pending'?`<div style="margin-top:8px;display:flex;gap:6px">
          <button class="sm success" onclick="confirmClearCheck('${c.id}')">تسویه</button>
          <button class="sm danger" onclick="confirmBounceCheck('${c.id}')">برگشت</button>
        </div>`:''}
      </div>`;
    }).join('') || '<p class="muted">چکی ثبت نشده</p>'}
  </div>`;
}

function saveCheckForm(){
  const number = document.getElementById('chNum').value.trim();
  const bank = document.getElementById('chBank').value.trim();
  const amount = num(document.getElementById('chAmt').value);
  const dueDate = parseJalaliInputToISO(document.getElementById('chDue').value);
  const type = document.getElementById('chType').value;
  const partyVal = document.getElementById('chParty').value;
  const description = document.getElementById('chDesc').value.trim();

  if(!number){ showAlert('شماره چک را وارد کنید'); return; }
  if(!amount || amount <= 0){ showAlert('مبلغ چک را وارد کنید'); return; }

  let partyType = null, partyId = null;
  if(partyVal){
    const [pt, pid] = partyVal.split(':');
    partyType = pt === 'c' ? 'customer' : 'supplier';
    partyId = pid;
  }
  addManualCheck({type, number, bank, amount, dueDate, partyType, partyId, description, date: todayISO()});
  showAlert('✅ چک ثبت شد و سند حسابداری ایجاد شد');
  render();
}

// ================== صندوق و بانک (خزانه‌داری) ==================
function pageTreasury(){
  const cash = getAccountBalance('1010');
  const bank = getAccountBalance('1020');
  const lines = DB.journal
    .filter(l=>l.accountCode==='1010' || l.accountCode==='1020')
    .slice().reverse().slice(0,100);
  return `
  <div class="row">
    <div class="stat green"><small>💰 صندوق</small><b class="num">${fmt(cash)}</b></div>
    <div class="stat"><small>🏦 بانک</small><b class="num">${fmt(bank)}</b></div>
  </div>
  <div class="card" style="margin-top:12px">
    <h3>💵 دریافت / پرداخت / انتقال</h3>
    <div class="row">
      <div><label>نوع عملیات</label><select id="trMode" onchange="onTreasuryModeChange()">
        <option value="in">دریافت (ورود پول)</option>
        <option value="out">پرداخت (خروج پول)</option>
        <option value="transfer">انتقال بین صندوق و بانک</option>
      </select></div>
      <div><label>تاریخ (شمسی)</label><input id="trDate" value="${todayJalali()}"></div>
      <div><label>مبلغ (تومان)</label><input id="trAmt" type="number" min="0"></div>
    </div>
    <div id="trNormalFields" style="margin-top:8px">
      <div class="row">
        <div><label>محل</label><select id="trAccount"><option value="cash">صندوق</option><option value="bank">بانک</option></select></div>
        <div><label>بابت</label><select id="trPartyType" onchange="onTreasuryPartyTypeChange()">
          <option value="other">سایر</option>
          <option value="customer">مشتری</option>
          <option value="supplier">تأمین‌کننده</option>
        </select></div>
        <div id="trPartyWrap" class="hidden"><label>طرف حساب</label><select id="trParty"></select></div>
      </div>
    </div>
    <div id="trTransferFields" class="hidden" style="margin-top:8px">
      <div class="row">
        <div><label>از</label><select id="trFrom"><option value="cash">صندوق</option><option value="bank">بانک</option></select></div>
        <div><label>به</label><select id="trTo"><option value="cash">صندوق</option><option value="bank">بانک</option></select></div>
      </div>
    </div>
    <div style="margin-top:8px"><label>توضیح</label><input id="trDesc" placeholder="اختیاری"></div>
    <button class="success" style="margin-top:10px;width:100%" onclick="saveTreasuryForm()">💾 ثبت</button>
  </div>
  <div class="card"><h3>گردش صندوق و بانک</h3>
    <table><thead><tr><th>تاریخ</th><th>محل</th><th>شرح</th><th>بدهکار</th><th>بستانکار</th></tr></thead><tbody>
      ${lines.map(l=>`<tr>
        <td>${gregorianToJalali(l.date)}</td>
        <td>${l.accountCode==='1010'?'صندوق':'بانک'}</td>
        <td>${esc(l.description||'')}</td>
        <td class="num">${l.debit?fmt(l.debit):''}</td>
        <td class="num">${l.credit?fmt(l.credit):''}</td>
      </tr>`).join('') || '<tr><td colspan="5" class="muted">گردشی ثبت نشده</td></tr>'}
    </tbody></table>
  </div>`;
}
function onTreasuryModeChange(){
  const mode = document.getElementById('trMode')?.value;
  document.getElementById('trNormalFields')?.classList.toggle('hidden', mode === 'transfer');
  document.getElementById('trTransferFields')?.classList.toggle('hidden', mode !== 'transfer');
}
function onTreasuryPartyTypeChange(){
  const pt = document.getElementById('trPartyType')?.value;
  const wrap = document.getElementById('trPartyWrap');
  const sel = document.getElementById('trParty');
  if(!wrap || !sel) return;
  if(pt === 'other'){ wrap.classList.add('hidden'); sel.innerHTML=''; return; }
  wrap.classList.remove('hidden');
  if(pt === 'customer'){
    sel.innerHTML = DB.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')
      || '<option value="">— مشتری نیست —</option>';
  } else {
    sel.innerHTML = DB.suppliers.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')
      || '<option value="">— تأمین‌کننده نیست —</option>';
  }
}
function saveTreasuryForm(){
  const mode = document.getElementById('trMode').value;
  const date = parseJalaliInputToISO(document.getElementById('trDate').value) || todayISO();
  const amount = num(document.getElementById('trAmt').value);
  const description = document.getElementById('trDesc').value.trim();
  if(!amount || amount <= 0){ showAlert('مبلغ را وارد کنید'); return; }

  if(mode === 'transfer'){
    const from = document.getElementById('trFrom').value;
    const to = document.getElementById('trTo').value;
    if(from === to){ showAlert('مبدأ و مقصد نباید یکسان باشند'); return; }
    postTransfer({date, from, to, amount, description});
  } else {
    const account = document.getElementById('trAccount').value;
    const partyType = document.getElementById('trPartyType').value;
    let partyId = null;
    if(partyType !== 'other'){
      partyId = document.getElementById('trParty').value || null;
      if(!partyId){ showAlert('طرف حساب را انتخاب کنید'); return; }
    }
    postTreasury({date, direction: mode, account, amount, partyType, partyId, description});
  }
  showAlert('✅ ثبت شد');
  render();
}

// ================== دفتر روزنامه ==================
function sourceLabel(src){
  return ({
    sale:'فروش', purchase:'خرید', check_create:'ثبت چک', check_clear:'تسویه چک',
    check_bounce:'برگشت چک', treasury:'دریافت/پرداخت', transfer:'انتقال'
  })[src] || src || 'سند';
}
function groupJournalEntries(){
  const map = new Map();
  DB.journal.forEach((l, idx)=>{
    if(!map.has(l.entryId)){
      map.set(l.entryId, {
        entryId:l.entryId, date:l.date, description:l.description,
        source:l.source, lines:[], firstIdx:idx
      });
    }
    map.get(l.entryId).lines.push(l);
  });
  return [...map.values()].sort((a,b)=> b.firstIdx - a.firstIdx);
}
function pageJournal(){
  return `
  <div class="card"><h3>📘 دفتر روزنامه</h3>
    <input id="jSearch" placeholder="جستجو در شرح، حساب، طرف حساب..." oninput="renderJournalList()">
    <div id="journalList" style="margin-top:10px"></div>
  </div>`;
}
function renderJournalList(){
  const box = document.getElementById('journalList');
  if(!box) return;
  const q = toEnDigits(document.getElementById('jSearch')?.value || '').trim().toLowerCase();
  const entries = groupJournalEntries().filter(e=>{
    if(!q) return true;
    const hay = [
      e.description,
      sourceLabel(e.source),
      ...e.lines.map(l=>`${ACCOUNT_NAMES[l.accountCode]||''} ${partyName(l.subsidiaryType,l.subsidiaryId)} ${l.debit} ${l.credit}`)
    ].join(' ').toLowerCase();
    return hay.includes(q);
  }).slice(0, 80);

  if(!entries.length){
    box.innerHTML = '<p class="muted">سندی یافت نشد</p>';
    return;
  }
  box.innerHTML = entries.map(e=>{
    let dr=0, cr=0;
    const rows = e.lines.map(l=>{
      dr += l.debit||0; cr += l.credit||0;
      const party = l.subsidiaryType ? partyName(l.subsidiaryType,l.subsidiaryId) : '';
      return `<tr>
        <td>${ACCOUNT_NAMES[l.accountCode] || l.accountCode}${party?` <span class="muted">(${esc(party)})</span>`:''}</td>
        <td class="num">${l.debit?fmt(l.debit):''}</td>
        <td class="num">${l.credit?fmt(l.credit):''}</td>
      </tr>`;
    }).join('');
    return `<div class="journal-entry">
      <div class="journal-head">
        <span><b>${gregorianToJalali(e.date)}</b> — ${esc(e.description||'')}</span>
        <span class="badge bg-info">${esc(sourceLabel(e.source))}</span>
      </div>
      <table><thead><tr><th>حساب</th><th>بدهکار</th><th>بستانکار</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr style="font-weight:700"><td>جمع</td><td class="num">${fmt(dr)}</td><td class="num">${fmt(cr)}</td></tr></tfoot></table>
    </div>`;
  }).join('');
}

// ================== دفتر کل و تراز ==================
function pageLedger(){
  const tb = trialBalance();
  return `
  <div class="card"><h3>📚 دفتر کل</h3>
    <table><thead><tr><th>کد</th><th>نام حساب</th><th>بدهکار</th><th>بستانکار</th></tr></thead><tbody>
    ${tb.rows.map(r=>`<tr><td>${r.code}</td><td>${r.name}</td><td class="num">${r.dr?fmt(r.dr):''}</td><td class="num">${r.cr?fmt(r.cr):''}</td></tr>`).join('')}
    </tbody></table>
  </div>`;
}
function pageTrial(){
  const tb = trialBalance();
  const ok = Math.abs(tb.totalDr - tb.totalCr) < 0.01;
  return `
  <div class="card"><h3>⚖️ تراز آزمایشی</h3>
    <table><thead><tr><th>حساب</th><th>بدهکار</th><th>بستانکار</th></tr></thead><tbody>
    ${tb.rows.filter(r=>r.dr||r.cr).map(r=>`<tr><td>${r.name}</td><td class="num">${r.dr?fmt(r.dr):''}</td><td class="num">${r.cr?fmt(r.cr):''}</td></tr>`).join('')}
    </tbody><tfoot><tr style="font-weight:700"><td>جمع کل</td><td class="num">${fmt(tb.totalDr)}</td><td class="num">${fmt(tb.totalCr)}</td></tr></tfoot></table>
    ${ok ? '<div class="ai-success">✅ حساب‌ها تراز است</div>' : '<div class="ai-error">❌ عدم تراز: '+fmt(tb.totalDr-tb.totalCr)+'</div>'}
  </div>`;
}

// ================== تنظیمات ==================
function pageSettings(){
  const cached = DB.settings.modelsCache || [];
  const current = DB.settings.model || '';
  const opts = cached.length
    ? cached
    : [...new Set([current, ...FALLBACK_MODELS].filter(Boolean))];
  if(current && !opts.includes(current)) opts.unshift(current);
  const notifyStatus = !window.Notification
    ? 'پشتیبانی نمی‌شود'
    : (Notification.permission === 'granted' ? 'فعال' : 'غیرفعال');

  return `
  <div class="card"><h3>⚙️ تنظیمات</h3>
    <label>نرخ ارزش افزوده (٪)</label>
    <input id="setVat" type="number" value="${DB.settings.vatRate}">
    <label style="margin-top:10px">کلید Groq API (از console.groq.com/keys)</label>
    <input id="setKey" type="password" value="${esc(DB.settings.groqKey || '')}" placeholder="gsk_...">
    <div class="hint">کلید باید با gsk_ شروع شود. اگر ندارید به console.groq.com/keys بروید (رایگان، بدون کارت بانکی).</div>
    <label style="margin-top:10px">مدل AI</label>
    <select id="setModel">
      ${opts.map(m=>`<option value="${esc(m)}" ${m===current?'selected':''}>${esc(m)}</option>`).join('')}
    </select>
    <button class="success" style="margin-top:12px;width:100%" onclick="saveSettings()">💾 ذخیره تنظیمات</button>
    <button class="ghost" style="margin-top:8px;width:100%" onclick="testGroq()">🔌 تست اتصال و دریافت مدل‌های واقعی</button>
    <div id="testOut" style="margin-top:8px"></div>
    <div class="hint" style="margin-top:10px">هوش مصنوعی به همهٔ بخش‌ها دسترسی دارد: مشتری‌ها، تأمین‌کنندگان، کالاها، چک‌ها، صندوق، بانک، تراز و اسناد؛ و می‌تواند فروش/خرید/چک/دریافت و پرداخت را با متن فارسی ثبت کند.</div>
  </div>

  <div class="card"><h3>🔔 یادآوری چک‌ها</h3>
    <p class="hint">چک‌های یک روز قبل و روز سررسید (و چک‌های معوق) به‌صورت خودکار در داشبورد و هنگام باز کردن برنامه یادآوری می‌شوند. برای اعلان مرورگر دکمه زیر را بزنید.</p>
    <button class="ghost" style="margin-top:8px" onclick="enableNotifications()">فعال‌سازی اعلان مرورگر</button>
    <div class="hint" style="margin-top:6px">وضعیت اعلان: ${notifyStatus}</div>
  </div>

  <div class="card"><h3>پشتیبان‌گیری</h3>
    <button class="ghost" style="width:100%;margin-bottom:8px" onclick="exportBackup()">📤 پشتیبان‌گیری (نمایش متن + کپی + دانلود)</button>
    <button class="ghost" style="width:100%;margin-bottom:8px" onclick="openRestoreTextModal()">📥 بازگردانی با پیست کردن متن</button>
    <label>یا بازگردانی از فایل JSON:</label>
    <input type="file" id="importFile" accept=".json,application/json" onchange="importBackup(event)" style="margin-top:4px">
  </div>`;
}
function saveSettings(){
  DB.settings.vatRate = num(document.getElementById('setVat').value) || 10;
  DB.settings.groqKey = document.getElementById('setKey').value.trim();
  DB.settings.model = document.getElementById('setModel').value;
  save();
  showAlert('✅ تنظیمات ذخیره شد');
}
async function testGroq(){
  const out = document.getElementById('testOut');
  const key = document.getElementById('setKey').value.trim() || DB.settings.groqKey;
  if(!key){ out.innerHTML = '<div class="ai-error">❌ ابتدا کلید را وارد کنید</div>'; return; }
  out.innerHTML = '<div class="ai-result"><span class="spinner"></span> در حال تست...</div>';
  try {
    const {all, chat} = await fetchGroqModels(key);
    if(!chat.length){
      out.innerHTML = '<div class="ai-error">❌ هیچ مدل چتی در حساب شما پیدا نشد.</div>';
      return;
    }
    DB.settings.modelsCache = chat;
    if(!chat.includes(DB.settings.model)){
      DB.settings.model = chat[0];
    }
    save();
    const sel = document.getElementById('setModel');
    if(sel){
      sel.innerHTML = chat.map(m=>`<option value="${esc(m)}" ${m===DB.settings.model?'selected':''}>${esc(m)}</option>`).join('');
    }
    out.innerHTML = `<div class="ai-success">✅ اتصال موفق!<br>مدل‌های چت قابل استفاده (${chat.length}):<br>${chat.map(m=>'• '+esc(m)).join('<br>')}<br><br>مدل انتخاب‌شده: <b>${esc(DB.settings.model)}</b></div>`;
  } catch(e){
    out.innerHTML = '<div class="ai-error">❌ خطا: ' + esc(e.message) + '</div>';
  }
}

async function enableNotifications(){
  if(!window.Notification){ showAlert('مرورگر شما از اعلان پشتیبانی نمی‌کند'); return; }
  try {
    const p = await Notification.requestPermission();
    if(p === 'granted'){
      DB.settings.notifyBrowser = true; save();
      showAlert('✅ اعلان مرورگر فعال شد');
    } else {
      showAlert('اجازه اعلان داده نشد');
    }
  } catch(e){
    showAlert('خطا: ' + e.message);
  }
}

// ================== پشتیبان‌گیری ==================
function exportBackup(){
  const json = JSON.stringify(DB, null, 2);
  try {
    const blob = new Blob([json], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'backup-' + todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(url), 3000);
  } catch(e){}

  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <h4>📤 پشتیبان‌گیری</h4>
        <p class="hint">متن زیر را کپی کنید و در یادداشت یا گوگل درایو ذخیره کنید، یا فایل را دانلود کنید:</p>
        <textarea id="backupText" rows="8" readonly>${esc(json)}</textarea>
        <div class="modal-actions">
          <button class="success" onclick="copyBackup()">📋 کپی متن</button>
          <button class="ghost" onclick="shareBackup()">📤 اشتراک‌گذاری</button>
          <button class="ghost" onclick="closeModal()">بستن</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
  setTimeout(()=>{
    const ta = document.getElementById('backupText');
    if(ta){ ta.focus(); ta.select(); }
  }, 100);
}
async function copyBackup(){
  const ta = document.getElementById('backupText');
  if(!ta) return;
  ta.select();
  ta.setSelectionRange(0, 999999);
  let ok = false;
  try {
    await navigator.clipboard.writeText(ta.value);
    ok = true;
  } catch(e){
    try { ok = document.execCommand('copy'); } catch(_e){}
  }
  showAlert(ok ? '✅ متن پشتیبان کپی شد' : '❌ کپی خودکار نشد؛ لطفاً متن را دستی انتخاب و کپی کنید');
}
async function shareBackup(){
  const ta = document.getElementById('backupText');
  if(!ta) return;
  if(navigator.share){
    try {
      await navigator.share({title:'پشتیبان حسابداری', text: ta.value});
      return;
    } catch(e){}
  }
  copyBackup();
}
function openRestoreTextModal(){
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <h4>📥 بازگردانی از متن</h4>
        <p class="hint">متن JSON پشتیبان را اینجا پیست کنید:</p>
        <textarea id="restoreText" rows="8" placeholder='{"products":[...]}'></textarea>
        <div class="modal-actions">
          <button class="success" onclick="restoreFromText()">بازگردانی</button>
          <button class="ghost" onclick="closeModal()">انصراف</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function restoreFromText(){
  const ta = document.getElementById('restoreText');
  if(!ta || !ta.value.trim()) return;
  try {
    const data = JSON.parse(ta.value);
    if(!data.products) throw new Error('فایل نامعتبر است');
    ['products','customers','suppliers','sales','purchases','checks','journal'].forEach(k=>{
      if(!Array.isArray(data[k])) data[k] = [];
    });
    data.settings = Object.assign(
      { vatRate: 10, groqKey: '', model: '', modelsCache: [], notifyBrowser: false },
      data.settings || {}
    );
    if(!Array.isArray(data.settings.modelsCache)) data.settings.modelsCache = [];
    DB = data; save(); closeModal(); render();
    showAlert('✅ اطلاعات بازگردانی شد');
  } catch(err){
    showAlert('❌ خطا: ' + err.message);
  }
}
function importBackup(ev){
  const f = ev.target.files[0];
  if(!f) return;
  const r = new FileReader();
  r.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if(!data.products) throw new Error('فایل نامعتبر است');
      ['products','customers','suppliers','sales','purchases','checks','journal'].forEach(k=>{
        if(!Array.isArray(data[k])) data[k] = [];
      });
      data.settings = Object.assign(
        { vatRate: 10, groqKey: '', model: '', modelsCache: [], notifyBrowser: false },
        data.settings || {}
      );
      if(!Array.isArray(data.settings.modelsCache)) data.settings.modelsCache = [];
      DB = data; save(); render();
      showAlert('✅ اطلاعات بازگردانی شد');
    } catch(err){ showAlert('خطا: '+err.message); }
  };
  r.readAsText(f);
}

// ================== شروع ==================
applyTheme(localStorage.getItem('shop_theme') || 'light');
render();
setTimeout(checkReminders, 500);