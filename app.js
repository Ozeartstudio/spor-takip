'use strict';
/* Spor Takip — çevrimdışı çalışan, verileri yalnız telefonda (IndexedDB) tutan uygulama. */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sayi = v => { if (v === '' || v == null) return null; const n = Number(String(v).trim().replace(',', '.')); return isFinite(n) ? n : null; };
const fmt = n => n == null ? '' : (Math.round(n * 100) / 100).toLocaleString('tr-TR');

/* ---------- Tarih yardımcıları ---------- */
const yerelIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const isoTarih = iso => { const [y, m, g] = iso.split('-').map(Number); return new Date(y, m - 1, g); };
const bugun = () => yerelIso(new Date());
const gunKaydir = (iso, n) => { const d = isoTarih(iso); d.setDate(d.getDate() + n); return yerelIso(d); };
const gunYazi = iso => isoTarih(iso).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
const kisaTarih = iso => isoTarih(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const uzunTarih = iso => isoTarih(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
function haftaBasi(iso) { const d = isoTarih(iso); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return yerelIso(d); }
function haftaYazi(bas) {
  const b = isoTarih(bas), s = isoTarih(gunKaydir(bas, 6));
  const ay = { month: 'long' };
  if (b.getMonth() === s.getMonth()) return `${b.getDate()} – ${s.getDate()} ${s.toLocaleDateString('tr-TR', ay)} ${s.getFullYear()}`;
  return `${b.getDate()} ${b.toLocaleDateString('tr-TR', ay)} – ${s.getDate()} ${s.toLocaleDateString('tr-TR', ay)} ${s.getFullYear()}`;
}

/* ---------- Veritabanı (IndexedDB) ---------- */
const DEPOLAR = ['hareketler', 'fotolar', 'ogunler'];
let db;
function dbAc() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('spor-takip', 1);
    r.onupgradeneeded = () => { for (const s of DEPOLAR) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => { db = r.result; res(); };
    r.onerror = () => rej(r.error);
  });
}
function islem(depo, mod, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(depo, mod), s = t.objectStore(depo);
    let sonuc; const r = fn(s);
    if (r) r.onsuccess = () => { sonuc = r.result; };
    t.oncomplete = () => res(sonuc);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('İşlem iptal edildi'));
  });
}
const hepsi = d => islem(d, 'readonly', s => s.getAll());
const kaydet = (d, o) => islem(d, 'readwrite', s => s.put(o));
const sil = (d, id) => islem(d, 'readwrite', s => s.delete(id));

/* ---------- Genel arayüz ---------- */
const durum = { sekme: 'antrenman', gun: bugun() };
const OGUNLER = ['Kahvaltı', 'Ara öğün (sabah)', 'Öğle', 'Ara öğün (öğleden sonra)', 'Antrenman öncesi', 'Antrenman sonrası', 'Akşam', 'Gece'];
const BASLIK = { antrenman: 'Antrenman', vucut: 'Vücut Takibi', beslenme: 'Beslenme' };

let toastZaman;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastZaman); toastZaman = setTimeout(() => t.hidden = true, 2600); }

function sekmeAc(ad) {
  durum.sekme = ad;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('aktif', t.id === 'tab-' + ad));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('aktif', b.dataset.sekme === ad));
  $('#baslik').textContent = BASLIK[ad];
  $('#gunnav').hidden = ad === 'vucut';
  window.scrollTo(0, 0);
  ciz();
}
function ciz() {
  $('#gunTarih').value = durum.gun;
  const b = bugun();
  $('#gunYazi').textContent = durum.gun === b ? 'Bugün' : durum.gun === gunKaydir(b, -1) ? 'Dün' : durum.gun === gunKaydir(b, 1) ? 'Yarın' : gunYazi(durum.gun);
  const f = { antrenman: cizAntrenman, vucut: cizVucut, beslenme: cizBeslenme }[durum.sekme];
  f().catch(hata);
}
function hata(e) { console.error(e); toast('Hata: ' + (e && e.message || e)); }
function ac(dlg) { if (!dlg.open) dlg.showModal(); }

/* ---------- ANTRENMAN ---------- */
function hareketDetay(h) {
  const p = [];
  if (h.set != null) p.push(`<b>${fmt(h.set)}</b> set`);
  if (h.tekrar != null) p.push(`<b>${fmt(h.tekrar)}</b> tekrar`);
  let s = p.join(' × ');
  if (h.kg != null) s += (s ? ' · ' : '') + `<b>${fmt(h.kg)}</b> kg`;
  return s || '—';
}

