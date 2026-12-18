// ================== رندر صفحات ==================
function render(){
  const hd = document.getElementById('headerDate');
  if(hd) hd.textContent = todayJalali();
  const page = location.hash.replace('#','') || 'dash';
  document.querySelectorAll('.nav a').forEach(a=>a.classList.remove('active'));
  const navEl = document.getElementById('nav-'+page);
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
  else if(page==='ledger') app.innerHTML = pageLedger();
  else if(page==='trial') app.innerHTML = pageTrial();
  else if(page==='settings') app.innerHTML = pageSettings();
  else app.innerHTML = '<div class="card">صفحه یافت نشد</div>';
}
function go(p){ location.hash = p; }
window.addEventListener('hashchange', render);

// ========== افزودن سریع مشتری/تأمین‌کننده ==========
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

// ========== داشبورد ==========
function pageDash(){
  const bal = code => {
    let dr=0,cr=0;
    DB.journal.forEach(l=>{if(l.accountCode===code){dr+=l.debit||0;cr+=l.credit||0;}});
    return dr-cr;
  };
  const cash = bal('1010'), bank = bal('1020');
  const recv = DB.customers.reduce((s,c)=>s+Math.max(customerBalance(c.id),0),0);
  const pay = DB.suppliers.reduce((s,c)=>s+Math.max(supplierBalance(c.id),0),0);
  const pendingChecks = DB.checks.filter(c=>c.status!=='cleared').length;
  return `
  <div class="row">
    <div class="stat green"><small>💰 صندوق</small><b class="num">${fmt(cash)}</b></div>
    <div class="stat"><small>🏦 بانک</small><b class="num">${fmt(bank)}</b></div>
  </div>
  <div class="row" style="margin-top:8px">
    <div class="stat red"><small>📥 مطالبات از مشتریان</small><b class="num">${fmt(recv)}</b></div>
    <div class="stat red"><small>📤 بدهی به تأمین‌کنندگان</small><b class="num">${fmt(pay)}</b></div>
  </div>
  <div class="card" style="margin-top:12px">
    <h3>خلاصه وضعیت</h3>
    <p style="margin:6px 0">👥 مشتریان: <b>${DB.customers.length}</b></p>
    <p style="margin:6px 0">🏭 تأمین‌کنندگان: <b>${DB.suppliers.length}</b></p>
    <p style="margin:6px 0">📋 کالاها: <b>${DB.products.length}</b></p>
    <p style="margin:6px 0">💳 چک‌های در جریان: <b>${pendingChecks}</b></p>
    <p style="margin:6px 0">📅 تاریخ امروز: <b>${todayJalali()}</b></p>
  </div>`;
}

// ========== فروش ==========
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
      <div><label>پرداخت</label><select id="sPay"><option value="cash">نقدی</option><option value="credit">نسیه</option><option value="check">چک</option></select></div>
      <div><label>تخفیف</label><input id="sDisc" type="number" value="0" oninput="calcSaleTotal()"></div>
    </div>
    <div style="margin-top:10px"><label>اقلام</label><div id="sItems"></div>
    <button class="sm ghost" style="margin-top:6px" onclick="addSaleRow()">+ افزودن قلم</button></div>
    <div style="margin-top:12px"><b>جمع کل (با ارزش افزوده ${DB.settings.vatRate}٪): <span id="sTotal">0</span> تومان</b></div>
    <button class="success" style="margin-top:10px;width:100%" onclick="saveSaleForm()">💾 ثبت فروش</button>
  </div>
  <div class="card"><h3>فروش‌های اخیر</h3>
    ${DB.sales.slice().reverse().slice(0,15).map(s=>`
      <div style="border-bottom:1px solid #eee;padding:8px 0;display:flex;justify-content:space-between;align-items:center">
        <div>
          <b>${gregorianToJalali(s.date)}</b> — <span class="num">${fmt(s.total)}</span> تومان
          <span class="badge bg-${s.payment==='cash'?'success':'warning'}">${s.payment==='cash'?'نقدی':s.payment==='credit'?'نسیه':'چک'}</span>
        </div>
        <button class="sm danger" onclick="delSale('${s.id}')">حذف</button>
      </div>`).join('') || '<p>هنوز فروشی ثبت نشده</p>'}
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
  const jdate = toEnDigits(document.getElementById('sDate').value.trim());
  const parts = jdate.split('/').map(Number);
  const iso = parts.length===3 ? jalaliToISO(parts[0],parts[1],parts[2]) : todayISO();
  recordSale({
    date: iso,
    customerId: customerId,
    payment: payment,
    discount: num(document.getElementById('sDisc').value),
    items
  });
  showAlert('✅ فروش ثبت شد و سند حسابداری ایجاد شد');
  render();
}
function delSale(id){
  showConfirm('این فاکتور حذف شود؟ (سند حسابداری آن باقی می‌ماند)', ()=>{
    DB.sales = DB.sales.filter(s=>s.id!==id);
    save(); render();
  });
}

