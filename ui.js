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

// ================== اعمال تنظیمات ظاهری ==================
function applySettingsUI(){
  const s = DB.settings || {};
  const name = s.storeName || 'فروشگاه ودودیان';
  const brand = document.getElementById('brandText');
  if(brand) brand.textContent = '📊 حسابداری ' + name;
  document.title = 'حسابداری ' + name;
}

// تاریخ خالی = امروز؛ تاریخ اشتباه = پیام خطا
function readDate(id){
  const raw = document.getElementById(id).value.trim();
  if(!raw) return todayISO();
  const iso = parseJalaliInputToISO(raw);
  if(!iso) showAlert('تاریخ نامعتبر است (نمونه: ۱۴۰۵/۱۰/۰۴)');
  return iso;
}
function badItems(items){
  if(items.some(i=>!(i.qty>0) || i.price<0)) return 'مقدار باید بیشتر از صفر و قیمت منفی نباشد';
  if(items.some(i=>!i.productId && (!i.description || i.description.startsWith('—')))) return 'برای هر قلم، کالا یا شرح را وارد کنید';
  return '';
}

// ================== رندر صفحات ==================
function render(){
  applySettingsUI();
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
  else if(page==='reports') app.innerHTML = pageReports();
  else if(page==='ledger') app.innerHTML = pageLedger();
  else if(page==='trial') app.innerHTML = pageTrial();
  else if(page==='settings') app.innerHTML = pageSettings();
  else app.innerHTML = '<div class="card">صفحه یافت نشد</div>';

  if(page==='sale'){
    if(window._editingSale){
      fillSaleFormForEdit();
    } else {
      const box = document.getElementById('sItems');
      if(box && !box.querySelector('.sale-row')) addSaleRow();
      toggleCheckFields('s');
    }
  }
  if(page==='buy'){
    if(window._editingPurchase){
      fillBuyFormForEdit();
    } else {
      const box = document.getElementById('bItems');
      if(box && !box.querySelector('.buy-row')) addBuyRow();
      toggleCheckFields('b');
    }
  }
  if(page==='treasury'){
    onTreasuryModeChange();
    onTreasuryPartyTypeChange();
  }
  if(page==='journal') renderJournalList();
  if(page==='reports') renderReports();
  window.onRendered?.(page);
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
      return `• چک #${c.number||'—'} ${c.bank?('('+c.bank+')'):''} مبلغ ${fmt(c.amount)} تومان — ${when} — ${c.type==='receivable'?'دریافتی':'پرداختنی'}`;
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
  const openCount = getOpenCreditSales().length;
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
      <button class="ghost" onclick="go('reports')">📈 گزارش‌ها</button>
      <button class="ghost" onclick="go('journal')">📘 روزنامه</button>
      <button class="ghost" onclick="openGlobalSearch()">🔍 جستجو</button>
      <button class="ghost" onclick="go('ai')">🤖 دستیار AI</button>
      <button class="ghost" onclick="go('more')">☰ بیشتر</button>
    </div>
  </div>

  <div class="card">
    <h3>خلاصه وضعیت</h3>
    <p style="margin:6px 0">👥 مشتریان: <b>${DB.customers.length}</b></p>
    <p style="margin:6px 0">🏭 تأمین‌کنندگان: <b>${DB.suppliers.length}</b></p>
    <p style="margin:6px 0">📋 کالاها: <b>${DB.products.length}</b></p>
    <p style="margin:6px 0">💳 چک‌های در جریان: <b>${pendingChecks}</b></p>
    <p style="margin:6px 0">🧾 فاکتورهای نسیه باز: <b>${openCount}</b></p>
    <p style="margin:6px 0">📅 تاریخ امروز: <b>${todayJalali()}</b></p>
  </div>`;
}

// ================== فروش ==================
function toggleCheckFields(prefix){
  const pay = document.getElementById(prefix+'Pay')?.value;
  const box = document.getElementById(prefix+'CheckFields');
  if(box) box.classList.toggle('hidden', pay !== 'check');
  const cashWrap = document.getElementById(prefix+'CashAccWrap');
  if(cashWrap) cashWrap.classList.toggle('hidden', pay !== 'cash');
}

function updateRowUnitLabels(row){
  const unit = row.querySelector('.unit-sel')?.value || 'عدد';
  const qty = row.querySelector('.qty-inp');
  const price = row.querySelector('.price-inp');
  if(qty) qty.placeholder = unit === 'کیلوگرم' ? 'وزن (kg)' : 'تعداد';
  if(price) price.placeholder = unit === 'کیلوگرم' ? 'فی هر کیلو' : 'فی هر عدد';
}

function startEditSale(id){
  const sale = DB.sales.find(s=>s.id===id);
  if(!sale){ showAlert('فاکتور پیدا نشد'); return; }
  if((DB.saleReturns||[]).some(r=>r.saleId===id)){
    showAlert('برای این فاکتور برگشت از فروش ثبت شده است؛ امکان ویرایش مستقیم وجود ندارد.');
    return;
  }
  if(getSaleAllocatedTotal(id) > 0.01){
    showAlert('این فاکتور پرداخت/تسویه ثبت‌شده دارد؛ امکان ویرایش مستقیم وجود ندارد.');
    return;
  }
  const chk = getSaleCheckRecord(sale);
  if(chk && chk.status !== 'pending'){
    showAlert('چک این فاکتور تسویه یا برگشت شده است؛ امکان ویرایش مستقیم وجود ندارد.');
    return;
  }
  window._editingSale = sale;
  closeModal();
  go('sale');
  render();
}
function cancelEditSale(){
  window._editingSale = null;
  render();
}
function fillSaleFormForEdit(){
  const sale = window._editingSale;
  if(!sale) return;
  const b = document.getElementById('sEditBanner');
  if(b){
    b.classList.remove('hidden');
    const span = document.getElementById('sEditBannerText');
    if(span) span.textContent = 'در حال ویرایش فاکتور فروش شماره ' + (sale.no||'') + ' — پس از ذخیره، نسخه قبلی باطل و نسخه اصلاح‌شده ثبت می‌شود.';
  }
  const btn = document.getElementById('sSaveBtn');
  if(btn) btn.textContent = '💾 ذخیره اصلاحات';

  const dateEl = document.getElementById('sDate');
  if(dateEl) dateEl.value = gregorianToJalali(sale.date);
  const custEl = document.getElementById('sCust');
  if(custEl) custEl.value = sale.customerId || '';
  const payEl = document.getElementById('sPay');
  if(payEl) payEl.value = sale.payment || 'cash';
  const cashEl = document.getElementById('sCashAcc');
  if(cashEl) cashEl.value = sale.cashAccount === 'bank' ? 'bank' : 'cash';
  const discEl = document.getElementById('sDisc');
  if(discEl) discEl.value = sale.discount || 0;
  const vatEl = document.getElementById('sApplyVat');
  if(vatEl) vatEl.checked = sale.applyVat !== false;
  toggleCheckFields('s');

  const ci = sale.checkInfo || {};
  const chkNum = document.getElementById('sChkNum');
  const chkSayad = document.getElementById('sChkSayad');
  const chkBank = document.getElementById('sChkBank');
  const chkDue = document.getElementById('sChkDue');
  if(chkNum) chkNum.value = ci.number || '';
  if(chkSayad) chkSayad.value = ci.sayad || '';
  if(chkBank) chkBank.value = ci.bank || '';
  if(chkDue) chkDue.value = ci.dueDate ? gregorianToJalali(ci.dueDate) : '';

  const box = document.getElementById('sItems');
  if(box){
    box.innerHTML = '';
    (sale.items||[]).forEach(it=>{
      addSaleRow({
        productId: it.productId || '',
        description: it.description || '',
        unit: it.unit || 'عدد',
        qty: it.qty || 1,
        price: it.price || 0
      });
    });
    if(!(sale.items||[]).length) addSaleRow();
  }
  calcSaleTotal();
}

function pageSale(){
  const isEdit = !!window._editingSale;
  return `
  ${isEdit ? `
  <div class="card" id="sEditBanner" style="background:var(--warning-bg);border-color:var(--warning)">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <span id="sEditBannerText" style="color:var(--warning-text);font-size:.85rem">در حال ویرایش فاکتور فروش</span>
      <button class="sm ghost" onclick="cancelEditSale()">انصراف از ویرایش</button>
    </div>
  </div>` : ''}
  <div class="card">
    <h3>${isEdit ? '✏️ ویرایش فاکتور فروش' : '🧾 ثبت فروش جدید'}</h3>
    <div class="form-grid">
      <div class="fg-item">
        <label>تاریخ (شمسی)</label>
        <input id="sDate" value="${todayJalali()}" placeholder="۱۴۰۵/۰۳/۱۵">
      </div>
      <div class="fg-item">
        <label>مشتری <button type="button" class="plus" onclick="addQuickParty('sale')" title="افزودن مشتری جدید">+</button></label>
        <select id="sCust">
          <option value="">— بدون مشتری (نقدی) —</option>
          ${DB.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}
        </select>
      </div>
      <div class="fg-item">
        <label>پرداخت</label>
        <select id="sPay" onchange="toggleCheckFields('s')">
          <option value="cash">نقدی</option>
          <option value="credit">نسیه</option>
          <option value="check">چک</option>
        </select>
      </div>
      <div class="fg-item" id="sCashAccWrap">
        <label>محل دریافت</label>
        <select id="sCashAcc">
          <option value="cash">صندوق</option>
          <option value="bank">بانک</option>
        </select>
      </div>
      <div class="fg-item">
        <label>تخفیف (تومان)</label>
        <input id="sDisc" type="number" value="0" oninput="calcSaleTotal()">
      </div>
    </div>

    <div id="sCheckFields" class="check-fields hidden">
      <div class="form-grid">
        <div class="fg-item"><label>شماره چک</label><input id="sChkNum" placeholder="مثلاً ۱۲۳۴۵۶"></div>
        <div class="fg-item"><label>شماره صیادی</label><input id="sChkSayad" placeholder="اختیاری"></div>
        <div class="fg-item"><label>بانک</label><input id="sChkBank" placeholder="مثلاً ملی"></div>
        <div class="fg-item"><label>تاریخ سررسید (شمسی)</label><input id="sChkDue" placeholder="۱۴۰۵/۰۴/۱۰"></div>
      </div>
      <div class="hint">برای یادآوری خودکار، تاریخ سررسید را وارد کنید.</div>
    </div>

    <div class="vat-toggle-row">
      <label style="margin:0;cursor:pointer">
        <input type="checkbox" id="sApplyVat" checked onchange="calcSaleTotal()">
        محاسبه ارزش افزوده (${DB.settings.vatRate}٪) برای این فاکتور
      </label>
    </div>

    <div style="margin-top:10px">
      <label>اقلام (برای کالاهای وزنی، واحد «کیلوگرم» را انتخاب کنید)</label>
      <div id="sItems"></div>
      <button type="button" class="sm ghost" style="margin-top:8px" onclick="addSaleRow()">+ افزودن قلم</button>
    </div>

    <div style="margin-top:12px"><b>جمع کل: <span id="sTotal">0</span> تومان</b></div>
    <button id="sSaveBtn" class="success" style="margin-top:10px;width:100%" onclick="saveSaleForm()">${isEdit?'💾 ذخیره اصلاحات':'💾 ثبت فروش'}</button>
  </div>

  <div class="card"><h3>فروش‌های اخیر</h3>
    ${DB.sales.slice().reverse().slice(0,15).map(s=>{
      const rem = s.payment==='credit' ? saleRemaining(s) : 0;
      const creditBadge = s.payment==='credit'
        ? (rem<=0.01 ? '<span class="badge bg-success">نسیه تسویه</span>' : `<span class="badge bg-warning">باقی: ${fmt(rem)}</span>`)
        : '';
      const payTxt = s.payment==='cash'
        ? (s.cashAccount==='bank' ? 'نقدی (بانک)' : 'نقدی (صندوق)')
        : (s.payment==='credit' ? 'نسیه' : 'چک');
      const vatBadge = s.applyVat === false ? '<span class="badge bg-info">بدون مالیات</span>' : '';
      return `<div style="border-bottom:1px solid var(--border);padding:10px 0;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <div style="flex:1;min-width:180px">
          <b>فاکتور ${esc(s.no||'—')}</b> — ${gregorianToJalali(s.date)} — ${esc(s.customerId ? partyName('customer', s.customerId) : 'نقدی')} —
          <span class="num">${fmt(s.total)}</span> تومان
          <span class="badge bg-${s.payment==='cash'?'success':'warning'}">${payTxt}</span>
          ${vatBadge}
          ${creditBadge}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="sm ghost" onclick="openInvoiceModal('sale','${s.id}')">🧾 فاکتور</button>
          <button class="sm ghost" onclick="startEditSale('${s.id}')">✏️ ویرایش</button>
          <button class="sm danger" onclick="delSale('${s.id}')">حذف</button>
        </div>
      </div>`;
    }).join('') || '<p class="muted">هنوز فروشی ثبت نشده</p>'}
  </div>`;
}
function addSaleRow(prefill){
  const div = document.createElement('div');
  div.className = 'item-row sale-row';
  div.innerHTML = `
    <div class="ir-main">
      <select class="s-prod prod-sel" onchange="onSaleProd(this)">
        <option value="">— انتخاب کالا —</option>
        ${DB.products.map(p=>`<option value="${p.id}" data-price="${p.price}" data-unit="${esc(p.unit||'عدد')}">${esc(p.name)}</option>`).join('')}
      </select>
      <button type="button" class="danger ir-del" onclick="this.closest('.sale-row').remove();calcSaleTotal()">×</button>
    </div>
    <div class="ir-sub">
      <input class="s-desc desc-inp" placeholder="شرح کالا">
      <select class="unit-sel" onchange="updateRowUnitLabels(this.closest('.sale-row'))">
        <option value="عدد">عدد</option>
        <option value="کیلوگرم">کیلوگرم</option>
      </select>
    </div>
    <div class="ir-sub">
      <input class="s-qty qty-inp" type="number" step="0.01" value="1" placeholder="تعداد / وزن" oninput="calcSaleTotal()">
      <input class="s-price price-inp" type="number" value="0" placeholder="فی واحد" oninput="calcSaleTotal()">
    </div>`;
  document.getElementById('sItems').appendChild(div);

  if(prefill){
    div.querySelector('.prod-sel').value = prefill.productId || '';
    div.querySelector('.desc-inp').value = prefill.description || '';
    div.querySelector('.unit-sel').value = prefill.unit || 'عدد';
    div.querySelector('.qty-inp').value = prefill.qty != null ? prefill.qty : 1;
    div.querySelector('.price-inp').value = prefill.price != null ? prefill.price : 0;
  }
  updateRowUnitLabels(div);
}
function onSaleProd(sel){
  const opt = sel.options[sel.selectedIndex];
  if(!opt.value) return;
  const row = sel.closest('.sale-row');
  row.querySelector('.desc-inp').value = opt.textContent;
  row.querySelector('.price-inp').value = opt.dataset.price;
  const unitSel = row.querySelector('.unit-sel');
  if(opt.dataset.unit) unitSel.value = opt.dataset.unit;
  updateRowUnitLabels(row);
  calcSaleTotal();
}
function calcSaleTotal(){
  let gross=0;
  document.querySelectorAll('.sale-row').forEach(r=>{
    gross += num(r.querySelector('.qty-inp').value) * num(r.querySelector('.price-inp').value);
  });
  const disc = num(document.getElementById('sDisc')?.value || 0);
  const net = Math.max(gross - disc, 0);
  const applyVat = document.getElementById('sApplyVat')?.checked !== false;
  const total = applyVat ? net + net * DB.settings.vatRate / 100 : net;
  const el = document.getElementById('sTotal');
  if(el) el.textContent = fmt(total);
}
function saveSaleForm(){
  const items = [];
  document.querySelectorAll('.sale-row').forEach(r=>{
    const pid = r.querySelector('.prod-sel').value;
    const qty = num(r.querySelector('.qty-inp').value);
    const price = num(r.querySelector('.price-inp').value);
    const unit = r.querySelector('.unit-sel').value || 'عدد';
    const desc = r.querySelector('.desc-inp').value.trim() || r.querySelector('.prod-sel').options[r.querySelector('.prod-sel').selectedIndex]?.textContent || '';
    if(!pid && !price) return;
    items.push({productId:pid||null, description:desc, unit, qty, price});
  });
  if(!items.length){ showAlert('حداقل یک قلم اضافه کنید'); return; }
  if(badItems(items)){ showAlert(badItems(items)); return; }
  const payment = document.getElementById('sPay').value;
  const customerId = document.getElementById('sCust').value || null;
  if(payment !== 'cash' && !customerId){
    showAlert('برای فروش نسیه یا چکی، ابتدا یک مشتری انتخاب کنید یا با دکمهٔ + بسازید');
    return;
  }
  const iso = readDate('sDate');
  if(!iso) return;
  const applyVat = document.getElementById('sApplyVat')?.checked !== false;
  const cashAccount = document.getElementById('sCashAcc')?.value || 'cash';
  let checkInfo = null;
  if(payment === 'check'){
    const chNum = document.getElementById('sChkNum').value.trim();
    if(!chNum){ showAlert('شماره چک را وارد کنید'); return; }
    const dueRaw = document.getElementById('sChkDue').value.trim();
    const dueISO = parseJalaliInputToISO(dueRaw);
    if(dueRaw && !dueISO){ showAlert('تاریخ سررسید نامعتبر است'); return; }
    checkInfo = {
      number: chNum,
      bank: document.getElementById('sChkBank').value.trim(),
      sayad: document.getElementById('sChkSayad').value.trim(),
      dueDate: dueISO,
      description: ''
    };
  }

  const editSale = window._editingSale;
  if(editSale){
    items.forEach(it=>{
      const old = (editSale.items||[]).find(o=>o.productId===it.productId && o.cost!=null);
      if(old) it.cost = old.cost;
    });
    try {
      deleteSaleRecord(editSale.id);
    } catch(e){
      showAlert('❌ ' + e.message);
      return;
    }
    recordSale({
      id: editSale.id, no: editSale.no,
      date: iso, customerId, payment,
      cashAccount: payment === 'cash' ? cashAccount : null,
      applyVat,
      discount: num(document.getElementById('sDisc').value),
      items, checkInfo
    });
    window._editingSale = null;
    showAlert('✅ فاکتور فروش اصلاح شد');
  } else {
    recordSale({
      date: iso, customerId, payment,
      cashAccount: payment === 'cash' ? cashAccount : null,
      applyVat,
      discount: num(document.getElementById('sDisc').value),
      items, checkInfo
    });
    showAlert('✅ فروش ثبت شد و سند حسابداری ایجاد شد');
  }
  render();
}
function delSale(id){
  showConfirm('این فاکتور حذف شود؟ سند حسابداری و اثر انبار آن برگشت داده می‌شود.', ()=>{
    try {
      deleteSaleRecord(id);
      if(window._editingSale && window._editingSale.id === id) window._editingSale = null;
      render();
    } catch(e){
      showAlert('❌ ' + e.message);
    }
  });
}

// ================== خرید ==================
function startEditPurchase(id){
  const pur = DB.purchases.find(p=>p.id===id);
  if(!pur){ showAlert('خرید پیدا نشد'); return; }
  if((DB.purchaseReturns||[]).some(r=>r.purchaseId===id)){
    showAlert('برای این خرید برگشت از خرید ثبت شده است؛ امکان ویرایش مستقیم وجود ندارد.');
    return;
  }
  const chk = getPurchaseCheckRecord(pur);
  if(chk && chk.status !== 'pending'){
    showAlert('چک این خرید تسویه یا برگشت شده است؛ امکان ویرایش مستقیم وجود ندارد.');
    return;
  }
  window._editingPurchase = pur;
  closeModal();
  go('buy');
  render();
}
function cancelEditPurchase(){
  window._editingPurchase = null;
  render();
}
function fillBuyFormForEdit(){
  const pur = window._editingPurchase;
  if(!pur) return;
  const b = document.getElementById('bEditBanner');
  if(b){
    b.classList.remove('hidden');
    const span = document.getElementById('bEditBannerText');
    if(span) span.textContent = 'در حال ویرایش خرید شماره ' + (pur.no||'') + ' — پس از ذخیره، نسخه قبلی باطل و نسخه اصلاح‌شده ثبت می‌شود.';
  }
  const btn = document.getElementById('bSaveBtn');
  if(btn) btn.textContent = '💾 ذخیره اصلاحات';

  const dateEl = document.getElementById('bDate');
  if(dateEl) dateEl.value = gregorianToJalali(pur.date);
  const supEl = document.getElementById('bSup');
  if(supEl) supEl.value = pur.supplierId || '';
  const payEl = document.getElementById('bPay');
  if(payEl) payEl.value = pur.payment || 'cash';
  const cashEl = document.getElementById('bCashAcc');
  if(cashEl) cashEl.value = pur.cashAccount === 'bank' ? 'bank' : 'cash';
  const vatEl = document.getElementById('bApplyVat');
  if(vatEl) vatEl.checked = pur.applyVat !== false;
  toggleCheckFields('b');

  const ci = pur.checkInfo || {};
  const chkNum = document.getElementById('bChkNum');
  const chkSayad = document.getElementById('bChkSayad');
  const chkBank = document.getElementById('bChkBank');
  const chkDue = document.getElementById('bChkDue');
  if(chkNum) chkNum.value = ci.number || '';
  if(chkSayad) chkSayad.value = ci.sayad || '';
  if(chkBank) chkBank.value = ci.bank || '';
  if(chkDue) chkDue.value = ci.dueDate ? gregorianToJalali(ci.dueDate) : '';

  const box = document.getElementById('bItems');
  if(box){
    box.innerHTML = '';
    (pur.items||[]).forEach(it=>{
      addBuyRow({
        productId: it.productId || '',
        description: it.description || '',
        unit: it.unit || 'عدد',
        qty: it.qty || 1,
        price: it.price || 0
      });
    });
    if(!(pur.items||[]).length) addBuyRow();
  }
  calcBuyTotal();
}

function pageBuy(){
  const isEdit = !!window._editingPurchase;
  return `
  ${isEdit ? `
  <div class="card" id="bEditBanner" style="background:var(--warning-bg);border-color:var(--warning)">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <span id="bEditBannerText" style="color:var(--warning-text);font-size:.85rem">در حال ویرایش خرید</span>
      <button class="sm ghost" onclick="cancelEditPurchase()">انصراف از ویرایش</button>
    </div>
  </div>` : ''}
  <div class="card">
    <h3>${isEdit ? '✏️ ویرایش فاکتور خرید' : '📦 ثبت خرید جدید'}</h3>
    <div class="form-grid">
      <div class="fg-item">
        <label>تاریخ (شمسی)</label>
        <input id="bDate" value="${todayJalali()}" placeholder="۱۴۰۵/۰۳/۱۵">
      </div>
      <div class="fg-item">
        <label>تأمین‌کننده <button type="button" class="plus" onclick="addQuickParty('buy')" title="افزودن تأمین‌کننده جدید">+</button></label>
        <select id="bSup">
          <option value="">— بدون تأمین‌کننده (نقدی) —</option>
          ${DB.suppliers.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}
        </select>
      </div>
      <div class="fg-item">
        <label>پرداخت</label>
        <select id="bPay" onchange="toggleCheckFields('b')">
          <option value="cash">نقدی</option>
          <option value="credit">نسیه</option>
          <option value="check">چک</option>
        </select>
      </div>
      <div class="fg-item" id="bCashAccWrap">
        <label>محل پرداخت</label>
        <select id="bCashAcc">
          <option value="cash">صندوق</option>
          <option value="bank">بانک</option>
        </select>
      </div>
    </div>

    <div id="bCheckFields" class="check-fields hidden">
      <div class="form-grid">
        <div class="fg-item"><label>شماره چک</label><input id="bChkNum" placeholder="مثلاً ۱۲۳۴۵۶"></div>
        <div class="fg-item"><label>شماره صیادی</label><input id="bChkSayad" placeholder="اختیاری"></div>
        <div class="fg-item"><label>بانک</label><input id="bChkBank" placeholder="مثلاً ملی"></div>
        <div class="fg-item"><label>تاریخ سررسید (شمسی)</label><input id="bChkDue" placeholder="۱۴۰۵/۰۴/۱۰"></div>
      </div>
      <div class="hint">برای یادآوری خودکار، تاریخ سررسید را وارد کنید.</div>
    </div>

    <div class="vat-toggle-row">
      <label style="margin:0;cursor:pointer">
        <input type="checkbox" id="bApplyVat" checked onchange="calcBuyTotal()">
        محاسبه ارزش افزوده (${DB.settings.vatRate}٪) برای این فاکتور
      </label>
    </div>

    <div style="margin-top:10px">
      <label>اقلام (برای کالاهای وزنی، واحد «کیلوگرم» را انتخاب کنید)</label>
      <div id="bItems"></div>
      <button type="button" class="sm ghost" style="margin-top:8px" onclick="addBuyRow()">+ افزودن قلم</button>
    </div>

    <div style="margin-top:12px"><b>جمع کل: <span id="bTotal">0</span> تومان</b></div>
    <button id="bSaveBtn" class="success" style="margin-top:10px;width:100%" onclick="saveBuyForm()">${isEdit?'💾 ذخیره اصلاحات':'💾 ثبت خرید'}</button>
  </div>

  <div class="card"><h3>خریدهای اخیر</h3>
    ${DB.purchases.slice().reverse().slice(0,15).map(p=>{
      const payTxt = p.payment==='cash'
        ? (p.cashAccount==='bank' ? 'نقدی (بانک)' : 'نقدی (صندوق)')
        : (p.payment==='credit' ? 'نسیه' : 'چک');
      const vatBadge = p.applyVat === false ? '<span class="badge bg-info">بدون مالیات</span>' : '';
      return `<div style="border-bottom:1px solid var(--border);padding:10px 0;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <div style="flex:1;min-width:180px">
          <b>خرید ${esc(p.no||'—')}</b> — ${gregorianToJalali(p.date)} — ${esc(p.supplierId ? partyName('supplier', p.supplierId) : 'نقدی')} —
          <span class="num">${fmt(p.total)}</span> تومان
          <span class="badge bg-${p.payment==='cash'?'success':'warning'}">${payTxt}</span>
          ${vatBadge}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="sm ghost" onclick="openInvoiceModal('purchase','${p.id}')">🧾 فاکتور</button>
          <button class="sm ghost" onclick="startEditPurchase('${p.id}')">✏️ ویرایش</button>
          <button class="sm danger" onclick="delPurchase('${p.id}')">حذف</button>
        </div>
      </div>`;
    }).join('') || '<p class="muted">هنوز خریدی ثبت نشده</p>'}
  </div>`;
}
function addBuyRow(prefill){
  const div = document.createElement('div');
  div.className = 'item-row buy-row';
  div.innerHTML = `
    <div class="ir-main">
      <select class="b-prod prod-sel" onchange="onBuyProd(this)">
        <option value="">— انتخاب کالا —</option>
        ${DB.products.map(p=>`<option value="${p.id}" data-cost="${p.cost}" data-unit="${esc(p.unit||'عدد')}">${esc(p.name)}</option>`).join('')}
      </select>
      <button type="button" class="danger ir-del" onclick="this.closest('.buy-row').remove();calcBuyTotal()">×</button>
    </div>
    <div class="ir-sub">
      <input class="b-desc desc-inp" placeholder="شرح کالا">
      <select class="unit-sel" onchange="updateRowUnitLabels(this.closest('.buy-row'))">
        <option value="عدد">عدد</option>
        <option value="کیلوگرم">کیلوگرم</option>
      </select>
    </div>
    <div class="ir-sub">
      <input class="b-qty qty-inp" type="number" step="0.01" value="1" placeholder="تعداد / وزن" oninput="calcBuyTotal()">
      <input class="b-price price-inp" type="number" value="0" placeholder="فی واحد" oninput="calcBuyTotal()">
    </div>`;
  document.getElementById('bItems').appendChild(div);

  if(prefill){
    div.querySelector('.prod-sel').value = prefill.productId || '';
    div.querySelector('.desc-inp').value = prefill.description || '';
    div.querySelector('.unit-sel').value = prefill.unit || 'عدد';
    div.querySelector('.qty-inp').value = prefill.qty != null ? prefill.qty : 1;
    div.querySelector('.price-inp').value = prefill.price != null ? prefill.price : 0;
  }
  updateRowUnitLabels(div);
}
function onBuyProd(sel){
  const opt = sel.options[sel.selectedIndex];
  if(!opt.value) return;
  const row = sel.closest('.buy-row');
  row.querySelector('.desc-inp').value = opt.textContent;
  row.querySelector('.price-inp').value = opt.dataset.cost;
  const unitSel = row.querySelector('.unit-sel');
  if(opt.dataset.unit) unitSel.value = opt.dataset.unit;
  updateRowUnitLabels(row);
  calcBuyTotal();
}
function calcBuyTotal(){
  let subtotal=0;
  document.querySelectorAll('.buy-row').forEach(r=>{
    subtotal += num(r.querySelector('.qty-inp').value) * num(r.querySelector('.price-inp').value);
  });
  const applyVat = document.getElementById('bApplyVat')?.checked !== false;
  const total = applyVat ? subtotal + subtotal * DB.settings.vatRate / 100 : subtotal;
  const el = document.getElementById('bTotal');
  if(el) el.textContent = fmt(total);
}
function saveBuyForm(){
  const items = [];
  document.querySelectorAll('.buy-row').forEach(r=>{
    const pid = r.querySelector('.prod-sel').value;
    const qty = num(r.querySelector('.qty-inp').value);
    const price = num(r.querySelector('.price-inp').value);
    const unit = r.querySelector('.unit-sel').value || 'عدد';
    const desc = r.querySelector('.desc-inp').value.trim() || r.querySelector('.prod-sel').options[r.querySelector('.prod-sel').selectedIndex]?.textContent || '';
    if(!pid && !price) return;
    items.push({productId:pid||null, description:desc, unit, qty, price});
  });
  if(!items.length){ showAlert('حداقل یک قلم اضافه کنید'); return; }
  if(badItems(items)){ showAlert(badItems(items)); return; }
  const payment = document.getElementById('bPay').value;
  const supplierId = document.getElementById('bSup').value || null;
  if(payment !== 'cash' && !supplierId){
    showAlert('برای خرید نسیه یا چکی، ابتدا یک تأمین‌کننده انتخاب کنید یا با دکمهٔ + بسازید');
    return;
  }
  const iso = readDate('bDate');
  if(!iso) return;
  const applyVat = document.getElementById('bApplyVat')?.checked !== false;
  const cashAccount = document.getElementById('bCashAcc')?.value || 'cash';
  let checkInfo = null;
  if(payment === 'check'){
    const chNum = document.getElementById('bChkNum').value.trim();
    if(!chNum){ showAlert('شماره چک را وارد کنید'); return; }
    const dueRaw = document.getElementById('bChkDue').value.trim();
    const dueISO = parseJalaliInputToISO(dueRaw);
    if(dueRaw && !dueISO){ showAlert('تاریخ سررسید نامعتبر است'); return; }
    checkInfo = {
      number: chNum,
      bank: document.getElementById('bChkBank').value.trim(),
      sayad: document.getElementById('bChkSayad').value.trim(),
      dueDate: dueISO,
      description: ''
    };
  }

  const editPur = window._editingPurchase;
  if(editPur){
    try {
      deletePurchaseRecord(editPur.id);
    } catch(e){
      showAlert('❌ ' + e.message);
      return;
    }
    recordPurchase({
      id: editPur.id, no: editPur.no,
      date: iso, supplierId, payment,
      cashAccount: payment === 'cash' ? cashAccount : null,
      applyVat,
      items, checkInfo
    });
    window._editingPurchase = null;
    showAlert('✅ فاکتور خرید اصلاح شد');
  } else {
    recordPurchase({
      date: iso, supplierId, payment,
      cashAccount: payment === 'cash' ? cashAccount : null,
      applyVat,
      items, checkInfo
    });
    showAlert('✅ خرید ثبت شد');
  }
  render();
}
function delPurchase(id){
  showConfirm('این خرید حذف شود؟ سند حسابداری و اثر انبار آن برگشت داده می‌شود.', ()=>{
    try {
      deletePurchaseRecord(id);
      if(window._editingPurchase && window._editingPurchase.id === id) window._editingPurchase = null;
      render();
    } catch(e){
      showAlert('❌ ' + e.message);
    }
  });
}

// ================== AI ==================
function pageAI(){
  return `
  <div class="card">
    <h3>🤖 دستیار هوشمند (Groq)</h3>
    <div class="form-grid">
      <div class="fg-item">
        <label>نوع عملیات</label>
        <select id="aiType">
          <option value="sale">فروش</option>
          <option value="purchase">خرید</option>
          <option value="check">ثبت چک (دریافتنی/پرداختنی)</option>
          <option value="treasury">دریافت/پرداخت نقدی یا بانکی</option>
        </select>
      </div>
    </div>
    <textarea id="aiText" rows="6" style="margin-top:8px;min-height:150px" placeholder="فروش چکی دیروز به علی رضایی: 5 عدد خودکار 2000 تومان، چک شماره 123456 صیادی 987654 بانک ملی سررسید هفته آینده&#10;فروش نقدی ۲.۵ کیلوگرم برنج ۸۰۰۰۰ تومان هر کیلو"></textarea>
    <button style="margin-top:8px" onclick="aiParse()">🔍 تحلیل و استخراج</button>
    <div id="aiOut"></div>
  </div>
  <div class="card">
    <h3>💬 پرسش از AI</h3>
    <textarea id="aiQ" rows="3" style="min-height:90px" placeholder="حساب علی رضایی چقدر است؟ / فاکتورهای نسیه باز کدامند؟ / سود این ماه چقدر بود؟"></textarea>
    <button class="success" style="margin-top:8px" onclick="aiAsk()">📤 بپرس</button>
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
      <button class="ghost" onclick="go('reports')">📈 گزارش‌ها</button>
      <button class="ghost" onclick="openGlobalSearch()">🔍 جستجوی سراسری</button>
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
    <div class="form-grid">
      <div class="fg-item"><label>نام کالا</label><input id="pName" placeholder="نام کالا"></div>
      <div class="fg-item"><label>واحد</label>
        <select id="pUnit">
          <option value="عدد">عدد</option>
          <option value="کیلوگرم">کیلوگرم (وزن / فی هر کیلو)</option>
        </select>
      </div>
      <div class="fg-item"><label>قیمت فروش</label><input id="pPrice" type="number" placeholder="هر واحد/کیلو"></div>
      <div class="fg-item"><label>بهای تمام شده</label><input id="pCost" type="number" placeholder="بهای تمام شده"></div>
      <div class="fg-item"><label>موجودی</label><input id="pStock" type="number" placeholder="موجودی" value="0"></div>
    </div>
    <button class="success" style="margin-top:10px" onclick="addProduct()">+ افزودن</button>
  </div>
  <div class="card">
    ${DB.products.map(p=>`
      <div style="border-bottom:1px solid var(--border);padding:9px 0;display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap">
        <div>
          <b>${esc(p.name)}</b> <span class="badge bg-info">${esc(p.unit||'عدد')}</span> —
          قیمت: <span class="num">${fmt(p.price)}</span> |
          بهای تمام شده: <span class="num">${fmt(p.cost)}</span> |
          موجودی: <b>${fmt(p.stock||0)}</b> ${esc(p.unit==='کیلوگرم'?'kg':'')}
        </div>
        <button class="sm danger" onclick="delProduct('${p.id}')">حذف</button>
      </div>`).join('') || '<p class="muted">کالایی نیست</p>'}
  </div>`;
}
function addProduct(){
  const name = document.getElementById('pName').value.trim();
  if(!name) return;
  DB.products.push({
    id:uid(), name,
    unit: document.getElementById('pUnit').value || 'عدد',
    price:num(document.getElementById('pPrice').value),
    cost:num(document.getElementById('pCost').value),
    stock:num(document.getElementById('pStock').value)
  });
  save(); render();
}
function delProduct(id){
  if([...DB.sales,...DB.purchases].some(d=>(d.items||[]).some(i=>i.productId===id))){ showAlert('این کالا در فاکتورها استفاده شده و قابل حذف نیست.'); return; }
  showConfirm('حذف شود؟', ()=>{
    DB.products = DB.products.filter(p=>p.id!==id);
    save(); render();
  });
}

// ================== مشتریان ==================
function pageCustomers(){
  return `
  <div class="card"><h3>👥 مشتریان</h3>
    <div class="form-grid">
      <div class="fg-item"><label>نام مشتری</label><input id="cName" placeholder="نام مشتری"></div>
      <div class="fg-item"><label>تلفن</label><input id="cPhone" placeholder="تلفن"></div>
    </div>
    <button class="success" style="margin-top:8px" onclick="addCustomer()">+ افزودن</button>
  </div>
  <div class="card">
    ${DB.customers.map(c=>`
      <div style="border-bottom:1px solid var(--border);padding:8px 0;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center">
        <div style="flex:1;min-width:160px">
          <b>${esc(c.name)}</b> ${c.phone?`<span class="muted">— ${esc(c.phone)}</span>`:''} —
          مانده: <span class="num">${fmt(customerBalance(c.id))}</span> تومان
          ${customerBalance(c.id)>0?'(بدهکار)':customerBalance(c.id)<0?'(بستانکار)':''}
        </div>
        <div style="display:flex;gap:6px">
          <button class="sm ghost" onclick="openCustomerStatement('${c.id}')">📄 صورتحساب</button>
          <button class="sm danger" onclick="delCustomer('${c.id}')">حذف</button>
        </div>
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
  if(DB.sales.some(x=>x.customerId===id) || DB.checks.some(x=>x.partyId===id) || DB.journal.some(l=>l.subsidiaryId===id)){ showAlert('این مشتری سابقه دارد و قابل حذف نیست.'); return; }
  showConfirm('حذف شود؟', ()=>{
    DB.customers = DB.customers.filter(c=>c.id!==id);
    save(); render();
  });
}

// ================== تأمین‌کنندگان ==================
function pageSuppliers(){
  return `
  <div class="card"><h3>🏭 تأمین‌کنندگان</h3>
    <div class="form-grid">
      <div class="fg-item"><label>نام تأمین‌کننده</label><input id="supName" placeholder="نام تأمین‌کننده"></div>
      <div class="fg-item"><label>تلفن</label><input id="supPhone" placeholder="تلفن"></div>
    </div>
    <button class="success" style="margin-top:8px" onclick="addSupplier()">+ افزودن</button>
  </div>
  <div class="card">
    ${DB.suppliers.map(s=>`
      <div style="border-bottom:1px solid var(--border);padding:8px 0;display:flex;justify-content:space-between;gap:8px">
        <div><b>${esc(s.name)}</b> ${s.phone?`<span class="muted">— ${esc(s.phone)}</span>`:''} — بدهی ما: <span class="num">${fmt(supplierBalance(s.id))}</span> تومان</div>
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
  if(DB.purchases.some(x=>x.supplierId===id) || DB.checks.some(x=>x.partyId===id) || DB.journal.some(l=>l.subsidiaryId===id)){ showAlert('این تأمین‌کننده سابقه دارد و قابل حذف نیست.'); return; }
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
    <div class="form-grid">
      <div class="fg-item"><label>نوع</label><select id="chType"><option value="receivable">دریافتنی</option><option value="payable">پرداختنی</option></select></div>
      <div class="fg-item"><label>شماره چک</label><input id="chNum" placeholder="۱۲۳۴۵۶"></div>
      <div class="fg-item"><label>شماره صیادی</label><input id="chSayad" placeholder="اختیاری"></div>
      <div class="fg-item"><label>بانک</label><input id="chBank" placeholder="مثلاً ملی"></div>
      <div class="fg-item"><label>مبلغ (تومان)</label><input id="chAmt" type="number" min="0"></div>
      <div class="fg-item"><label>تاریخ سررسید (شمسی)</label><input id="chDue" placeholder="۱۴۰۵/۰۴/۱۰"></div>
      <div class="fg-item"><label>طرف حساب</label><select id="chParty">
        <option value="">— بدون طرف (سایر) —</option>
        ${DB.customers.map(c=>`<option value="c:${c.id}">${esc(c.name)}</option>`).join('')}
        ${DB.suppliers.map(s=>`<option value="s:${s.id}">${esc(s.name)}</option>`).join('')}
      </select></div>
      <div class="fg-item"><label>توضیح</label><input id="chDesc" placeholder="اختیاری"></div>
    </div>
    <div style="margin-top:10px"><label style="margin:0;cursor:pointer"><input type="checkbox" id="chAlloc" checked> در صورت انتخاب مشتری، به فاکتورهای نسیه باز او تخصیص داده شود (قدیمی‌ترین اول)</label></div>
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
          ${c.sayad?`<br><span class="muted">شناسه صیادی: ${esc(c.sayad)}</span>`:''}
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
  const sayad = document.getElementById('chSayad').value.trim();
  const bank = document.getElementById('chBank').value.trim();
  const amount = num(document.getElementById('chAmt').value);
  const dueRaw = document.getElementById('chDue').value.trim();
  const dueDate = parseJalaliInputToISO(dueRaw);
  const type = document.getElementById('chType').value;
  const partyVal = document.getElementById('chParty').value;
  const description = document.getElementById('chDesc').value.trim();
  const alloc = document.getElementById('chAlloc').checked;

  if(!number){ showAlert('شماره چک را وارد کنید'); return; }
  if(!amount || amount <= 0){ showAlert('مبلغ چک را وارد کنید'); return; }
  if(dueRaw && !dueDate){ showAlert('تاریخ سررسید نامعتبر است'); return; }

  let partyType = null, partyId = null;
  if(partyVal){
    const [pt, pid] = partyVal.split(':');
    partyType = pt === 'c' ? 'customer' : 'supplier';
    partyId = pid;
  }
  const check = addManualCheck({
    type, number, bank, sayad, amount, dueDate, partyType, partyId, description, date: todayISO()
  });
  if(alloc && type === 'receivable' && partyType === 'customer' && partyId){
    allocateCustomerPayment(partyId, amount, 'check', check.id, check.date, 'چک #'+number);
  }
  showAlert('✅ چک ثبت شد و سند حسابداری ایجاد شد');
  render();
}

// ================== صندوق و بانک (با اصلاح ستون‌ها و سند یتیم) ==================
function pageTreasury(){
  const cash = getAccountBalance('1010');
  const bank = getAccountBalance('1020');
  const treasuryLines = DB.journal.filter(l=>l.accountCode==='1010' || l.accountCode==='1020');
  const entryMap = new Map();
  treasuryLines.forEach((l, idx)=>{
    if(!entryMap.has(l.entryId)){
      entryMap.set(l.entryId, {entryId:l.entryId, date:l.date, lines:[], firstIdx:idx});
    }
    entryMap.get(l.entryId).lines.push(l);
  });
  const entries = [...entryMap.values()].sort((a,b)=> b.firstIdx - a.firstIdx);

  const rowsHtml = entries.map(e=>{
    const lines = e.lines;
    const src = lines[0].source || '';
    const desc = lines[0].description || '';
    const dateJ = gregorianToJalali(e.date);

    let typeLabel = sourceLabel(src);
    let location = '';
    let amount = 0;
    let canEdit = false;

    if(src === 'transfer'){
      canEdit = true;
      typeLabel = 'انتقال';
      const cashLine = lines.find(l=>l.accountCode==='1010');
      const bankLine = lines.find(l=>l.accountCode==='1020');
      const from = (cashLine && (cashLine.credit||0) > 0) ? 'صندوق' : 'بانک';
      const to = (cashLine && (cashLine.debit||0) > 0) ? 'صندوق' : 'بانک';
      location = `${from} ← ${to}`;
      amount = (cashLine && (cashLine.debit||cashLine.credit)) || (bankLine && (bankLine.debit||bankLine.credit)) || 0;
    } else if(src === 'treasury'){
      canEdit = true;
      const info = getTreasuryEntryInfo(e.entryId);
      typeLabel = info && info.mode === 'in' ? 'دریافت' : 'پرداخت';
      location = info && info.account === 'bank' ? 'بانک' : 'صندوق';
      amount = info ? info.amount : 0;
    } else {
      const hasCash = lines.some(l=>l.accountCode==='1010');
      const hasBank = lines.some(l=>l.accountCode==='1020');
      location = hasCash && hasBank ? 'صندوق / بانک' : (hasCash ? 'صندوق' : 'بانک');
      const accLine = lines.find(l=>l.accountCode==='1010') || lines.find(l=>l.accountCode==='1020');
      amount = accLine ? (accLine.debit || accLine.credit || 0) : 0;
    }

    const blockReason = getJournalDeleteBlockReason(e.entryId);
    const canDelete = !blockReason;

    let invoiceBtn = '';
    if(src === 'sale'){
      const sale = getSaleByJournal(e.entryId, desc);
      if(sale) invoiceBtn = `<button class="sm ghost" onclick="openInvoiceModal('sale','${sale.id}')" title="مشاهده فاکتور">🧾</button>`;
    } else if(src === 'purchase'){
      const pur = getPurchaseByJournal(e.entryId, desc);
      if(pur) invoiceBtn = `<button class="sm ghost" onclick="openInvoiceModal('purchase','${pur.id}')" title="مشاهده فاکتور">🧾</button>`;
    }
    const isOrphanSalePurchase = (src==='sale' || src==='purchase') && !invoiceBtn;

    return `<tr>
      <td>${dateJ}</td>
      <td>${esc(typeLabel)}${isOrphanSalePurchase?'<br><span class="badge bg-warning">سند یتیم</span>':''}</td>
      <td>${esc(location)}</td>
      <td style="text-align:right !important">${esc(desc)}</td>
      <td class="num">${fmt(amount)}</td>
      <td>
        <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap">
          ${invoiceBtn}
          ${canEdit?`<button class="sm ghost" onclick="startEditTreasury('${e.entryId}')" title="اصلاح">✏️</button>`:''}
          ${canDelete?`<button class="sm danger" onclick="confirmDeleteTreasuryEntry('${e.entryId}')" title="حذف">🗑</button>`:''}
        </div>
      </td>
    </tr>`;
  }).join('') || '<tr><td colspan="6" class="muted">گردشی ثبت نشده</td></tr>';

  const isEdit = !!window._editingTreasuryEntryId;
  return `
  <div class="row">
    <div class="stat green"><small>💰 صندوق</small><b class="num">${fmt(cash)}</b></div>
    <div class="stat"><small>🏦 بانک</small><b class="num">${fmt(bank)}</b></div>
  </div>

  ${isEdit ? `
  <div class="card" style="background:var(--warning-bg);border-color:var(--warning);margin-top:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <span style="color:var(--warning-text);font-size:.85rem">در حال اصلاح یک سند صندوق/بانک — پس از ذخیره، سند قبلی جایگزین می‌شود.</span>
      <button class="sm ghost" onclick="cancelEditTreasury()">انصراف از اصلاح</button>
    </div>
  </div>` : ''}

  <div class="card" style="margin-top:12px">
    <h3>${isEdit ? '✏️ اصلاح تراکنش صندوق / بانک' : '💵 دریافت / پرداخت / انتقال'}</h3>
    <div class="form-grid">
      <div class="fg-item"><label>نوع عملیات</label><select id="trMode" onchange="onTreasuryModeChange()">
        <option value="in">دریافت (ورود پول)</option>
        <option value="out">پرداخت (خروج پول)</option>
        <option value="transfer">انتقال بین صندوق و بانک</option>
      </select></div>
      <div class="fg-item"><label>تاریخ (شمسی)</label><input id="trDate" value="${todayJalali()}"></div>
      <div class="fg-item"><label>مبلغ (تومان)</label><input id="trAmt" type="number" min="0"></div>
    </div>
    <div id="trNormalFields" style="margin-top:10px">
      <div class="form-grid">
        <div class="fg-item"><label>محل</label><select id="trAccount"><option value="cash">صندوق</option><option value="bank">بانک</option></select></div>
        <div class="fg-item"><label>بابت</label><select id="trPartyType" onchange="onTreasuryPartyTypeChange()">
          <option value="other">سایر</option>
          <option value="customer">مشتری</option>
          <option value="supplier">تأمین‌کننده</option>
          <option value="owner">سرمایه / برداشت مالک</option>
        </select></div>
        <div class="fg-item hidden" id="trPartyWrap"><label>طرف حساب</label><select id="trParty"></select></div>
      </div>
      <div id="trAllocWrap" class="hidden" style="margin-top:8px">
        <label style="margin:0;cursor:pointer"><input type="checkbox" id="trAlloc" checked> تخصیص این دریافت به فاکتورهای نسیه باز مشتری (قدیمی‌ترین اول)</label>
      </div>
    </div>
    <div id="trTransferFields" class="hidden" style="margin-top:10px">
      <div class="form-grid">
        <div class="fg-item"><label>از</label><select id="trFrom"><option value="cash">صندوق</option><option value="bank">بانک</option></select></div>
        <div class="fg-item"><label>به</label><select id="trTo"><option value="cash">صندوق</option><option value="bank">بانک</option></select></div>
      </div>
    </div>
    <div style="margin-top:8px"><label>توضیح</label><input id="trDesc" placeholder="اختیاری"></div>
    <button id="trSaveBtn" class="success" style="margin-top:10px;width:100%" onclick="saveTreasuryForm()">${isEdit?'💾 ذخیره اصلاحات':'💾 ثبت'}</button>
  </div>

  <div class="card"><h3>گردش صندوق و بانک</h3>
    <table>
      <colgroup>
        <col style="width:15%">
        <col style="width:12%">
        <col style="width:17%">
        <col style="width:24%">
        <col style="width:15%">
        <col style="width:17%">
      </colgroup>
      <thead><tr>
        <th>تاریخ</th>
        <th>نوع</th>
        <th>محل</th>
        <th>شرح</th>
        <th>مبلغ</th>
        <th>عملیات</th>
      </tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>`;
}
function onTreasuryModeChange(){
  const mode = document.getElementById('trMode')?.value;
  document.getElementById('trNormalFields')?.classList.toggle('hidden', mode === 'transfer');
  document.getElementById('trTransferFields')?.classList.toggle('hidden', mode !== 'transfer');
  const allocWrap = document.getElementById('trAllocWrap');
  if(allocWrap){
    const pt = document.getElementById('trPartyType')?.value;
    allocWrap.classList.toggle('hidden', !(mode === 'in' && pt === 'customer'));
  }
}
function onTreasuryPartyTypeChange(){
  const pt = document.getElementById('trPartyType')?.value;
  const wrap = document.getElementById('trPartyWrap');
  const sel = document.getElementById('trParty');
  if(!wrap || !sel) return;
  if(pt === 'other' || pt === 'owner'){ wrap.classList.add('hidden'); sel.innerHTML=''; }
  else {
    wrap.classList.remove('hidden');
    if(pt === 'customer'){
      sel.innerHTML = DB.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')
        || '<option value="">— مشتری نیست —</option>';
    } else {
      sel.innerHTML = DB.suppliers.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')
        || '<option value="">— تأمین‌کننده نیست —</option>';
    }
  }
  onTreasuryModeChange();
}
function startEditTreasury(entryId){
  const info = getTreasuryEntryInfo(entryId);
  if(!info){ showAlert('سند پیدا نشد'); return; }
  window._editingTreasuryEntryId = entryId;
  render();
  const setVal = (id, v)=>{ const el = document.getElementById(id); if(el) el.value = v; };
  setVal('trMode', info.mode);
  setVal('trDate', gregorianToJalali(info.date));
  setVal('trAmt', info.amount);
  setVal('trDesc', info.description || '');
  if(info.mode === 'transfer'){
    setVal('trFrom', info.from);
    setVal('trTo', info.to);
    onTreasuryModeChange();
  } else {
    setVal('trAccount', info.account);
    setVal('trPartyType', info.partyType || 'other');
    onTreasuryPartyTypeChange();
    if(info.partyId) setVal('trParty', info.partyId);
    onTreasuryModeChange();
  }
}
function cancelEditTreasury(){
  window._editingTreasuryEntryId = null;
  render();
}
function confirmDeleteTreasuryEntry(entryId){
  const reason = getJournalDeleteBlockReason(entryId);
  if(reason){
    showAlert('امکان حذف این سند وجود ندارد:\n' + reason);
    return;
  }
  showConfirm('این سند حذف شود؟ اثر آن روی صندوق/بانک برگشت داده می‌شود.', ()=>{
    try {
      deleteJournalEntry(entryId);
      if(window._editingTreasuryEntryId === entryId) window._editingTreasuryEntryId = null;
      render();
    } catch(e){
      showAlert('❌ ' + e.message);
    }
  });
}
function saveTreasuryForm(){
  const mode = document.getElementById('trMode').value;
  const date = readDate('trDate');
  if(!date) return;
  const amount = num(document.getElementById('trAmt').value);
  const description = document.getElementById('trDesc').value.trim();
  if(!amount || amount <= 0){ showAlert('مبلغ را وارد کنید'); return; }

  let from='cash', to='bank', account='cash', partyType='other', partyId=null;
  if(mode === 'transfer'){
    from = document.getElementById('trFrom').value;
    to = document.getElementById('trTo').value;
    if(from === to){ showAlert('مبدأ و مقصد نباید یکسان باشند'); return; }
  } else {
    account = document.getElementById('trAccount').value;
    partyType = document.getElementById('trPartyType').value;
    if(partyType !== 'other' && partyType !== 'owner'){
      partyId = document.getElementById('trParty').value || null;
      if(!partyId){ showAlert('طرف حساب را انتخاب کنید'); return; }
    }
  }

  const editId = window._editingTreasuryEntryId;
  if(editId){
    try { deleteJournalEntry(editId); }
    catch(e){ showAlert('❌ ' + e.message); return; }
    window._editingTreasuryEntryId = null;
  }

  if(mode === 'transfer'){
    postTransfer({date, from, to, amount, description});
  } else {
    const eid = postTreasury({date, direction: mode, account, amount, partyType, partyId, description});
    if(mode === 'in' && partyType === 'customer' && partyId && document.getElementById('trAlloc')?.checked){
      allocateCustomerPayment(partyId, amount, 'treasury', eid, date, description || 'دریافت از مشتری');
    }
  }
  showAlert(editId ? '✅ سند اصلاح شد' : '✅ ثبت شد');
  render();
}

// ================== دفتر روزنامه ==================
function sourceLabel(src){
  return ({
    sale:'فروش', purchase:'خرید', check_create:'ثبت چک', check_clear:'تسویه چک',
    check_bounce:'برگشت چک', treasury:'دریافت/پرداخت', transfer:'انتقال',
    settle_invoice:'تسویه فاکتور', sale_return:'برگشت از فروش', purchase_return:'برگشت از خرید'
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
      ...e.lines.map(l=>`${ACCOUNT_NAMES[l.accountCode]||''} ${l.subsidiaryType?partyName(l.subsidiaryType,l.subsidiaryId):''} ${l.debit} ${l.credit}`)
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
        <td style="text-align:right !important">${ACCOUNT_NAMES[l.accountCode] || l.accountCode}${party?` <span class="muted">(${esc(party)})</span>`:''}</td>
        <td class="num">${l.debit?fmt(l.debit):''}</td>
        <td class="num">${l.credit?fmt(l.credit):''}</td>
      </tr>`;
    }).join('');
    const canDelete = !getJournalDeleteBlockReason(e.entryId);
    const blockReason = getJournalDeleteBlockReason(e.entryId);
    return `<div class="journal-entry">
      <div class="journal-head">
        <span><b>${gregorianToJalali(e.date)}</b> — ${esc(e.description||'')}</span>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="badge bg-info">${esc(sourceLabel(e.source))}</span>
          ${canDelete?`<button class="sm danger" onclick="confirmDeleteJournal('${e.entryId}')" title="حذف سند">🗑</button>`:(blockReason?`<span class="badge bg-warning" title="${esc(blockReason)}">🔒</span>`:'')}
        </div>
      </div>
      <table>
        <colgroup>
          <col style="width:56%">
          <col style="width:22%">
          <col style="width:22%">
        </colgroup>
        <thead><tr><th>حساب</th><th>بدهکار</th><th>بستانکار</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr style="font-weight:700"><td>جمع</td><td class="num">${fmt(dr)}</td><td class="num">${fmt(cr)}</td></tr></tfoot>
      </table>
    </div>`;
  }).join('');
}
function confirmDeleteJournal(entryId){
  const reason = getJournalDeleteBlockReason(entryId);
  if(reason){
    showAlert('امکان حذف این سند وجود ندارد:\n' + reason);
    return;
  }
  showConfirm('این سند روزنامه حذف شود؟', ()=>{
    try {
      deleteJournalEntry(entryId);
      renderJournalList();
    } catch(e){
      showAlert('❌ ' + e.message);
    }
  });
}