async function cizAntrenman() {
  const tum = await hepsi('hareketler');
  const gunluk = tum.filter(h => h.tarih === durum.gun).sort((a, b) => a.sira - b.sira);
  const kutu = $('#listeAntrenman');
  if (!gunluk.length) {
    const onceki = tum.filter(h => h.tarih < durum.gun).map(h => h.tarih).sort().pop();
    kutu.innerHTML = `<div class="bos"><p>Bu gün için hareket yok.</p><p class="kucuk">Sağ alttaki <b>+</b> ile hareket ekle.</p>
      ${onceki ? `<button class="ikincil" id="btnKopyala">${esc(gunYazi(onceki))} antrenmanını kopyala</button>` : ''}</div>`;
    if (onceki) $('#btnKopyala').onclick = () => antrenmanKopyala(tum.filter(h => h.tarih === onceki)).catch(hata);
    return;
  }
  let hacim = 0, yapilan = 0;
  for (const h of gunluk) if (h.durum === 'yapildi') { yapilan++; hacim += (h.set || 0) * (h.tekrar || 0) * (h.kg || 0); }
  kutu.innerHTML = gunluk.map(h => `
    <div class="kart ${h.durum === 'yapildi' ? 'tamam' : ''}" data-id="${h.id}">
      <button class="tik" data-tik="${h.id}" aria-label="Yapıldı olarak işaretle">${h.durum === 'yapildi' ? '✓' : ''}</button>
      <div class="govde"><div class="ad">${esc(h.ad)}</div><div class="detay">${hareketDetay(h)}</div>${h.not ? `<div class="not">${esc(h.not)}</div>` : ''}</div>
    </div>`).join('') +
    `<div class="ozet">${yapilan}/${gunluk.length} hareket yapıldı${hacim ? ` · Toplam hacim ${fmt(hacim)} kg` : ''}<br><span class="kucuk">Yuvarlağa dokun: yapıldı · Karta dokun: düzenle</span></div>`;
  kutu.querySelectorAll('.kart').forEach(k => k.onclick = e => {
    if (e.target.closest('.tik')) return;
    hareketFormu(gunluk.find(h => h.id === k.dataset.id));
  });
  kutu.querySelectorAll('.tik').forEach(b => b.onclick = async () => {
    const h = gunluk.find(x => x.id === b.dataset.tik);
    h.durum = h.durum === 'yapildi' ? 'plan' : 'yapildi';
    await kaydet('hareketler', h); cizAntrenman().catch(hata);
  });
}

async function antrenmanKopyala(liste) {
  const t = Date.now();
  liste.sort((a, b) => a.sira - b.sira);
  for (let i = 0; i < liste.length; i++) {
    const h = liste[i];
    await kaydet('hareketler', { id: yeniId(), tarih: durum.gun, ad: h.ad, set: h.set, tekrar: h.tekrar, kg: h.kg, not: h.not || '', durum: 'plan', sira: t + i });
  }
  toast(`${liste.length} hareket kopyalandı`); ciz();
}

async function sonKayit(ad, haricId) {
  const a = ad.trim().toLocaleLowerCase('tr-TR'); if (!a) return null;
  const l = (await hepsi('hareketler')).filter(h => h.id !== haricId && h.ad.trim().toLocaleLowerCase('tr-TR') === a);
  l.sort((x, y) => y.tarih.localeCompare(x.tarih) || y.sira - x.sira);
  return l[0] || null;
}

