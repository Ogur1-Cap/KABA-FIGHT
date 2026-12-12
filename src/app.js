const DEFAULT = {
  name: 'raph', heightCm: 176, age: 26, sex: 'M',
  startDate: '2026-11-19', startWeight: 77.5, targetMorning: 74.5, fwTarget: 75.3,
  competitionDate: '2026-12-11', category: 75, trainingDays: [2, 4],
  kcalTrain: 2050, kcalRest: 1800, protein: 155, fat: 55, tdee0: 2400
};
// Aliments courants, valeurs pour 100 g (moyennes approximatives inspirées de la table Ciqual) + portion type
const FOODS = [
  ['Riz blanc cuit', 130, 2.7, 28, 0.3, 150], ['Pâtes cuites', 150, 5.2, 30, 0.9, 180], ['Pommes de terre cuites', 80, 2, 17, 0.1, 200],
  ['Semoule cuite', 115, 3.8, 23, 0.4, 150], ['Pain blanc (baguette)', 270, 9, 55, 1.2, 50], ['Pain complet', 240, 9, 44, 3, 50],
  ['Flocons d’avoine', 370, 13, 59, 7, 50], ['Lentilles cuites', 115, 9, 17, 0.5, 150], ['Blanc de poulet cuit', 150, 31, 0, 3, 150],
  ['Steak haché 5 % cuit', 160, 26, 0, 6, 125], ['Bœuf (steak) cuit', 170, 28, 0, 6, 150], ['Saumon cuit', 200, 24, 0, 11, 130],
  ['Thon au naturel', 115, 26, 0, 1, 100], ['Cabillaud cuit', 100, 22, 0, 1, 150], ['Jambon blanc', 115, 20, 1, 3.5, 40],
  ['Œuf (1 œuf = 55 g)', 140, 12.5, 0.5, 10, 55], ['Bacon (filet fumé)', 130, 20, 1, 5, 30], ['Lard fumé (tranche)', 300, 15, 0.5, 27, 20],
  ['Fromage blanc 0 %', 50, 7.5, 4, 0.2, 150], ['Skyr nature', 60, 10, 4, 0.2, 150], ['Yaourt nature', 60, 4.5, 5.5, 2, 125],
  ['Lait demi-écrémé', 46, 3.3, 4.8, 1.6, 250], ['Emmental', 380, 28, 0, 29, 30], ['Banane', 90, 1.1, 20, 0.3, 120],
  ['Pomme', 54, 0.3, 12, 0.2, 150], ['Orange', 47, 0.9, 9, 0.2, 150], ['Jus d’orange', 45, 0.7, 10, 0.1, 200],
  ['Compote sans sucre ajouté', 60, 0.3, 13, 0.2, 100], ['Haricots verts cuits', 30, 2, 4, 0.2, 150], ['Brocolis cuits', 30, 2.5, 3, 0.4, 150],
  ['Carottes', 35, 0.8, 6, 0.3, 100], ['Salade, tomates', 20, 1, 3, 0.2, 100], ['Huile d’olive (1 c. à s. = 10 g)', 900, 0, 0, 100, 10],
  ['Beurre', 745, 0.7, 0.6, 82, 10], ['Amandes', 600, 25, 7, 50, 25], ['Chocolat noir 70 %', 570, 8, 33, 42, 20],
  ['Pizza', 260, 11, 30, 10, 300], ['Kebab (sandwich)', 230, 12, 22, 10, 350], ['Burger (fast-food)', 260, 13, 26, 11, 220]
];
const $ = id => document.getElementById(id);
const gramsOf = n => { const m = /\(\s*(\d+(?:[.,]\d+)?)\s*g\s*\)/i.exec(String(n || '')); return m ? parseFloat(m[1].replace(',', '.')) : ''; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fr = (x, d = 0) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const today = () => dstr(new Date());
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const fdate = s => { const d = parse(s); return JOURS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1); };
const nowHM = () => { const d = new Date(); return pad(d.getHours()) + 'h' + pad(d.getMinutes()); };
function toast(t) { const el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => el.style.display = 'none', 2600); }