// ========== خرید ==========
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
      <div><label>پرداخت</label><select id="bPay"><option value="cash">نقدی</option><option value="credit">نسیه</option><option value="check">چک</option></select></div>
    </div>
    <div style="margin-top:10px"><label>اقلام</label><div id="bItems"></div>
    <button class="sm ghost" style="margin-top:6px" onclick="addBuyRow()">+ افزودن قلم</button></div>
    <div style="margin-top:12px"><b>جمع کل (با ارزش افزوده ${DB.settings.vatRate}٪): <span id="bTotal">0</span> تومان</b></div>
    <button class="success" style="margin-top:10px;width:100%" onclick="saveBuyForm()">💾 ثبت خرید</button>
  </div>
  <div class="card"><h3>خریدهای اخیر</h3>
    ${DB.purchases.slice().reverse().slice(0,15).map(p=>`
      <div style="border-bottom:1px solid #eee;padding:8px 0">
        <b>${gregorianToJalali(p.date)}</b> — <span class="num">${fmt(p.total)}</span> تومان
      </div>`).join('') || '<p>هنوز خریدی ثبت نشده</p>'}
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
  const parts = toEnDigits(document.getElementById('bDate').value.trim()).split('/').map(Number);
  const iso = parts.length===3 ? jalaliToISO(parts[0],parts[1],parts[2]) : todayISO();
  recordPurchase({
    date: iso,
    supplierId: supplierId,
    payment: payment,
    items
  });
  showAlert('✅ خرید ثبت شد');
  render();
}

// ========== AI ==========
function pageAI(){
  return `
  <div class="card">
    <h3>🤖 دستیار هوشمند (Groq)</h3>
    <div class="row">
      <div><label>نوع تراکنش</label><select id="aiType"><option value="sale">فروش</option><option value="purchase">خرید</option></select></div>
    </div>
    <textarea id="aiText" rows="4" style="margin-top:8px" placeholder="مثال:&#10;فروش نسیه دیروز به علی رضایی: 5 عدد خودکار 2000 تومان، 2 دفتر 15000 تومان&#10;خرید نقدی هفته آینده از پخش کالا: 100 عدد مداد 500 تومان"></textarea>
    <button style="margin-top:6px" onclick="aiParse()">🔍 تحلیل و استخراج</button>
    <div id="aiOut"></div>
  </div>
  <div class="card">
    <h3>💬 پرسش از AI</h3>
    <textarea id="aiQ" rows="2" placeholder="مثال: حساب علی رضایی چقدر است؟ / موجودی صندوق چقدر است؟"></textarea>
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

// ========== بیشتر ==========
function pageMore(){
  return `
  <div class="card"><h3>مدیریت</h3>
    <button class="ghost" style="width:100%;margin-bottom:6px" onclick="go('products')">📋 کالاها</button>
    <button class="ghost" style="width:100%;margin-bottom:6px" onclick="go('customers')">👥 مشتریان</button>
    <button class="ghost" style="width:100%;margin-bottom:6px" onclick="go('suppliers')">🏭 تأمین‌کنندگان</button>
    <button class="ghost" style="width:100%;margin-bottom:6px" onclick="go('checks')">💳 چک‌ها</button>
    <button class="ghost" style="width:100%;margin-bottom:6px" onclick="go('ledger')">📚 دفتر کل</button>
    <button class="ghost" style="width:100%;margin-bottom:6px" onclick="go('trial')">⚖️ تراز آزمایشی</button>
    <button class="ghost" style="width:100%" onclick="go('settings')">⚙️ تنظیمات</button>
  </div>`;
}

// ========== کالاها ==========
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
      <div style="border-bottom:1px solid #eee;padding:8px 0;display:flex;justify-content:space-between">
        <div><b>${esc(p.name)}</b> — قیمت: <span class="num">${fmt(p.price)}</span> | بهای تمام شده: <span class="num">${fmt(p.cost)}</span> | موجودی: <b>${fmt(p.stock||0)}</b></div>
        <button class="sm danger" onclick="delProduct('${p.id}')">حذف</button>
      </div>`).join('') || '<p>کالایی نیست</p>'}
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