async function hareketFormu(h) {
  const f = $('#frmHareket'), e = f.elements;
  f.reset(); f.dataset.id = h ? h.id : '';
  $('#hareketBaslik').textContent = h ? 'Hareketi düzenle' : 'Hareket ekle';
  f.querySelector('[data-sil]').hidden = !h;
  $('#sonKayit').textContent = '';
  if (h) {
    e.ad.value = h.ad; e.set.value = h.set ?? ''; e.tekrar.value = h.tekrar ?? ''; e.kg.value = h.kg ?? '';
    e.durum.value = h.durum || 'plan'; e.not.value = h.not || '';
  } else {
    e.durum.value = durum.gun > bugun() ? 'plan' : 'yapildi';
  }
  const adlar = [...new Set((await hepsi('hareketler')).map(x => x.ad.trim()))].sort((a, b) => a.localeCompare(b, 'tr'));
  $('#hareketAdlari').innerHTML = adlar.map(a => `<option value="${esc(a)}">`).join('');
  if (h) sonKayitGoster();
  ac($('#dlgHareket'));
}
async function sonKayitGoster(doldur) {
  const f = $('#frmHareket'), e = f.elements;
  const s = await sonKayit(e.ad.value, f.dataset.id);
  $('#sonKayit').innerHTML = s ? `Son: ${hareketDetay(s).replace(/<\/?b>/g, '')} (${esc(kisaTarih(s.tarih))})` : '';
  if (s && doldur && !f.dataset.id) {
    if (!e.set.value) e.set.value = s.set ?? '';
    if (!e.tekrar.value) e.tekrar.value = s.tekrar ?? '';
    if (!e.kg.value) e.kg.value = s.kg ?? '';
  }
}
$('#frmHareket').elements.ad.addEventListener('change', () => sonKayitGoster(true).catch(hata));
$('#frmHareket').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target, e = f.elements;
  const id = f.dataset.id;
  const eski = id ? (await hepsi('hareketler')).find(x => x.id === id) : null;
  await kaydet('hareketler', {
    id: id || yeniId(), tarih: eski ? eski.tarih : durum.gun, sira: eski ? eski.sira : Date.now(),
    ad: e.ad.value.trim(), set: sayi(e.set.value), tekrar: sayi(e.tekrar.value), kg: sayi(e.kg.value),
    durum: e.durum.value, not: e.not.value.trim()
  });
  $('#dlgHareket').close(); toast('Kaydedildi'); ciz();
});
$('#frmHareket').querySelector('[data-sil]').onclick = async () => {
  const id = $('#frmHareket').dataset.id;
  if (!id || !confirm('Bu hareket silinsin mi?')) return;
  await sil('hareketler', id); $('#dlgHareket').close(); toast('Silindi'); ciz();
};

/* ---------- VÜCUT (fotoğraf) ---------- */
let acikUrller = [];
function urlBirak() { acikUrller.forEach(u => URL.revokeObjectURL(u)); acikUrller = []; }
function url(blob) { const u = URL.createObjectURL(blob); acikUrller.push(u); return u; }

async function cizVucut() {
  urlBirak();
  const tum = (await hepsi('fotolar')).sort((a, b) => b.tarih.localeCompare(a.tarih) || b.sira - a.sira);
  const kutu = $('#listeVucut');
  if (!tum.length) {
    kutu.innerHTML = `<div class="bos"><p>Henüz fotoğraf yok.</p><p class="kucuk">Her hafta aynı ışıkta, aynı pozda bir fotoğraf ekle. Sağ alttaki <b>+</b> ile başla.</p></div>`;
    return;
  }
  let html = '';
  const kilolu = tum.filter(f => f.kilo != null);
  if (kilolu.length >= 2) {
    const son = kilolu[0], ilk = kilolu[kilolu.length - 1], fark = son.kilo - ilk.kilo;
    html += `<div class="ozet ust">Başlangıç ${fmt(ilk.kilo)} kg → Son ${fmt(son.kilo)} kg <b>(${fark > 0 ? '+' : ''}${fmt(fark)} kg)</b></div>`;
  }
  const gruplar = new Map();
  for (const f of tum) { const k = haftaBasi(f.tarih); if (!gruplar.has(k)) gruplar.set(k, []); gruplar.get(k).push(f); }
  for (const [k, liste] of gruplar) {
    html += `<div class="grup">${esc(haftaYazi(k))}</div><div class="izgara">` +
      liste.map(f => `<button class="foto" data-id="${f.id}"><img src="${url(f.kucuk || f.foto)}" alt=""><span>${esc(kisaTarih(f.tarih))}${f.poz ? ' · ' + esc(f.poz) : ''}${f.kilo != null ? '<br>' + fmt(f.kilo) + ' kg' : ''}</span></button>`).join('') +
      '</div>';
  }
  kutu.innerHTML = html;
  kutu.querySelectorAll('.foto').forEach(b => b.onclick = () => fotoGoster(tum.find(f => f.id === b.dataset.id)));
}

