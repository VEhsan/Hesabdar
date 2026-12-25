// ================== حرکت، کشیدن و انیمیشن ==================
(function(){
  const PAGES = ['dash','sale','buy','ai','more'];
  const app = document.getElementById('app');
  const nav = document.querySelector('.nav');
  const modal = document.getElementById('modalRoot');
  const current = ()=> location.hash.replace('#','') || 'dash';
  const depth = p => { const i = PAGES.indexOf(p); return i < 0 ? PAGES.length : i; };

  // نشانگر شیشه‌ای نوار پایین
  const pill = document.createElement('i');
  pill.className = 'nav-pill';
  nav.prepend(pill);
  function movePill(){
    const a = nav.querySelector('a.active');
    if(!a) return;
    pill.style.width = a.offsetWidth + 'px';
    pill.style.transform = `translateX(${a.offsetLeft}px)`;
  }
  window.addEventListener('resize', movePill);

  let last = current(), dirty = false;
  window.onRendered = function(page){
    movePill();
    dirty = false;
    if(page === last) return;
    const cls = depth(page) > depth(last) ? 'page-next' : 'page-prev';
    last = page;
    app.classList.remove('page-next','page-prev');
    void app.offsetWidth; // شروع دوبارهٔ انیمیشن
    app.classList.add(cls);
    window.scrollTo(0,0);
  };
  app.addEventListener('animationend', e=>{
    if(e.target === app) app.classList.remove('page-next','page-prev');
  });
  app.addEventListener('input', ()=> dirty = true);
  movePill();

  let toastTimer;
  function toast(msg){
    document.querySelector('.toast')?.remove();
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=>t.remove(), 2600);
  }

  // کشیدن افقی بین صفحه‌ها (راست‌به‌چپ: کشیدن به راست = صفحهٔ بعد)
  function target(dx){
    const i = PAGES.indexOf(current());
    if(i < 0) return dx < 0 ? 'more' : null; // صفحه‌های داخلی: برگشت
    return PAGES[i + (dx > 0 ? 1 : -1)] || null;
  }
  let s = null;
  app.addEventListener('touchstart', e=>{
    s = null;
    if(e.touches.length !== 1 || e.target === document.activeElement || e.target.closest('table')) return;
    s = {x:e.touches[0].clientX, y:e.touches[0].clientY, t:Date.now(), dx:0, lock:false};
  }, {passive:true});
  app.addEventListener('touchmove', e=>{
    if(!s) return;
    const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
    if(!s.lock){
      if(Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if(Math.abs(dx) < Math.abs(dy)*1.4){ s = null; return; }
      s.lock = true;
    }
    e.preventDefault();
    s.dx = dx;
    const move = dx * (target(dx) && !dirty ? .55 : .15);
    app.style.transform = `translateX(${move}px) scale(${1 - Math.min(Math.abs(move)/4000, .04)})`;
    app.style.opacity = 1 - Math.min(Math.abs(move)/600, .35);
  }, {passive:false});
  function end(cancel){
    if(!s || !s.lock){ s = null; return; }
    const {dx, t} = s; s = null;
    const to = target(dx);
    const enough = !cancel && (Math.abs(dx) > 90 || (Math.abs(dx) > 40 && Date.now()-t < 250));
    app.style.transition = 'transform .35s cubic-bezier(.3,1.4,.5,1), opacity .25s';
    app.style.transform = ''; app.style.opacity = '';
    setTimeout(()=> app.style.transition = '', 360);
    if(!enough || !to) return;
    if(dirty){ toast('فرم ذخیره نشده است. برای رفتن، دکمهٔ پایین را بزنید'); return; }
    app.style.transition = '';
    go(to);
  }
  app.addEventListener('touchend', ()=>end(false));
  app.addEventListener('touchcancel', ()=>end(true));

  // انیمیشن باز شدن پنجره‌ها و بستن با کشیدن دستگیرهٔ بالا
  let open = false;
  new MutationObserver(()=>{
    const now = !!modal.firstElementChild;
    if(now && !open){
      modal.classList.add('modal-in');
      setTimeout(()=>modal.classList.remove('modal-in'), 450);
    }
    open = now;
  }).observe(modal, {childList:true});

  let m = null;
  modal.addEventListener('touchstart', e=>{
    const box = e.target.closest('.modal-box');
    m = null;
    if(box && box.scrollTop <= 0 && e.touches[0].clientY - box.getBoundingClientRect().top < 48)
      m = {box, y:e.touches[0].clientY, dy:0};
  }, {passive:true});
  modal.addEventListener('touchmove', e=>{
    if(!m) return;
    m.dy = Math.max(0, e.touches[0].clientY - m.y);
    if(m.dy) e.preventDefault();
    m.box.style.transform = `translateY(${m.dy}px)`;
  }, {passive:false});
  modal.addEventListener('touchend', ()=>{
    if(!m) return;
    if(m.dy > 90) closeModal(); else m.box.style.transform = '';
    m = null;
  });

  // رنگ نوار مرورگر هماهنگ با تم
  const meta = document.querySelector('meta[name="theme-color"]');
  const paint = ()=> meta.content = document.documentElement.dataset.theme === 'dark' ? '#060a18' : '#2563eb';
  new MutationObserver(paint).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
  paint();
})();