/* ---------- stockage local (cache hors ligne + file d'attente) ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('kaba.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('kaba.' + k, JSON.stringify(v)); } catch {} }
};
const S = { p: { ...DEFAULT }, days: {}, adj: [], recipes: [], claude: [], pending: LS.get('pending', []) || [], cfg: LS.get('cfg', null), outbox: LS.get('outbox', []), syncing: false, lastSync: null };
(function loadCache() { const c = LS.get('cache', null); if (c) { S.p = { ...DEFAULT, ...c.profile }; S.days = c.days || {}; S.adj = c.adj || []; S.recipes = c.recipes || []; S.claude = c.claude || []; S.lastSync = c.at; } })();

function applyLocal(op) {
  const d = op.date && (S.days[op.date] || (S.days[op.date] = { date: op.date, meals: [] }));
  if (op.action === 'setWeight') d.weight = op.weight;
  else if (op.action === 'setType') d.type = op.type;
  else if (op.action === 'addMeal') { const m = op.meal, dd = S.days[m.date] || (S.days[m.date] = { date: m.date, meals: [] }); if (!dd.meals.some(x => x.id === m.id)) dd.meals.push(m); }
  else if (op.action === 'delMeal') { for (const k in S.days) S.days[k].meals = (S.days[k].meals || []).filter(m => m.id !== op.id); }
  else if (op.action === 'setProfile') S.p = { ...S.p, ...op.profile };
  else if (op.action === 'addAdjust') S.adj = [op.adjust, ...S.adj];
  else if (op.action === 'setRecipe') S.recipes = [...S.recipes.filter(r => r.id !== op.recipe.id), op.recipe];
  else if (op.action === 'delRecipe') S.recipes = S.recipes.filter(r => r.id !== op.id);
}
function saveCache() { LS.set('cache', { profile: S.p, days: S.days, adj: S.adj, recipes: S.recipes, claude: S.claude, at: S.lastSync }); }
function push(op) {
  applyLocal(op); S.outbox.push(op); LS.set('outbox', S.outbox); saveCache(); renderAll(); sync();
  if (op.action === 'setWeight') setTimeout(autoAdjust, 0);
}
function setData(data) {
  S.p = { ...DEFAULT, ...data.profile }; S.days = data.days || {}; S.adj = (data.adj || []).slice().reverse();
  // Si le script Google est ancien, il ne renvoie pas le statut des recettes : on garde celui du téléphone
  const prev = new Map(S.recipes.map(r => [r.id, r]));
  S.recipes = (data.recipes || []).map(r => ('status' in r) ? r : { ...r, status: (prev.get(r.id) || {}).status || 'en cours', eaten: (prev.get(r.id) || {}).eaten || 0 });
  if (Array.isArray(data.claude)) S.claude = data.claude;
  for (const op of S.outbox) applyLocal(op);
  S.lastSync = data.at; saveCache(); renderAll(); autoAdjust();
}
async function sync() {
  if (!S.cfg || S.syncing) return;
  S.syncing = true; renderSync();
  try {
    let r;
    if (S.outbox.length) {
      const sent = S.outbox.slice();
      r = await fetch(S.cfg.url, { method: 'POST', body: JSON.stringify({ token: S.cfg.token, ops: sent }) }).then(x => x.json());
      if (r.ok) { S.outbox = S.outbox.slice(sent.length); LS.set('outbox', S.outbox); }
    } else {
      r = await fetch(S.cfg.url + '?token=' + encodeURIComponent(S.cfg.token) + '&t=' + Date.now()).then(x => x.json());
    }
    sync.ok = !!r.ok;
    if (r.ok) { setData(r.data); $('status').textContent = ''; }
    else $('status').textContent = r.error === 'cle' ? 'Code de connexion refusé : vérifie-le dans Réglages.' : 'Erreur du Google Sheet : ' + r.error;
  } catch (e) {
    sync.ok = false;
    $('status').textContent = navigator.onLine ? 'Synchronisation impossible pour l’instant. Tes saisies sont gardées et partiront plus tard.' : 'Hors connexion : tes saisies partiront au retour du réseau.';
  } finally { S.syncing = false; renderSync(); if (S.outbox.length && navigator.onLine && !sync.retry) { sync.retry = setTimeout(() => { sync.retry = null; sync(); }, sync.ok ? 300 : 15000); } }
}
function renderSync() {
  const n = S.outbox.length;
  $('sync').textContent = !S.cfg ? 'Non connecté à ton Google Sheet' : S.syncing ? 'Synchronisation…' : n ? n + ' saisie(s) en attente' : S.lastSync ? 'Synchronisé à ' + new Date(S.lastSync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
}
function connect(code) {
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
    if (!o.u || !o.t || !/^https:\/\/script\.google(usercontent)?\.com\//.test(o.u)) throw 0;
    S.cfg = { url: o.u, token: o.t }; LS.set('cfg', S.cfg); toast('Connecté à ton Google Sheet'); renderAll(); sync(); return true;
  } catch { toast('Code de connexion invalide'); return false; }
}

/* ---------- rendu ---------- */
function renderHeader() {
  const p = S.p, t = today(), left = diffDays(t, p.competitionDate);
  $('cdN').textContent = left > 0 ? 'J-' + left : left === 0 ? 'JOUR J' : 'FINI';
  $('cdL').textContent = left > 0 ? 'avant la pesée' : left === 0 ? 'pesée cet après-midi' : 'compétition passée';
  $('hsub').textContent = 'Objectif ' + fr(p.targetMorning, 1) + ' kg le matin du ' + fdate(p.competitionDate);
  renderSync();
}
let lastRemoved = null;
function renderToday() {
  const p = S.p, t = viewDay(), day = S.days[t] || { meals: [] };
  const tg = targetFor(p, t, S.days), tot = totals(day), train = isTrain(p, t, S.days);
  const back = diffDays(t, today());
  $('todayTitle').innerHTML = '<button class="ghost nav" id="dayPrev" aria-label="Jour précédent"' + (back >= 7 ? ' disabled' : '') + '>‹</button><span>' + (back === 0 ? 'Aujourd’hui' : back === 1 ? 'Hier' : back === 2 ? 'Avant-hier' : 'Le') + ', ' + fdate(t) + '</span>' + (back ? '<button class="ghost nav" id="dayNext" aria-label="Jour suivant">›</button>' : '');
  $('pastBanner').hidden = !back;
  $('pastBanner').innerHTML = back ? 'Tu complètes <b>' + dayLabel(t) + '</b> : les repas ajoutés ou modifiés ici iront sur ce jour. <button class="x" id="dayToday">Revenir à aujourd’hui</button>' : '';
  $('dayPrev').onclick = () => { S.view = addDays(t, -1); renderToday(); };
  if ($('dayNext')) $('dayNext').onclick = () => { S.view = addDays(t, 1); renderToday(); };
  if ($('dayToday')) $('dayToday').onclick = () => { S.view = null; renderToday(); };
  const sick = isSick(S.days, t);
  $('typeBtn').innerHTML = sick ? '<span class="chip sick">🤒 Malade</span>' : train ? '<span class="chip box">Jour boxe</span>' : '<span class="chip">Jour repos</span>';
  $('typeBtn').setAttribute('aria-label', 'Changer le type de journée');
  const rem = tg.kcal - tot.kcal, ratio = clamp(tot.kcal / tg.kcal, 0, 1);
  $('ringV').style.strokeDashoffset = 326.7 * (1 - ratio);
  $('ringV').style.stroke = rem < 0 ? 'var(--glove)' : 'var(--mat)';
  $('ringN').textContent = fr(Math.abs(Math.round(rem)));
  $('ringL').textContent = rem < 0 ? 'kcal au-dessus' : 'kcal restantes';
  $('ringSub').textContent = fr(tot.kcal) + ' / ' + fr(tg.kcal) + ' kcal';
  const bar = (cls, lab, v, g) => '<div class="bar ' + cls + '"><div class="t"><span>' + lab + '</span><span>' + fr(v) + ' / ' + fr(g) + ' g</span></div><div class="tr"><i style="width:' + Math.round(clamp(v / g, 0, 1) * 100) + '%"></i></div></div>';
  $('macroBars').innerHTML = bar('p', 'Protéines', tot.p, tg.p) + bar('', 'Glucides', tot.c, tg.c) + bar('f', 'Lipides', tot.f, tg.f);
  if (sick) {
    $('ringV').style.strokeDashoffset = 326.7; $('ringN').textContent = fr(tot.kcal); $('ringL').textContent = 'kcal notées';
    $('ringSub').textContent = 'Pas d’objectif aujourd’hui';
    $('macroBars').innerHTML = '<div class="sickbox"><b>Mode malade</b><p>Pas d’objectif ni de déficit : récupère. Noter tes repas est facultatif, ils ne comptent pas dans tes calculs, et tes pesées d’aujourd’hui et des 2 jours suivants sont mises de côté.</p><ul><li>Bois souvent, par petites gorgées : eau, bouillon salé, soluté de réhydratation (pharmacie).</li><li>Mange léger et souvent : riz blanc, pâtes, pommes de terre, banane, compote, carottes cuites, poulet, jambon blanc, œuf dur.</li><li>Évite gras, frit, alcool, caféine, boissons énergisantes, crudités, lait.</li><li>Pas de boxe avant 24 h sans symptômes. Consulte si tu ne gardes pas l’eau, vertiges, forte fièvre, ou plus de 3 jours.</li></ul><button class="x" id="sickOff">Je suis guéri</button></div>';
    $('sickOff').onclick = () => { push({ action: 'setType', date: t, type: (S.p.trainingDays || []).includes(parse(t).getDay()) ? 'boxe' : 'repos' }); toast('Mode malade désactivé pour ' + dayLabel(t)); };
  }
  renderClaudeNote();
  const cur = current(p, S.days, t), plan = planWeight(p, t, S.days);
  if (typeof day.weight === 'number' && !renderToday.edit) {
    const gap = cur.est - plan;
    $('weighBox').innerHTML = '<div class="weigh"><span class="big">' + fr(day.weight, 1) + ' kg</span><button class="x" id="wEdit">modifier</button></div>' +
      '<p class="mute" style="margin:6px 0 0">Poids lissé ' + fr(cur.est, 1) + ' kg · trajectoire ' + fr(plan, 1) + ' kg · ' +
      (Math.abs(gap) < 0.15 ? 'pile dans les temps' : gap < 0 ? fr(-gap, 1) + ' kg d’avance' : fr(gap, 1) + ' kg de retard') +
      ' · reste ' + fr(Math.max(0, cur.est - p.targetMorning), 1) + ' kg</p>' + verdictHtml(weighVerdict(p, S.days, t));
    $('wEdit').onclick = () => { renderToday.edit = true; renderToday(); };
  } else {
    $('weighBox').innerHTML = '<form class="weigh" id="wForm"><input id="wIn" type="number" step="0.1" min="40" max="150" inputmode="decimal" placeholder="Ex. 76,3" style="flex:1 1 140px" value="' + (typeof day.weight === 'number' ? day.weight : '') + '"><button type="submit">Enregistrer</button></form><p class="mute" style="margin:6px 0 0">Le matin, à jeun, après être allé aux toilettes, toujours sur la même balance.</p>';
    $('wForm').onsubmit = e => {
      e.preventDefault(); const v = parseFloat(String($('wIn').value).replace(',', '.'));
      if (!(v > 40 && v < 150)) { toast('Poids invalide'); return; }
      renderToday.edit = false; push({ action: 'setWeight', date: t, weight: Math.round(v * 10) / 10 }); toast('Pesée enregistrée');
    };
  }
  const meals = day.meals || [];
  const editForm = m => '<div class="meal" style="display:block"><label>Nom</label><input data-ef="name" value="' + esc(m.name) + '"><label style="margin-top:6px">Mangé</label><select data-ef="date">' + dayOptions(t) + '</select><div class="grid4" style="margin-top:6px">' +
    [['kcal', 'Kcal'], ['p', 'Prot.'], ['c', 'Gluc.'], ['f', 'Lip.']].map(([k, l]) => '<div><label>' + l + '</label><input data-ef="' + k + '" type="number" inputmode="decimal" value="' + (+m[k] || 0) + '"></div>').join('') +
    '</div><div class="qty"><label>Tu en as mangé moins ou plus ? Les valeurs se recalculent seules.' + (gramsOf(m.name) ? '' : ' Quantité notée inconnue : indique-la d\u2019abord, ou utilise ¼ ½ ×2.') + '</label><div class="qrow"><span>Noté</span><input data-eq="from" type="number" inputmode="decimal" value="' + gramsOf(m.name) + '" placeholder="?"><span>g → mangé</span><input data-eq="to" type="number" inputmode="decimal" placeholder="ex. 50"><span>g</span></div>' +
    '<div class="qrow chips"><button type="button" class="x" data-eqf="0.25">¼</button><button type="button" class="x" data-eqf="0.5">½</button><button type="button" class="x" data-eqf="0.75">¾</button><button type="button" class="x" data-eqf="1.5">×1,5</button><button type="button" class="x" data-eqf="2">×2</button></div></div>' +
    '<div class="btns" style="margin-top:8px"><button data-esave="' + esc(m.id) + '">Enregistrer</button><button class="ghost" data-ecancel="1">Annuler</button></div></div>';
  $('mealList').innerHTML = meals.length ? (renderToday.group ? groupPanel(meals) : '') + meals.map(m => m.id === renderToday.editing ? editForm(m) : '<div class="meal' + (renderToday.group && renderToday.group.has(m.id) ? ' picked' : '') + '" data-mid="' + esc(m.id) + '">' + (meals.length > 1 ? '<span class="grip" data-grip="' + esc(m.id) + '" aria-label="Glisser sur un autre aliment pour former un plat">⋮⋮</span>' : '') + '<div>' + esc(m.name) + '<small>' + esc(m.at || '') + ' · P ' + fr(m.p) + ' · G ' + fr(m.c) + ' · L ' + fr(m.f) + (m.src === 'claude' ? ' · ajouté par Claude' : m.src === 'photo' ? ' · photo' : m.src === 'recette' ? ' · recette Jow' : '') + '</small></div><div class="k">' + fr(m.kcal) + ' kcal</div><div class="acts">' + (renderToday.group ? '<button class="x" data-gpick="' + esc(m.id) + '">' + (renderToday.group.has(m.id) ? '✓ dans le plat' : '+ ajouter au plat') + '</button>' :
      (groupsLS()[m.id] ? '<button class="x" data-ungroup="' + esc(m.id) + '">dégrouper</button>' : '') + '<button class="x" data-edit="' + esc(m.id) + '">modifier</button><button class="x" data-del="' + esc(m.id) + '">supprimer</button>') + '</div></div>').join('') +
      (meals.length > 1 && !renderToday.group ? '<p class="mute" style="font-size:13px;margin:8px 0 0">Astuce : glisse un aliment par sa poignée ⋮⋮ sur un autre pour en faire un plat, ou <button class="x" id="groupStart" style="padding:0;min-height:0">choisis-les ici</button>.</p>' : '')
    : '<p class="mute">Rien pour l’instant. Ajoute ton repas, ou envoie une photo à Claude.</p>';
  for (const b of $('mealList').querySelectorAll('[data-edit]')) b.onclick = () => { renderToday.edit = renderToday.edit; renderToday.editing = b.dataset.edit; renderToday(); };
  const em = meals.find(x => x.id === renderToday.editing);
  if (em) {
    const L = $('mealList'), q = k => L.querySelector('[data-eq="' + k + '"]'), nb = x => parseFloat(String(x).replace(',', '.'));
    const scale = r => { if (!(r > 0)) return; for (const k of ['kcal', 'p', 'c', 'f']) L.querySelector('[data-ef="' + k + '"]').value = Math.round((+em[k] || 0) * r);
      const g = Math.round(nb(q('from').value) * r), n = L.querySelector('[data-ef="name"]');
      if (g > 0) n.value = /\(\s*\d+(?:[.,]\d+)?\s*g\s*\)/i.test(em.name) ? em.name.replace(/\(\s*\d+(?:[.,]\d+)?\s*g\s*\)/i, '(' + g + ' g)') : em.name + ' (' + g + ' g)'; };
    q('to').oninput = q('from').oninput = () => { const a = nb(q('from').value), b = nb(q('to').value); if (a > 0 && b > 0) scale(b / a); };
    for (const b of L.querySelectorAll('[data-eqf]')) b.onclick = () => { const r = +b.dataset.eqf, a = nb(q('from').value); if (a > 0) q('to').value = Math.round(a * r); scale(r); };
  }
  wireGroup(meals, t);
  for (const b of $('mealList').querySelectorAll('[data-ecancel]')) b.onclick = () => { renderToday.editing = null; renderToday(); };
  for (const b of $('mealList').querySelectorAll('[data-esave]')) b.onclick = () => {
    const m = meals.find(x => x.id === b.dataset.esave); if (!m) return;
    const v = k => $('mealList').querySelector('[data-ef="' + k + '"]').value;
    const num = k => Math.max(0, Math.round(parseFloat(String(v(k)).replace(',', '.')) || 0));
    const nd = v('date') || t, upd = { ...m, date: nd, at: nd === t ? m.at : (m.at || ''), name: v('name').trim() || m.name, kcal: num('kcal'), p: num('p'), c: num('c'), f: num('f') };
    renderToday.editing = null;
    push({ action: 'delMeal', id: m.id }); push({ action: 'addMeal', meal: upd });
    toast(nd === t ? 'Repas modifié' : 'Repas déplacé ' + dayLabel(nd));
  };
  for (const b of $('mealList').querySelectorAll('[data-del]')) b.onclick = () => {
    const m = meals.find(x => x.id === b.dataset.del); if (!m) return;
    push({ action: 'delMeal', id: m.id }); lastRemoved = { ...m, date: t };
    const el = $('toast'); el.innerHTML = 'Repas supprimé · <button class="x" id="undo" style="color:inherit">annuler</button>'; el.style.display = 'block';
    clearTimeout(toast.h); toast.h = setTimeout(() => el.style.display = 'none', 5000);
    $('undo').onclick = () => { if (lastRemoved) { push({ action: 'addMeal', meal: { ...lastRemoved, id: 'm' + Date.now() } }); lastRemoved = null; el.style.display = 'none'; } };
  };
  const fs = fwStart(p), c = p.competitionDate;
  let fw = '';
  if (t >= addDays(fs, -3) && t < fs) fw = '<div class="card"><h2>Semaine du combat dans ' + diffDays(t, fs) + ' j</h2><p class="mute" style="margin:0">À partir du ' + fdate(fs) + ', l’appli passe en mode final. Prévois des courses pauvres en fibres : riz blanc, pâtes blanches, pain blanc, viandes et poissons maigres, œufs, compotes.</p></div>';
  else if (t >= fs && t < c) fw = '<div class="card banner"><h2>Semaine du combat</h2><ul class="check" style="margin:0;padding-left:18px">' +
    (t >= addDays(c, -3) ? '<li><b>Pauvre en fibres (moins de 10 g/jour)</b> : pas de légumes crus, de légumineuses, de céréales complètes ni de fruits secs.</li>' : '<li>Encore normal aujourd’hui. Les fibres baissent à partir du ' + fdate(addDays(c, -3)) + '.</li>') +
    '<li>Moins de sel : pas de plats industriels, de charcuterie ni de sauces.</li><li>Bois normalement. Aucune déshydratation sans ton coach.</li><li>Pèse-toi chaque matin pour savoir où tu en es.</li></ul></div>';
  else if (t === c) fw = '<div class="card banner"><h2>Jour J</h2><ul class="check" style="margin:0;padding-left:18px"><li>Pèse-toi en te levant : vise ' + fr(p.targetMorning, 1) + ' kg ou moins.</li><li>Petit déjeuner léger, pauvre en fibres, et petites gorgées d’eau jusqu’à la pesée.</li><li>Pèse-toi chez toi avant de partir.</li><li>Après la pesée : boisson de réhydratation, puis glucides rapides et faciles à digérer, peu de fibres.</li></ul></div>';
  $('fwBanner').innerHTML = fw;
}
function renderChart() {
  const p = S.p, t = today(), s = $('chart'), box = $('chartBox');
  const end = p.competitionDate > t ? p.competitionDate : t;
  const ser = trendSeries(p, S.days, t);
  const W = box.clientWidth, H = box.clientHeight; if (!W) return;
  const n = diffDays(p.startDate, end);
  const ws = ser.flatMap(r => [r.w, r.trend]).filter(v => v != null).concat([startPoint(p, S.days).w, p.targetMorning, p.category]);
  const lo = Math.floor(Math.min(...ws) - 0.5), hi = Math.ceil(Math.max(...ws) + 0.5);
  const L = 38, R = 10, T = 12, B = 26;
  const x = d => L + (W - L - R) * diffDays(p.startDate, d) / Math.max(1, n);
  const y = v => T + (H - T - B) * (hi - v) / (hi - lo);
  let g = '';
  for (let v = lo; v <= hi; v++) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="11" fill="var(--mute)">' + v + '</text>';
  g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(p.category) + '" y2="' + y(p.category) + '" stroke="var(--glove)" stroke-dasharray="2 4"/><text x="' + (W - R) + '" y="' + (y(p.category) - 4) + '" text-anchor="end" font-size="11" fill="var(--glove)">catégorie ' + p.category + ' kg</text>';
  const step = W < 520 ? 7 : 3;
  for (let i = 0; i <= n; i += step) { const d = addDays(p.startDate, i), pd = parse(d); g += '<text x="' + x(d) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="var(--mute)">' + pd.getDate() + '/' + (pd.getMonth() + 1) + '</text>'; }
  const planPts = []; for (let i = 0; i <= n; i++) { const d = addDays(p.startDate, i); planPts.push(x(d) + ',' + y(planWeight(p, d, S.days))); }
  g += '<polyline points="' + planPts.join(' ') + '" fill="none" stroke="var(--silver)" stroke-width="2" stroke-dasharray="6 5"/>';
  g += ser.filter(r => r.w != null).map(r => '<circle cx="' + x(r.date) + '" cy="' + y(r.w) + '" r="3.5" fill="' + (r.sick ? 'none" stroke="var(--mute)' : 'var(--mute)') + '"/>').join('');
  const tr = ser.filter(r => r.trend != null).map(r => x(r.date) + ',' + y(r.trend));
  if (tr.length > 1) g += '<polyline points="' + tr.join(' ') + '" fill="none" stroke="var(--mat)" stroke-width="3" stroke-linejoin="round"/>';
  g += '<line x1="' + x(t) + '" x2="' + x(t) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="var(--mute)" stroke-dasharray="2 3"/>';
  s.setAttribute('viewBox', '0 0 ' + W + ' ' + H); s.innerHTML = g;
}
function renderCourbe() {
  const p = S.p, t = today(), cur = current(p, S.days, t), ser = cur.ser;
  const lost = startPoint(p, S.days).w - cur.est, plan = planWeight(p, t, S.days), gap = cur.est - plan;
  $('trendTitle').textContent = lost > 0.05 ? fr(lost, 1) + ' kg de perdus depuis le ' + fdate(p.startDate) : 'Ta tendance';
  $('trendSub').textContent = 'Poids lissé ' + fr(cur.est, 1) + ' kg, trajectoire ' + fr(plan, 1) + ' kg : ' + (Math.abs(gap) < 0.15 ? 'tu es dans les temps.' : gap < 0 ? 'tu as ' + fr(-gap, 1) + ' kg d’avance.' : 'tu as ' + fr(gap, 1) + ' kg de retard.');
  renderChart();
  const rows = ser.slice().reverse().filter(r => r.w != null || (S.days[r.date] && (S.days[r.date].meals || []).length));
  $('histT').innerHTML = '<tr><th>Jour</th><th>Poids</th><th>Lissé</th><th>Kcal</th><th>Prot.</th></tr>' + (rows.length ? rows.map(r => { const tt = totals(S.days[r.date]); return '<tr><td>' + fdate(r.date) + (isSick(S.days, r.date) ? ' 🤒' : isTrain(p, r.date, S.days) ? ' 🥊' : '') + '</td><td>' + (r.w != null ? (r.sick ? '<span class="mute">(' + fr(r.w, 1) + ')</span>' : fr(r.w, 1)) : '–') + '</td><td>' + fr(r.trend, 2) + '</td><td>' + (tt.kcal ? fr(tt.kcal) : '–') + '</td><td>' + (tt.p ? fr(tt.p) : '–') + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="mute">Tes pesées et tes repas apparaîtront ici.</td></tr>');
}
function renderCoach() {
  const p = S.p, t = today(), pr = proposal(p, S.days, t);
  const same = Math.abs(pr.train - p.kcalTrain) < 50 && Math.abs(pr.rest - p.kcalRest) < 50;
  const nW = Object.keys(S.days).filter(k => k >= p.startDate && typeof S.days[k].weight === 'number').length;
  const past = t >= fwStart(p);
  $('weekCard').innerHTML = '<h2>Bilan et ajustement</h2>' +
    '<div class="grid2"><div><label>Dépense estimée</label><b class="num" style="font-size:28px">' + fr(pr.tdee.value) + '</b> kcal<div class="mute">' + (pr.tdee.source === 'formule' ? 'Calcul de base (pas encore assez de données : ' + pr.tdee.n + '/4 jours notés).' : 'D’après tes ' + pr.tdee.n + ' derniers jours notés.') + '</div></div>' +
    (pr.mode === 'maintien' ? '<div><label>Rythme visé</label><b class="num" style="font-size:28px">MAINTIEN</b><div class="mute">Tendance ' + fr(pr.trend, 1) + ' kg, objectif ' + fr(p.fwTarget, 1) + ' kg le ' + fdate(fwStart(p)) + ' atteint.</div></div></div>' : '<div><label>Rythme visé</label><b class="num" style="font-size:28px">' + fr(pr.rate, 2) + '</b> kg/sem.<div class="mute">Pour atteindre ' + fr(p.fwTarget, 1) + ' kg de poids lissé le ' + fdate(fwStart(p)) + '.</div></div></div>') +
    (past ? '<p class="mute">Semaine du combat : on ne change plus les calories, on suit la checklist.</p>' :
     nW < 4 ? '<p class="mute" style="margin:12px 0 0">Ajustement automatique dès 4 pesées (' + nW + '/4). D’ici là, garde ' + fr(p.kcalTrain) + ' kcal les jours de boxe et ' + fr(p.kcalRest) + ' kcal les jours de repos.</p>' :
      '<p style="margin:12px 0 6px">' + (pr.mode === 'maintien' ? '<b style="color:var(--mat)">Mode maintien</b> : objectif atteint, tu manges à ta dépense pour rester autour de 75 kg. ' : '<b style="color:var(--mat)">Mode perte</b>. ') +
      'Calcul du jour : <b>' + fr(pr.train) + ' kcal</b> boxe, <b>' + fr(pr.rest) + ' kcal</b> repos <span class="mute">(actuel : ' + fr(p.kcalTrain) + ' / ' + fr(p.kcalRest) + ')</span>.</p>' +
      (same ? '<p class="mute" style="margin:0">Tes objectifs sont à jour.</p>' : '<p class="mute" style="margin:0 0 8px">Les objectifs s’ajustent tout seuls (écart d’au moins 100 kcal, au plus une fois tous les 3 jours)' + (S.adj[0] && S.adj[0].date > addDays(t, -3) ? ' : prochain ajustement possible ' + fdate(addDays(S.adj[0].date, 3)) : '') + '.</p><div class="btns"><button id="adjOk">Appliquer maintenant</button></div>'));
  if ($('adjOk')) {
    $('adjOk').onclick = () => {
      push({ action: 'addAdjust', adjust: { date: t, oldTrain: p.kcalTrain, oldRest: p.kcalRest, train: pr.train, rest: pr.rest, tdee: pr.tdee.value, source: pr.tdee.source } });
      push({ action: 'setProfile', profile: { kcalTrain: pr.train, kcalRest: pr.rest } });
      toast('Objectifs mis à jour');
    };
  }
}
function renderReglages() {
  const p = S.p;
  $('connState').textContent = S.cfg ? 'Connecté. Tes données sont enregistrées dans ton Google Sheet « KABA Fight – Données ».' : 'Pas encore connecté : colle le code que Claude t’a donné.';
  if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest('#setForm')) {
    $('sTrain').value = p.kcalTrain; $('sRest').value = p.kcalRest; $('sProt').value = p.protein; $('sFat').value = p.fat; $('sTarget').value = p.targetMorning; $('sComp').value = p.competitionDate;
    $('sDays').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => '<button type="button" class="' + ((p.trainingDays || []).includes(d) ? '' : 'ghost') + '" data-d="' + d + '" aria-pressed="' + (p.trainingDays || []).includes(d) + '">' + JOURS[d] + '</button>').join('');
    for (const b of $('sDays').querySelectorAll('button')) b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.className = on ? '' : 'ghost'; };
  }
  // Planning : jour de boxe habituel ou exceptionnel (onglet Jours, colonne Type)
  let ph = '';
  for (let i = 0; i < 14; i++) {
    const d = addDays(today(), i), tr = isTrain(p, d, S.days), def = (p.trainingDays || []).includes(parse(d).getDay());
    const extra = tr !== def, sk = isSick(S.days, d);
    ph += '<button type="button" data-plan="' + d + '" class="' + (sk ? 'sick' : tr ? 'boxe' : '') + (extra && !sk ? ' extra' : '') + '" aria-pressed="' + tr + '"><span>' + (i === 0 ? 'Auj.' : i === 1 ? 'Demain' : fdate(d)) + '</span><b>' + (sk ? '🤒 Malade' : tr ? '🥊 Boxe' : 'Repos') + '</b>' + (extra && !sk ? '<span style="font-size:11px">' + (tr ? 'exceptionnelle' : 'annulée') + '</span>' : '') + '</button>';
  }
  $('planDays').innerHTML = ph;
  for (const b of $('planDays').querySelectorAll('[data-plan]')) b.onclick = () => {
    const d = b.dataset.plan, tr = isTrain(S.p, d, S.days);
    if (isSick(S.days, d)) { const def = (S.p.trainingDays || []).includes(parse(d).getDay()) ? 'boxe' : 'repos'; push({ action: 'setType', date: d, type: def }); toast('Mode malade retiré ' + dayLabel(d)); return; }
    push({ action: 'setType', date: d, type: tr ? 'repos' : 'boxe' });
    toast((tr ? 'Repos' : 'Séance de boxe') + ' ' + dayLabel(d) + ' : objectif ' + fr(tr ? S.p.kcalRest : S.p.kcalTrain) + ' kcal');
  };
  $('adjList').innerHTML = S.adj.length ? S.adj.map(a => '<div>' + fdate(a.date) + ' : ' + fr(a.oldTrain) + '/' + fr(a.oldRest) + ' → <b style="color:var(--ink)">' + fr(a.train) + '/' + fr(a.rest) + '</b> kcal (dépense ' + fr(a.tdee) + ')</div>').join('') : 'Aucun ajustement pour l’instant.';
}
function renderAll() { renderHeader(); renderToday(); renderCourbe(); renderCoach(); renderRecettes(); renderReglages(); if ($('chatLog')) renderChat(); }

/* ---------- navigation ---------- */
const VIEWS = ['today', 'courbe', 'coach', 'recettes', 'reglages'];
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith('connect=')) { connect(h.slice(8)); history.replaceState(null, '', location.pathname + '#reglages'); }
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
  for (const x of VIEWS) $('v-' + x).classList.toggle('on', x === v);
  for (const a of document.querySelectorAll('nav a')) a.classList.toggle('on', a.dataset.v === v);
  if (v === 'courbe') renderChart();
}
addEventListener('hashchange', route);
const ro = new ResizeObserver(() => renderChart()); ro.observe($('chartBox'));