let goruntuUrl = null, goruntuKayit = null;
function fotoGoster(f) {
  goruntuKayit = f;
  if (goruntuUrl) URL.revokeObjectURL(goruntuUrl);
  goruntuUrl = URL.createObjectURL(f.foto);
  $('#goruntuResim').src = goruntuUrl;
  $('#goruntuBilgi').innerHTML = `<b>${esc(uzunTarih(f.tarih))}</b>${f.poz ? ' · ' + esc(f.poz) : ''}${f.kilo != null ? ' · ' + fmt(f.kilo) + ' kg' : ''}${f.not ? `<div class="not">${esc(f.not)}</div>` : ''}`;
  ac($('#dlgGoruntu'));
}
$('#goruntuSil').onclick = async () => {
  if (!goruntuKayit || !confirm('Bu fotoğraf silinsin mi?')) return;
  await sil('fotolar', goruntuKayit.id); $('#dlgGoruntu').close(); toast('Silindi'); ciz();
};
$('#goruntuDuzenle').onclick = () => { const f = goruntuKayit; $('#dlgGoruntu').close(); fotoFormu(f); };

function resimYukle(dosya) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(dosya), i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); res(i); };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Fotoğraf okunamadı (biçim desteklenmiyor olabilir)')); };
    i.src = u;
  });
}
function kucult(img, enUzun, kalite) {
  const o = Math.min(1, enUzun / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Fotoğraf sıkıştırılamadı')), 'image/jpeg', kalite));
}

let onizlemeUrl = null;
function fotoFormu(f) {
  const frm = $('#frmFoto'), e = frm.elements;
  frm.reset(); frm.dataset.id = f ? f.id : '';
  $('#fotoBaslik').textContent = f ? 'Fotoğrafı düzenle' : 'Vücut fotoğrafı ekle';
  e.tarih.value = f ? f.tarih : bugun();
  e.kilo.value = f && f.kilo != null ? f.kilo : '';
  e.poz.value = f ? (f.poz || '') : '';
  e.not.value = f ? (f.not || '') : '';
  if (onizlemeUrl) { URL.revokeObjectURL(onizlemeUrl); onizlemeUrl = null; }
  const img = $('#fotoOnizleme');
  if (f) { onizlemeUrl = URL.createObjectURL(f.kucuk || f.foto); img.src = onizlemeUrl; img.hidden = false; $('#fotoSecYazi').hidden = true; }
  else { img.hidden = true; img.removeAttribute('src'); $('#fotoSecYazi').hidden = false; }
  ac($('#dlgFoto'));
}
$('#frmFoto').elements.dosya.addEventListener('change', ev => {
  const d = ev.target.files[0]; if (!d) return;
  if (onizlemeUrl) URL.revokeObjectURL(onizlemeUrl);
  onizlemeUrl = URL.createObjectURL(d);
  const img = $('#fotoOnizleme'); img.src = onizlemeUrl; img.hidden = false; $('#fotoSecYazi').hidden = true;
});
$('#frmFoto').addEventListener('submit', async ev => {
  ev.preventDefault();
  const frm = ev.target, e = frm.elements, btn = frm.querySelector('[type=submit]');
  const id = frm.dataset.id, dosya = e.dosya.files[0];
  const eski = id ? (await hepsi('fotolar')).find(x => x.id === id) : null;
  if (!dosya && !eski) { toast('Önce bir fotoğraf seç'); return; }
  btn.disabled = true; btn.textContent = 'Kaydediliyor…';
  try {
    let foto = eski && eski.foto, kucuk = eski && eski.kucuk;
    if (dosya) { const img = await resimYukle(dosya); foto = await kucult(img, 1600, 0.85); kucuk = await kucult(img, 420, 0.75); }
    await kaydet('fotolar', { id: id || yeniId(), sira: eski ? eski.sira : Date.now(), tarih: e.tarih.value || bugun(), kilo: sayi(e.kilo.value), poz: e.poz.value, not: e.not.value.trim(), foto, kucuk });
    $('#dlgFoto').close(); toast('Fotoğraf kaydedildi'); ciz();
  } catch (x) { hata(x); }
  finally { btn.disabled = false; btn.textContent = 'Kaydet'; }
});

/* ---------- BESLENME ---------- */
$('#frmOgun').elements.ogun.innerHTML = OGUNLER.map(o => `<option>${esc(o)}</option>`).join('');

async function cizBeslenme() {
  const gunluk = (await hepsi('ogunler')).filter(o => o.tarih === durum.gun)
    .sort((a, b) => OGUNLER.indexOf(a.ogun) - OGUNLER.indexOf(b.ogun) || (a.saat || '').localeCompare(b.saat || '') || a.sira - b.sira);
  const kutu = $('#listeBeslenme');
  if (!gunluk.length) {
    kutu.innerHTML = `<div class="bos"><p>Bu gün için öğün yok.</p><p class="kucuk">Sağ alttaki <b>+</b> ile yediğini yaz.</p></div>`;
    return;
  }
  let kal = 0, pro = 0, kalVar = false, proVar = false, html = '', son = null;
  for (const o of gunluk) {
    if (o.kalori != null) { kal += o.kalori; kalVar = true; }
    if (o.protein != null) { pro += o.protein; proVar = true; }
    if (o.ogun !== son) { html += `<div class="grup">${esc(o.ogun)}</div>`; son = o.ogun; }
    const ek = [o.kalori != null ? `<b>${fmt(o.kalori)}</b> kcal` : '', o.protein != null ? `<b>${fmt(o.protein)}</b> g protein` : ''].filter(Boolean).join(' · ');
    html += `<div class="kart" data-id="${o.id}"><div class="govde"><div class="not" style="color:var(--yazi);font-size:16px;margin:0">${esc(o.yemek)}</div>${ek ? `<div class="detay">${ek}</div>` : ''}</div>${o.saat ? `<div class="saat">${esc(o.saat)}</div>` : ''}</div>`;
  }
  const ozet = [kalVar ? `${fmt(kal)} kcal` : '', proVar ? `${fmt(pro)} g protein` : ''].filter(Boolean).join(' · ');
  kutu.innerHTML = (ozet ? `<div class="ozet ust">Günlük toplam: <b>${ozet}</b></div>` : '') + html;
  kutu.querySelectorAll('.kart').forEach(k => k.onclick = () => ogunFormu(gunluk.find(o => o.id === k.dataset.id)));
}

function ogunTahmin() {
  const s = new Date().getHours();
  return s < 11 ? 'Kahvaltı' : s < 15 ? 'Öğle' : s < 18 ? 'Ara öğün (öğleden sonra)' : s < 22 ? 'Akşam' : 'Gece';
}
function ogunFormu(o) {
  const f = $('#frmOgun'), e = f.elements;
  f.reset(); f.dataset.id = o ? o.id : '';
  $('#ogunBaslik').textContent = o ? 'Öğünü düzenle' : 'Öğün ekle';
  f.querySelector('[data-sil]').hidden = !o;
  if (o) { e.ogun.value = o.ogun; e.saat.value = o.saat || ''; e.yemek.value = o.yemek; e.kalori.value = o.kalori ?? ''; e.protein.value = o.protein ?? ''; }
  else {
    e.ogun.value = ogunTahmin();
    if (durum.gun === bugun()) { const d = new Date(); e.saat.value = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  }
  ac($('#dlgOgun'));
}
$('#frmOgun').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target, e = f.elements, id = f.dataset.id;
  const eski = id ? (await hepsi('ogunler')).find(x => x.id === id) : null;
  await kaydet('ogunler', {
    id: id || yeniId(), tarih: eski ? eski.tarih : durum.gun, sira: eski ? eski.sira : Date.now(),
    ogun: e.ogun.value, saat: e.saat.value, yemek: e.yemek.value.trim(), kalori: sayi(e.kalori.value), protein: sayi(e.protein.value)
  });
  $('#dlgOgun').close(); toast('Kaydedildi'); ciz();
});
$('#frmOgun').querySelector('[data-sil]').onclick = async () => {
  const id = $('#frmOgun').dataset.id;
  if (!id || !confirm('Bu öğün silinsin mi?')) return;
  await sil('ogunler', id); $('#dlgOgun').close(); toast('Silindi'); ciz();
};

