// ================== ابزارهای تاریخ شمسی ==================
function div(a,b){ return ~~(a/b); }
function mod(a,b){ return a - ~~(a/b)*b; }
function g2d(gy,gm,gd){
  let d = div((gy+div(gm-8,6)+100100)*1461,4)+div(153*mod(gm+9,12)+2,5)+gd-34840408;
  d = d - div(div(gy+100100+div(gm-8,6),100)*3,4)+752;
  return d;
}
function d2g(jdn){
  let j = 4*jdn+139361631;
  j = j + div(div(4*jdn+183187720,146097)*3,4)*4-3908;
  const i = div(mod(j,1461),4)*5+308;
  const gd = div(mod(i,153),5)+1;
  const gm = mod(div(i,153),12)+1;
  const gy = div(j,1461)-100100+div(8-gm,6);
  return {gy,gm,gd};
}
function jalCal(jy){
  const breaks = [-61,9,38,199,426,686,756,818,1111,1181,1210,1635,2060,2097,2192,2262,2324,2394,2456,3178];
  let bl = breaks.length, gy = jy+621, leapJ = -14, jp = breaks[0], jm, jump;
  for(let i=1;i<bl;i++){
    jm = breaks[i]; jump = jm-jp;
    if(jy<jm) break;
    leapJ = leapJ + div(jump,33)*8 + div(mod(jump,33),4);
    jp = jm;
  }
  let n = jy-jp;
  leapJ = leapJ + div(n,33)*8 + div(mod(n,33)+3,4);
  if(mod(jump,33)===4 && jump-n===4) leapJ++;
  const leapG = div(gy,4) - div((div(gy,100)+1)*3,4) - 150;
  const march = 20 + leapJ - leapG;
  if(jump-n<6) n = n-jump+div(jump+4,33)*33;
  let leap = mod(mod(n+1,33)-1,4);
  if(leap===-1) leap = 4;
  return {leap, gy, march};
}
function j2d(jy,jm,jd){
  const r = jalCal(jy);
  return g2d(r.gy,3,r.march) + (jm-1)*31 - div(jm,7)*(jm-7) + jd - 1;
}
function d2j(jdn){
  const gy = d2g(jdn).gy;
  let jy = gy-621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy,3,r.march);
  let k = jdn - jdn1f;
  if(k>=0){
    if(k<=185) return {jy,jm:1+div(k,31),jd:mod(k,31)+1};
    k -= 186;
  } else {
    jy--; k += 179;
    if(r.leap===1) k++;
  }
  return {jy,jm:7+div(k,30),jd:mod(k,30)+1};
}
function toJalaali(gy,gm,gd){ return d2j(g2d(gy,gm,gd)); }
function toGregorian(jy,jm,jd){ return d2g(j2d(jy,jm,jd)); }

function dateToISO(d){
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,'0');
  const day = String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
function todayISO(){ return dateToISO(new Date()); }
function gregorianToJalali(iso){
  if(!iso) return '—';
  const [y,m,d] = iso.split('-').map(Number);
  const j = toJalaali(y,m,d);
  return `${j.jy}/${String(j.jm).padStart(2,'0')}/${String(j.jd).padStart(2,'0')}`;
}
function jalaliToISO(jy,jm,jd){
  const g = toGregorian(jy,jm,jd);
  return `${g.gy}-${String(g.gm).padStart(2,'0')}-${String(g.gd).padStart(2,'0')}`;
}
function todayJalali(){ return gregorianToJalali(todayISO()); }

function parseJalaliInputToISO(val){
  const t = toEnDigits(String(val||'').trim()).replace(/-/g,'/');
  if(!t) return '';
  const parts = t.split('/').map(Number);
  if(parts.length === 3 && parts.every(Number.isInteger) && parts[0] >= 1300 && parts[0] < 1500
     && parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= jalaliMonthLength(parts[0], parts[1])){
    try { return jalaliToISO(parts[0], parts[1], parts[2]); } catch(e){ return ''; }
  }
  return '';
}

function addDaysISO(iso, days){
  const [y,m,d] = iso.split('-').map(Number);
  const dt = new Date(y, m-1, d);
  dt.setDate(dt.getDate()+days);
  return dateToISO(dt);
}
function jalaliMonthLength(jy,jm){
  if(jm < 12) return j2d(jy,jm+1,1) - j2d(jy,jm,1);
  return j2d(jy+1,1,1) - j2d(jy,12,1);
}
function getPresetRange(preset){
  const today = todayISO();
  if(preset==='today') return {fromISO: today, toISO: today, preset};
  if(preset==='7days') return {fromISO: addDaysISO(today,-6), toISO: today, preset};
  if(preset==='all') return {fromISO:'1900-01-01', toISO: today, preset};
  const j = todayJalali().split('/').map(Number);
  const jy = j[0], jm = j[1];
  if(preset==='thisMonth'){
    return {fromISO: jalaliToISO(jy,jm,1), toISO: today, preset};
  }
  if(preset==='lastMonth'){
    let py = jy, pm = jm-1;
    if(pm===0){ py=jy-1; pm=12; }
    const len = jalaliMonthLength(py,pm);
    return {fromISO: jalaliToISO(py,pm,1), toISO: jalaliToISO(py,pm,len), preset};
  }
  return {fromISO: jalaliToISO(jy,jm,1), toISO: today, preset:'thisMonth'};
}