// ================== گزارش‌ها ==================
function pageReports(){
  return `
  <div class="card">
    <h3>📈 گزارش‌ها و سود و زیان</h3>
    <div class="form-grid">
      <div class="fg-item"><label>از تاریخ (شمسی)</label><input id="repFrom" placeholder="۱۴۰۵/۰۱/۰۱"></div>
      <div class="fg-item"><label>تا تاریخ (شمسی)</label><input id="repTo" placeholder="${todayJalali()}"></div>
    </div>
    <div class="quick-actions" style="margin-top:10px">
      <button class="ghost" onclick="setReportPreset('today')">امروز</button>
      <button class="ghost" onclick="setReportPreset('7days')">۷ روز اخیر</button>
      <button class="ghost" onclick="setReportPreset('thisMonth')">این ماه</button>
      <button class="ghost" onclick="setReportPreset('lastMonth')">ماه قبل</button>
      <button class="ghost" onclick="setReportPreset('all')">همه</button>
      <button class="success" onclick="applyReportCustom()">اعمال تاریخ</button>
    </div>
    <div id="reportContent" style="margin-top:12px"></div>
  </div>
  <div class="card"><h3>📤 خروجی CSV / اکسل</h3>
    <div class="quick-actions">
      <button class="ghost" onclick="exportSalesCSV()">فروش‌ها</button>
      <button class="ghost" onclick="exportPurchasesCSV()">خریدها</button>
      <button class="ghost" onclick="exportCustomersCSV()">مشتریان</button>
      <button class="ghost" onclick="exportSuppliersCSV()">تأمین‌کنندگان</button>
      <button class="ghost" onclick="exportProductsCSV()">کالاها</button>
      <button class="ghost" onclick="exportChecksCSV()">چک‌ها</button>
      <button class="ghost" onclick="exportJournalCSV()">دفتر روزنامه</button>
      <button class="ghost" onclick="exportOpenInvoicesCSV()">فاکتورهای نسیه باز</button>
    </div>
    <div class="hint">خروجی‌ها با کدگذاری UTF-8 و مناسب اکسل هستند.</div>
  </div>`;
}
function setReportPreset(preset){
  window._reportRange = getPresetRange(preset);
  renderReports();
}
function applyReportCustom(){
  const fromRaw = document.getElementById('repFrom').value.trim();
  const toRaw = document.getElementById('repTo').value.trim();
  const fromISO = fromRaw ? parseJalaliInputToISO(fromRaw) : '1900-01-01';
  const toISO = toRaw ? parseJalaliInputToISO(toRaw) : todayISO();
  if((fromRaw && !fromISO) || (toRaw && !toISO)){ showAlert('یکی از تاریخ‌ها نامعتبر است'); return; }
  window._reportRange = {fromISO, toISO, preset:'custom'};
  renderReports();
}
function renderReports(){
  if((location.hash.replace('#','')||'dash') !== 'reports') return;
  if(!window._reportRange) window._reportRange = getPresetRange('thisMonth');
  const r = window._reportRange;
  const fromInput = document.getElementById('repFrom');
  const toInput = document.getElementById('repTo');
  if(fromInput) fromInput.value = r.fromISO === '1900-01-01' ? '' : gregorianToJalali(r.fromISO);
  if(toInput) toInput.value = r.toISO ? gregorianToJalali(r.toISO) : '';

  const rep = computeReport(r.fromISO, r.toISO);
  window._lastReport = rep;
  const box = document.getElementById('reportContent');
  if(!box) return;

  const rangeLabel = `${r.fromISO==='1900-01-01'?'ابتدا':gregorianToJalali(r.fromISO)} تا ${gregorianToJalali(r.toISO)}`;
  const profitClass = rep.netProfit >= 0 ? 'green' : 'red';
  const grossClass = rep.grossProfit >= 0 ? 'green' : 'red';

  box.innerHTML = `
    <div class="quick-actions" style="margin-bottom:10px">
      <button class="ghost" onclick="openReportPrintModal()">🖨 چاپ گزارش</button>
      <button class="ghost" onclick="shareReport()">📤 اشتراک خلاصه</button>
      <button class="ghost" onclick="exportReportCSV()">📤 CSV خلاصه</button>
    </div>
    <div class="hint" style="margin-bottom:8px">بازه گزارش: <b>${esc(rangeLabel)}</b></div>
    <div class="row">
      <div class="stat green"><small>🧾 فروش خالص</small><b class="num">${fmt(rep.salesNet)}</b></div>
      <div class="stat"><small>📦 بهای تمام شده</small><b class="num">${fmt(rep.cogs)}</b></div>
      <div class="stat ${grossClass}"><small>📈 سود ناخالص</small><b class="num">${fmt(rep.grossProfit)}</b></div>
    </div>
    <div class="row" style="margin-top:8px">
      <div class="stat red"><small>💸 هزینه‌ها</small><b class="num">${fmt(rep.expenses)}</b></div>
      <div class="stat"><small>➕ سایر درآمدها</small><b class="num">${fmt(rep.otherIncome)}</b></div>
      <div class="stat ${profitClass}"><small>💰 سود خالص</small><b class="num">${fmt(rep.netProfit)}</b></div>
    </div>

    <div class="card" style="margin-top:12px;background:var(--card-2)">
      <h3>💳 فروش به تفکیک نوع پرداخت</h3>
      <table><thead><tr><th>نوع</th><th>مبلغ (تومان)</th></tr></thead><tbody>
        <tr><td>نقدی</td><td class="num">${fmt(rep.salesByPay.cash)}</td></tr>
        <tr><td>نسیه</td><td class="num">${fmt(rep.salesByPay.credit)}</td></tr>
        <tr><td>چک</td><td class="num">${fmt(rep.salesByPay.check)}</td></tr>
      </tbody></table>
      <p class="hint">جمع خرید در بازه: <b class="num">${fmt(rep.purchaseTotal)}</b> تومان | برگشت فروش: <b>${rep.saleReturnsIn.length}</b> سند | برگشت خرید: <b>${rep.purchaseReturnsIn.length}</b> سند</p>
    </div>

    <div class="card" style="background:var(--card-2)">
      <h3>🏆 پرفروش‌ترین کالاها</h3>
      <table><thead><tr><th>کالا</th><th>واحد</th><th>مقدار</th><th>فروش</th><th>سود تقریبی</th></tr></thead><tbody>
        ${rep.topProducts.map(p=>`<tr>
          <td>${esc(p.name)}</td>
          <td>${esc(p.unit||'عدد')}</td>
          <td class="num">${fmt(p.qty)}</td>
          <td class="num">${fmt(p.revenue)}</td>
          <td class="num">${fmt(p.revenue - p.cost)}</td>
        </tr>`).join('') || '<tr><td colspan="5" class="muted">فروشی در این بازه نیست</td></tr>'}
      </tbody></table>
    </div>

    <div class="card" style="background:var(--card-2)">
      <h3>🧾 فاکتورهای نسیه باز</h3>
      <table><thead><tr><th>تاریخ</th><th>فاکتور</th><th>مشتری</th><th>باقی‌مانده</th><th></th></tr></thead><tbody>
        ${rep.openInvoices.map(o=>`<tr>
          <td>${gregorianToJalali(o.sale.date)}</td>
          <td>${esc(o.sale.no||'—')}</td>
          <td>${esc(o.sale.customerId?partyName('customer',o.sale.customerId):'—')}</td>
          <td class="num">${fmt(o.remaining)}</td>
          <td><button class="sm success" onclick="openSettleModal('${o.sale.id}','')">تسویه</button></td>
        </tr>`).join('') || '<tr><td colspan="5" class="muted">فاکتور نسیه باز وجود ندارد</td></tr>'}
      </tbody></table>
    </div>
  `;
}
function reportHtml(rep){
  const r = window._reportRange;
  const rangeLabel = `${r.fromISO==='1900-01-01'?'ابتدا':gregorianToJalali(r.fromISO)} تا ${gregorianToJalali(r.toISO)}`;
  return `<div class="invoice-box">
    <div class="invoice-header">
      <div><h2>${esc(DB.settings.storeName||'فروشگاه ودودیان')}</h2></div>
      <div style="text-align:left"><div style="font-weight:800;color:#1d4ed8">گزارش سود و زیان و فروش</div><div>${esc(rangeLabel)}</div></div>
    </div>
    <table><colgroup><col style="width:60%"><col style="width:40%"></colgroup><tbody>
      <tr><th>فروش خالص</th><td class="num">${fmt(rep.salesNet)}</td></tr>
      <tr><th>بهای تمام شده</th><td class="num">${fmt(rep.cogs)}</td></tr>
      <tr><th>سود ناخالص</th><td class="num">${fmt(rep.grossProfit)}</td></tr>
      <tr><th>سایر درآمدها</th><td class="num">${fmt(rep.otherIncome)}</td></tr>
      <tr><th>هزینه‌ها</th><td class="num">${fmt(rep.expenses)}</td></tr>
      <tr><th>سود خالص</th><td class="num"><b>${fmt(rep.netProfit)}</b></td></tr>
    </tbody></table>
    <h4 style="margin:12px 0 4px">فروش به تفکیک پرداخت</h4>
    <table><colgroup><col style="width:60%"><col style="width:40%"></colgroup><tbody>
      <tr><th>نقدی</th><td class="num">${fmt(rep.salesByPay.cash)}</td></tr>
      <tr><th>نسیه</th><td class="num">${fmt(rep.salesByPay.credit)}</td></tr>
      <tr><th>چک</th><td class="num">${fmt(rep.salesByPay.check)}</td></tr>
      <tr><th>جمع خرید</th><td class="num">${fmt(rep.purchaseTotal)}</td></tr>
    </tbody></table>
    <h4 style="margin:12px 0 4px">پرفروش‌ترین کالاها</h4>
    <table><colgroup><col style="width:40%"><col style="width:15%"><col style="width:15%"><col style="width:30%"></colgroup>
    <thead><tr><th>کالا</th><th>واحد</th><th>مقدار</th><th>فروش</th></tr></thead><tbody>
      ${rep.topProducts.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.unit||'عدد')}</td><td class="num">${fmt(p.qty)}</td><td class="num">${fmt(p.revenue)}</td></tr>`).join('') || '<tr><td colspan="4">—</td></tr>'}
    </tbody></table>
    <h4 style="margin:12px 0 4px">فاکتورهای نسیه باز</h4>
    <table><colgroup><col style="width:22%"><col style="width:18%"><col style="width:32%"><col style="width:28%"></colgroup>
    <thead><tr><th>تاریخ</th><th>فاکتور</th><th>مشتری</th><th>باقی‌مانده</th></tr></thead><tbody>
      ${rep.openInvoices.map(o=>`<tr>
        <td>${gregorianToJalali(o.sale.date)}</td>
        <td>${esc(o.sale.no||'—')}</td>
        <td>${esc(o.sale.customerId?partyName('customer',o.sale.customerId):'—')}</td>
        <td class="num">${fmt(o.remaining)}</td>
      </tr>`).join('') || '<tr><td colspan="4">—</td></tr>'}
    </tbody></table>
  </div>`;
}
function openReportPrintModal(){
  const rep = window._lastReport || computeReport(getPresetRange('thisMonth').fromISO, todayISO());
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box" style="max-width:760px">
        <div class="no-print" style="margin-bottom:8px"><h4 style="margin:0">📈 پیش‌نمایش چاپ گزارش</h4></div>
        ${reportHtml(rep)}
        <div class="modal-actions no-print">
          <button class="success" onclick="printCurrentModal()">🖨 چاپ / PDF</button>
          <button class="ghost" onclick="shareReport()">📤 اشتراک خلاصه</button>
          <button class="ghost" onclick="closeModal()">بستن</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function buildReportShareText(rep){
  return `${DB.settings.storeName||'فروشگاه ودودیان'}\nگزارش ${gregorianToJalali(rep.fromISO)} تا ${gregorianToJalali(rep.toISO)}\n` +
    `فروش خالص: ${fmt(rep.salesNet)} تومان\nبهای تمام شده: ${fmt(rep.cogs)} تومان\nسود ناخالص: ${fmt(rep.grossProfit)} تومان\n` +
    `هزینه‌ها: ${fmt(rep.expenses)} تومان\nسود خالص: ${fmt(rep.netProfit)} تومان\n` +
    `فاکتورهای نسیه باز: ${rep.openInvoices.length} فاکتور`;
}
function shareReport(){
  const rep = window._lastReport || computeReport(getPresetRange('thisMonth').fromISO, todayISO());
  shareText('گزارش فروشگاه', buildReportShareText(rep));
}

// ================== دفتر کل و تراز ==================
function pageLedger(){
  const tb = trialBalance();
  return `
  <div class="card"><h3>📚 دفتر کل</h3>
    <table>
      <colgroup>
        <col style="width:16%">
        <col style="width:44%">
        <col style="width:20%">
        <col style="width:20%">
      </colgroup>
      <thead><tr><th>کد</th><th>نام حساب</th><th>بدهکار</th><th>بستانکار</th></tr></thead>
      <tbody>
      ${tb.rows.map(r=>`<tr>
        <td class="num">${r.code}</td>
        <td>${r.name}</td>
        <td class="num">${r.dr?fmt(r.dr):''}</td>
        <td class="num">${r.cr?fmt(r.cr):''}</td>
      </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}
function pageTrial(){
  const tb = trialBalance();
  const ok = Math.abs(tb.totalDr - tb.totalCr) < 0.01;
  return `
  <div class="card"><h3>⚖️ تراز آزمایشی</h3>
    <table>
      <colgroup>
        <col style="width:44%">
        <col style="width:28%">
        <col style="width:28%">
      </colgroup>
      <thead><tr><th>حساب</th><th>بدهکار</th><th>بستانکار</th></tr></thead>
      <tbody>
      ${tb.rows.filter(r=>r.dr||r.cr).map(r=>`<tr>
        <td>${r.name}</td>
        <td class="num">${r.dr?fmt(r.dr):''}</td>
        <td class="num">${r.cr?fmt(r.cr):''}</td>
      </tr>`).join('')}
      </tbody>
      <tfoot><tr style="font-weight:700"><td>جمع کل</td><td class="num">${fmt(tb.totalDr)}</td><td class="num">${fmt(tb.totalCr)}</td></tr></tfoot>
    </table>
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
  <div class="card"><h3>⚙️ تنظیمات فروشگاه</h3>
    <label>نام فروشگاه (در عنوان بالا و فاکتورها)</label>
    <input id="setStoreName" value="${esc(DB.settings.storeName||'فروشگاه ودودیان')}">
    <div class="form-grid" style="margin-top:8px">
      <div class="fg-item"><label>تلفن فروشگاه (اختیاری)</label><input id="setStorePhone" value="${esc(DB.settings.storePhone||'')}"></div>
      <div class="fg-item"><label>آدرس فروشگاه (اختیاری)</label><input id="setStoreAddress" value="${esc(DB.settings.storeAddress||'')}"></div>
    </div>
    <label style="margin-top:10px;margin-bottom:0"><input type="checkbox" id="setInvoiceLogo" ${DB.settings.showInvoiceLogo!==false?'checked':''}> نمایش لوگوی پس‌زمینه در فاکتورها</label>
    <label style="margin-top:8px;margin-bottom:0"><input type="checkbox" id="setStamp" ${DB.settings.showStampSignature!==false?'checked':''}> نمایش مهر و امضا در پایین فاکتورها</label>
    <div class="hint">تصاویر لازم در ریشهٔ مخزن: <b>logo.png</b> (لوگوی پس‌زمینه فاکتور)، <b>stamp.png</b> (مهر)، <b>signature.png</b> (امضا).</div>
  </div>

  <div class="card"><h3>💵 مالیات و هوش مصنوعی</h3>
    <label>نرخ ارزش افزوده پیش‌فرض (٪)</label>
    <input id="setVat" type="number" value="${DB.settings.vatRate}">
    <label style="margin-top:10px">کلید Groq API (از console.groq.com/keys)</label>
    <input id="setKey" type="password" value="${esc(DB.settings.groqKey || '')}" placeholder="gsk_...">
    <div class="hint">کلید باید با gsk_ شروع شود. رایگان و بدون کارت بانکی.</div>
    <label style="margin-top:10px">مدل AI</label>
    <select id="setModel">
      ${opts.map(m=>`<option value="${esc(m)}" ${m===current?'selected':''}>${esc(m)}</option>`).join('')}
    </select>
    <button class="success" style="margin-top:12px;width:100%" onclick="saveSettings()">💾 ذخیره تنظیمات</button>
    <button class="ghost" style="margin-top:8px;width:100%" onclick="testGroq()">🔌 تست اتصال و دریافت مدل‌های واقعی</button>
    <div id="testOut" style="margin-top:8px"></div>
    <div class="hint" style="margin-top:10px">هوش مصنوعی به همهٔ بخش‌ها دسترسی دارد: مشتری‌ها، تأمین‌کنندگان، کالاها، چک‌ها (شامل صیادی)، صندوق، بانک، فاکتورهای نسیه باز، گزارش سود و زیان، برگشت‌ها، تراز و اسناد.</div>
  </div>

  <div class="card"><h3>🔔 یادآوری چک‌ها</h3>
    <p class="hint">چک‌های یک روز قبل و روز سررسید (و چک‌های معوق) به‌صورت خودکار در داشبورد و هنگام باز کردن برنامه یادآوری می‌شوند.</p>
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
  const vatRaw = document.getElementById('setVat').value.trim();
  DB.settings.vatRate = vatRaw === '' ? 10 : num(vatRaw);
  DB.settings.groqKey = document.getElementById('setKey').value.trim();
  DB.settings.model = document.getElementById('setModel').value;
  DB.settings.storeName = document.getElementById('setStoreName').value.trim() || 'فروشگاه ودودیان';
  DB.settings.storePhone = document.getElementById('setStorePhone').value.trim();
  DB.settings.storeAddress = document.getElementById('setStoreAddress').value.trim();
  DB.settings.showInvoiceLogo = document.getElementById('setInvoiceLogo').checked;
  DB.settings.showStampSignature = document.getElementById('setStamp').checked;
  save();
  applySettingsUI();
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
  const json = JSON.stringify({...DB, settings:{...DB.settings, groqKey:''}}, null, 2);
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
    ['products','customers','suppliers','sales','purchases','checks','journal','saleReturns','purchaseReturns','allocations'].forEach(k=>{
      if(!Array.isArray(data[k])) data[k] = [];
    });
    data.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
    if(!Array.isArray(data.settings.modelsCache)) data.settings.modelsCache = [];
    data.settings.groqKey = data.settings.groqKey || DB.settings.groqKey;
      DB = data; save(); closeModal(); applySettingsUI(); render();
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
      ['products','customers','suppliers','sales','purchases','checks','journal','saleReturns','purchaseReturns','allocations'].forEach(k=>{
        if(!Array.isArray(data[k])) data[k] = [];
      });
      data.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      if(!Array.isArray(data.settings.modelsCache)) data.settings.modelsCache = [];
      data.settings.groqKey = data.settings.groqKey || DB.settings.groqKey;
      DB = data; save(); applySettingsUI(); render();
      showAlert('✅ اطلاعات بازگردانی شد');
    } catch(err){ showAlert('خطا: '+err.message); }
  };
  r.readAsText(f);
}