/* ---------- réglages ---------- */
$('connForm').onsubmit = e => { e.preventDefault(); if (connect($('connIn').value)) $('connIn').value = ''; };
$('syncBtn').onclick = () => { if (!S.cfg) toast('Connecte d’abord ton Google Sheet'); else sync(); };
$('setForm').onsubmit = e => {
  e.preventDefault();
  const num = (id, d) => { const v = parseFloat(String($(id).value).replace(',', '.')); return isFinite(v) ? v : d; };
  const days = [...$('sDays').querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => +b.dataset.d);
  const prof = { kcalTrain: Math.round(num('sTrain', S.p.kcalTrain)), kcalRest: Math.round(num('sRest', S.p.kcalRest)), protein: Math.round(num('sProt', S.p.protein)), fat: Math.round(num('sFat', S.p.fat)), targetMorning: num('sTarget', S.p.targetMorning), competitionDate: $('sComp').value || S.p.competitionDate, trainingDays: days };
  document.activeElement.blur(); push({ action: 'setProfile', profile: prof }); toast('Objectifs enregistrés');
};
// Type de la journée : boxe → repos → malade → boxe
$('typeBtn').onclick = () => {
  const t = viewDay(), nx = isSick(S.days, t) ? 'boxe' : isTrain(S.p, t, S.days) ? 'repos' : 'malade';
  push({ action: 'setType', date: t, type: nx });
  toast(nx === 'malade' ? 'Mode malade : pas d’objectif, pesées et repas hors calculs' : nx === 'boxe' ? 'Jour de boxe' : 'Jour de repos');
};