function toEnDigits(s){
  return String(s).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function daysUntil(iso){
  if(!iso) return null;
  const [y,m,d] = iso.split('-').map(Number);
  if(!y || !m || !d) return null;
  const target = new Date(y, m-1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}
function relativeDueLabel(dueDate){
  const d = daysUntil(dueDate);
  if(d === null) return '';
  if(d === 0) return 'امروز';
  if(d === 1) return 'فردا';
  if(d === -1) return 'دیروز (معوق)';
  if(d < 0) return Math.abs(d) + ' روز گذشته (معوق)';
  return d + ' روز دیگر';
}

function resolvePersianDate(text){
  const t = toEnDigits(String(text||'').trim()).replace(/ي/g,'ی').replace(/ك/g,'ک');
  const today = new Date();
  let d = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  let m = t.match(/(13\d{2}|14\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if(m){
    const iso = parseJalaliInputToISO(`${m[1]}/${m[2]}/${m[3]}`);
    if(!iso) return {gregorian: dateToISO(d), jalali: gregorianToJalali(dateToISO(d)), source: m[0], unknown: true};
    return {gregorian: iso, jalali: gregorianToJalali(iso), source: m[0]};
  }
  m = t.match(/(20\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if(m){
    const iso = `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
    return {gregorian: iso, jalali: gregorianToJalali(iso), source: m[0]};
  }
  m = t.match(/(\d+)\s*(روز|هفته|ماه|سال)\s*(دیگر|دیگه|بعد|آینده|پیش|گذشته|قبل)/);
  if(m){
    const n = parseInt(m[1]);
    const unit = m[2]==='هفته'?7 : m[2]==='ماه'?30 : m[2]==='سال'?365 : 1;
    const sign = (m[3]==='پیش'||m[3]==='گذشته'||m[3]==='قبل') ? -1 : 1;
    d.setDate(d.getDate() + n*unit*sign);
    const iso = dateToISO(d);
    return {gregorian: iso, jalali: gregorianToJalali(iso), source: m[0]};
  }
  const kw = [
    ['پس‌فردا', 2], ['پس فردا', 2], ['پریروز', -2], ['دیروز', -1], ['امروز', 0], ['فردا', 1],
    ['هفته آینده', 7], ['هفته بعد', 7], ['هفته گذشته', -7], ['هفته پیش', -7],
    ['ماه آینده', 30], ['ماه بعد', 30], ['ماه گذشته', -30], ['ماه پیش', -30]
  ];
  for(const [k,v] of kw){
    if(t.includes(k)){
      d.setDate(d.getDate()+v);
      const iso = dateToISO(d);
      return {gregorian: iso, jalali: gregorianToJalali(iso), source: k};
    }
  }
  const months = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  m = t.match(new RegExp('(\\d{1,2})\\s*(?:ام\\s*)?('+months.join('|')+')(?![آ-ی])(?:\\s*ماه)?(?:\\s*(1[34]\\d\\d))?'));
  if(m){
    const jy = m[3] ? +m[3] : +todayJalali().split('/')[0];
    const iso = parseJalaliInputToISO(`${jy}/${months.indexOf(m[2])+1}/${m[1]}`);
    if(iso) return {gregorian: iso, jalali: gregorianToJalali(iso), source: m[0]};
  }
  const flat = t.replace(/[\s\u200c]/g,'');
  const week = [['پنجشنبه',4],['چهارشنبه',3],['سهشنبه',2],['دوشنبه',1],['یکشنبه',0],['شنبه',6],['جمعه',5]];
  const day = week.find(([k])=>flat.includes(k));
  if(day){
    const past = /پیش|گذشته|قبل/.test(t);
    let diff = (day[1] - d.getDay() + 7) % 7;
    if(past) diff = diff === 0 ? -7 : diff - 7;
    else if(diff === 0 && /بعد|آینده/.test(t)) diff = 7;
    d.setDate(d.getDate()+diff);
    const iso = dateToISO(d);
    return {gregorian: iso, jalali: gregorianToJalali(iso), source: day[0]};
  }
  const iso = dateToISO(d);
  return {gregorian: iso, jalali: gregorianToJalali(iso), source: 'امروز', unknown: !!t && !t.includes('امروز')};
}