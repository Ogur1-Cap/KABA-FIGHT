/*CALC*/
const K = 7700;
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return dstr(d); };
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const r50 = x => Math.round(x / 50) * 50;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function dayMacros(p, kcal) {
  return { kcal, p: p.protein, f: p.fat, c: Math.max(0, Math.round((kcal - p.protein * 4 - p.fat * 9) / 4)) };
}
function isTrain(p, date, days) {
  const d = days[date];
  if (d && d.type) return d.type === 'boxe';
  return (p.trainingDays || []).includes(parse(date).getDay());
}
// Mode malade : jour marqué « malade » (onglet Jours, colonne Type). Les pesées du jour malade et des 2 jours
// suivants (déshydratation, intestin vide, puis rebond) sont ignorées par la tendance, le départ réel et la dépense ;
// les repas des jours malades aussi (souvent pas notés). Pas d'objectif calorique ces jours-là.
const isSick = (days, date) => !!(days && days[date] && days[date].type === 'malade');
const sickSkip = (days, date) => isSick(days, date) || isSick(days, addDays(date, -1)) || isSick(days, addDays(date, -2));
// Pour la DÉPENSE et l'ajustement, on écarte plus longtemps (jour malade + 5 jours) : le 05/12, une pesée à 74,1
// trois jours après une gastro (eau perdue) a fait croire à une dépense de 2 666 kcal et monté les objectifs à 2 600/2 350.
const sickNear = (days, date, n = 5) => { for (let i = 0; i <= n; i++) if (isSick(days, addDays(date, -i))) return true; return false; };
function targetFor(p, date, days) { return dayMacros(p, isTrain(p, date, days) ? p.kcalTrain : p.kcalRest); }
function totals(day) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const m of (day && day.meals) || []) { t.kcal += +m.kcal || 0; t.p += +m.p || 0; t.c += +m.c || 0; t.f += +m.f || 0; }
  return t;
}
function fwStart(p) { return addDays(p.competitionDate, -4); }
// Point de départ réel : moyenne des 3 premières pesées (le poids de départ du profil peut être approximatif)
function startPoint(p, days) {
  const ks = Object.keys(days || {}).sort().filter(k => k >= p.startDate && typeof days[k].weight === 'number' && !sickSkip(days, k)).slice(0, 3);
  if (!ks.length) return { date: p.startDate, w: p.startWeight, real: false };
  return { date: ks[0], w: Math.round(ks.reduce((a, k) => a + days[k].weight, 0) / ks.length * 100) / 100, real: true, n: ks.length };
}
function planWeight(p, date, days) {
  const st = startPoint(p, days), fs = fwStart(p), s = st.date, c = p.competitionDate;
  const w0 = st.w, w1 = Math.min(w0, p.fwTarget);
  if (date <= s) return w0;
  if (date <= fs) return w0 + (w1 - w0) * diffDays(s, date) / Math.max(1, diffDays(s, fs));
  if (date <= c) return w1 + (Math.min(w1, p.targetMorning) - w1) * diffDays(fs, date) / diffDays(fs, c);
  return p.targetMorning;
}
// Tendance lissée (moyenne mobile exponentielle) jour par jour jusqu'à `until`
function trendSeries(p, days, until, alpha = 0.2) {
  const out = []; const st = startPoint(p, days); let t = st.real ? st.w : null;
  for (let d = p.startDate; d <= until; d = addDays(d, 1)) {
    const w = days[d] && typeof days[d].weight === 'number' ? days[d].weight : null, sick = sickSkip(days, d);
    if (w !== null && !sick) t = t === null ? w : t + alpha * (w - t);
    if (t === null && d === p.startDate) t = p.startWeight;
    out.push({ date: d, w, sick, trend: t });
  }
  return out;
}
// Poids actuel estimé : tendance corrigée de son retard. La pente est robuste (médiane des pentes entre paires de
// pesées sur 14 jours, insensible à une pesée « eau » isolée) et plafonnée à ±30 g/jour (≈ 1 kg/semaine), sinon une
// seule pesée haute (repas salé, alcool) fait croire à une chute rapide et l'appli passe trop tôt en maintien.
function current(p, days, today, alpha = 0.2) {
  const ser = trendSeries(p, days, today, alpha), last = ser[ser.length - 1];
  const start = addDays(today, -14);
  const pts = ser.filter(r => r.date > start && r.w !== null && !r.sick).map(r => [diffDays(start, r.date), r.w]);
  let slope = 0;
  if (pts.length >= 4) {
    const sl = [];
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (pts[j][0] !== pts[i][0]) sl.push((pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0]));
    sl.sort((a, b) => a - b);
    const m = sl.length ? (sl.length % 2 ? sl[(sl.length - 1) / 2] : (sl[sl.length / 2 - 1] + sl[sl.length / 2]) / 2) : 0;
    slope = clamp(m, -0.03, 0.03);
  }
  return { trend: last.trend, est: last.trend + slope * (1 - alpha) / alpha, slope, ser };
}
// Dépense réelle estimée sur les 14 derniers jours complets (avant aujourd'hui)
function tdeeEstimate(p, days, today) {
  const end = addDays(today, -1);
  let start = addDays(end, -13);
  if (start < p.startDate) start = p.startDate;
  const n = diffDays(start, end) + 1;
  const ser = trendSeries(p, days, end);
  const logged = [];
  for (let d = start; d <= end; d = addDays(d, 1)) { if (isSick(days, d)) continue; const k = totals(days[d]).kcal; if (k >= 900) logged.push(k); }
  const pts = ser.filter(r => r.date >= start && r.w !== null && !r.sick && !sickNear(days, r.date)).map(r => [diffDays(start, r.date), r.w]);
  const prior = p.tdee0;
  if (n < 5 || logged.length < 4 || pts.length < 4) return { value: prior, obs: null, n: logged.length, source: 'formule' };
  const avg = logged.reduce((a, b) => a + b, 0) / logged.length;
  // pente robuste (Theil-Sen : médiane des pentes entre paires de pesées), comme current() : une pesée « eau »
  // isolée (76,5 le 22/11) ne fait plus croire à une perte rapide, donc à une dépense trop haute
  const sl = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (pts[j][0] !== pts[i][0]) sl.push((pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0]));
  sl.sort((a, b) => a - b);
  const slope = !sl.length ? 0 : sl.length % 2 ? sl[(sl.length - 1) / 2] : (sl[sl.length / 2 - 1] + sl[sl.length / 2]) / 2;
  const obs = avg - slope * K;
  const w = clamp((logged.length - 3) / 11, 0, 1);
  // garde-fou : une dépense mesurée à plus de 400 kcal de l'estimation de départ vient presque toujours de l'eau
  // (gastro, sel, glycogène) ou de repas non notés, pas d'un vrai changement de métabolisme en 2 semaines
  const val = clamp(w * obs + (1 - w) * prior, prior - 400, prior + 400);
  return { value: Math.round(val), obs: Math.round(obs), n: logged.length, source: 'données' };
}
function proposal(p, days, today) {
  const trend = current(p, days, today).est;
  const td = tdeeEstimate(p, days, today);
  const fs = fwStart(p);
  const left = Math.max(1, diffDays(today, fs));
  const need = trend - p.fwTarget;
  // Avant la semaine du combat, on garde au moins 250 kcal de déficit tant que la tendance est au-dessus de
  // l'objectif du matin + 0,3 kg : la semaine du combat ne doit pas porter seule toute la fin de la descente
  // (et la dépense mesurée peut être surestimée si des repas ne sont pas notés). Au-delà : proportionnel, 750 max.
  // Maintien seulement quand on est déjà quasiment au poids du matin de la pesée.
  const floor = today < fs && trend > p.targetMorning + 0.3 ? 250 : 0;
  const deficit = need > 0 ? Math.round(clamp(need * K / left, floor, 750)) : floor ? floor : trend < p.targetMorning - 0.3 ? -150 : 0;
  const mode = deficit < 100 ? 'maintien' : 'perte';
  const avg = Math.max(1750, td.value - deficit);
  const nTrain = (p.trainingDays || []).length;
  const rest = r50(avg - 250 * nTrain / 7);
  const train = rest + 250;
  return { trend, tdee: td, deficit, avg: Math.round(avg), train, rest, rate: deficit * 7 / K, need, left, mode };
}
const hourOf = at => { const m = /(\d{1,2})\s*h/i.exec(String(at || '')); return m ? +m[1] : null; };
// Analyse d'une pesée : écart, explication probable (repas et séance de la veille), trajectoire, conseil
function weighVerdict(p, days, date) {
  const d = days[date]; if (!d || typeof d.weight !== 'number') return null;
  const w = d.weight, f1 = (x, n = 1) => x.toFixed(n).replace('.', ',');
  if (sickSkip(days, date)) {
    const cur0 = current(p, days, date);
    return { delta: null, lines: [(isSick(days, date) ? 'Tu es malade aujourd’hui' : 'Tu sors juste d’une période malade') + ' : cette pesée n’entre ni dans la tendance ni dans le calcul de tes calories. Une gastro ou une fièvre fait perdre surtout de l’eau et le contenu de l’intestin, qui reviennent quand tu remanges.', 'Tendance retenue : ' + f1(cur0.est) + ' kg, calculée sans les jours malades.'], advice: ['Bois souvent (eau, bouillon, soluté de réhydratation) et reprends doucement une alimentation normale.', 'Consulte si tu ne gardes pas l’eau, si tu as des vertiges, de la fièvre élevée ou si ça dure plus de 3 jours.'], tone: 'info', title: 'Pesée « malade » mise de côté' };
  }
  const prev = Object.keys(days).filter(k => k < date && typeof days[k].weight === 'number' && !sickSkip(days, k)).sort().pop();
  const delta = prev ? Math.round((w - days[prev].weight) * 10) / 10 : null;
  const y = addDays(date, -1), yd = days[y] || {}, yt = totals(yd), yg = targetFor(p, y, days), yTrain = isTrain(p, y, days);
  const logged = (yd.meals || []).length > 0 && yt.kcal >= 900;
  const lastH = Math.max(-1, ...(yd.meals || []).map(m => hourOf(m.at)).filter(h => h !== null));
  const td = tdeeEstimate(p, days, date).value;
  const fat = logged ? (td - yt.kcal) / K : null; // kg de graisse « expliqués » par la veille (+ = perte)
  const cur = current(p, days, date), plan = planWeight(p, date, days), gap = cur.est - plan;
  const nW = Object.keys(days).filter(k => k >= p.startDate && typeof days[k].weight === 'number').length;
  const out = { delta, prev, lines: [], advice: [], tone: 'ok' };
  const since = prev === y ? 'depuis hier' : prev ? 'depuis le ' + prev.slice(8) + '/' + prev.slice(5, 7) : '';
  out.title = delta === null ? 'Première pesée' : Math.abs(delta) < 0.05 ? 'Stable ' + since : (delta > 0 ? '+' : '−') + f1(Math.abs(delta)) + ' kg ' + since;
  const causes = [];
  if (delta === null) out.lines.push('C’est ton point de départ. Pèse-toi chaque matin dans les mêmes conditions : la tendance devient fiable à partir de 4 pesées.');
  else if (Math.abs(delta) <= 0.3) out.lines.push('Variation normale : le poids bouge de ±0,5 kg d’un jour à l’autre (eau, sel, digestion). C’est la tendance qui compte.');
  else if (delta < 0) {
    out.tone = 'info';
    if (logged && yt.c < 0.7 * yg.c) causes.push('peu de glucides hier (' + Math.round(yt.c) + ' / ' + yg.c + ' g) : moins de glycogène, donc moins d’eau stockée');
    if (yTrain) causes.push('séance de boxe hier : transpiration');
    if (logged && yt.kcal < 0.8 * yg.kcal) causes.push('tu as peu mangé hier (' + Math.round(yt.kcal) + ' / ' + yg.kcal + ' kcal), donc moins de contenu digestif');
    out.lines.push((fat !== null ? 'Ton déficit d’hier n’explique qu’environ ' + Math.max(0, Math.round(fat * 1000)) + ' g de graisse. ' : '') + 'Le reste, c’est surtout de l’eau' + (causes.length ? ' : ' + causes.join(' ; ') + '.' : ', du sel et la digestion.'));
    out.lines.push('Une partie peut revenir quand tu remanges normalement : ce ne sera pas une reprise.');
  } else {
    out.tone = 'warn';
    if (logged && yt.c > 1.15 * yg.c) causes.push('beaucoup de glucides hier (' + Math.round(yt.c) + ' / ' + yg.c + ' g) : le corps stocke de l’eau avec');
    if (lastH >= 21) causes.push('dernier repas tard (vers ' + lastH + 'h) : il est encore en digestion');
    if (logged && yt.kcal > yg.kcal + 200) causes.push('plus de calories que prévu hier (' + Math.round(yt.kcal) + ' / ' + yg.kcal + ' kcal)');
    if (yTrain) causes.push('après une séance, les muscles retiennent de l’eau pour récupérer');
    out.lines.push('Ce n’est pas de la graisse : il faudrait environ ' + Math.round(delta * K / 100) * 100 + ' kcal en trop pour ça. Causes probables : ' + (causes.length ? causes.join(' ; ') : 'sel, sommeil, digestion') + '.');
  }
  if (prev && !logged) out.lines.push('Tes repas d’hier ne sont pas (assez) notés : explication moins précise.');
  const fs = fwStart(p), left = diffDays(date, p.competitionDate), rem = cur.est - p.targetMorning;
  if (left < 0) {
    out.lines.push('Tendance ' + f1(cur.est) + ' kg. Compétition passée (pesée du ' + p.competitionDate.slice(8, 10) + '/' + p.competitionDate.slice(5, 7) + ') : plus d’objectif de perte, c’est la récupération.');
    out.advice.push('Mange au moins à ta dépense, avec des glucides et des protéines : pas de déficit pour l’instant.');
  } else if (date < fs && proposal(p, days, date).mode === 'maintien') {
    out.lines.push('Tendance ' + f1(cur.est) + ' kg : objectif intermédiaire (' + f1(p.fwTarget) + ' kg) ' + (cur.est <= p.fwTarget ? 'atteint' : 'quasiment atteint') + '. Mode maintien : on reste autour de 75 kg jusqu’à la semaine du combat, qui fera le reste.');
    out.advice.push('Mange à ton objectif du jour, sans chercher à perdre plus : garde ton énergie pour la boxe.');
  } else {
    out.lines.push('Tendance ' + f1(cur.est) + ' kg, trajectoire ' + f1(plan) + ' kg : ' + (Math.abs(gap) < 0.15 ? 'dans les temps' : gap < 0 ? f1(-gap) + ' kg d’avance' : f1(gap) + ' kg de retard') + '. Reste ' + f1(Math.max(0, rem)) + ' kg en ' + left + ' jours pour ' + f1(p.targetMorning) + ' kg le matin de la pesée.');
    if (gap > 0.3 && nW >= 4) out.advice.push('Un peu en retard : tiens bien ton objectif calorique, l’appli ajuste tes calories automatiquement.');
  }
  if (delta !== null && delta < -0.3 && logged && yt.c < 0.7 * yg.c) out.advice.push('Aujourd’hui, mange tes glucides normalement, surtout avant la boxe : sans eux, tu boxes à vide.');
  if (delta !== null && delta > 0.3) out.advice.push('Ne compense pas en mangeant moins aujourd’hui : suis ton objectif, la tendance redescendra.');
  if (logged && yt.p < 0.8 * yg.p) out.advice.push('Protéines hier : ' + Math.round(yt.p) + ' / ' + yg.p + ' g. Vise mieux aujourd’hui (whey, skyr, viande, œufs).');
  if (nW < 4) out.advice.push('Encore ' + (4 - nW) + ' pesée' + (4 - nW > 1 ? 's' : '') + ' avant que l’appli puisse ajuster tes calories automatiquement.');
  return out;
}
/*ENDCALC*/