/* ---------- regrouper des aliments en un plat ---------- */
const groupsLS = () => LS.get('groups', {}) || {};
// Nom de plat « intelligent » : base (pâtes, riz…) + garnitures reconnues, sinon liste des aliments
const DISH_BASES = [[/spaghetti|tagliatelle|penne|fusilli|linguine|macaroni|coquillette|farfalle|p[âa]tes?\b/i, 'Pâtes'], [/gnocchi/i, 'Gnocchis'], [/raviol/i, 'Ravioles'], [/\briz\b|risotto/i, 'Riz'], [/semoule|couscous/i, 'Semoule'], [/quinoa/i, 'Quinoa'], [/boulgour/i, 'Boulgour'], [/pommes? de terre|patate|pur[ée]e/i, 'Pommes de terre'], [/frites/i, 'Frites'], [/wrap|tortilla/i, 'Wrap'], [/burger/i, 'Burger'], [/pizza/i, 'Pizza'], [/\bpain\b|baguette|toast|sandwich/i, 'Sandwich'], [/salade|laitue|roquette|m[âa]che/i, 'Salade'], [/omelette|[œoe]ufs?\b/i, 'Omelette'], [/porridge|flocons d.avoine|avoine/i, 'Porridge'], [/skyr|fromage blanc|yaourt/i, 'Bol']];
const DISH_TOPS = [[/pesto/i, 'au pesto'], [/carbonara/i, 'à la carbonara'], [/bolo/i, 'à la bolognaise'], [/sauce tomate|coulis|tomate/i, 'à la tomate'], [/poulet|dinde/i, 'au poulet'], [/thon/i, 'au thon'], [/saumon/i, 'au saumon'], [/jambon/i, 'au jambon'], [/lardon|bacon|\blard\b/i, 'aux lardons'], [/b[œoe]uf|steak|hach[ée]/i, 'au bœuf'], [/chorizo/i, 'au chorizo'], [/crevette/i, 'aux crevettes'], [/champignon/i, 'aux champignons'], [/cr[èe]me/i, 'à la crème'], [/curry/i, 'au curry'], [/parmesan|grana|parmigiano/i, 'au parmesan'], [/mozza/i, 'à la mozzarella'], [/ch[èe]vre/i, 'au chèvre'], [/emmental|gruy[èe]re|comt[ée]|cheddar|raclette|fromage/i, 'au fromage'], [/[œoe]ufs?\b/i, 'à l’œuf'], [/l[ée]gume|ratatouille|courgette|brocoli|[ée]pinard|poivron/i, 'aux légumes'], [/banane/i, 'à la banane'], [/miel/i, 'au miel'], [/fruits? rouges|myrtille|fraise|framboise/i, 'aux fruits rouges'], [/whey|prot[ée]ine/i, 'protéiné']];
function dishName(names) {
  const clean = n => String(n).replace(/\s*\([^)]*\)/g, '').trim();
  const all = names.map(clean).join(' | ');
  const base = DISH_BASES.find(([re]) => re.test(all));
  const tops = [];
  for (const [re, lab] of DISH_TOPS) if (re.test(all) && !tops.includes(lab) && !(base && base[1] === 'Omelette' && lab === 'à l’œuf') && !(lab === 'au fromage' && tops.includes('au parmesan'))) tops.push(lab);
  if (!base && !tops.length) return names.map(clean).join(' + ');
  let n = base ? base[1] : clean(names[0]);
  const t = tops.slice(0, 2).map((x, i) => i === 0 ? x : x.replace(/^(au|à la|à l’|aux)\s*/, ''));
  if (t.length) n += ' ' + t[0] + (t[1] ? ' et ' + t[1] : '');
  return n.charAt(0).toUpperCase() + n.slice(1);
}
function groupPanel(meals) {
  const g = meals.filter(m => renderToday.group.has(m.id)), sum = k => g.reduce((a, m) => a + (+m[k] || 0), 0);
  if (!renderToday.groupNameTouched) renderToday.groupName = g.length ? dishName(g.map(m => m.name)) : '';
  return '<div class="grp" id="grpPanel"><b>Composer un plat</b><p class="mute" style="margin:4px 0 8px;font-size:13px">' + (g.length < 2 ? 'Choisis au moins 2 aliments (« + ajouter au plat », ou glisse-les ici).' : g.length + ' aliments · ' + fr(sum('kcal')) + ' kcal · P ' + fr(sum('p')) + ' · G ' + fr(sum('c')) + ' · L ' + fr(sum('f'))) + '</p>' +
    '<label for="grpName">Nom du plat (proposé automatiquement, modifiable)</label><input id="grpName" value="' + esc(renderToday.groupName || '') + '">' +
    '<div class="btns" style="margin-top:8px"><button id="grpOk"' + (g.length < 2 ? ' disabled' : '') + '>Créer le plat</button><button class="ghost" id="grpCancel">Annuler</button></div></div>';
}
function makeDish(meals, t) {
  const g = meals.filter(m => renderToday.group.has(m.id)); if (g.length < 2) return;
  const sum = k => Math.round(g.reduce((a, m) => a + (+m[k] || 0), 0));
  const name = ($('grpName').value || '').trim() || dishName(g.map(m => m.name));
  const ats = g.map(m => m.at).filter(Boolean).sort();
  const dish = { id: 'm' + Date.now(), date: t, at: ats[0] || '', name: name, kcal: sum('kcal'), p: sum('p'), c: sum('c'), f: sum('f'), src: 'appli' };
  const gs = groupsLS(); gs[dish.id] = g.map(m => ({ ...m, date: t })); LS.set('groups', gs);
  renderToday.group = null; renderToday.groupNameTouched = false;
  for (const m of g) push({ action: 'delMeal', id: m.id });
  push({ action: 'addMeal', meal: dish });
  toast('Plat créé : ' + name);
}
function wireGroup(meals, t) {
  const L = $('mealList'), R = () => renderToday();
  if ($('groupStart')) $('groupStart').onclick = () => { renderToday.group = new Set(); renderToday.groupNameTouched = false; R(); };
  for (const b of L.querySelectorAll('[data-gpick]')) b.onclick = () => { const g = renderToday.group, id = b.dataset.gpick; g.has(id) ? g.delete(id) : g.add(id); R(); };
  if ($('grpName')) $('grpName').oninput = e => { renderToday.groupName = e.target.value; renderToday.groupNameTouched = true; };
  if ($('grpCancel')) $('grpCancel').onclick = () => { renderToday.group = null; renderToday.groupNameTouched = false; R(); };
  if ($('grpOk')) $('grpOk').onclick = () => makeDish(meals, t);
  for (const b of L.querySelectorAll('[data-ungroup]')) b.onclick = () => {
    const gs = groupsLS(), parts = gs[b.dataset.ungroup]; if (!parts) return;
    push({ action: 'delMeal', id: b.dataset.ungroup });
    parts.forEach((m, i) => push({ action: 'addMeal', meal: { ...m, id: 'm' + (Date.now() + i), date: t } }));
    delete gs[b.dataset.ungroup]; LS.set('groups', gs); toast('Plat dégroupé');
  };
  // Glisser-déposer (doigt ou souris) par la poignée ⋮⋮
  for (const h of L.querySelectorAll('[data-grip]')) h.onpointerdown = e => {
    e.preventDefault();
    const row = h.closest('.meal'), id = h.dataset.grip, y0 = e.clientY, x0 = e.clientX;
    row.classList.add('dragging'); try { h.setPointerCapture(e.pointerId); } catch (_) {}
    let over = null;
    // cible = le plat en cours ou l'aliment situé à la hauteur du doigt (peu importe la position horizontale)
    const find = (x, y) => [$('grpPanel'), ...L.querySelectorAll('.meal[data-mid]')].find(el => el && el !== row && (r => y >= r.top && y <= r.bottom)(el.getBoundingClientRect())) || null;
    h.onpointermove = ev => {
      row.style.transform = 'translate(' + Math.round((ev.clientX - x0) * 0.3) + 'px,' + Math.round(ev.clientY - y0) + 'px)';
      const o = find(ev.clientX, ev.clientY), ok = o && o !== row ? o : null;
      if (over !== ok) { if (over) over.classList.remove('dropok'); over = ok; if (over) over.classList.add('dropok'); }
    };
    const end = () => {
      h.onpointermove = h.onpointerup = h.onpointercancel = null;
      row.classList.remove('dragging'); row.style.transform = '';
      if (!over) return;
      over.classList.remove('dropok');
      const tid = over.id === 'grpPanel' ? null : over.dataset.mid;
      if (!renderToday.group) { renderToday.group = new Set(); renderToday.groupNameTouched = false; }
      renderToday.group.add(id); if (tid) renderToday.group.add(tid);
      if (navigator.vibrate) navigator.vibrate(15);
      R();
    };
    h.onpointerup = end; h.onpointercancel = end;
  };
}
/* ---------- verdict de pesée, mot de Claude, ajustement automatique ---------- */
function verdictHtml(v) {
  if (!v) return '';
  return '<div class="verdict ' + v.tone + '"><b>' + esc(v.title) + '</b>' + v.lines.map(l => '<p>' + esc(l) + '</p>').join('') +
    (v.advice.length ? '<ul>' + v.advice.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul>' : '') + '</div>';
}
function renderClaudeNote() {
  const n = (S.claude || []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at))).pop();
  const box = $('claudeNote'); if (!box) return;
  if (!n || !n.text || n.date < addDays(today(), -1)) { box.innerHTML = ''; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = '<h2>Le mot de Claude <span class="mute" style="font-weight:400;font-size:13px">· ' + (n.date === today() ? 'aujourd’hui' : 'hier') + (n.time ? ' ' + esc(n.time) : '') + '</span></h2><div class="note">' + esc(n.text) + '</div>';
}
// Ajuste seul les objectifs (perte ou maintien) dès qu'il y a assez de pesées, au plus une fois tous les 3 jours
function autoAdjust() {
  const p = S.p, t = today();
  if (!S.cfg || t >= fwStart(p)) return;
  const nW = Object.keys(S.days).filter(k => k >= p.startDate && typeof S.days[k].weight === 'number').length;
  if (nW < 4) return;
  if (sickNear(S.days, t, 6)) return; // pas d'ajustement pendant une maladie ni les 6 jours suivants (poids faussé par l'eau)
  const last = S.adj[0];
  if (last && last.date > addDays(t, -3)) return;
  const pr = proposal(p, S.days, t);
  if (Math.abs(pr.train - p.kcalTrain) < 100 && Math.abs(pr.rest - p.kcalRest) < 100) return;
  // garde-fou : au plus ±200 kcal par ajustement automatique (le 06/12 : +650 d'un coup à cause de la gastro)
  const step = x => clamp(x, -200, 200);
  pr.train = r50(p.kcalTrain + step(pr.train - p.kcalTrain)); pr.rest = r50(p.kcalRest + step(pr.rest - p.kcalRest));
  push({ action: 'addAdjust', adjust: { date: t, oldTrain: p.kcalTrain, oldRest: p.kcalRest, train: pr.train, rest: pr.rest, tdee: pr.tdee.value, source: 'auto ' + pr.mode + ' (' + pr.tdee.source + ')' } });
  push({ action: 'setProfile', profile: { kcalTrain: pr.train, kcalRest: pr.rest } });
  setTimeout(() => toast((pr.mode === 'maintien' ? 'Mode maintien : ' : 'Objectifs ajustés : ') + fr(pr.train) + ' kcal boxe / ' + fr(pr.rest) + ' kcal repos'), 2800);
}
/* ---------- coach intégré (Gemini via le Google Sheet) ---------- */
function context() {
  const p = S.p, t = today(), cur = current(p, S.days, t), pr = proposal(p, S.days, t), tg = targetFor(p, t, S.days), tt = totals(S.days[t]);
  const last = cur.ser.slice(-14).map(r => { const x = totals(S.days[r.date]); return r.date + ' : poids ' + (r.w ?? '-') + ', ' + Math.round(x.kcal) + ' kcal, ' + Math.round(x.p) + ' g prot., ' + (isSick(S.days, r.date) ? 'MALADE (poids et repas hors calculs)' : isTrain(p, r.date, S.days) ? 'boxe' : 'repos'); }).join('\n');
  const meals = ((S.days[t] || {}).meals || []).map(m => m.name + ' ' + m.kcal + ' kcal ' + m.p + ' g prot.').join(' ; ') || 'rien noté';
  const recs = S.recipes.filter(r => r.status !== 'archivée').map(r => { const x = partOf(r); return r.name + ' : ' + left(r) + ' part(s) restante(s) de ' + x.kcal + ' kcal / ' + x.p + ' g prot.'; }).join('\n') || 'aucune';
  const sickNote = isSick(S.days, t) ? 'ATTENTION : raph est MALADE aujourd’hui (mode malade de l’appli, par exemple gastro). Pas d’objectif calorique ni de déficit : priorité à l’hydratation (eau, bouillon, soluté de réhydratation orale), aliments simples et faciles à digérer en petites quantités, pas de boxe avant 24 h sans symptômes ; conseille un médecin si signes de déshydratation, forte fièvre, sang ou plus de 3 jours. Ne parle pas de perte de poids aujourd’hui.\n' : sickSkip(S.days, t) ? 'raph sort d’une maladie (1-2 jours) : reprise alimentaire progressive, poids actuel faussé par l’eau, pas de déficit agressif.\n' : '';
  return sickNote + 'Aujourd’hui ' + t + ' (' + (isSick(S.days, t) ? 'malade' : isTrain(p, t, S.days) ? 'jour de boxe' : 'jour de repos') + '), ' + (diffDays(t, p.competitionDate) >= 0 ? 'pesée de compétition le ' + p.competitionDate + ' (J-' + diffDays(t, p.competitionDate) + '), objectif ' + p.targetMorning + ' kg le matin, catégorie ' + p.category + ' kg.\n' : 'compétition PASSÉE (pesée le ' + p.competitionDate + ', catégorie ' + p.category + ' kg) : phase de récupération, plus aucun objectif de perte de poids ni de pesée à préparer. Conseille de manger au moins à sa dépense, des glucides et des protéines pour récupérer ; ne propose ni déficit, ni jeûne, ni coupe d’eau.\n') +
    'Profil : homme 26 ans, 1,76 m, boxe mardi 20-22h et jeudi 20h30-22h, travail assis.\nPoids lissé ' + cur.est.toFixed(1) + ' kg (départ réel ' + startPoint(p, S.days).w + ' kg, moyenne des premières pesées).\n' +
    'Objectifs : ' + p.kcalTrain + ' kcal jour boxe / ' + p.kcalRest + ' kcal repos, ' + p.protein + ' g protéines, ' + p.fat + ' g lipides. Dépense estimée ' + pr.tdee.value + ' kcal (' + pr.tdee.source + ').\n' +
    'Aujourd’hui : ' + Math.round(tt.kcal) + '/' + tg.kcal + ' kcal, ' + Math.round(tt.p) + '/' + tg.p + ' g protéines. Reste : ' + Math.max(0, tg.kcal - Math.round(tt.kcal)) + ' kcal et ' + Math.max(0, tg.p - Math.round(tt.p)) + ' g protéines. Repas : ' + meals + '\n' +
    'Recettes Jow en cours (valeurs exactes d’UNE part déjà calculées : ne les recalcule pas, additionne-les et vérifie que ta proposition ne dépasse pas le reste en kcal) :\n' + recs + '\n14 derniers jours :\n' + last;
}
S.chat = LS.get('chat', []);
function renderChat() {
  $('chatLog').innerHTML = S.chat.length ? S.chat.slice(-20).map(m => '<div class="msg ' + (m.role === 'user' ? 'user' : 'assistant') + '">' + esc(m.text) + '</div>').join('')
    : '<p class="mute">Pas encore de question. Exemples : « Qu’est-ce que je mange ce soir avec ce qu’il me reste ? », « Je suis en avance ou en retard ? »</p>';
}
$('chatSend').onclick = async () => {
  const q = $('chatIn').value.trim(); if (!q) return;
  if (!S.cfg) { toast('Connecte d’abord ton Google Sheet'); return; }
  if (!navigator.onLine) { toast('Le coach demande une connexion'); return; }
  S.chat.push({ role: 'user', text: q }); $('chatIn').value = ''; renderChat();
  const wait = document.createElement('div'); wait.className = 'msg assistant'; wait.textContent = '…'; $('chatLog').appendChild(wait);
  $('chatSend').disabled = true;
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 90000);
    const r = await fetch(S.cfg.url, { method: 'POST', signal: ctl.signal, body: JSON.stringify({ token: S.cfg.token, action: 'chat', context: context(), history: S.chat.slice(-12) }) }).then(x => x.json()).finally(() => clearTimeout(tm));
    if (r.ok) S.chat.push({ role: 'assistant', text: r.answer });
    else { S.chat.pop(); $('chatIn').value = q; toast(/action inconnue/.test(r.error) ? 'Script Google pas à jour pour le coach' : /gemini 5|gemini lent/.test(r.error) ? 'Gemini est saturé, réessaie dans un moment' : r.error === 'quota' ? 'Limite gratuite atteinte, réessaie dans une minute' : 'Erreur : ' + r.error); }
  } catch (e) { S.chat.pop(); $('chatIn').value = q; toast(e && e.name === 'AbortError' ? 'Gemini met trop de temps, réessaie plus tard' : 'Pas de réponse du Google Sheet'); }
  finally { S.chat = S.chat.slice(-40); LS.set('chat', S.chat); $('chatSend').disabled = false; renderChat(); }
};
/* ---------- lien vers la discussion Claude ---------- */
const CLAUDE_DEFAULT = 'https://claude.ai/code/session_01UEcwpY45cjoMyqvk3D7UUN';
const claudeUrl = () => LS.get('claudeUrl', CLAUDE_DEFAULT) || CLAUDE_DEFAULT;
$('claudeUrl').value = claudeUrl();
$('claudeSave').onclick = () => { const u = $('claudeUrl').value.trim(); if (!/^https:\/\/claude\.ai\//.test(u)) { toast('Colle un lien qui commence par https://claude.ai/'); return; } LS.set('claudeUrl', u); toast('Lien enregistré'); };
$('claudeOpen').onclick = () => window.open(claudeUrl(), '_blank');
$('claudeCopy').onclick = async () => {
  let txt = '';
  try { txt = 'Point KABA Fight :\n' + context(); } catch (e) { txt = 'Point KABA Fight : (données pas encore synchronisées)'; }
  try { await navigator.clipboard.writeText(txt); toast('Point copié : colle-le dans la discussion'); }
  catch (e) { toast('Copie impossible, ouvre simplement Claude'); }
  setTimeout(() => window.open(claudeUrl(), '_blank'), 400);
};
$('chatClear').onclick = () => { S.chat = []; LS.set('chat', S.chat); renderChat(); };

/* ---------- ajout de repas ---------- */
let basket = [];
function openSheet() { $('mealDay').innerHTML = dayOptions(viewDay()); $('sheet').classList.add('on'); setMode('aliments'); basket = []; $('foodQ').value = ''; renderFoods(); renderBasket(); }
function closeSheet() { $('sheet').classList.remove('on'); }
function setMode(m) {
  for (const b of $('shTabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.m === m);
  $('mAliments').hidden = m !== 'aliments'; $('mRecents').hidden = m !== 'recents'; $('mManuel').hidden = m !== 'manuel'; $('mPhoto').hidden = m !== 'photo';
  if (m === 'recents') renderRecents();
}
$('addMealBtn').onclick = openSheet; $('quickMeal').onclick = openSheet;
$('quickWeigh').onclick = () => { const b = $('weighBox'); b.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => { if ($('wIn')) $('wIn').focus(); else if ($('wEdit')) $('wEdit').click(); }, 350); }; $('shClose').onclick = closeSheet;
$('sheet').onclick = e => { if (e.target === $('sheet')) closeSheet(); };
for (const b of $('shTabs').querySelectorAll('button')) b.onclick = () => setMode(b.dataset.m);
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function renderFoods() {
  const q = norm($('foodQ').value.trim());
  const list = FOODS.map((f, i) => [f, i]).filter(([f]) => !q || norm(f[0]).includes(q));
  $('foodList').innerHTML = list.length ? list.map(([f, i]) => '<button class="food" data-f="' + i + '"><span>' + esc(f[0]) + '</span><small>' + f[1] + ' kcal/100 g</small></button>').join('') : '<p class="mute">Pas trouvé : utilise l’onglet Manuel.</p>';
  for (const b of $('foodList').querySelectorAll('[data-f]')) b.onclick = () => { const f = FOODS[+b.dataset.f]; basket.push({ f, g: f[5] }); renderBasket(); };
}
$('foodQ').oninput = renderFoods;
const per = (f, g) => ({ kcal: f[1] * g / 100, p: f[2] * g / 100, c: f[3] * g / 100, f: f[4] * g / 100 });
function renderBasket() {
  if (!basket.length) { $('basket').innerHTML = '<p class="mute" style="margin-top:10px">Touche un aliment pour l’ajouter, puis ajuste les grammes.</p>'; return; }
  const t = basket.reduce((a, b) => { const x = per(b.f, b.g); a.kcal += x.kcal; a.p += x.p; a.c += x.c; a.f += x.f; return a; }, { kcal: 0, p: 0, c: 0, f: 0 });
  $('basket').innerHTML = '<div class="card" style="margin-top:12px"><h2>Ton repas</h2>' + basket.map((b, k) => '<div class="it"><span>' + esc(b.f[0]) + '</span><input type="number" inputmode="numeric" data-k="' + k + '" value="' + b.g + '" aria-label="Grammes"><span style="text-align:right">' + fr(per(b.f, b.g).kcal) + ' kcal</span><button class="x" data-rm="' + k + '" aria-label="Retirer">✕</button></div>').join('') +
    '<p style="margin:10px 0"><b>' + fr(t.kcal) + ' kcal</b> · P ' + fr(t.p) + ' g · G ' + fr(t.c) + ' g · L ' + fr(t.f) + ' g</p><div class="btns"><button id="bSave">Enregistrer ce repas</button></div></div>';
  for (const i of $('basket').querySelectorAll('[data-k]')) i.onchange = () => { basket[+i.dataset.k].g = Math.max(0, +i.value || 0); renderBasket(); };
  for (const b of $('basket').querySelectorAll('[data-rm]')) b.onclick = () => { basket.splice(+b.dataset.rm, 1); renderBasket(); };
  $('bSave').onclick = () => addMeal({ name: basket.map(b => b.f[0].replace(/ \(.*\)/, '')).join(', '), kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f), src: 'appli' });
}
function renderRecents() {
  const seen = new Map();
  for (const k of Object.keys(S.days).sort().reverse()) for (const m of (S.days[k].meals || [])) if (!seen.has(m.name)) seen.set(m.name, m);
  const list = [...seen.values()].slice(0, 25);
  $('recentList').innerHTML = list.length ? list.map((m, i) => '<button class="food" data-r="' + i + '"><span>' + esc(m.name) + '</span><small>' + fr(m.kcal) + ' kcal</small></button>').join('') : '<p class="mute">Tes repas déjà notés apparaîtront ici pour les ajouter en un geste.</p>';
  for (const b of $('recentList').querySelectorAll('[data-r]')) b.onclick = () => { const m = list[+b.dataset.r]; addMeal({ name: m.name, kcal: m.kcal, p: m.p, c: m.c, f: m.f, src: 'appli' }); };
}
let manMode = 'total';
function manValues() {
  const q = +$('manQty').value || 0, k = manMode === '100' ? q / 100 : 1;
  return { kcal: Math.round((+$('manK').value || 0) * k), p: Math.round((+$('manP').value || 0) * k), c: Math.round((+$('manC').value || 0) * k), f: Math.round((+$('manF').value || 0) * k), q };
}
function renderMan() {
  for (const b of $('manMode').querySelectorAll('button')) b.classList.toggle('on', b.dataset.mm === manMode);
  $('manQtyBox').hidden = manMode !== '100';
  $('manHint').textContent = manMode === '100' ? 'Recopie les valeurs « pour 100 g » de l\u2019étiquette, puis la quantité mangée.' : 'Recopie les valeurs de ta portion.';
  const v = manValues();
  $('manCalc').innerHTML = manMode === '100' && v.q && +$('manK').value ? 'Pour ' + fr(v.q) + ' g : <b>' + fr(v.kcal) + ' kcal</b> · P ' + fr(v.p) + ' g · G ' + fr(v.c) + ' g · L ' + fr(v.f) + ' g' : '';
}
for (const b of $('manMode').querySelectorAll('button')) b.onclick = () => { manMode = b.dataset.mm; renderMan(); };
for (const id of ['manQty', 'manK', 'manP', 'manC', 'manF']) $(id).oninput = renderMan;
$('manSave').onclick = () => {
  const name = $('manName').value.trim() || 'Repas', v = manValues();
  if (!v.kcal) { toast(manMode === '100' && !v.q ? 'Indique la quantité mangée' : 'Indique au moins les calories'); return; }
  addMeal({ name: manMode === '100' ? name + ' (' + fr(v.q) + ' g)' : name, kcal: v.kcal, p: v.p, c: v.c, f: v.f, src: 'appli' });
  for (const id of ['manName', 'manQty', 'manK', 'manP', 'manC', 'manF']) $(id).value = '';
  renderMan();
};
function addMeal(m, date) {
  const d = date || ($('mealDay') && $('sheet').classList.contains('on') ? $('mealDay').value : today());
  const meal = { id: 'm' + Date.now() + Math.floor(Math.random() * 100), date: d, at: d === today() ? nowHM() : '', ...m };
  push({ action: 'addMeal', meal }); closeSheet(); toast(meal.name + ' : ' + fr(meal.kcal) + ' kcal ajoutées ' + dayLabel(d));
}

/* ---------- analyse photo (Gemini via le Google Sheet) ---------- */
let photoB64 = null, draft = null;
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.8));
    }; img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}
