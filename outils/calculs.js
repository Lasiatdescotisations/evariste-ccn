/* Calculateurs : préavis, prime d'ancienneté, maintien de salaire, indemnités de rupture.
   Fonctions pures, sans accès à la page : elles lisent les règles d'une convention (ccn/<IDCC>.json) et une situation, et
   rendent un résultat avec le détail du calcul. Le fichier est intégré à la page par consultation.py ; tests : outils/test_calculs.js.

   Situation (tout est facultatif, ce qui manque est demandé) :
     anc   ancienneté en mois entiers       niv   id du niveau de classification      cat   catégorie, si le niveau n'est pas donné
     tps   temps de travail en %            sal   salaire brut mensuel                net   salaire net mensuel
     activite, region, adherent (booléen)   choix {regle, ligne} : choix fait quand plusieurs règles ou lignes conviennent
   Contexte : {date, smic(date) -> mensuel, pass, pmss, fx:{lire, calculer, ecrire}} */
const Calculs = (() => {
  const ETAM = ["employe", "technicien", "agent_maitrise"];
  const arr = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const FN = {}, nb = (v, d = 2) => (FN[d] ??= new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d })).format(v);
  const FE = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), eu = v => FE.format(v) + " €";
  const duree = m => { const a = Math.floor(m / 12), r = Math.round((m - a * 12) * 10) / 10; return [a ? a + (a > 1 ? " ans" : " an") : "", r || !a ? nb(r) + " mois" : ""].filter(Boolean).join(" et ") };
  const enVigueur = (r, d) => r.effet.debut <= d && (!r.effet.fin || r.effet.fin >= d);
  const NIV = new WeakMap();
  const niveau = (c, id) => {
    if (!NIV.has(c)) { const m = new Map(); for (const g of c.classifications) for (const n of g.niveaux) if (!m.has(n.id)) m.set(n.id, { ...n, categorie: n.categorie || g.categorie, grille: g.id }); NIV.set(c, m) }
    return NIV.get(c).get(id) || null;
  };
  /* Un niveau commun à toutes les catégories (« tous ») ne dit rien : la catégorie donnée l'emporte alors */
  const categorie = (c, s) => { const k = niveau(c, s.niv)?.categorie; return k && k !== "tous" ? k : s.cat || k || null };

  /* Activité déduite du niveau, quand ses minima n'existent que pour une activité (grilles propres à un secteur) */
  const activiteDe = (c, id) => {
    const L = c.regles.filter(r => r.theme === "minima" && r.parametres.valeurs?.some(v => v.niveau === id)).map(r => r.champ?.activite);
    return L.length && L[0] && L.every(a => a === L[0]) ? L[0] : null;
  };

  /* 1 = la règle vise le salarié, .5 = à préciser, 0 = elle ne le vise pas */
  const viseCat = (cs, k) => !cs?.length || cs.includes("tous") || cs.includes(k) ? 1 : !k || k === "tous" ? .5
    : cs.includes("etam") && ETAM.includes(k) ? 1 : k === "etam" && cs.some(x => ETAM.includes(x)) ? .5 : 0;
  function vise(c, ch, s) {
    if (!ch) return 1;
    const n = niveau(c, s.niv), k = categorie(c, s);
    let v = viseCat(ch.categories, k);
    if (ch.niveaux?.length) v = Math.min(v, n ? (ch.niveaux.includes(n.id) ? 1 : 0) : k && !ch.niveaux.some(i => viseCat([niveau(c, i)?.categorie || "tous"], k)) ? 0 : .5);
    if (ch.grille) v = Math.min(v, n ? (n.grille === ch.grille ? 1 : 0) : .5);
    if (ch.adherents && !s.adherent) v = 0;
    if (ch.activite) { const a = s.activite || (n && activiteDe(c, n.id)); v = Math.min(v, a ? (ch.activite === a ? 1 : 0) : .5) }
    if (ch.region) v = Math.min(v, s.region ? (ch.region === s.region ? 1 : 0) : .5);
    return v;
  }
  /* Niveaux nommés dans un texte (« Niveaux I à IV », « coefficient < 250 », « Groupes d'emplois F à I ») comparés au libellé
     du niveau choisi : 1 = visé, 0 = non visé, null = le texte ne permet pas de conclure */
  const ROM = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"], MN = "(niveau|coefficient|classe|échelon|groupe|catégorie)[xs]?(?: d'emplois?)?";
  const rang = (t, romain) => /^\d/.test(t) ? +t : romain ? ROM.indexOf(t) + 1 : t.charCodeAt(0);
  const VS = "(\\d+|[ivx]+|[a-z])(-\\d+)?(?![\\p{L}\\d])"; // « III-2 » : niveau III, échelon 2
  const RL = new RegExp(`${MN}\\s+(?:(<|>|≤|≥)\\s*)?(${VS}(?:(?:\\s*(?:,|à|et|ou)\\s*|\\s+(?=[\\divx]))${VS})*)(\\s+(?:et|ou)\\s+(?:plus|suivants?|au-delà))?`, "iu");
  function viseNiv(texte, n) {
    const t = (texte || "").toLowerCase(), lib = (n?.libelle || "").toLowerCase();
    if (!t || !lib) return null;
    const sec = /^secteur (\p{L}+)/u.exec(t), sl = /^(\p{L}+),/u.exec(lib);
    if (sec && sl) return sec[1] === sl[1] ? 1 : 0;
    const m = RL.exec(t), l = m && new RegExp(`${m[1]}\\s+(?:d'emplois?\\s+)?(\\d+|[ivx]+|[a-z])(?![\\p{L}\\d])`, "iu").exec(lib);
    if (!l) return null;
    const romain = m[1] === "niveau", f = z => rang(z, romain), v = f(l[1]);
    /* liste et intervalles : « V, VI et VII », « I à III-2 », « 4 et 5 » */
    const J = [...m[3].matchAll(new RegExp(`(?:^|\\s*(,|à|et|ou)\\s*|\\s+)${VS}`, "giu"))].map(z => ({ lien: z[1], brut: z[2], v: f(z[2]), sous: !!z[3] }));
    if (J.some(z => /^\d/.test(z.brut) !== /^\d/.test(l[1])) && !romain) return null;
    let ok = false, doute = false;
    if (m[2]) { const a = J[0].v; ok = { "<": v < a, ">": v > a, "≤": v <= a, "≥": v >= a }[m[2]] }
    else if (m[m.length - 1]) ok = v >= J[0].v || J.some(z => z.v === v);
    else J.forEach((z, i) => {
      const a = z.lien === "à" ? J[i - 1].v : z.v;
      if (v < a || v > z.v) return;
      if (v === z.v && z.sous || v === a && z.lien === "à" && J[i - 1].sous) doute = true; else ok = true;
    });
    return ok ? 1 : doute || / ou /.test(t.replace(m[0], "")) ? null : 0;
  }
  const sansNiv = t => t.replace(RL, "").replace(/[\s,;]+/g, " ").trim();

  /* Règles d'un thème applicables au salarié, les plus sûres d'abord ; une règle réservée aux adhérents remplace la règle générale */
  function regles(c, theme, s, d, filtre = () => true) {
    let L = c.regles.filter(r => r.theme === theme && enVigueur(r, d) && filtre(r)).map(r => ({ r, v: vise(c, r.champ, s) })).filter(x => x.v > 0);
    if (s.adherent && L.some(x => x.r.champ?.adherents && x.v === 1)) L = L.filter(x => x.r.champ?.adherents || x.r.champ?.activite);
    return L.sort((a, b) => b.v - a.v);
  }
  const CATS = { ouvrier: "Ouvriers", employe: "Employés", technicien: "Techniciens", agent_maitrise: "Agents de maîtrise", etam: "ETAM", cadre: "Cadres", tous: "Tous" };
  function nomRegle(c, r) {
    const ch = r.champ || {}, L = [ch.categories?.map(x => CATS[x]).join(", "), ch.niveaux ? "Niveaux " + (ch.niveaux.length > 4 ? ch.niveaux[0] + " à " + ch.niveaux.at(-1) : ch.niveaux.join(", ")) : "",
      ch.grille ? c.classifications.find(g => g.id === ch.grille)?.libelle : "", ch.activite, ch.territoire, ch.adherents ? "adhérents" : ""].filter(Boolean);
    return L.join(" · ") || "Tous les salariés";
  }
  function choisir(L, id, nom) {
    const o = L.map((x, i) => ({ id: String(x.cle ?? i), lib: nom(x) })), i = Math.max(0, o.findIndex(x => x.id === id));
    return { x: L[i], choix: o.length > 1 ? { valeur: o[i].id, options: o } : null };
  }

  /* ---- Préavis ---- */
  const enMois = l => l.duree * ({ mois: 1, semaines: 7 / 30.4, jours: 1 / 30.4, jours_ouvres: 1 / 21.7 }[l.unite] || 1);
  const UNITES = { mois: ["mois", "mois"], semaines: ["semaine", "semaines"], jours: ["jour", "jours"], jours_ouvres: ["jour ouvré", "jours ouvrés"] };
  const dureeTxt = l => nb(l.duree) + " " + UNITES[l.unite][l.duree > 1 ? 1 : 0];
  /* Bornes d'ancienneté écrites dans la condition (« moins de 2 ans », « 6 mois à 2 ans », « jusqu'à 6 mois »), en mois */
  const NOMB = { un: 1, une: 1, deux: 2, trois: 3, six: 6 };
  function bornes(t) {
    const s = (t || "").toLowerCase().replace(/\([^)]*\)/g, " "), U = "\\s*(ans?|mois)", N = "(\\d+|un|deux|trois|six)", v = (n, u) => (NOMB[n] || +n) * (u.startsWith("an") ? 12 : 1);
    let m, min = 0, max = Infinity;
    if (m = new RegExp(`${N}(?:e|er)?${U}?\\s+(?:à|au)\\s+${N}(?:e|er)?${U}`).exec(s)) { min = v(m[1], m[2] || m[4]); max = v(m[3], m[4]) }
    else if (m = new RegExp(`(?:moins d[e']\\s*|jusqu'à\\s*)${N}${U}`).exec(s)) max = v(m[1], m[2]);
    return { min, max };
  }
  const sansAnc = t => (t || "").replace(/\([^)]*\)/g, " ").replace(/,?\s*(de |du |au |à partir de )?((moins|plus|au moins|jusqu'à|ancienneté supérieure à)\s*(de |d')?)?(\d+|un)(e|er)?\s*(ans?|mois)?(\s+(à|au)\s+(\d+)(e|er)?\s*(ans?|mois))?(\s+ou plus)?(\s*(d'ancienneté|de présence))?/gi, m => /ans?|mois/i.test(m) ? " " : m).replace(/[\s,;]+/g, " ").trim().toLowerCase();
  function preavis(c, s, x) {
    const motif = s.motif || "licenciement", E = [], plus = [];
    let L = regles(c, "preavis", s, x.date).flatMap(({ r, v }) => r.parametres.lignes.map((l, i) => ({ r, l, cle: r.id + "#" + i, v: Math.min(v, vise(c, { categories: l.categories, niveaux: l.niveaux }, s)) })))
      .filter(({ l, v }) => v > 0 && [motif, "tous", undefined].includes(l.motif));
    /* condition qui ne porte que sur le niveau : tranchée dès que le niveau est choisi */
    const nv = niveau(c, s.niv), cond = l => { const t = sansAnc(l.condition); return viseNiv(t, nv) === 1 ? sansNiv(t) : t };
    /* le texte n'écarte pas un niveau que la ligne vise expressément, ni un niveau cité entre parenthèses (« niveaux 8 à 10 (niveau 7 : 3 mois) ») */
    const cite = l => [...(l.condition || "").matchAll(/\(([^)]*)\)/g)].some(z => viseNiv(z[1], nv) === 1);
    L = L.filter(({ l }) => l.niveaux?.includes(nv?.id) || cite(l) || viseNiv(sansAnc(l.condition), nv) !== 0);
    const connues = L.length;
    if (s.anc == null) return { manque: "Indiquez l'ancienneté." };
    L = L.filter(({ l }) => { const b = bornes(l.condition); return Math.max((l.anciennete_min_annees || 0) * 12, b.min) <= s.anc && s.anc < b.max });
    /* une ligne qui nomme le niveau prime sur une ligne de catégorie, puis sur une ligne générale */
    const pr = y => y.l.niveaux?.length ? 2 : y.l.categories?.length && !y.l.categories.includes("tous") ? 1 : 0;
    const top = Math.max(-1, ...L.filter(y => y.v === 1).map(pr));
    /* … sauf palier d'ancienneté général plus élevé et plus long : « 8 jours pour les ouvriers, 2 mois pour tous après 2 ans » */
    const an = y => y.l.anciennete_min_annees || 0, P = L.filter(y => y.v === 1 && pr(y) === top), gen = top === 1 ? L.filter(y => y.v === 1 && pr(y) === 0 && P.every(z => an(y) > an(z) && enMois(y.l) > enMois(z.l))) : [];
    L = gen.length ? gen : L.filter(y => y.v < 1 || pr(y) === top);
    /* même public : on garde l'ancienneté la plus élevée, puis la ligne propre au motif */
    const G = new Map();
    for (const y of L) { const k = JSON.stringify(y.v === 1 ? [cond(y.l)] : [y.r.id, y.l.categories, y.l.niveaux, sansAnc(y.l.condition)]), o = G.get(k) || []; o.push(y); G.set(k, o) }
    L = [...G.values()].flatMap(o => { const a = Math.max(...o.map(y => y.l.anciennete_min_annees || 0)); o = o.filter(y => (y.l.anciennete_min_annees || 0) === a); const m = o.filter(y => y.l.motif === motif); return m.length ? m : o });
    if (new Set(L.map(y => y.l.duree + y.l.unite)).size === 1) L = L.slice(0, 1);
    L.sort((a, b) => b.v - a.v);
    const { x: y, choix } = L.length ? choisir(L, s.choix?.ligne, z => ([z.l.categories?.filter(k => k !== "tous").map(k => CATS[k]).join(", "), z.l.niveaux?.map(i => niveau(c, i)?.libelle || i).slice(0, 3).join(", ") + (z.l.niveaux?.length > 3 ? "…" : ""), z.l.condition].filter(t => t && t !== "undefined").join(" · ") || "Cas général") + " : " + dureeTxt(z.l)) : { x: null, choix: null };
    if (choix) plus.push("Plusieurs durées possibles : choisissez la situation du salarié.");
    else if (y && cond(y.l)) plus.push("Vérifiez que cette durée vise bien le salarié : " + y.l.condition + ".");
    const leg = motif === "licenciement" ? (s.anc >= 24 ? 2 : s.anc >= 6 ? 1 : 0) : 0, alertes = plus;
    let ret = null, origine = "";
    if (y) E.push(["Convention", dureeTxt(y.l) + (y.l.condition ? ` (${y.l.condition})` : "")]);
    else E.push(["Convention", connues ? "Aucune durée pour cette ancienneté" : "Aucune durée relevée pour cette situation"]);
    if (motif === "licenciement") E.push(["Code du travail (art. L. 1234-1)", leg ? `${leg} mois pour ${duree(s.anc)} d'ancienneté` : "Moins de 6 mois d'ancienneté : convention ou usage"]);
    else E.push(["Code du travail (art. L. 1237-1)", "Pas de durée légale : convention, à défaut usage"]);
    if (y && enMois(y.l) >= leg - .01) { ret = { duree: y.l.duree, unite: y.l.unite }; origine = "convention" } else if (leg) { ret = { duree: leg, unite: "mois" }; origine = "Code du travail" }
    if (!ret) return { choix: choix && { ligne: choix }, detail: E, regle: y?.r, titre: "Aucune durée fixée", sous: "Se référer aux usages de la profession.", alertes };
    if (motif === "licenciement" && y && leg) E.push(["Durée la plus longue", `${dureeTxt(ret)} (${origine})`]);
    if (s.handicap && motif === "licenciement") {
      if (enMois(ret) >= 3) E.push(["Travailleur handicapé (art. L. 5213-9)", "Pas de doublement : le préavis atteint déjà 3 mois"]);
      else { const d = ret.duree * 2; ret = enMois({ ...ret, duree: d }) > 3 ? { duree: 3, unite: "mois" } : { ...ret, duree: d }; E.push(["Travailleur handicapé (art. L. 5213-9)", `durée doublée, 3 mois au plus = ${dureeTxt(ret)}`]) }
    }
    let montant = null;
    if (s.sal) {
      const [f, t] = { mois: [1, ""], semaines: [12 / 52, " × 12 ÷ 52"], jours: [12 / 365, " × 12 ÷ 365"], jours_ouvres: [12 / 260, " × 12 ÷ 260"] }[ret.unite];
      montant = arr(s.sal * f * ret.duree);
      E.push(["Indemnité si le préavis est dispensé (brut)", `${eu(s.sal)}${t} × ${nb(ret.duree)} = ${eu(montant)}`]);
      alertes.push("Indemnité de préavis : ajouter les congés payés correspondants et les primes que le salarié aurait perçues (art. L. 1234-5).");
    }
    if (motif === "licenciement") alertes.push("Pas de préavis en cas de faute grave ou lourde. Il commence à la première présentation de la lettre de licenciement.");
    return { choix: choix && { ligne: choix }, detail: E, regle: y?.r, titre: dureeTxt(ret), sous: `Préavis ${motif === "licenciement" ? "de licenciement" : "de démission"} (${origine})`, valeur: ret, montant, alertes };
  }

  /* ---- Prime d'ancienneté ---- */
  const H35 = 35 * 52 / 12;
  /* Minimum mensuel conventionnel d'un niveau, temps plein */
  function minimum(c, niv, s, d) {
    const L = regles(c, "minima", { ...s, niv }, d, r => r.parametres.valeurs?.some(v => v.niveau === niv)).map(({ r, v }) => {
      const m = r.parametres.valeurs.find(z => z.niveau === niv).montant, u = r.parametres.unite;
      return { r, v, m: u === "horaire" ? arr(m * H35) : u === "annuel" ? arr(m / 12) : u === "mensuel" ? m : null, lu: m, u };
    }).filter(z => z.m != null);
    if (!L.length) return null;
    const M = new Set(L.map(z => z.m));
    return M.size > 1 && L[0].v < 1 ? { plusieurs: true, region: L.some(z => z.r.champ?.region) } : L[0];
  }
  function anciennete(c, s, x) {
    if (s.anc == null) return { manque: "Indiquez l'ancienneté." };
    const L0 = c.regles.filter(r => r.theme === "anciennete" && enVigueur(r, x.date) && (s.adherent || !r.champ?.adherents));
    const L = regles(c, "anciennete", s, x.date).map(y => ({ ...y, cle: y.r.id }));
    if (!L.length) return { titre: "Pas de prime prévue", sous: L0.length ? "La convention ne la prévoit pas pour cette catégorie." : "La convention ne prévoit pas de prime d'ancienneté.", detail: [], alertes: [] };
    const sur = L.filter(y => y.v === 1), { x: { r }, choix } = choisir(sur.length ? sur : L, s.choix?.regle, y => nomRegle(c, y.r));
    if (r.champ?.activite) s = { ...s, activite: r.champ.activite };
    const p = r.parametres, k = p.calcul || {}, ch = choix && { regle: choix }, base = { choix: ch, regle: r, detail: [], alertes: [] };
    if (k.note) base.alertes.push(k.note);
    if (k.impossible) return { ...base, titre: "Montant non calculable", sous: k.impossible };
    if (k.niveaux && s.niv && !k.niveaux.includes(s.niv)) return { ...base, titre: "Pas de prime prévue", sous: "La convention ne la prévoit pas pour ce niveau." };
    const an = s.anc / 12, tb = k.table?.[s.niv], pal = Array.isArray(tb) ? tb.map(([annees, taux]) => ({ annees, taux })) : p.paliers || [];
    if (k.table && !s.niv) return { ...base, titre: null, besoin: ["niv"], manque: "Choisissez le niveau : le montant en dépend." };
    if (k.table && tb == null) return { ...base, titre: "Pas de prime prévue", sous: "Le barème n'a pas de montant pour ce niveau." };
    const at = pal.filter(q => q.annees <= an + 1e-9).pop(), nx = pal.find(q => q.annees > an + 1e-9), min = Math.max(p.annees_min || 0, pal[0]?.annees || 0);
    const garantie = k.nature === "minimum_garanti";
    if ((pal.length && !at) || an < min) return { ...base, titre: "Pas encore de droit", sous: `Ouvert à partir de ${duree(min * 12)} d'ancienneté : encore ${duree(Math.max(1, Math.ceil(min * 12 - s.anc)))}.`, valeur: 0 };
    const V = k.variables || (p.base === "montant_fixe" ? [{ id: "montant", libelle: "Montant selon l'ancienneté", unite: "€", ref: "palier" }]
      : [p.base === "salaire_reel" ? { id: "salaire", libelle: "Salaire de base brut mensuel", unite: "€", ref: "salaire" } : { id: "minimum", libelle: "Minimum mensuel du niveau", unite: "€", ref: "minimum" }, { id: "taux", libelle: "Taux selon l'ancienneté", unite: "%", ref: "taux" }]);
    const F = k.formule || (p.base === "montant_fixe" ? "montant" : p.base === "salaire_reel" ? "salaire * taux" : "minimum * taux");
    const val = {}, lab = {}, champs = []; let besoinNiv = false;
    for (const v of V) {
      const [rf, id] = (v.ref || "").split(":"); let n = null, src = "", saisie = true;
      if (rf === "taux") { n = at.taux / 100; saisie = false }
      else if (rf === "palier") { n = at.taux; saisie = false }
      else if (rf === "annees") { n = Math.floor(an + 1e-9); saisie = false }
      else if (rf === "table") { n = Array.isArray(tb) ? at.taux : tb; saisie = false }
      else if (rf === "taux_niveau") { n = p.taux_par_niveau?.find(q => q.niveau === s.niv)?.taux ?? null; if (n == null) besoinNiv = true }
      else if (rf === "coefficient") { const z = niveau(c, s.niv); n = z?.coefficient ?? (z && /^\d{3}$/.test(z.id) ? +z.id : null); if (!s.niv) besoinNiv = true }
      else if (rf === "smic_mensuel") { n = x.smic(x.date); saisie = false }
      else if (rf === "salaire") n = s.sal ? s.sal / ((s.tps || 100) / 100) : null;
      else if (rf === "minimum") {
        const z = id || s.niv ? minimum(c, id || s.niv, s, x.date) : null;
        if (z?.m != null) { n = z.m; src = z.u === "mensuel" ? "" : `${eu(z.lu)} ${z.u === "horaire" ? "de l'heure × 151,67 h" : "par an ÷ 12"}` } else if (z?.plusieurs) src = z.region ? "choisissez la région" : "plusieurs montants selon l'activité"; else if (!s.niv) besoinNiv = true;
      } else if (v.defaut != null) n = v.defaut;
      const sa = s.valeurs?.[v.id]; if (saisie && sa != null) { n = sa; src = "saisi" }
      if (rf === "salaire" && s.sal) saisie = false;
      if (saisie) champs.push({ id: v.id, libelle: v.libelle, unite: v.unite, valeur: n, aide: src === "saisi" ? "" : src });
      val[v.id] = n;
      lab[v.id] = n == null ? v.libelle.toLowerCase() : v.unite === "%" ? nb(n * 100) + " %" : v.unite === "€" ? eu(n) : nb(n, 4);
      if (n != null) base.detail.push([v.libelle, (v.unite === "%" ? nb(n * 100) + " %" : v.unite === "€" ? eu(n) : nb(n, 4) + (v.unite === "nombre" ? "" : " " + v.unite)) + (rf === "taux" || rf === "palier" ? ` (palier de ${duree(at.annees * 12)})` : src && src !== "saisi" ? ` (${src})` : "")]);
    }
    base.champs = champs;
    if (nx && !garantie) base.suivant = `Prochain palier à ${duree(nx.annees * 12)} d'ancienneté`;
    if (Object.values(val).some(v => v == null)) return { ...base, titre: null, besoin: besoinNiv ? ["niv"] : [], manque: besoinNiv ? "Choisissez le niveau, ou saisissez la valeur manquante." : "Saisissez la valeur manquante." };
    const a = x.fx.lire(F), plein = x.fx.calculer(a, val), tps = s.tps || 100, pr = k.prorata !== false && tps !== 100, res = arr(plein * (pr ? tps / 100 : 1));
    base.detail.push(["Calcul", `${x.fx.ecrire(a, lab)}${pr ? ` × ${nb(tps)} % (temps de travail)` : ""} = ${eu(res)}`]);
    const parAn = k.periode === "annuel";
    return { ...base, titre: eu(res), sous: (garantie ? `Minimum garanti ${parAn ? "par an" : "par mois"}, ancienneté comprise : ce n'est pas une prime en plus du salaire` : `Prime d'ancienneté ${parAn ? "par an" : "par mois"}, en brut`), valeur: res };
  }

  /* ---- Maintien de salaire ---- */
  const LEGAL_MAINTIEN = (anc, at) => { const y = anc / 12, j = Math.min(90, 30 + 10 * Math.max(0, Math.floor((y - 1) / 5 + 1e-9))); return y < 1 ? null : { carence: at ? 0 : 7, periodes: [{ jours: j, taux: 90 }, { jours: j, taux: 200 / 3 }] } };
  /* Indemnités journalières brutes estimées : jour -> montant */
  function ijss(cas, sal, x) {
    const sj = sal * 3 / 91.25;
    if (cas === "maternite") { const b = arr(Math.min(sal, x.pmss) * 3 / 91.25 * .79); return { jour: () => b, txt: `salaire limité au plafond mensuel × 3 ÷ 91,25 − 21 % = ${eu(b)} par jour` } }
    if (cas === "pro") {
      const s1 = sal / 30.42, pl = Math.min(s1, x.pass * .00226 * 1), net = s1 * .79, a = arr(Math.min(pl * .6, net)), b = arr(Math.min(pl * .8, net));
      return { jour: i => i <= 28 ? a : b, txt: `60 % du salaire journalier = ${eu(a)}, puis ${eu(b)} à partir du 29e jour (80 %, sans dépasser le net)` };
    }
    const [y, m] = x.date.split("-").map(Number), veille = m === 1 ? `${y - 1}-12-31` : `${y}-${String(m - 1).padStart(2, "0")}-31`;
    const pl = 1.4 * x.smic(veille), b = arr(Math.min(sj, pl * 3 / 91.25) * .5);
    return { jour: i => i <= 3 ? 0 : b, txt: `50 % du salaire journalier${sal > pl ? " (salaire limité à 1,4 SMIC)" : ""} = ${eu(b)} par jour, après 3 jours de carence` };
  }
  function derouler({ carence, periodes, base, jours, deja, ij }) {
    const T = []; let total = 0;
    for (let i = 1; i <= jours; i++) {
      let k = i - carence, taux = 0, reste = k + deja;
      if (k > 0) for (const p of periodes) { if (reste <= p.jours) { taux = p.taux; break } reste -= p.jours }
      const v = ij(i), m = taux ? Math.max(0, base * taux / 100 - v) : 0, t = T.at(-1);
      if (t && t.taux === taux && Math.abs(t.ij - v) < 1e-9 && t.car === (k <= 0)) { t.a = i; t.n++ } else T.push({ de: i, a: i, n: 1, taux, ij: v, car: k <= 0, m });
      total += m;
    }
    return { T, total: arr(total) };
  }
  function maladie(c, s, x) {
    if (s.anc == null) return { manque: "Indiquez l'ancienneté." };
    const cas = s.arret || "maladie", jours = Math.min(1095, Math.max(0, Math.round(s.jours ?? 0))), deja = Math.max(0, Math.round(s.deja || 0));
    const org = r => { const o = r.parametres.origine || "toutes"; return o === "toutes" || o === (cas === "pro" ? "professionnelle" : "non_professionnelle") };
    const tous = regles(c, "maladie", s, x.date, r => cas === "maternite" ? r.parametres.cas === "maternite" : r.parametres.cas !== "maternite" && org(r));
    const hosp = tous.filter(y => y.r.parametres.cas === "hospitalisation"), gen = tous.filter(y => y.r.parametres.cas !== "hospitalisation");
    let L = (cas === "hospitalisation" && hosp.length ? hosp : gen).map(y => ({ ...y, cle: y.r.id }));
    const sur = L.filter(y => y.v === 1); if (sur.length && s.niv) L = sur;
    /* à champ égal, la règle propre à l'origine de l'arrêt prime sur la règle « toutes origines » */
    const pr = L.filter(y => (y.r.parametres.origine || "toutes") !== "toutes"); if (pr.length) L = L.filter(y => pr.includes(y) || !pr.some(z => JSON.stringify(z.r.champ) === JSON.stringify(y.r.champ)));
    const { x: y, choix } = L.length ? choisir(L, s.choix?.regle, z => nomRegle(c, z.r)) : { x: null, choix: null };
    const p = y?.r.parametres, net = p?.assiette === "net", E = [], alertes = [], R = { choix: choix && { regle: choix }, regle: y?.r, detail: E, alertes, net, tableaux: [] };
    if (cas === "hospitalisation" && !hosp.length && y) alertes.push("La convention ne prévoit pas de règle propre à l'hospitalisation : règle générale appliquée.");
    if (!s.sal) return { ...R, manque: "Indiquez le salaire brut mensuel." };
    if (!jours) return { ...R, manque: "Indiquez la durée de l'arrêt." };
    if (net && !s.net) return { ...R, besoin: ["net"], manque: "Cette convention maintient le salaire net : indiquez aussi le net mensuel." };
    const auto = ijss(cas, s.sal, x), man = s.ij != null, ij = man ? (i => cas === "maladie" || cas === "hospitalisation" ? (i <= 3 ? 0 : s.ij) : s.ij) : auto.jour;
    const jourB = s.sal * 12 / 365;
    E.push(["Salaire journalier", `${eu(s.sal)} × 12 ÷ 365 = ${eu(jourB)}`]);
    E.push(["Indemnités journalières (brut)", man ? `${eu(s.ij)} par jour (saisi)` : auto.txt]);
    let conv = null, leg = null;
    if (p) {
      const pal = [...p.paliers].sort((a, b) => a.anciennete_min_annees - b.anciennete_min_annees).filter(q => q.anciennete_min_annees * 12 <= s.anc + 1e-9).pop();
      if (!pal || s.anc < (p.anciennete_min_mois || 0)) E.push(["Convention", `pas de droit avant ${duree(Math.max(p.anciennete_min_mois || 0, (p.paliers[0]?.anciennete_min_annees || 0) * 12))} d'ancienneté`]);
      else {
        const f = p.deduction_ij === "nettes" ? .933 : p.deduction_ij === "non" ? 0 : 1, carence = pal.carence_jours ?? p.carence_jours ?? 0;
        conv = derouler({ carence, periodes: pal.periodes, base: net ? s.net * 12 / 365 : jourB, jours, deja, ij: i => ij(i) * f });
        if (net) E.push(["Salaire net journalier", `${eu(s.net)} × 12 ÷ 365 = ${eu(s.net * 12 / 365)}`]);
        if (f === .933) E.push(["IJ nettes déduites", "IJ brutes − 6,7 % (CSG et CRDS)"]);
        if (f === 0) E.push(["IJ", "non déduites selon la convention"]);
        E.push(["Convention", `carence ${carence} jour${carence > 1 ? "s" : ""}, ${pal.periodes.map(q => `${q.jours} jours à ${nb(q.taux)} %`).join(" puis ")}`]);
        R.tableaux.push({ titre: "Convention" + (net ? " (en net)" : ""), ...conv });
        if (p.plafond_net && !net) alertes.push("La convention interdit de verser plus que le net habituel : à contrôler sur le bulletin.");
        if (p.assiette === "non_precise") alertes.push("La convention ne précise pas brut ou net : calcul fait en brut.");
      }
    } else E.push(["Convention", cas === "maternite" ? "pas de maintien relevé pour la maternité" : "aucun maintien relevé pour cette situation"]);
    if (cas !== "maternite") {
      const l = LEGAL_MAINTIEN(s.anc, cas === "pro");
      if (l) { leg = derouler({ ...l, base: jourB, jours, deja, ij }); E.push(["Code du travail (art. D. 1226-1 à D. 1226-3)", `carence ${l.carence} jour${l.carence > 1 ? "s" : ""}, ${l.periodes[0].jours} jours à 90 % puis ${l.periodes[1].jours} jours à 66,67 %`]); R.tableaux.push({ titre: "Code du travail", ...leg }) }
      else E.push(["Code du travail (art. L. 1226-1)", "pas de droit avant 1 an d'ancienneté"]);
      if (cas === "pro") alertes.push("Accident de trajet : le Code du travail applique 7 jours de carence ; choisissez « Maladie » si la convention le traite ainsi.");
    }
    if (!conv && !leg) return { ...R, titre: "Pas de maintien", sous: "Ni la convention ni le Code du travail n'ouvrent de droit dans cette situation.", valeur: 0 };
    if (conv && leg && net) {
      alertes.push("Convention en net, Code du travail en brut : comparer après passage en paie et retenir le plus favorable.");
      return { ...R, titre: eu(conv.total) + " net", sous: `Complément de l'employeur selon la convention ; Code du travail : ${eu(leg.total)} brut`, valeur: conv.total, legal: leg.total };
    }
    const retConv = conv && (!leg || conv.total >= leg.total), t = retConv ? conv : leg;
    if (conv && leg) E.push(["Comparaison pour cet arrêt", `convention ${eu(conv.total)}, Code du travail ${eu(leg.total)}`]);
    alertes.push("Complément versé par l'employeur, IJ déduites ; déduire aussi la part employeur des prestations de prévoyance.");
    return { ...R, titre: eu(t.total) + (net && retConv ? " net" : " brut"), sous: `Complément de l'employeur sur ${jours} jour${jours > 1 ? "s" : ""} d'arrêt (${conv && leg && conv.total === leg.total ? "convention et Code du travail identiques" : retConv ? "convention" : "Code du travail" + (conv ? ", plus favorable" : "")})`, valeur: t.total, legal: leg?.total ?? null, conventionnel: conv?.total ?? null };
  }

  /* ---- Indemnités de rupture ---- */
  function courbe(C, mois, age) {
    const c = C.filter(x => (x.age_min || 0) <= (age ?? 45)).pop() || C[0], s = c.segments.split(" ").map(z => z.split(":").map(Number)).filter(z => z[0] <= mois).pop();
    return s[1] + (s[2] || 0) * (mois - s[0]);
  }
  function legalRupture(motif, m) {
    const y = m / 12;
    if (motif === "depart_retraite") { const v = y >= 30 ? 2 : y >= 20 ? 1.5 : y >= 15 ? 1 : y >= 10 ? .5 : 0; return { mois: v, txt: v ? `${nb(v)} mois à partir de ${y >= 30 ? 30 : y >= 20 ? 20 : y >= 15 ? 15 : 10} ans` : "rien avant 10 ans d'ancienneté", art: "D. 1237-1" } }
    const pro = motif === "inaptitude_pro";
    if (m < 8 && !pro) return { mois: 0, txt: "rien avant 8 mois d'ancienneté", art: "L. 1234-9" };
    const a = Math.min(y, 10), b = Math.max(0, y - 10), v = (a / 4 + b / 3) * (pro ? 2 : 1), t = `${nb(a)} an${a >= 2 ? "s" : ""} × 1/4${b ? ` + ${nb(b)} an${b >= 2 ? "s" : ""} × 1/3` : ""}`;
    return { mois: v, txt: `${pro ? `(${t}) × 2` : t} = ${nb(v, 4)} mois`, art: pro ? "L. 1226-14, R. 1234-2" : "R. 1234-2" };
  }
  const MOTR = { licenciement: "licenciement", licenciement_eco: "licenciement économique", inaptitude_non_pro: "licenciement pour inaptitude non professionnelle", inaptitude_pro: "licenciement pour inaptitude professionnelle", rupture_conventionnelle: "rupture conventionnelle", mise_retraite: "mise à la retraite", depart_retraite: "départ à la retraite" };
  function viseTxt(t, k) {
    if (!t || !k || k === "tous") return .5;
    let s = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/-/g, " "); const nc = /non cadre/.test(s); s = s.replace(/non cadres?/g, "");
    if (/^tous/.test(s)) return 1;
    const W = { cadre: /cadre|encadrement|ingenieur/, employe: /employe|administratif|collaborateur/, ouvrier: /ouvrier|execution/, technicien: /technicien/, agent_maitrise: /maitrise/, etam: /etam|employe|technicien|maitrise/ };
    if (!nc && !Object.values(W).some(r => r.test(s))) return .5;
    return (nc && k !== "cadre") || W[k]?.test(s) || (/etam/.test(s) && ETAM.includes(k)) ? 1 : 0;
  }
  const viseLigne = (t, k, n) => { const a = viseTxt(t, k), b = viseNiv(t, n); return b == null ? a : b && (a || /collaborateur/i.test(t)) ? 1 : 0 };
  function rupture(c, s, x) {
    const mo = s.rupture || "licenciement", m0 = mo === "licenciement_eco" ? "licenciement" : mo, k = categorie(c, s);
    if (s.anc == null) return { manque: "Indiquez l'ancienneté." };
    let L = regles(c, "indemnites", s, x.date).flatMap(({ r, v }) => r.parametres.lignes.map((l, i) => ({ r, l, cle: r.id + "#" + i, v: Math.min(v, viseLigne(l.salaries, k, niveau(c, s.niv))) }))).filter(y => y.l.motifs.includes(m0));
    if (L.some(y => y.v > 0)) L = L.filter(y => y.v > 0); if (L.some(y => y.v === 1)) L = L.filter(y => y.v === 1);
    const nom = y => y.l.salaries || nomRegle(c, y.r), { x: y, choix } = L.length ? choisir(L, s.choix?.ligne, z => nom(z) + (z.r.champ?.activite && z.l.salaries ? " · " + z.r.champ.activite : "")) : { x: null, choix: null };
    const E = [], alertes = [], l = y?.l, p = y?.r.parametres, R = { choix: choix && { ligne: choix }, regle: y?.r, detail: E, alertes };
    const C = l && (mo === "licenciement_eco" && l.courbes_eco || l.courbes), age = C?.some(z => z.age_min);
    if (age) { R.besoin = ["age"]; if (s.age == null) return { ...R, manque: "Le montant dépend de l'âge : indiquez-le." } }
    if (choix) alertes.push("Plusieurs règles possibles : choisissez la situation du salarié.");
    const s12 = s.s12 || s.sal, s3 = s.s3 || s.sal;
    const hors = l && l.bareme.every(b => b.legal === undefined), lg = hors ? null : legalRupture(m0, s.anc);   // assistants maternels : l'indemnité légale ne s'applique pas
    let cv = null;
    if (C) { cv = courbe(C, s.anc, s.age); if (cv < 1e-9) cv = 0 }
    const sansCourbe = l && !C && l.bareme.some(b => b.mois != null);
    if (l) E.push(["Convention", sansCourbe ? "calcul propre à la convention, à faire d'après sa formule : " + (l.formule || "voir le barème") : cv == null ? "pas d'indemnité propre : le Code du travail s'applique" : cv ? `${nb(cv, 4)} mois de salaire pour ${duree(s.anc)}${age ? ` et ${s.age} ans d'âge` : ""}` : `pas de droit à ${duree(s.anc)} d'ancienneté`]);
    else E.push(["Convention", "aucune règle relevée pour cette situation"]);
    if (lg) E.push([`Code du travail (art. ${lg.art})`, lg.txt]);
    if (sansCourbe) R.plancher = true;   // montant de la convention non calculé : le minimum légal n'est qu'un plancher
    if (sansCourbe) alertes.push("Le résultat affiché est le minimum légal : le comparer au montant de la convention.");
    if (m0 === "inaptitude_pro") alertes.push("Le doublement vise l'indemnité légale ; l'indemnité de la convention n'est doublée que si le texte le prévoit.");
    if (m0 === "licenciement") alertes.push("Pas d'indemnité en cas de faute grave ou lourde, sauf clause plus favorable de la convention.");
    alertes.push("L'ancienneté se compte jusqu'à la fin du préavis pour le montant ; retirer les absences qui ne comptent pas (rubrique « Absences et ancienneté »).");
    const mm = Math.max(cv || 0, lg?.mois || 0);
    if (!s12 && !s3) return { ...R, titre: sansCourbe ? (mm ? `Au moins ${nb(mm, 2)} mois de salaire` : "À calculer d'après la convention") : nb(mm, 2) + " mois de salaire", sous: `Indemnité de ${MOTR[mo]}. Indiquez le salaire pour obtenir le montant.`, mois: mm };
    const refL = Math.max(s12 || 0, s3 || 0), refC = p?.salaire_reference === "moyenne_12" && s12 ? s12 : refL;
    E.push(["Salaire de référence légal", s12 && s3 && s12 !== s3 ? `le plus élevé de ${eu(s12)} (12 mois) et ${eu(s3)} (3 mois) = ${eu(refL)}` : eu(refL)]);
    if (cv && refC !== refL) E.push(["Salaire de référence de la convention", `${eu(refC)} (moyenne des 12 derniers mois)`]);
    const mc = cv ? arr(cv * refC) : 0, ml = lg ? arr(lg.mois * refL) : 0;
    if (cv) E.push(["Montant de la convention", `${nb(cv, 4)} × ${eu(refC)} = ${eu(mc)}`]);
    if (lg?.mois) E.push(["Montant légal", `${nb(lg.mois, 4)} × ${eu(refL)} = ${eu(ml)}`]);
    const v = Math.max(mc, ml), org = Math.abs(mc - ml) < .02 ? (v ? "convention et Code du travail identiques" : "") : mc > ml ? "convention" + (lg?.mois ? ", plus favorable" : "") : "Code du travail" + (cv ? ", plus favorable" : "");
    return { ...R, titre: sansCourbe ? (v ? "Au moins " + eu(v) : "À calculer d'après la convention") : v ? eu(v) : "Pas d'indemnité", sous: `Indemnité de ${MOTR[mo]}${org ? ` (${org})` : ""}`, valeur: v, legal: ml, conventionnel: mc };
  }
  return { preavis, anciennete, maladie, rupture, minimum, niveau, viseNiv, categorie, duree, courbe, legalRupture, MOTR };
})();
if (typeof module !== "undefined") module.exports = Calculs;