/* ---------- YEDEK ---------- */
const blobVeri = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
const veriBlob = async s => (await fetch(s)).blob();

async function ayarAc() {
  const [h, f, o] = await Promise.all(DEPOLAR.map(hepsi));
  const son = localStorage.getItem('sonYedek');
  let boyut = '';
  try { if (navigator.storage && navigator.storage.estimate) { const t = await navigator.storage.estimate(); boyut = ` · Kullanılan alan ≈ ${fmt(t.usage / 1048576)} MB`; } } catch (x) { }
  let kalici = '';
  try { if (navigator.storage && navigator.storage.persisted) kalici = (await navigator.storage.persisted()) ? '<br>Kalıcı depolama: açık ✓' : '<br>Kalıcı depolama: tarayıcı izin vermedi (uygulamayı ana ekrana ekle, yedek almayı ihmal etme)'; } catch (x) { }
  $('#ayarBilgi').innerHTML = `${h.length} hareket · ${f.length} fotoğraf · ${o.length} öğün${boyut}<br>Son yedek: <b>${son ? new Date(son).toLocaleString('tr-TR') : 'hiç alınmadı'}</b>${kalici}`;
  ac($('#dlgAyar'));
}

$('#btnYedekAl').onclick = async () => {
  const btn = $('#btnYedekAl'); btn.disabled = true; btn.textContent = 'Hazırlanıyor…';
  try {
    const veri = { uygulama: 'spor-takip', surum: 1, olusturma: new Date().toISOString(), hareketler: await hepsi('hareketler'), ogunler: await hepsi('ogunler'), fotolar: [] };
    for (const f of await hepsi('fotolar')) veri.fotolar.push({ ...f, foto: f.foto ? await blobVeri(f.foto) : null, kucuk: f.kucuk ? await blobVeri(f.kucuk) : null });
    const ad = `spor-yedek-${bugun()}.json`;
    const dosya = new File([JSON.stringify(veri)], ad, { type: 'application/json' });
    let paylasildi = false;
    if (navigator.canShare && navigator.canShare({ files: [dosya] })) {
      try { await navigator.share({ files: [dosya], title: 'Spor Takip yedeği' }); paylasildi = true; }
      catch (x) { if (x.name === 'AbortError') return; }
    }
    if (!paylasildi) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(dosya); a.download = ad;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    }
    localStorage.setItem('sonYedek', new Date().toISOString());
    toast('Yedek hazır: ' + ad); ayarAc();
  } catch (x) { hata(x); }
  finally { btn.disabled = false; btn.textContent = '⬇ Yedek al'; }
};