// ========== مشتریان ==========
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
      <div style="border-bottom:1px solid #eee;padding:8px 0;display:flex;justify-content:space-between">
        <div><b>${esc(c.name)}</b> — مانده: <span class="num">${fmt(customerBalance(c.id))}</span> تومان ${customerBalance(c.id)>0?'(بدهکار)':customerBalance(c.id)<0?'(بستانکار)':''}</div>
        <button class="sm danger" onclick="delCustomer('${c.id}')">حذف</button>
      </div>`).join('') || '<p>مشتری نیست</p>'}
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

// ========== تأمین‌کنندگان ==========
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
      <div style="border-bottom:1px solid #eee;padding:8px 0;display:flex;justify-content:space-between">
        <div><b>${esc(s.name)}</b> — بدهی ما: <span class="num">${fmt(supplierBalance(s.id))}</span> تومان</div>
        <button class="sm danger" onclick="delSupplier('${s.id}')">حذف</button>
      </div>`).join('') || '<p>تأمین‌کننده‌ای نیست</p>'}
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

// ========== چک‌ها ==========
function pageChecks(){
  return `
  <div class="card"><h3>💳 چک‌ها</h3>
    <div class="row">
      <input id="chNum" placeholder="شماره چک">
      <input id="chAmt" type="number" placeholder="مبلغ">
      <select id="chType"><option value="receivable">دریافتنی</option><option value="payable">پرداختنی</option></select>
      <select id="chParty"><option value="">— طرف حساب —</option>
        ${DB.customers.map(c=>`<option value="c:${c.id}">${esc(c.name)}</option>`).join('')}
        ${DB.suppliers.map(s=>`<option value="s:${s.id}">${esc(s.name)}</option>`).join('')}
      </select>
    </div>
    <button class="success" style="margin-top:8px" onclick="addCheck()">+ افزودن چک</button>
  </div>
  <div class="card">
    ${DB.checks.map(c=>`
      <div style="border-bottom:1px solid #eee;padding:8px 0;display:flex;justify-content:space-between;align-items:center">
        <div>
          <b>#${esc(c.number)}</b> — <span class="num">${fmt(c.amount)}</span> تومان — ${c.type==='receivable'?'دریافتنی':'پرداختنی'}
          <span class="badge bg-${c.status==='cleared'?'success':'warning'}">${c.status==='cleared'?'تسویه شده':'در جریان'}</span>
        </div>
        ${c.status!=='cleared'?`<button class="sm success" onclick="clearCheck('${c.id}')">تسویه</button>`:''}
      </div>`).join('') || '<p>چکی نیست</p>'}
  </div>`;
}
function addCheck(){
  const num_ = document.getElementById('chNum').value.trim();
  const amt = num(document.getElementById('chAmt').value);
  if(!num_ || !amt) return;
  const party = document.getElementById('chParty').value;
  const [pt, pid] = party ? party.split(':') : [null,null];
  DB.checks.push({
    id:uid(), number:num_, amount:amt,
    type:document.getElementById('chType').value,
    partyType: pt==='c'?'customer':pt==='s'?'supplier':null,
    partyId: pid, status:'pending', date: todayISO()
  });
  save(); render();
}

// ========== دفتر کل ==========
function pageLedger(){
  const tb = trialBalance();
  return `
  <div class="card"><h3>📚 دفتر کل</h3>
    <table><thead><tr><th>کد</th><th>نام حساب</th><th>بدهکار</th><th>بستانکار</th></tr></thead><tbody>
    ${tb.rows.map(r=>`<tr><td>${r.code}</td><td>${r.name}</td><td class="num">${r.dr?fmt(r.dr):''}</td><td class="num">${r.cr?fmt(r.cr):''}</td></tr>`).join('')}
    </tbody></table>
  </div>`;
}

// ========== تراز آزمایشی ==========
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

// ========== تنظیمات ==========
function pageSettings(){
  const cached = DB.settings.modelsCache || [];
  const current = DB.settings.model || '';
  const opts = cached.length
    ? cached
    : [...new Set([current, ...FALLBACK_MODELS].filter(Boolean))];
  if(current && !opts.includes(current)) opts.unshift(current);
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
  const key = document.getElementById('setKey').value.trim();
  DB.settings.groqKey = key;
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

// ========== پشتیبان‌گیری ==========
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
    if(!data.settings) data.settings = { vatRate: 10, groqKey: '', model: '', modelsCache: [] };
    if(!data.settings.modelsCache) data.settings.modelsCache = [];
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
      if(!data.settings) data.settings = { vatRate: 10, groqKey: '', model: '', modelsCache: [] };
      if(!data.settings.modelsCache) data.settings.modelsCache = [];
      DB = data; save(); render();
      showAlert('✅ اطلاعات بازگردانی شد');
    } catch(err){ showAlert('خطا: '+err.message); }
  };
  r.readAsText(f);
}

// ================== شروع ==================
render();