async function onPhoto(input) {
  const f = input.files[0]; if (!f) return;
  try { const url = await shrink(f); photoB64 = url.split(',')[1]; $('photoPrev').src = url; $('photoPrev').hidden = false; }
  catch { toast('Photo illisible, essaie une autre'); }
  input.value = '';
}
$('camIn').onchange = () => onPhoto($('camIn'));
$('photoIn').onchange = () => onPhoto($('photoIn'));
$('anaBtn').onclick = async () => {
  const note = $('photoNote').value.trim();
  if (!photoB64 && !note) { toast('Prends une photo ou décris ton repas'); return; }
  if (!S.cfg) { toast('Connecte d’abord ton Google Sheet'); return; }
  if (!navigator.onLine) { toast('L’analyse demande une connexion'); return; }
  $('anaBtn').disabled = true; $('anaBtn').textContent = 'Analyse en cours…'; $('anaOut').innerHTML = '';
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 90000);
    const ask1 = () => fetch(S.cfg.url, { method: 'POST', signal: ctl.signal, body: JSON.stringify({ token: S.cfg.token, action: 'analyze', image: photoB64, note }) }).then(x => x.json());
    // « Failed to fetch » (réseau mobile qui décroche) : erreur immédiate, on relance une fois toute seule après 2 s
    const ask = () => ask1().catch(async e => { if (!e || e.name !== 'TypeError' || ctl.signal.aborted) throw e; $('anaOut').innerHTML = '<p class="mute">Connexion perdue, je relance…</p>'; await new Promise(ok => setTimeout(ok, 2000)); const r = await ask1(); $('anaOut').innerHTML = ''; return r; });
    let r;
    try {
      r = await ask();
      // Réponse de Gemini mal formée (JSON suivi d'autre texte) : erreur rapide et passagère, on relance une fois tout seul
      if (!r.ok && /JSON|illisible/i.test(String(r.error || ''))) { $('anaOut').innerHTML = '<p class="mute">Réponse mal formée, je relance…</p>'; r = await ask(); $('anaOut').innerHTML = ''; }
    } finally { clearTimeout(tm); }
    if (!r.ok) {
      $('anaOut').innerHTML = '<p class="mute">' + (r.error === 'nokey' ? 'L’analyse photo n’est pas encore activée : il manque la clé Gemini dans le script du Google Sheet.' : /gemini 5|gemini lent/.test(r.error) ? 'Gemini est saturé ou trop lent en ce moment. Réessaie dans quelques minutes, ou passe par Aliments ou Manuel.' : r.error === 'limite_jour' ? 'Limite de sécurité du jour atteinte (80 analyses). Ça repart demain.' : r.error === 'quota' ? 'Limite gratuite atteinte pour le moment. Réessaie dans une minute, ou passe par l’onglet Manuel.' : 'L’analyse a échoué (' + esc(r.error) + '). Réessaie ou passe par l’onglet Manuel.') + '</p>';
      return;
    }
    const v = r.result || {};
    const items = (Array.isArray(v.items) ? v.items : []).map(i => ({ aliment: String(i.aliment || '?'), g0: +i.grammes || 0, g: +i.grammes || 0, kcal: +i.kcal || 0, p: +i.proteines || 0, c: +i.glucides || 0, f: +i.lipides || 0 }));
    if (!items.length) { $('anaOut').innerHTML = '<p class="mute">Je n’ai pas reconnu de repas. Essaie une autre photo ou décris-le.</p>'; return; }
    draft = { name: String(v.nom || 'Repas'), items, conf: v.confiance || '', q: v.question || '' };
    renderDraft();
  } catch (e) { $('anaOut').innerHTML = '<p class="mute">' + (e && e.name === 'AbortError' ? 'Gemini met trop de temps à répondre (plus de 90 s). Réessaie plus tard, ou passe par Aliments ou Manuel.' : 'Pas de réponse du Google Sheet. Réessaie dans un moment.') + '</p>'; report('analyse', e ? e.name + ' : ' + (e.message || '') + (e.stack ? ' @ ' + String(e.stack).split('\n')[1] : '') : '?'); }
  finally { $('anaBtn').disabled = false; $('anaBtn').textContent = 'Analyser'; }
};
const scaled = i => { const k = i.g0 ? i.g / i.g0 : 1; return { kcal: i.kcal * k, p: i.p * k, c: i.c * k, f: i.f * k }; };
function draftTot() { const t = { kcal: 0, p: 0, c: 0, f: 0 }; for (const i of draft.items) { const s = scaled(i); t.kcal += s.kcal; t.p += s.p; t.c += s.c; t.f += s.f; } return t; }
function renderDraft() {
  const t = draftTot();
  $('anaOut').innerHTML = '<div class="card" style="margin-top:12px"><label for="dName">Nom du repas</label><input id="dName" value="' + esc(draft.name) + '">' +
    '<p class="mute" style="margin:10px 0 4px">Vérifie les grammages : c’est ce qui compte le plus. Confiance : ' + esc(draft.conf || '?') + '.</p>' +
    draft.items.map((i, k) => '<div class="it"><span>' + esc(i.aliment) + '</span><input type="number" inputmode="numeric" data-k="' + k + '" value="' + Math.round(i.g) + '" aria-label="Grammes de ' + esc(i.aliment) + '"><span style="text-align:right">' + fr(scaled(i).kcal) + ' kcal</span><button class="x" data-rm="' + k + '" aria-label="Retirer">✕</button></div>').join('') +
    '<p style="margin:10px 0"><b>' + fr(t.kcal) + ' kcal</b> · P ' + fr(t.p) + ' g · G ' + fr(t.c) + ' g · L ' + fr(t.f) + ' g</p>' + warnHtml(doubt(t, 'repas')) +
    (draft.q ? '<p class="mute">Question : ' + esc(draft.q) + ' Précise dans le champ ci-dessus et relance si besoin.</p>' : '') +
    '<div class="btns"><button id="dSave">Enregistrer ce repas</button></div></div>';
  for (const inp of $('anaOut').querySelectorAll('[data-k]')) inp.onchange = () => { draft.items[+inp.dataset.k].g = Math.max(0, +inp.value || 0); draft.name = $('dName').value; renderDraft(); };
  for (const b of $('anaOut').querySelectorAll('[data-rm]')) b.onclick = () => { draft.items.splice(+b.dataset.rm, 1); draft.name = $('dName').value; renderDraft(); };
  $('dSave').onclick = () => {
    const t2 = draftTot();
    const gTot = Math.round(draft.items.reduce((a, i) => a + (+i.g || 0), 0));
    let nm = $('dName').value.trim() || draft.name;
    if (gTot > 0 && !/\(\s*\d+(?:[.,]\d+)?\s*g\s*\)/i.test(nm)) nm += ' (' + gTot + ' g)'; // grammes gardés : « modifier » pourra recalculer au prorata
    addMeal({ name: nm, kcal: Math.round(t2.kcal), p: Math.round(t2.p), c: Math.round(t2.c), f: Math.round(t2.f), src: photoB64 ? 'photo' : 'texte' });
    photoB64 = null; draft = null; $('photoIn').value = ''; $('photoPrev').hidden = true; $('photoNote').value = ''; $('anaOut').innerHTML = '';
  };
}