$('#yedekDosya').addEventListener('change', async ev => {
  const d = ev.target.files[0]; ev.target.value = ''; if (!d) return;
  try {
    const v = JSON.parse(await d.text());
    if (v.uygulama !== 'spor-takip') throw new Error('Bu dosya Spor Takip yedeği değil');
    const n = (v.hareketler || []).length, m = (v.ogunler || []).length, p = (v.fotolar || []).length;
    if (!confirm(`Yedekte ${n} hareket, ${m} öğün, ${p} fotoğraf var.\nMevcut kayıtlar korunur, aynı kayıtlar yedekteki haliyle güncellenir. Devam?`)) return;
    for (const h of v.hareketler || []) await kaydet('hareketler', h);
    for (const o of v.ogunler || []) await kaydet('ogunler', o);
    for (const f of v.fotolar || []) await kaydet('fotolar', { ...f, foto: f.foto ? await veriBlob(f.foto) : null, kucuk: f.kucuk ? await veriBlob(f.kucuk) : null });
    toast('Yedek yüklendi'); ayarAc(); ciz();
  } catch (x) { hata(x); }
});

/* ---------- Olaylar ve başlangıç ---------- */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => sekmeAc(b.dataset.sekme));
document.querySelectorAll('#gunnav [data-gun]').forEach(b => b.onclick = () => { durum.gun = gunKaydir(durum.gun, Number(b.dataset.gun)); ciz(); });
$('#gunTarih').addEventListener('change', e => { if (e.target.value) { durum.gun = e.target.value; ciz(); } });
document.querySelectorAll('[data-kapat]').forEach(b => b.onclick = () => b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => {
  if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); // yalnız karartılmış alana dokununca kapat
}));
$('#btnAyar').onclick = () => ayarAc().catch(hata);
$('#fab').onclick = () => {
  if (durum.sekme === 'antrenman') hareketFormu().catch(hata);
  else if (durum.sekme === 'vucut') fotoFormu();
  else ogunFormu();
};

(async () => {
  try {
    await dbAc();
    sekmeAc('antrenman');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  } catch (e) { hata(e); $('#listeAntrenman').innerHTML = '<div class="bos">Veritabanı açılamadı. Gizli sekmede olabilirsin.</div>'; }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
})();