// ================== فاکتور قابل چاپ / اشتراک ==================
function invoiceHeaderHtml(title, docNo, dateISO){
  const s = DB.settings;
  return `<div class="invoice-header">
    <div>
      <h2>${esc(s.storeName||'فروشگاه ودودیان')}</h2>
      ${s.storePhone?`<div class="muted">تلفن: ${esc(s.storePhone)}</div>`:''}
      ${s.storeAddress?`<div class="muted">${esc(s.storeAddress)}</div>`:''}
    </div>
    <div style="text-align:left">
      <div style="font-weight:800;color:#1d4ed8">${esc(title)}</div>
      <div>شماره: ${esc(docNo||'—')}</div>
      <div>تاریخ: ${gregorianToJalali(dateISO)}</div>
    </div>
  </div>`;
}
function stampFooterHtml(show){
  if(!show) return '';
  return `<div class="invoice-stamp-area">
    <div class="img-wrap"><img class="stamp-img" src="stamp.png" onerror="this.style.display='none'"><div>مهر فروشگاه</div></div>
    <div class="img-wrap"><img class="signature-img" src="signature.png" onerror="this.style.display='none'"><div>امضای فروشنده</div></div>
    <div class="img-wrap" style="align-self:flex-end">امضای مشتری:<br><br>...........................</div>
  </div>`;
}
function buildSaleInvoiceHtml(sale, showStamp, showLogo){
  if(showLogo === undefined) showLogo = DB.settings.showInvoiceLogo !== false;
  const cust = sale.customerId ? DB.customers.find(c=>c.id===sale.customerId) : null;
  const payTxt = sale.payment==='cash'
    ? (sale.cashAccount==='bank' ? 'نقدی (بانک)' : 'نقدی (صندوق)')
    : (sale.payment==='credit' ? 'نسیه' : 'چک');
  const itemsRows = (sale.items||[]).map((it,i)=>{
    const unit = it.unit || 'عدد';
    return `<tr>
      <td>${i+1}</td>
      <td style="text-align:right !important">${esc(it.description||'')}</td>
      <td>${esc(unit)}</td>
      <td class="num">${fmt(it.qty)}${unit==='کیلوگرم'?' kg':''}</td>
      <td class="num">${fmt(it.price)}</td>
      <td class="num">${fmt((it.qty||0)*(it.price||0))}</td>
    </tr>`;
  }).join('');
  const gross = sale.gross != null ? sale.gross : (sale.items||[]).reduce((a,it)=>a+(it.qty||0)*(it.price||0),0);
  const discount = sale.discount||0;
  const net = sale.subtotal != null ? sale.subtotal : Math.max(gross-discount,0);
  const vat = sale.vat||0;
  const total = sale.total||0;
  const rate = sale.vatRate != null ? Math.round(sale.vatRate*100) : DB.settings.vatRate;

  let payDetails = '';
  if(sale.payment==='check' && sale.checkInfo){
    const ci = sale.checkInfo;
    payDetails = `<div class="invoice-note">🧾 مشخصات چک: شماره <b>${esc(ci.number||'—')}</b>${ci.sayad?` | صیادی <b>${esc(ci.sayad)}</b>`:''}${ci.bank?` | بانک <b>${esc(ci.bank)}</b>`:''}${ci.dueDate?` | سررسید <b>${gregorianToJalali(ci.dueDate)}</b>`:''}</div>`;
  }
  if(sale.payment==='credit'){
    const ret = getSaleReturnedTotal(sale.id);
    const alloc = getSaleAllocatedTotal(sale.id);
    const rem = saleRemaining(sale);
    payDetails = `<div class="invoice-note">وضعیت نسیه: ${rem<=0.01?'<b style="color:#166534">تسویه شده</b>':`باقی‌مانده <b>${fmt(rem)}</b> تومان`}${ret>0?` | برگشتی: ${fmt(ret)}`:''}${alloc>0?` | پرداختی: ${fmt(alloc)}`:''}</div>`;
  }

  const vatRow = (sale.applyVat === false || vat === 0)
    ? `<tr><th>ارزش افزوده</th><td class="num">معاف / غیرفعال</td></tr>`
    : `<tr><th>ارزش افزوده (${rate}٪)</th><td class="num">${fmt(vat)}</td></tr>`;

  return `<div class="invoice-box ${showLogo?'':'no-logo'}">
    ${invoiceHeaderHtml('فاکتور فروش', sale.no||'—', sale.date)}
    <div class="invoice-meta">
      <div><b>مشتری:</b> ${esc(cust?cust.name:'مشتری نقدی')}</div>
      ${cust && cust.phone ? `<div><b>تلفن:</b> ${esc(cust.phone)}</div>` : ''}
      <div><b>نوع پرداخت:</b> ${payTxt}</div>
    </div>
    <table>
      <colgroup>
        <col style="width:7%">
        <col style="width:35%">
        <col style="width:12%">
        <col style="width:15%">
        <col style="width:15%">
        <col style="width:16%">
      </colgroup>
      <thead><tr>
        <th>#</th>
        <th>شرح کالا</th>
        <th>واحد</th>
        <th>وزن / تعداد</th>
        <th>فی (هر واحد/کیلو)</th>
        <th>جمع (تومان)</th>
      </tr></thead>
      <tbody>${itemsRows || '<tr><td colspan="6">—</td></tr>'}</tbody>
    </table>
    <div class="invoice-totals">
      <table>
        <colgroup><col style="width:58%"><col style="width:42%"></colgroup>
        <tbody>
          <tr><th>جمع کالاها</th><td class="num">${fmt(gross)}</td></tr>
          ${discount?`<tr><th>تخفیف</th><td class="num">${fmt(discount)}</td></tr>`:''}
          <tr><th>فروش خالص</th><td class="num">${fmt(net)}</td></tr>
          ${vatRow}
          <tr><th>مبلغ کل</th><td class="num"><b>${fmt(total)}</b></td></tr>
        </tbody>
      </table>
    </div>
    ${payDetails}
    ${stampFooterHtml(showStamp)}
  </div>`;
}
function buildPurchaseInvoiceHtml(pur, showStamp, showLogo){
  if(showLogo === undefined) showLogo = DB.settings.showInvoiceLogo !== false;
  const sup = pur.supplierId ? DB.suppliers.find(s=>s.id===pur.supplierId) : null;
  const payTxt = pur.payment==='cash'
    ? (pur.cashAccount==='bank' ? 'نقدی (بانک)' : 'نقدی (صندوق)')
    : (pur.payment==='credit' ? 'نسیه' : 'چک');
  const itemsRows = (pur.items||[]).map((it,i)=>{
    const unit = it.unit || 'عدد';
    return `<tr>
      <td>${i+1}</td>
      <td style="text-align:right !important">${esc(it.description||'')}</td>
      <td>${esc(unit)}</td>
      <td class="num">${fmt(it.qty)}${unit==='کیلوگرم'?' kg':''}</td>
      <td class="num">${fmt(it.price)}</td>
      <td class="num">${fmt((it.qty||0)*(it.price||0))}</td>
    </tr>`;
  }).join('');
  const subtotal = pur.subtotal || (pur.items||[]).reduce((a,it)=>a+(it.qty||0)*(it.price||0),0);
  const vat = pur.vat||0;
  const total = pur.total||0;
  const rate = pur.vatRate != null ? Math.round(pur.vatRate*100) : DB.settings.vatRate;

  let payDetails = '';
  if(pur.payment==='check' && pur.checkInfo){
    const ci = pur.checkInfo;
    payDetails = `<div class="invoice-note">🧾 مشخصات چک: شماره <b>${esc(ci.number||'—')}</b>${ci.sayad?` | صیادی <b>${esc(ci.sayad)}</b>`:''}${ci.bank?` | بانک <b>${esc(ci.bank)}</b>`:''}${ci.dueDate?` | سررسید <b>${gregorianToJalali(ci.dueDate)}</b>`:''}</div>`;
  }
  const rets = (DB.purchaseReturns||[]).filter(r=>r.purchaseId===pur.id);
  const retTotal = rets.reduce((a,r)=>a+(r.totalAmount||0),0);
  if(retTotal>0){
    payDetails += `<div class="invoice-note">برگشتی از این خرید: <b>${fmt(retTotal)}</b> تومان</div>`;
  }

  const vatRow = (pur.applyVat === false || vat === 0)
    ? `<tr><th>ارزش افزوده</th><td class="num">معاف / غیرفعال</td></tr>`
    : `<tr><th>ارزش افزوده (${rate}٪)</th><td class="num">${fmt(vat)}</td></tr>`;

  return `<div class="invoice-box ${showLogo?'':'no-logo'}">
    ${invoiceHeaderHtml('فاکتور خرید', pur.no||'—', pur.date)}
    <div class="invoice-meta">
      <div><b>تأمین‌کننده:</b> ${esc(sup?sup.name:'خرید نقدی')}</div>
      ${sup && sup.phone ? `<div><b>تلفن:</b> ${esc(sup.phone)}</div>` : ''}
      <div><b>نوع پرداخت:</b> ${payTxt}</div>
    </div>
    <table>
      <colgroup>
        <col style="width:7%">
        <col style="width:35%">
        <col style="width:12%">
        <col style="width:15%">
        <col style="width:15%">
        <col style="width:16%">
      </colgroup>
      <thead><tr>
        <th>#</th>
        <th>شرح کالا</th>
        <th>واحد</th>
        <th>وزن / تعداد</th>
        <th>فی (هر واحد/کیلو)</th>
        <th>جمع (تومان)</th>
      </tr></thead>
      <tbody>${itemsRows || '<tr><td colspan="6">—</td></tr>'}</tbody>
    </table>
    <div class="invoice-totals">
      <table>
        <colgroup><col style="width:58%"><col style="width:42%"></colgroup>
        <tbody>
          <tr><th>جمع کالاها</th><td class="num">${fmt(subtotal)}</td></tr>
          ${vatRow}
          <tr><th>مبلغ کل</th><td class="num"><b>${fmt(total)}</b></td></tr>
        </tbody>
      </table>
    </div>
    ${payDetails}
    ${stampFooterHtml(showStamp)}
  </div>`;
}
function buildInvoiceShareText(type, doc){
  if(type==='sale'){
    const cust = doc.customerId ? DB.customers.find(c=>c.id===doc.customerId) : null;
    const payTxt = doc.payment==='cash'
      ? (doc.cashAccount==='bank' ? 'نقدی (بانک)' : 'نقدی (صندوق)')
      : (doc.payment==='credit' ? 'نسیه' : 'چک');
    let t = `${DB.settings.storeName||'فروشگاه ودودیان'}\nفاکتور فروش شماره ${doc.no||'—'} — تاریخ ${gregorianToJalali(doc.date)}\nمشتری: ${cust?cust.name:'نقدی'}\n`;
    (doc.items||[]).forEach(it=>{
      const unit = it.unit||'عدد';
      t += `• ${it.description} — ${fmt(it.qty)} ${unit} × ${fmt(it.price)} = ${fmt((it.qty||0)*(it.price||0))}\n`;
    });
    t += `جمع کل: ${fmt(doc.total||0)} تومان\nنوع پرداخت: ${payTxt}`;
    if(doc.payment==='credit'){
      const rem = saleRemaining(doc);
      t += `\nباقی‌مانده نسیه: ${fmt(rem)} تومان`;
    }
    if(doc.payment==='check' && doc.checkInfo){
      const ci = doc.checkInfo;
      t += `\nچک: ${ci.number||'—'}${ci.sayad?` (صیادی ${ci.sayad})`:''}${ci.bank?` — ${ci.bank}`:''}${ci.dueDate?` — سررسید ${gregorianToJalali(ci.dueDate)}`:''}`;
    }
    return t;
  } else {
    const sup = doc.supplierId ? DB.suppliers.find(s=>s.id===doc.supplierId) : null;
    let t = `${DB.settings.storeName||'فروشگاه ودودیان'}\nفاکتور خرید شماره ${doc.no||'—'} — تاریخ ${gregorianToJalali(doc.date)}\nتأمین‌کننده: ${sup?sup.name:'نقدی'}\n`;
    (doc.items||[]).forEach(it=>{
      const unit = it.unit||'عدد';
      t += `• ${it.description} — ${fmt(it.qty)} ${unit} × ${fmt(it.price)} = ${fmt((it.qty||0)*(it.price||0))}\n`;
    });
    t += `جمع کل: ${fmt(doc.total||0)} تومان`;
    return t;
  }
}
function getDocPartyPhone(type, doc){
  if(type==='sale'){
    const c = doc.customerId ? DB.customers.find(x=>x.id===doc.customerId) : null;
    return c ? (c.phone||'') : '';
  } else {
    const s = doc.supplierId ? DB.suppliers.find(x=>x.id===doc.supplierId) : null;
    return s ? (s.phone||'') : '';
  }
}
function openInvoiceModal(type, id){
  const doc = type==='sale' ? DB.sales.find(s=>s.id===id) : DB.purchases.find(p=>p.id===id);
  if(!doc){ showAlert('سند پیدا نشد'); return; }
  window._invoiceCtx = {
    type, id,
    showStamp: DB.settings.showStampSignature !== false,
    showLogo: DB.settings.showInvoiceLogo !== false
  };
  renderInvoiceModal();
}
function renderInvoiceModal(){
  const ctx = window._invoiceCtx;
  if(!ctx) return;
  const doc = ctx.type==='sale' ? DB.sales.find(s=>s.id===ctx.id) : DB.purchases.find(p=>p.id===ctx.id);
  if(!doc){ showAlert('سند پیدا نشد'); return; }
  const html = ctx.type==='sale'
    ? buildSaleInvoiceHtml(doc, ctx.showStamp, ctx.showLogo)
    : buildPurchaseInvoiceHtml(doc, ctx.showStamp, ctx.showLogo);

  let settleBtn = '';
  if(ctx.type==='sale' && doc.payment==='credit' && saleRemaining(doc) > 0.01){
    settleBtn = `<button class="success" onclick="openSettleModal('${doc.id}','')">💵 تسویه</button>`;
  }
  const returnBtn = ctx.type==='sale'
    ? `<button class="ghost" onclick="openSaleReturnModal('${doc.id}')">↩️ برگشت از فروش</button>`
    : `<button class="ghost" onclick="openPurchaseReturnModal('${doc.id}')">↩️ برگشت از خرید</button>`;
  const editBtn = ctx.type==='sale'
    ? `<button class="ghost" onclick="startEditSale('${doc.id}')">✏️ ویرایش</button>`
    : `<button class="ghost" onclick="startEditPurchase('${doc.id}')">✏️ ویرایش</button>`;

  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box" style="max-width:720px">
        <div class="no-print" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <h4 style="margin:0">🧾 ${ctx.type==='sale'?'فاکتور فروش':'فاکتور خرید'}</h4>
          <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:.78rem">
            <label style="margin:0"><input type="checkbox" ${ctx.showLogo?'checked':''} onchange="toggleInvoiceLogo(this.checked)"> لوگوی پس‌زمینه</label>
            <label style="margin:0"><input type="checkbox" ${ctx.showStamp?'checked':''} onchange="toggleInvoiceStamp(this.checked)"> مهر و امضا</label>
          </div>
        </div>
        <div id="invoiceArea">${html}</div>
        <div class="modal-actions no-print">
          <button class="success" onclick="printCurrentModal()">🖨 چاپ / PDF</button>
          <button class="ghost" onclick="shareInvoice('${ctx.type}','${ctx.id}')">📤 اشتراک‌گذاری</button>
          <button class="success" onclick="waInvoice('${ctx.type}','${ctx.id}')">🟢 واتساپ</button>
          <button class="ghost" onclick="smsInvoice('${ctx.type}','${ctx.id}')">✉️ پیامک</button>
          ${editBtn}
          ${settleBtn}
          ${returnBtn}
          <button class="ghost" onclick="closeModal()">بستن</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function toggleInvoiceStamp(val){
  if(!window._invoiceCtx) return;
  window._invoiceCtx.showStamp = !!val;
  renderInvoiceModal();
}
function toggleInvoiceLogo(val){
  if(!window._invoiceCtx) return;
  window._invoiceCtx.showLogo = !!val;
  renderInvoiceModal();
}
function printCurrentModal(){ window.print(); }
async function shareInvoice(type, id){
  const doc = type==='sale' ? DB.sales.find(s=>s.id===id) : DB.purchases.find(p=>p.id===id);
  if(!doc) return;
  shareText('فاکتور', buildInvoiceShareText(type, doc));
}
function waInvoice(type, id){
  const doc = type==='sale' ? DB.sales.find(s=>s.id===id) : DB.purchases.find(p=>p.id===id);
  if(!doc) return;
  openWhatsApp(getDocPartyPhone(type, doc), buildInvoiceShareText(type, doc));
}
function smsInvoice(type, id){
  const doc = type==='sale' ? DB.sales.find(s=>s.id===id) : DB.purchases.find(p=>p.id===id);
  if(!doc) return;
  openSMS(getDocPartyPhone(type, doc), buildInvoiceShareText(type, doc));
}

// ================== برگشت از فروش / خرید ==================
function openSaleReturnModal(saleId){
  const sale = DB.sales.find(s=>s.id===saleId);
  if(!sale){ showAlert('فاکتور پیدا نشد'); return; }
  const rows = (sale.items||[]).map((it,i)=>`<tr>
    <td>${esc(it.description||'')}</td>
    <td class="num">${fmt(it.qty)} ${esc(it.unit||'عدد')}</td>
    <td class="num">${fmt(it.price)}</td>
    <td><input type="number" id="retQty_${i}" min="0" max="${it.qty}" value="0" step="0.01" style="max-width:90px"></td>
  </tr>`).join('');
  const defaultRefund = (sale.payment==='credit' && sale.customerId) ? 'credit' : 'cash';
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box" style="max-width:620px">
        <h4>↩️ برگشت از فروش فاکتور ${esc(sale.no||'')}</h4>
        <p class="hint">مقدار کالاهایی که برگشت داده می‌شوند را وارد کنید.</p>
        <table><thead><tr><th>کالا</th><th>مقدار فاکتور</th><th>فی</th><th>مقدار برگشتی</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="form-grid" style="margin-top:10px">
          <div class="fg-item"><label>نحوه برگشت وجه</label><select id="retRefund">
            <option value="credit" ${defaultRefund==='credit'?'selected':''}>بستانکار کردن مشتری (کاهش بدهی)</option>
            <option value="cash" ${defaultRefund==='cash'?'selected':''}>بازگشت نقدی از صندوق</option>
            <option value="bank">بازگشت از بانک</option>
          </select></div>
          <div class="fg-item"><label>تاریخ (شمسی)</label><input id="retDate" value="${todayJalali()}"></div>
        </div>
        <div style="margin-top:8px"><label>دلیل (اختیاری)</label><input id="retReason"></div>
        <div class="modal-actions">
          <button class="success" onclick="submitSaleReturn('${sale.id}')">💾 ثبت برگشت</button>
          <button class="ghost" onclick="closeModal()">انصراف</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function submitSaleReturn(saleId){
  const sale = DB.sales.find(s=>s.id===saleId);
  if(!sale) return;
  const qtyByIndex = {};
  (sale.items||[]).forEach((it,i)=>{
    const el = document.getElementById('retQty_'+i);
    qtyByIndex[i] = el ? num(el.value) : 0;
  });
  const refund = document.getElementById('retRefund').value;
  const dateISO = readDate('retDate');
  if(!dateISO) return;
  const reason = document.getElementById('retReason').value.trim();
  try {
    processSaleReturn(saleId, qtyByIndex, refund, reason, dateISO);
    showAlert('✅ برگشت از فروش ثبت شد', ()=>{ render(); openInvoiceModal('sale', saleId); });
  } catch(e){
    showAlert('❌ ' + e.message);
  }
}
function openPurchaseReturnModal(purchaseId){
  const pur = DB.purchases.find(p=>p.id===purchaseId);
  if(!pur){ showAlert('خرید پیدا نشد'); return; }
  const rows = (pur.items||[]).map((it,i)=>`<tr>
    <td>${esc(it.description||'')}</td>
    <td class="num">${fmt(it.qty)} ${esc(it.unit||'عدد')}</td>
    <td class="num">${fmt(it.price)}</td>
    <td><input type="number" id="pretQty_${i}" min="0" max="${it.qty}" value="0" step="0.01" style="max-width:90px"></td>
  </tr>`).join('');
  const defaultRefund = (pur.payment==='credit' && pur.supplierId) ? 'credit' : 'cash';
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box" style="max-width:620px">
        <h4>↩️ برگشت از خرید ${esc(pur.no||'')}</h4>
        <p class="hint">مقدار کالاهایی که برگشت داده می‌شوند را وارد کنید.</p>
        <table><thead><tr><th>کالا</th><th>مقدار خرید</th><th>فی</th><th>مقدار برگشتی</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="form-grid" style="margin-top:10px">
          <div class="fg-item"><label>نحوه برگشت وجه</label><select id="pretRefund">
            <option value="credit" ${defaultRefund==='credit'?'selected':''}>کاهش بدهی به تأمین‌کننده</option>
            <option value="cash" ${defaultRefund==='cash'?'selected':''}>دریافت نقدی به صندوق</option>
            <option value="bank">دریافت به بانک</option>
          </select></div>
          <div class="fg-item"><label>تاریخ (شمسی)</label><input id="pretDate" value="${todayJalali()}"></div>
        </div>
        <div style="margin-top:8px"><label>دلیل (اختیاری)</label><input id="pretReason"></div>
        <div class="modal-actions">
          <button class="success" onclick="submitPurchaseReturn('${pur.id}')">💾 ثبت برگشت</button>
          <button class="ghost" onclick="closeModal()">انصراف</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function submitPurchaseReturn(purchaseId){
  const pur = DB.purchases.find(p=>p.id===purchaseId);
  if(!pur) return;
  const qtyByIndex = {};
  (pur.items||[]).forEach((it,i)=>{
    const el = document.getElementById('pretQty_'+i);
    qtyByIndex[i] = el ? num(el.value) : 0;
  });
  const refund = document.getElementById('pretRefund').value;
  const dateISO = readDate('pretDate');
  if(!dateISO) return;
  const reason = document.getElementById('pretReason').value.trim();
  try {
    processPurchaseReturn(purchaseId, qtyByIndex, refund, reason, dateISO);
    showAlert('✅ برگشت از خرید ثبت شد', ()=>{ render(); openInvoiceModal('purchase', purchaseId); });
  } catch(e){
    showAlert('❌ ' + e.message);
  }
}

// ================== صورتحساب مشتری و تسویه فاکتور ==================
function buildCustomerStatementHtml(cust, lines, openInv, showStamp){
  let bal = 0;
  const rows = lines.map(({l})=>{
    bal += (l.debit||0) - (l.credit||0);
    return `<tr>
      <td>${gregorianToJalali(l.date)}</td>
      <td style="text-align:right !important">${esc(l.description||sourceLabel(l.source))}</td>
      <td class="num">${l.debit?fmt(l.debit):''}</td>
      <td class="num">${l.credit?fmt(l.credit):''}</td>
      <td class="num">${fmt(bal)}</td>
    </tr>`;
  }).join('');
  const balance = customerBalance(cust.id);
  const balTxt = balance > 0 ? 'بدهکار' : balance < 0 ? 'بستانکار' : 'تسویه';
  const openRows = openInv.map(o=>`<tr>
    <td>${gregorianToJalali(o.sale.date)}</td>
    <td>${esc(o.sale.no||'—')}</td>
    <td class="num">${fmt(o.sale.total||0)}</td>
    <td class="num">${fmt(o.returned)}</td>
    <td class="num">${fmt(o.allocated)}</td>
    <td class="num"><b>${fmt(o.remaining)}</b></td>
    <td class="no-print"><button class="sm success" onclick="openSettleModal('${o.sale.id}','${cust.id}')">تسویه</button></td>
  </tr>`).join('');

  return `<div class="invoice-box">
    ${invoiceHeaderHtml('صورتحساب مشتری', '', todayISO())}
    <div class="invoice-meta">
      <div><b>مشتری:</b> ${esc(cust.name)}</div>
      ${cust.phone?`<div><b>تلفن:</b> ${esc(cust.phone)}</div>`:''}
      <div><b>مانده فعلی:</b> <span class="num">${fmt(Math.abs(balance))}</span> تومان (${balTxt})</div>
    </div>
    <h4 style="margin:10px 0 4px">گردش حساب</h4>
    <table>
      <colgroup><col style="width:18%"><col style="width:36%"><col style="width:16%"><col style="width:16%"><col style="width:14%"></colgroup>
      <thead><tr><th>تاریخ</th><th>شرح</th><th>بدهکار</th><th>بستانکار</th><th>مانده</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5">گردشی ثبت نشده</td></tr>'}</tbody>
    </table>
    <h4 style="margin:14px 0 4px">فاکتورهای نسیه باز</h4>
    <table>
      <colgroup><col style="width:15%"><col style="width:15%"><col style="width:16%"><col style="width:13%"><col style="width:13%"><col style="width:15%"><col style="width:13%"></colgroup>
      <thead><tr><th>تاریخ</th><th>فاکتور</th><th>مبلغ</th><th>برگشتی</th><th>پرداختی</th><th>باقی‌مانده</th><th class="no-print"></th></tr></thead>
      <tbody>${openRows || '<tr><td colspan="7">فاکتور نسیه بازی وجود ندارد</td></tr>'}</tbody>
    </table>
    ${stampFooterHtml(showStamp)}
  </div>`;
}
function buildStatementShareText(cust, openInv){
  const bal = customerBalance(cust.id);
  let t = `${DB.settings.storeName||'فروشگاه ودودیان'}\nصورتحساب ${cust.name}\nمانده: ${fmt(Math.abs(bal))} تومان ${bal>0?'بدهکار':bal<0?'بستانکار':''}\n`;
  if(openInv.length){
    t += 'فاکتورهای نسیه باز:\n';
    openInv.forEach(o=>{ t += `• فاکتور ${o.sale.no||'—'} تاریخ ${gregorianToJalali(o.sale.date)} — باقی‌مانده ${fmt(o.remaining)} تومان\n`; });
  } else {
    t += 'فاکتور نسیه بازی وجود ندارد.\n';
  }
  return t;
}
function openCustomerStatement(cid){
  const cust = DB.customers.find(c=>c.id===cid);
  if(!cust){ showAlert('مشتری پیدا نشد'); return; }
  const lines = DB.journal
    .map((l,idx)=>({l,idx}))
    .filter(x=>x.l.accountCode==='1031' && x.l.subsidiaryType==='customer' && x.l.subsidiaryId===cid)
    .sort((a,b)=> (a.l.date||'').localeCompare(b.l.date||'') || a.idx-b.idx);
  const openInv = getOpenCreditSales(cid);
  const showStamp = DB.settings.showStampSignature !== false;
  const html = buildCustomerStatementHtml(cust, lines, openInv, showStamp);
  window._statementCtx = {cid};
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box" style="max-width:760px">
        <div class="no-print" style="margin-bottom:8px"><h4 style="margin:0">📄 صورتحساب ${esc(cust.name)}</h4></div>
        <div id="statementArea">${html}</div>
        <div class="modal-actions no-print">
          <button class="success" onclick="printCurrentModal()">🖨 چاپ / PDF</button>
          <button class="ghost" onclick="shareStatement('${cid}')">📤 اشتراک‌گذاری</button>
          <button class="success" onclick="waStatement('${cid}')">🟢 واتساپ</button>
          <button class="ghost" onclick="smsStatement('${cid}')">✉️ پیامک</button>
          <button class="ghost" onclick="exportCustomerStatementCSV('${cid}')">📤 CSV</button>
          <button class="ghost" onclick="closeModal()">بستن</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function shareStatement(cid){
  const cust = DB.customers.find(c=>c.id===cid);
  if(!cust) return;
  shareText('صورتحساب', buildStatementShareText(cust, getOpenCreditSales(cid)));
}
function waStatement(cid){
  const cust = DB.customers.find(c=>c.id===cid);
  if(!cust) return;
  openWhatsApp(cust.phone||'', buildStatementShareText(cust, getOpenCreditSales(cid)));
}
function smsStatement(cid){
  const cust = DB.customers.find(c=>c.id===cid);
  if(!cust) return;
  openSMS(cust.phone||'', buildStatementShareText(cust, getOpenCreditSales(cid)));
}
function openSettleModal(saleId, reopenCustomerId){
  const sale = DB.sales.find(s=>s.id===saleId);
  if(!sale){ showAlert('فاکتور پیدا نشد'); return; }
  const rem = saleRemaining(sale);
  const cust = sale.customerId ? DB.customers.find(c=>c.id===sale.customerId) : null;
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <h4>💵 تسویه فاکتور ${esc(sale.no||'')}</h4>
        <p class="hint">مشتری: <b>${esc(cust?cust.name:'—')}</b><br>مبلغ فاکتور: ${fmt(sale.total||0)} تومان<br>باقی‌مانده: <b>${fmt(rem)}</b> تومان</p>
        <label>مبلغ دریافتی (تومان)</label>
        <input id="settleAmt" type="number" value="${Math.round(rem)}" min="1">
        <div class="form-grid" style="margin-top:8px">
          <div class="fg-item"><label>محل دریافت</label><select id="settleAcc"><option value="cash">صندوق</option><option value="bank">بانک</option></select></div>
          <div class="fg-item"><label>تاریخ (شمسی)</label><input id="settleDate" value="${todayJalali()}"></div>
        </div>
        <div style="margin-top:8px"><label>توضیح (اختیاری)</label><input id="settleDesc" placeholder="تسویه فاکتور"></div>
        <div class="modal-actions">
          <button class="success" onclick="submitSettle('${saleId}','${reopenCustomerId||''}')">💾 ثبت تسویه</button>
          <button class="ghost" onclick="closeModal()">انصراف</button>
        </div>
      </div>
    </div>`;
  r.style.display = 'block';
}
function submitSettle(saleId, reopenCustomerId){
  const amount = num(document.getElementById('settleAmt').value);
  const account = document.getElementById('settleAcc').value;
  const dateISO = readDate('settleDate');
  if(!dateISO) return;
  const desc = document.getElementById('settleDesc').value.trim();
  try {
    settleSaleInvoice(saleId, amount, account, dateISO, desc || 'تسویه فاکتور');
    showAlert('✅ تسویه ثبت شد', ()=>{
      if(reopenCustomerId) openCustomerStatement(reopenCustomerId);
      else render();
    });
  } catch(e){
    showAlert('❌ ' + e.message);
  }
}

// ================== جستجوی سراسری ==================
function globalSearch(q){
  const term = toEnDigits(String(q||'').trim().toLowerCase());
  const res = {customers:[], suppliers:[], products:[], checks:[], sales:[], purchases:[], journal:[]};
  if(!term) return res;
  const match = (s)=> String(s??'').toLowerCase().includes(term);
  DB.customers.forEach(c=>{ if(match(c.name)||match(c.phone)) res.customers.push(c); });
  DB.suppliers.forEach(s=>{ if(match(s.name)||match(s.phone)) res.suppliers.push(s); });
  DB.products.forEach(p=>{ if(match(p.name)||match(p.unit)) res.products.push(p); });
  DB.checks.forEach(c=>{
    if(match(c.number)||match(c.bank)||match(c.sayad)||match(c.amount)||match(partyName(c.partyType,c.partyId)))
      res.checks.push(c);
  });
  DB.sales.forEach(s=>{
    if(match(s.no)||match(s.total)||match(gregorianToJalali(s.date))||match(s.customerId?partyName('customer',s.customerId):'نقدی'))
      res.sales.push(s);
  });
  DB.purchases.forEach(p=>{
    if(match(p.no)||match(p.total)||match(gregorianToJalali(p.date))||match(p.supplierId?partyName('supplier',p.supplierId):'نقدی'))
      res.purchases.push(p);
  });
  DB.journal.forEach(l=>{
    if(match(l.description)||match(ACCOUNT_NAMES[l.accountCode])||match(l.debit)||match(l.credit)||match(l.subsidiaryType?partyName(l.subsidiaryType,l.subsidiaryId):''))
      res.journal.push(l);
  });
  res.journal = res.journal.slice(-20).reverse();
  return res;
}
function openGlobalSearch(){
  const r = document.getElementById('modalRoot');
  r.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal-box" style="max-width:600px">
        <h4>🔍 جستجوی سراسری</h4>
        <input id="globalSearchInput" placeholder="نام مشتری، شماره چک، صیادی، شماره فاکتور، کالا، مبلغ..." oninput="renderGlobalSearchResults()">
        <div id="globalSearchResults" style="margin-top:10px"></div>
        <div class="modal-actions"><button class="ghost" onclick="closeModal()">بستن</button></div>
      </div>
    </div>`;
  r.style.display = 'block';
  setTimeout(()=>{ document.getElementById('globalSearchInput')?.focus(); }, 50);
}
function renderGlobalSearchResults(){
  const q = document.getElementById('globalSearchInput')?.value || '';
  const box = document.getElementById('globalSearchResults');
  if(!box) return;
  if(!q.trim()){ box.innerHTML = '<p class="muted">عبارتی برای جستجو وارد کنید...</p>'; return; }
  const res = globalSearch(q);
  const sections = [];
  if(res.customers.length){
    sections.push(`<div class="journal-entry"><div class="journal-head"><b>👥 مشتریان (${res.customers.length})</b></div>
      ${res.customers.slice(0,10).map(c=>`<div class="reminder-item">
        <span>${esc(c.name)} ${c.phone?`— ${esc(c.phone)}`:''} — مانده ${fmt(customerBalance(c.id))}</span>
        <button class="sm ghost" onclick="closeModal();openCustomerStatement('${c.id}')">صورتحساب</button>
      </div>`).join('')}</div>`);
  }
  if(res.suppliers.length){
    sections.push(`<div class="journal-entry"><div class="journal-head"><b>🏭 تأمین‌کنندگان (${res.suppliers.length})</b></div>
      ${res.suppliers.slice(0,10).map(s=>`<div class="reminder-item"><span>${esc(s.name)}</span>
        <button class="sm ghost" onclick="closeModal();go('suppliers')">مشاهده</button></div>`).join('')}</div>`);
  }
  if(res.products.length){
    sections.push(`<div class="journal-entry"><div class="journal-head"><b>📋 کالاها (${res.products.length})</b></div>
      ${res.products.slice(0,10).map(p=>`<div class="reminder-item">
        <span>${esc(p.name)} (${esc(p.unit||'عدد')}) — قیمت ${fmt(p.price)} — موجودی ${fmt(p.stock||0)}</span>
        <button class="sm ghost" onclick="closeModal();go('products')">کالاها</button>
      </div>`).join('')}</div>`);
  }
  if(res.checks.length){
    sections.push(`<div class="journal-entry"><div class="journal-head"><b>💳 چک‌ها (${res.checks.length})</b></div>
      ${res.checks.slice(0,10).map(c=>`<div class="reminder-item">
        <span>#${esc(c.number||'—')} ${c.sayad?`(صیادی ${esc(c.sayad)})`:''} ${c.bank?`— ${esc(c.bank)}`:''} — ${fmt(c.amount)} تومان — ${c.type==='receivable'?'دریافتنی':'پرداختنی'}</span>
        <button class="sm ghost" onclick="closeModal();go('checks')">چک‌ها</button>
      </div>`).join('')}</div>`);
  }
  if(res.sales.length){
    sections.push(`<div class="journal-entry"><div class="journal-head"><b>🧾 فروش‌ها (${res.sales.length})</b></div>
      ${res.sales.slice(-10).reverse().map(s=>`<div class="reminder-item">
        <span>فاکتور ${esc(s.no||'—')} — ${gregorianToJalali(s.date)} — ${fmt(s.total)} تومان</span>
        <button class="sm ghost" onclick="closeModal();openInvoiceModal('sale','${s.id}')">فاکتور</button>
      </div>`).join('')}</div>`);
  }
  if(res.purchases.length){
    sections.push(`<div class="journal-entry"><div class="journal-head"><b>📦 خریدها (${res.purchases.length})</b></div>
      ${res.purchases.slice(-10).reverse().map(p=>`<div class="reminder-item">
        <span>خرید ${esc(p.no||'—')} — ${gregorianToJalali(p.date)} — ${fmt(p.total)} تومان</span>
        <button class="sm ghost" onclick="closeModal();openInvoiceModal('purchase','${p.id}')">فاکتور</button>
      </div>`).join('')}</div>`);
  }
  if(res.journal.length){
    sections.push(`<div class="journal-entry"><div class="journal-head"><b>📘 اسناد / روزنامه (${res.journal.length})</b></div>
      ${res.journal.slice(0,10).map(l=>`<div class="reminder-item">
        <span>${gregorianToJalali(l.date)} — ${esc(l.description||'')} — ${ACCOUNT_NAMES[l.accountCode]||l.accountCode} — ${fmt(l.debit||l.credit||0)}</span>
        <button class="sm ghost" onclick="closeModal();go('journal')">روزنامه</button>
      </div>`).join('')}</div>`);
  }
  box.innerHTML = sections.join('') || '<p class="muted">نتیجه‌ای پیدا نشد</p>';
}

// ================== واتساپ / پیامک / اشتراک ==================
function normalizePhoneForWa(phone){
  let p = toEnDigits(String(phone||'')).replace(/[^\d+]/g,'');
  if(!p) return '';
  if(p.startsWith('+')) p = p.slice(1);
  if(p.startsWith('00')) p = p.slice(2);
  if(p.startsWith('0')) p = '98' + p.slice(1);
  else if(p.startsWith('9') && p.length===10) p = '98' + p;
  return p;
}
function openWhatsApp(phone, text){
  const p = normalizePhoneForWa(phone);
  const url = p ? `https://wa.me/${p}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`;
  const w = window.open(url, '_blank');
  if(!w) location.href = url;
}
function openSMS(phone, text){
  const p = toEnDigits(String(phone||'')).replace(/[^\d+]/g,'');
  const sep = /iPhone|iPad|iPod/.test(navigator.userAgent) ? '&' : '?';
  location.href = `sms:${p}${sep}body=${encodeURIComponent(text)}`;
}
async function shareText(title, text){
  if(navigator.share){
    try { await navigator.share({title, text}); return; } catch(e){}
  }
  try {
    await navigator.clipboard.writeText(text);
    showAlert('متن کپی شد؛ می‌توانید در واتساپ یا پیامک بفرستید');
  } catch(e){
    showAlert('اشتراک‌گذاری پشتیبانی نمی‌شود');
  }
}

// ================== خروجی CSV ==================
function csvEsc(v){
  const s = String(v??'');
  return /[",\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
}
function toCSV(rows){
  return '\uFEFF' + rows.map(r=>r.map(csvEsc).join(',')).join('\r\n');
}
async function downloadOrShareFile(filename, content, mime){
  const blob = new Blob([content], {type:mime||'text/plain;charset=utf-8'});
  const file = new File([blob], filename, {type:mime||'text/plain'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try { await navigator.share({files:[file], title:filename}); return; } catch(e){}
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url), 3000);
}
async function exportCSV(filename, rows){
  const csv = toCSV(rows);
  await downloadOrShareFile(filename, csv, 'text/csv;charset=utf-8');
}
function payLabel(p){ return p==='cash'?'نقدی':p==='credit'?'نسیه':p==='check'?'چک':p||''; }
function exportSalesCSV(){
  const rows = [['شماره فاکتور','تاریخ شمسی','تاریخ میلادی','مشتری','نوع پرداخت','محل نقد','ارزش افزوده فعال','جمع کالا','تخفیف','فروش خالص','ارزش افزوده','مبلغ کل','باقی‌مانده نسیه']];
  DB.sales.forEach(s=>{
    rows.push([
      s.no||'', gregorianToJalali(s.date), s.date,
      s.customerId ? partyName('customer', s.customerId) : 'نقدی',
      payLabel(s.payment),
      s.cashAccount==='bank'?'بانک':(s.payment==='cash'?'صندوق':''),
      s.applyVat===false?'خیر':'بله',
      s.gross != null ? s.gross : '', s.discount||0, s.subtotal||0, s.vat||0, s.total||0,
      s.payment==='credit' ? saleRemaining(s) : ''
    ]);
  });
  exportCSV('sales-'+todayISO()+'.csv', rows);
}
function exportPurchasesCSV(){
  const rows = [['شماره خرید','تاریخ شمسی','تاریخ میلادی','تأمین‌کننده','نوع پرداخت','محل نقد','ارزش افزوده فعال','جمع کالا','ارزش افزوده','مبلغ کل']];
  DB.purchases.forEach(p=>{
    rows.push([
      p.no||'', gregorianToJalali(p.date), p.date,
      p.supplierId ? partyName('supplier', p.supplierId) : 'نقدی',
      payLabel(p.payment),
      p.cashAccount==='bank'?'بانک':(p.payment==='cash'?'صندوق':''),
      p.applyVat===false?'خیر':'بله',
      p.subtotal||0, p.vat||0, p.total||0
    ]);
  });
  exportCSV('purchases-'+todayISO()+'.csv', rows);
}
function exportCustomersCSV(){
  const rows = [['نام','تلفن','مانده','وضعیت']];
  DB.customers.forEach(c=>{
    const b = customerBalance(c.id);
    rows.push([c.name, c.phone||'', b, b>0?'بدهکار':b<0?'بستانکار':'تسویه']);
  });
  exportCSV('customers-'+todayISO()+'.csv', rows);
}
function exportSuppliersCSV(){
  const rows = [['نام','تلفن','بدهی ما']];
  DB.suppliers.forEach(s=>rows.push([s.name, s.phone||'', supplierBalance(s.id)]));
  exportCSV('suppliers-'+todayISO()+'.csv', rows);
}
function exportProductsCSV(){
  const rows = [['نام','واحد','قیمت فروش','بهای تمام شده','موجودی']];
  DB.products.forEach(p=>rows.push([p.name, p.unit||'عدد', p.price||0, p.cost||0, p.stock||0]));
  exportCSV('products-'+todayISO()+'.csv', rows);
}
function exportChecksCSV(){
  const rows = [['شماره چک','شماره صیادی','بانک','نوع','مبلغ','تاریخ ثبت','سررسید','وضعیت','طرف حساب','توضیح']];
  DB.checks.forEach(c=>{
    rows.push([
      c.number||'', c.sayad||'', c.bank||'',
      c.type==='receivable'?'دریافتنی':'پرداختنی',
      c.amount||0, c.date||'', c.dueDate||'',
      c.status==='cleared'?'تسویه شده':c.status==='bounced'?'برگشتی':'در جریان',
      c.partyId ? partyName(c.partyType, c.partyId) : 'سایر',
      c.description||''
    ]);
  });
  exportCSV('checks-'+todayISO()+'.csv', rows);
}
function exportJournalCSV(){
  const rows = [['تاریخ','شرح','نوع سند','کد حساب','نام حساب','طرف حساب','بدهکار','بستانکار']];
  groupJournalEntries().forEach(e=>{
    e.lines.forEach(l=>{
      rows.push([
        e.date, e.description||'', sourceLabel(e.source),
        l.accountCode, ACCOUNT_NAMES[l.accountCode]||'',
        l.subsidiaryType ? partyName(l.subsidiaryType,l.subsidiaryId) : '',
        l.debit||0, l.credit||0
      ]);
    });
  });
  exportCSV('journal-'+todayISO()+'.csv', rows);
}
function exportOpenInvoicesCSV(){
  const rows = [['تاریخ','شماره فاکتور','مشتری','مبلغ فاکتور','برگشتی','پرداختی','باقی‌مانده']];
  getOpenCreditSales().forEach(o=>{
    rows.push([
      gregorianToJalali(o.sale.date), o.sale.no||'',
      o.sale.customerId ? partyName('customer', o.sale.customerId) : '—',
      o.sale.total||0, o.returned, o.allocated, o.remaining
    ]);
  });
  exportCSV('open-invoices-'+todayISO()+'.csv', rows);
}
function exportCustomerStatementCSV(cid){
  const cust = DB.customers.find(c=>c.id===cid);
  if(!cust) return;
  const lines = DB.journal
    .map((l,idx)=>({l,idx}))
    .filter(x=>x.l.accountCode==='1031' && x.l.subsidiaryType==='customer' && x.l.subsidiaryId===cid)
    .sort((a,b)=> (a.l.date||'').localeCompare(b.l.date||'') || a.idx-b.idx);
  const rows = [['صورتحساب '+cust.name],[],['تاریخ','شرح','بدهکار','بستانکار','مانده']];
  let bal = 0;
  lines.forEach(({l})=>{
    bal += (l.debit||0) - (l.credit||0);
    rows.push([gregorianToJalali(l.date), l.description||sourceLabel(l.source), l.debit||0, l.credit||0, bal]);
  });
  rows.push([]);
  rows.push(['فاکتورهای نسیه باز']);
  rows.push(['تاریخ','فاکتور','مبلغ','برگشتی','پرداختی','باقی‌مانده']);
  getOpenCreditSales(cid).forEach(o=>{
    rows.push([gregorianToJalali(o.sale.date), o.sale.no||'', o.sale.total||0, o.returned, o.allocated, o.remaining]);
  });
  exportCSV('statement-'+cust.name.replace(/[^\w\u0600-\u06FF]+/g,'-')+'-'+todayISO()+'.csv', rows);
}
function exportReportCSV(){
  const rep = window._lastReport || computeReport(getPresetRange('thisMonth').fromISO, todayISO());
  const rows = [
    ['گزارش فروشگاه', DB.settings.storeName||'فروشگاه ودودیان'],
    ['از', gregorianToJalali(rep.fromISO)], ['تا', gregorianToJalali(rep.toISO)], [],
    ['عنوان','مقدار (تومان)'],
    ['فروش خالص', rep.salesNet],
    ['بهای تمام شده', rep.cogs],
    ['سود ناخالص', rep.grossProfit],
    ['سایر درآمدها', rep.otherIncome],
    ['هزینه‌ها', rep.expenses],
    ['سود خالص', rep.netProfit],
    [],
    ['فروش نقدی', rep.salesByPay.cash],
    ['فروش نسیه', rep.salesByPay.credit],
    ['فروش چکی', rep.salesByPay.check],
    ['جمع خرید', rep.purchaseTotal],
    [],
    ['کالا','واحد','مقدار','فروش','سود تقریبی']
  ];
  rep.topProducts.forEach(p=>rows.push([p.name, p.unit||'عدد', p.qty, p.revenue, p.revenue - p.cost]));
  exportCSV('report-'+todayISO()+'.csv', rows);
}

// ================== شروع ==================
applyTheme(localStorage.getItem('shop_theme') || 'light');
applySettingsUI();
render();
setTimeout(checkReminders, 500);