/* ---------- choix du jour d'un repas ---------- */
function dayOptions(sel) {
  const t = today(); let h = '';
  for (let i = 0; i < 8; i++) { const d = addDays(t, -i); h += '<option value="' + d + '"' + (d === sel ? ' selected' : '') + '>' + (i === 0 ? 'Aujourd’hui' : i === 1 ? 'Hier' : i === 2 ? 'Avant-hier' : fdate(d)) + '</option>'; }
  return h;
}
const viewDay = () => { const t = today(); return S.view && S.view < t && S.view >= addDays(t, -7) ? S.view : t; };
const dayLabel = d => d === today() ? 'aujourd’hui' : d === addDays(today(), -1) ? 'hier' : d === addDays(today(), 1) ? 'demain' : 'le ' + fdate(d);

/* ---------- contrôle de ce que renvoie Gemini ---------- */
// Vérifie que les calories collent aux macros (4 kcal/g prot. et gluc., 9 kcal/g lip.) et repère les valeurs extrêmes
function doubt(x, kind) {
  const calc = 4 * x.p + 4 * x.c + 9 * x.f, w = [];
  if (x.kcal > 0 && Math.abs(calc - x.kcal) / x.kcal > 0.25) w.push('calories (' + fr(x.kcal) + ') et macros (' + fr(calc) + ' kcal) ne collent pas');
  if (kind === 'repas' && (x.kcal > 1600 || x.kcal < 60)) w.push('valeur inhabituelle pour un repas');
  if (kind === 'portion' && (x.kcal > 1500 || x.kcal < 150)) w.push('valeur inhabituelle pour une portion');
  return w;
}
const warnHtml = w => w.length ? '<p style="margin:6px 0;color:var(--glove);font-size:14px">⚠️ À vérifier : ' + esc(w.join(' ; ')) + '.</p>' : '';

/* ---------- recettes Jow ---------- */
const partOf = r => { const k = (r.portions || 2) / (r.parts || 2); return { kcal: Math.round(r.kcal * k), p: Math.round(r.p * k), c: Math.round(r.c * k), f: Math.round(r.f * k) }; };
const left = r => Math.max(0, (r.parts || 2) - (r.eaten || 0));
const isArch = r => r.status === 'archivée';
function recCard(r) {
  const x = partOf(r), id = esc(r.id);
  if (isArch(r)) return '<div class="rec"><h3 style="color:var(--mute)">' + esc(r.name) + '</h3><div class="mute">' + (r.eaten || 0) + '/' + r.parts + ' parts notées · ' + fr(x.kcal) + ' kcal la part</div><div class="row"><button class="ghost" data-restore="' + id + '">Remettre en cours</button>' + ((r.eaten || 0) > 0 ? '<button class="ghost" data-undo="' + id + '">↩ Annuler la dernière part</button>' : '') + '<button class="x" data-delrec="' + id + '">supprimer</button></div></div>';
  if (renderRecettes.fixing === r.id) return '<div class="rec"><h3>' + esc(r.name) + '</h3><p class="mute" style="font-size:13px;margin:4px 0 8px">Recopie la fiche Jow : « Valeurs nutritionnelles », pour <b>une portion</b>.</p>' +
    '<div class="grid4"><div><label>Kcal</label><input data-rf="kcal" type="number" inputmode="numeric" value="' + r.kcal + '"></div><div><label>Prot. g</label><input data-rf="p" type="number" inputmode="numeric" value="' + r.p + '"></div><div><label>Gluc. g</label><input data-rf="c" type="number" inputmode="numeric" value="' + r.c + '"></div><div><label>Lip. g</label><input data-rf="f" type="number" inputmode="numeric" value="' + r.f + '"></div></div>' +
    '<label style="margin-top:6px">Portions de la recette Jow</label><select data-rf="portions">' + [1, 2, 3, 4, 5, 6].map(n => '<option value="' + n + '"' + (n === (r.portions || 2) ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' +
    '<p class="mute" style="font-size:13px;margin:6px 0 0">Les parts déjà notées dans tes repas seront recalculées.</p>' +
    '<div class="btns" style="margin-top:8px"><button data-rfsave="' + id + '">Enregistrer</button><button class="ghost" data-rfcancel="1">Annuler</button></div></div>';
  const estim = r.vsrc && r.vsrc !== 'Jow' && r.vsrc !== 'corrigées';
  return '<div class="rec"><h3>' + esc(r.name) + '</h3>' + warnHtml(doubt({ kcal: r.kcal, p: r.p, c: r.c, f: r.f }, 'portion')) +
    (estim ? '<div style="margin:6px 0;color:var(--glove);font-size:14px">⚠️ Valeurs estimées par Gemini, pas lues sur la fiche Jow : vérifie-les avant de manger. <button class="x" data-rfix="' + id + '">Corriger</button></div>' : '') +
    '<div class="mute">1 part = <b style="color:var(--mat)">' + fr(x.kcal) + ' kcal</b> · P ' + fr(x.p) + ' g · G ' + fr(x.c) + ' g · L ' + fr(x.f) + ' g</div>' +
    '<div class="mute" style="margin-top:2px">' + r.portions + ' portion' + (r.portions > 1 ? 's' : '') + ' Jow en ' + r.parts + ' parts · <b style="color:var(--ink)">' + left(r) + ' restante' + (left(r) > 1 ? 's' : '') + '</b></div>' +
    (suggestParts(r) !== r.parts ? '<div class="mute" style="font-size:13px">Conseillé pour tes objectifs : ' + suggestParts(r) + ' parts</div>' : '') +
    '<div class="row"><select data-day="' + id + '" aria-label="Jour du repas">' + dayOptions(today()) + '</select><button data-eat="' + id + '">J’en mange 1 part</button></div>' +
    '<div class="row"><select data-parts="' + id + '" aria-label="Nombre de parts">' + [1, 2, 3, 4, 5, 6].map(n => '<option value="' + n + '"' + (n === r.parts ? ' selected' : '') + '>' + n + (n > 1 ? ' parts' : ' part') + '</option>').join('') + '</select>' +
    '<button class="ghost" data-done="' + id + '">Déjà mangée, terminer</button></div>' +
    ((r.eaten || 0) > 0 ? '<div class="row"><button class="ghost" data-undo="' + id + '">↩ Annuler la dernière part</button><span class="mute" style="font-size:13px">' + r.eaten + ' part' + (r.eaten > 1 ? 's' : '') + ' notée' + (r.eaten > 1 ? 's' : '') + '</span></div>' : '') +
    '<details><summary>Ingrédients, lien et valeurs</summary><p>' + esc(r.ingredients) + '</p><p class="mute" style="font-size:13px">1 portion Jow : ' + fr(r.kcal) + ' kcal · P ' + fr(r.p) + ' · G ' + fr(r.c) + ' · L ' + fr(r.f) + (r.vsrc ? ' (' + esc(r.vsrc === 'Jow' ? 'lues sur Jow' : r.vsrc) + ')' : '') + ' · <button class="x" data-rfix="' + id + '">corriger les valeurs</button></p>' + (r.url ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener" style="color:var(--mat)">Ouvrir dans Jow</a> · ' : '') + '<button class="x" data-delrec="' + id + '">supprimer la recette</button></details></div>';
}
function renderRecettes() {
  renderReview();
  const sorted = S.recipes.slice().sort((a, b) => (b.added || '').localeCompare(a.added || ''));
  const act = sorted.filter(r => !isArch(r)), arch = sorted.filter(isArch);
  if (!renderRecettes.tab) renderRecettes.tab = 'act';
  const tab = renderRecettes.tab;
  $('recList').innerHTML = '<div class="tabs" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-top:0"><button data-rtab="act" class="' + (tab === 'act' ? 'on' : '') + '">En cours (' + act.length + ')</button><button data-rtab="arch" class="' + (tab === 'arch' ? 'on' : '') + '">Terminées (' + arch.length + ')</button></div>' +
    (tab === 'act' ? (act.length ? act.map(recCard).join('') : '<p class="mute">Aucune recette en cours. Importe tes recettes Jow ci-dessus.</p>')
      : (arch.length ? arch.map(recCard).join('') : '<p class="mute">Les recettes terminées ou déjà mangées se rangent ici.</p>'));
  for (const b of $('recList').querySelectorAll('[data-rtab]')) b.onclick = () => { renderRecettes.tab = b.dataset.rtab; renderRecettes(); };
  const find = id => S.recipes.find(x => x.id === id);
  for (const s of $('recList').querySelectorAll('[data-parts]')) s.onchange = () => { const r = find(s.dataset.parts); if (r) push({ action: 'setRecipe', recipe: { ...r, parts: +s.value } }); };
  for (const b of $('recList').querySelectorAll('[data-eat]')) b.onclick = () => {
    const r = find(b.dataset.eat); if (!r) return;
    const day = $('recList').querySelector('[data-day="' + CSS.escape(r.id) + '"]').value, x = partOf(r);
    addMeal({ name: r.name + ' (1/' + r.parts + ')', ...x, src: 'recette' }, day);
    const eaten = (r.eaten || 0) + 1, done = eaten >= r.parts;
    push({ action: 'setRecipe', recipe: { ...r, eaten, status: done ? 'archivée' : 'en cours' } });
    if (done) setTimeout(() => toast('Dernière part : ' + r.name + ' est terminée et archivée'), 2700);
  };
  // Annule la dernière part notée : retire le repas le plus récent de cette recette et remet la part
  for (const b of $('recList').querySelectorAll('[data-undo]')) b.onclick = () => {
    const r = find(b.dataset.undo); if (!r || !(r.eaten > 0)) return;
    let last = null;
    for (const k of Object.keys(S.days).sort()) for (const m of (S.days[k].meals || [])) if (m.src === 'recette' && m.name.startsWith(r.name + ' (1/') && (!last || m.id > last.id)) last = m;
    if (last) push({ action: 'delMeal', id: last.id });
    push({ action: 'setRecipe', recipe: { ...r, eaten: r.eaten - 1, status: 'en cours' } });
    toast('Part annulée' + (last ? ' : le repas a été retiré' : ''));
  };
  for (const b of $('recList').querySelectorAll('[data-done]')) b.onclick = () => { const r = find(b.dataset.done); if (r) { push({ action: 'setRecipe', recipe: { ...r, status: 'archivée' } }); toast(r.name + ' archivée, sans rien compter'); } };
  for (const b of $('recList').querySelectorAll('[data-restore]')) b.onclick = () => { const r = find(b.dataset.restore); if (r) push({ action: 'setRecipe', recipe: { ...r, status: 'en cours', eaten: Math.min(r.eaten || 0, r.parts - 1) } }); };
  for (const b of $('recList').querySelectorAll('[data-rfix]')) b.onclick = () => { renderRecettes.fixing = b.dataset.rfix; renderRecettes(); };
  for (const b of $('recList').querySelectorAll('[data-rfcancel]')) b.onclick = () => { renderRecettes.fixing = null; renderRecettes(); };
  for (const b of $('recList').querySelectorAll('[data-rfsave]')) b.onclick = () => {
    const r = find(b.dataset.rfsave); if (!r) return;
    const v = k => Math.max(0, Math.round(parseFloat(String($('recList').querySelector('[data-rf="' + k + '"]').value).replace(',', '.')) || 0));
    const nr = { ...r, kcal: v('kcal'), p: v('p'), c: v('c'), f: v('f'), portions: v('portions') || r.portions, vsrc: 'corrigées' };
    if (!nr.kcal) { toast('Indique au moins les calories'); return; }
    renderRecettes.fixing = null;
    push({ action: 'setRecipe', recipe: nr });
    const n = fixRecipeMeals(r, nr);
    toast(r.name + ' corrigée' + (n ? ' · ' + n + ' part' + (n > 1 ? 's' : '') + ' déjà notée' + (n > 1 ? 's' : '') + ' recalculée' + (n > 1 ? 's' : '') : ''));
  };
  for (const b of $('recList').querySelectorAll('[data-delrec]')) b.onclick = () => { push({ action: 'delRecipe', id: b.dataset.delrec }); toast('Recette supprimée'); };
}
// Recalcule les parts déjà notées d'une recette après correction de ses valeurs (repas « Nom (1/N) », source recette)
function fixRecipeMeals(old, nr) {
  fixRecipeMeals.n = 0;
  const pre = old.name + ' (', re = /\((\d+)\/(\d+)\)\s*$/;
  for (const [d, day] of Object.entries(S.days)) for (const m of (day.meals || [])) {
    if (m.src !== 'recette' || !String(m.name).startsWith(pre)) continue;
    const mm = re.exec(m.name); if (!mm) continue;
    const k = (+mm[1]) * (nr.portions || 2) / (+mm[2]);
    const upd = { ...m, date: d, kcal: Math.round(nr.kcal * k), p: Math.round(nr.p * k), c: Math.round(nr.c * k), f: Math.round(nr.f * k) };
    if (upd.kcal === m.kcal && upd.p === m.p && upd.c === m.c && upd.f === m.f) continue;
    push({ action: 'delMeal', id: m.id }); push({ action: 'addMeal', meal: upd }); fixRecipeMeals.n++;
  }
  return fixRecipeMeals.n;
}
function mealTarget() { const p = S.p; return Math.round(((p.kcalTrain * (p.trainingDays || []).length + p.kcalRest * (7 - (p.trainingDays || []).length)) / 7) * 0.4); }
function suggestParts(r) { const total = r.kcal * (r.portions || 2); return clamp(Math.ceil(total / mealTarget() - 0.05), 1, 6); }
const jowLinks = txt => [...new Set((String(txt).match(/https?:\/\/[^\s"'<>]*jow\.(com|fr)\/[^\s"'<>]+/gi) || []))];
function makeRec(v, url, portions, parts) {
  const pp = v.parPortion || {};
  const vp = Math.round(+v.portions || 0);
  const rec = { id: 'r' + Date.now() + Math.floor(Math.random() * 1000), name: String(v.nom || 'Recette Jow'), url, portions: vp >= 1 && vp <= 8 ? vp : portions, parts: 2, eaten: 0, status: 'en cours', kcal: Math.round(+pp.kcal || 0), p: Math.round(+pp.proteines || 0), c: Math.round(+pp.glucides || 0), f: Math.round(+pp.lipides || 0), ingredients: (v.ingredients || []).join(', '), added: today(), vsrc: v.source === 'jow' || v.source === 'page' || v.source === 'donnees' ? 'Jow' : 'estimées' };
  rec.parts = parts || suggestParts(rec);
  return rec;
}
// Renvoie { links } (menu Jow à déplier) ou { recs } (recettes importées)
async function importOne(url, portions, parts) {
  const r = await fetch(S.cfg.url, { method: 'POST', body: JSON.stringify({ token: S.cfg.token, action: 'importRecipe', url }) }).then(x => x.json());
  if (!r.ok) throw new Error(r.error === 'nokey' ? 'clé Gemini manquante' : r.error === 'quota' ? 'quota' : r.error === 'limite_jour' ? 'limite de sécurité du jour atteinte (80 analyses), reprise demain' : /action inconnue|importRecipe|is not defined/.test(r.error) ? 'script Google pas à jour' : r.error);
  if (Array.isArray(r.links) && r.links.length) return { links: r.links };
  const list = Array.isArray(r.recipes) ? r.recipes : r.recipe ? [r.recipe] : [];
  const recs = list.filter(v => v && v.parPortion && +v.parPortion.kcal).map(v => makeRec(v, v.lien || (list.length === 1 ? url : (r.finalUrl || url)), portions, parts));
  if (!recs.length) throw new Error('aucune recette lisible' + (r.preview ? ' (page : « ' + String(r.preview).slice(0, 120) + '… »)' : ''));
  return { recs };
}
async function importAll(urls) {
  if (!S.cfg) { toast('Connecte d’abord ton Google Sheet'); return; }
  if (!navigator.onLine) { toast('L’import demande une connexion'); return; }
  const portions = +$('recPortions').value, parts = +$('recParts').value;
  const queue = urls.slice(), seen = new Set(urls); let done = 0;
  $('recBtn').disabled = true; const lines = [];
  const show = () => { $('recOut').innerHTML = '<div style="margin-top:10px">' + lines.join('') + '</div>'; };
  while (queue.length) {
    const url = queue.shift(); done++;
    $('recBtn').textContent = 'Import ' + done + '/' + (done + queue.length) + '…';
    try {
      let res;
      // Gemini gratuit peut être saturé (503) ou limité (quota) : on réessaie deux fois en patientant
      for (let tryN = 0; ; tryN++) {
        try { res = await importOne(url, portions, parts); break; }
        catch (e) {
          if (tryN < 2 && /quota|gemini 5\d\d/.test(e.message)) {
            lines.push('<p class="mute" style="margin:4px 0">⏳ Gemini est occupé, nouvel essai dans ' + (tryN ? 30 : 15) + ' s…</p>'); show();
            await new Promise(r => setTimeout(r, tryN ? 30000 : 15000)); lines.pop();
          } else throw e;
        }
      }
      if (res.links) {
        const fresh = res.links.filter(l => !seen.has(l)); fresh.forEach(l => { seen.add(l); queue.push(l); });
        lines.push('<p style="margin:4px 0">📋 Menu Jow : ' + fresh.length + ' recette' + (fresh.length > 1 ? 's' : '') + ' trouvée' + (fresh.length > 1 ? 's' : '') + '</p>');
      } else for (const rec of res.recs) {
        const key = (rec.url || '') + '|' + rec.name.toLowerCase();
        if (S.pending.some(x => (x.url || '') + '|' + x.name.toLowerCase() === key)) continue;
        S.pending.push(rec);
        lines.push('<p style="margin:4px 0">' + (rec.vsrc === 'Jow' ? '✅' : '⚠️') + ' <b>' + esc(rec.name) + '</b> : ' + (rec.vsrc === 'Jow' ? 'valeurs lues sur la fiche Jow' : 'valeurs estimées, à vérifier') + '</p>');
      }
      LS.set('pending', S.pending);
    } catch (e) { lines.push('<p class="mute" style="margin:4px 0">❌ ' + esc(url.slice(0, 60)) + '… : ' + esc(e.message) + '</p>'); }
    show();
    if (queue.length) await new Promise(r => setTimeout(r, 4000));
  }
  $('recBtn').disabled = false; $('recBtn').textContent = 'Importer'; $('recUrl').value = '';
  if (S.shared && lines.some(l => l.includes('❌'))) { lines.push('<p class="mute" style="margin-top:10px">Texte reçu de Jow :</p><p style="white-space:pre-wrap;font-size:13px">' + esc(S.shared.slice(0, 800)) + '</p>'); show(); }
  S.shared = null;
  renderReview();
  toast(S.pending.length ? 'Vérifie puis ajoute tes recettes' : 'Import terminé');
}
/* ---------- vérification avant ajout : valeurs, portions, parts ---------- */
function renderReview() {
  const box = $('recReview'); if (!box) return;
  const P = S.pending || [];
  if (!P.length) { box.innerHTML = ''; return; }
  const sel = (attr, i, v, max, lab) => '<select ' + attr + '="' + i + '">' + Array.from({ length: max }, (_, k) => k + 1).map(n => '<option value="' + n + '"' + (n === v ? ' selected' : '') + '>' + n + (lab ? ' ' + lab + (n > 1 ? 's' : '') : '') + '</option>').join('') + '</select>';
  box.innerHTML = '<div class="card rvwrap"><h2 style="margin-bottom:4px">Vérifier avant d’ajouter</h2><p class="mute" style="margin:0 0 6px;font-size:14px">Valeurs <b>pour 1 portion</b>, comme sur la fiche Jow. Choisis en combien de parts tu sépares le plat.</p>' +
    P.map((r, i) => {
      const ok = r.vsrc === 'Jow' || r.vsrc === 'corrigées', dup = S.recipes.some(x => !isArch(x) && x.name.toLowerCase() === r.name.toLowerCase());
      return '<div class="rec rv" data-rv="' + i + '"><h3>' + esc(r.name) + '</h3>' +
        (r.vsrc === 'Jow' ? '<p class="okline">✓ Valeurs lues sur la fiche Jow</p>' : r.vsrc === 'corrigées' ? '<p class="okline">✓ Valeurs vérifiées par toi</p>' : '<p class="badline">⚠️ Valeurs estimées par Gemini : ouvre la fiche Jow et recopie « Valeurs nutritionnelles ».</p>') +
        (dup ? '<p class="badline" style="color:var(--silver)">Déjà dans tes recettes en cours.</p>' : '') +
        '<div class="grid4"><div><label>Kcal</label><input data-pv="' + i + ':kcal" type="number" inputmode="numeric" value="' + r.kcal + '"></div><div><label>Prot. g</label><input data-pv="' + i + ':p" type="number" inputmode="numeric" value="' + r.p + '"></div><div><label>Gluc. g</label><input data-pv="' + i + ':c" type="number" inputmode="numeric" value="' + r.c + '"></div><div><label>Lip. g</label><input data-pv="' + i + ':f" type="number" inputmode="numeric" value="' + r.f + '"></div></div>' +
        '<div class="grid2" style="margin-top:6px"><div><label>Portions Jow</label>' + sel('data-pp', i, r.portions || 2, 8) + '</div><div><label>Tu sépares en</label>' + sel('data-pt', i, r.parts || 2, 8, 'part') + '</div></div>' +
        '<p class="rvline" id="rvl' + i + '"></p>' +
        (r.url ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener" style="color:var(--mat);font-size:14px">Vérifier sur la fiche Jow ↗</a>' : '') +
        '<label class="chk"><input type="checkbox" data-pc="' + i + '"' + (ok && !dup ? ' checked' : '') + '> ' + (ok ? 'Ajouter' : 'J’ai vérifié ces valeurs, ajouter') + '</label></div>';
    }).join('') +
    '<div class="btns" style="margin-top:10px"><button id="rvAdd">Ajouter les recettes cochées</button><button class="ghost" id="rvDrop">Tout annuler</button></div></div>';
  const line = i => {
    const r = P[i], x = partOf(r), w = doubt({ kcal: r.kcal, p: r.p, c: r.c, f: r.f }, 'portion'), sp = suggestParts(r);
    $('rvl' + i).innerHTML = '1 part = <b style="color:var(--mat)">' + fr(x.kcal) + ' kcal</b> · P ' + fr(x.p) + ' · G ' + fr(x.c) + ' · L ' + fr(x.f) + (sp !== r.parts ? ' <span class="mute">(conseillé : ' + sp + ' parts)</span>' : '') + (w.length ? '<br><span style="color:var(--glove)">⚠️ ' + esc(w.join(' ; ')) + '</span>' : '');
  };
  P.forEach((_, i) => line(i));
  const save = () => LS.set('pending', P);
  for (const el of box.querySelectorAll('[data-pv]')) el.oninput = () => {
    const [i, k] = el.dataset.pv.split(':'), r = P[+i];
    r[k] = Math.max(0, Math.round(parseFloat(String(el.value).replace(',', '.')) || 0));
    if (r.vsrc !== 'corrigées') {
      r.vsrc = 'corrigées'; const c = box.querySelector('[data-pc="' + i + '"]'); c.checked = true; c.parentNode.lastChild.textContent = ' Ajouter';
      const bl = box.querySelector('[data-rv="' + i + '"] .badline, [data-rv="' + i + '"] .okline'); if (bl) { bl.className = 'okline'; bl.textContent = '✓ Valeurs vérifiées par toi'; }
    }
    line(+i); save();
  };
  for (const el of box.querySelectorAll('[data-pp]')) el.onchange = () => { P[+el.dataset.pp].portions = +el.value; line(+el.dataset.pp); save(); };
  for (const el of box.querySelectorAll('[data-pt]')) el.onchange = () => { P[+el.dataset.pt].parts = +el.value; line(+el.dataset.pt); save(); };
  $('rvDrop').onclick = () => { S.pending = []; LS.set('pending', []); renderReview(); toast('Import annulé'); };
  $('rvAdd').onclick = () => {
    const picked = P.filter((r, i) => box.querySelector('[data-pc="' + i + '"]').checked);
    if (!picked.length) { toast('Coche au moins une recette'); return; }
    const bad = picked.filter(r => !r.kcal);
    if (bad.length) { toast('Calories manquantes pour ' + bad[0].name); return; }
    picked.forEach((r, k) => push({ action: 'setRecipe', recipe: { ...r, id: 'r' + (Date.now() + k), added: today(), eaten: 0, status: 'en cours' } }));
    S.pending = P.filter(r => !picked.includes(r)); LS.set('pending', S.pending);
    $('recOut').innerHTML = ''; renderReview();
    toast(picked.length + ' recette' + (picked.length > 1 ? 's' : '') + ' ajoutée' + (picked.length > 1 ? 's' : ''));
  };
}
$('recForm').onsubmit = e => {
  e.preventDefault();
  const urls = jowLinks($('recUrl').value);
  if (!urls.length) { toast('Colle au moins un lien de recette Jow'); return; }
  importAll(urls);
};
// Partage depuis Jow (Android) : l'appli reçoit le ou les liens dans l'adresse
(function sharedLink() {
  const q = new URLSearchParams(location.search);
  if (!q.toString()) return;
  const txt = [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join('\n');
  history.replaceState(null, '', location.pathname + '#recettes');
  const urls = jowLinks(txt);
  if (urls.length) { S.shared = txt; $('recUrl').value = urls.join('\n'); setTimeout(() => importAll(urls), 500); }
  else $('recOut').innerHTML = '<p class="mute">Ce partage ne contient pas de lien de recette Jow. Voici ce que l’appli a reçu (envoie une capture à Claude si besoin) :</p><p style="white-space:pre-wrap;font-size:13px">' + esc(txt.slice(0, 600)) + '</p>';
})();

/* ---------- dictée ---------- */
function wireDictation(btnId, fieldId) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const btn = $(btnId); btn.hidden = false;
  let rec = null;
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = false;
    const base = $(fieldId).value ? $(fieldId).value + ' ' : '';
    rec.onresult = e => { let s = ''; for (const r of e.results) s += r[0].transcript; $(fieldId).value = base + s; };
    rec.onerror = e => { if (e.error === 'not-allowed') toast('Autorise le micro pour dicter'); else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Dictée interrompue'); };
    rec.onend = () => { rec = null; btn.classList.remove('on'); btn.textContent = '🎙 Dicter'; };
    try { rec.start(); btn.classList.add('on'); btn.textContent = '⏹ Arrêter'; } catch { rec = null; }
  };
}
wireDictation('micBtn', 'photoNote'); wireDictation('chatMic', 'chatIn');

/* ---------- remontée des erreurs vers le Journal du Google Sheet ---------- */
let errCount = 0;
function report(where, message) {
  if (!S.cfg || errCount >= 5 || !navigator.onLine) return; errCount++;
  fetch(S.cfg.url, { method: 'POST', body: JSON.stringify({ token: S.cfg.token, action: 'logError', where, message: String(message).slice(0, 300) + ' | ' + navigator.userAgent.slice(0, 80) }) }).catch(() => {});
}
addEventListener('error', e => report('erreur', (e.message || '') + ' @' + (e.lineno || '?')));
addEventListener('unhandledrejection', e => report('promesse', e.reason && (e.reason.message || e.reason)));

/* ---------- démarrage ---------- */
route(); renderAll(); sync();
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { renderAll(); sync(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
