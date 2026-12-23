/* Tests des calculateurs : node outils/test_calculs.js
   1. cas recalculés à la main ; 2. toutes les conventions, tous les niveaux, sans erreur ni montant absurde. */
const fs = require("fs"), path = require("path"), assert = require("assert"), R = path.join(__dirname, "..");
const C = require("./calculs.js"), lire = f => JSON.parse(fs.readFileSync(path.join(R, f), "utf8"));
const tpl = fs.readFileSync(path.join(__dirname, "consultation.tpl.html"), "utf8"), a = tpl.indexOf("const FXF="), b = tpl.indexOf("const fxCourt=");
const fx = new Function(tpl.slice(a, b) + ";return {lire:fxParse,calculer:fxEval,ecrire:fxTxt}")();
const S = lire("reference/smic.json").periodes, X = { date: "2026-12-23", smic: d => S.filter(p => p.debut <= d).pop().mensuel, pass: 48060, pmss: 4005, fx };
const ccn = i => lire(`ccn/${i}.json`);
let n = 0; const eq = (v, w, t) => { n++; assert.ok(Math.abs(v - w) < .011, `${t} : ${v} au lieu de ${w}`) };

/* Indemnité légale (R. 1234-2) : 12 ans 6 mois = 10/4 + 2,5/3 mois */
eq(C.legalRupture("licenciement", 150).mois, 3.3333, "légal 12 ans 6 mois");
eq(C.legalRupture("licenciement", 7).mois, 0, "légal avant 8 mois");
eq(C.legalRupture("inaptitude_pro", 120).mois, 5, "légal doublé");
let r = C.rupture(ccn("1486"), { anc: 120, cat: "cadre", sal: 3000 }, X);
eq(r.valeur, 3000 * 10 / 3, "Syntec cadre, 10 ans : 1/3 de mois par année");
r = C.rupture(ccn("0016"), { anc: 120, cat: "ouvrier", s12: 2000, s3: 2100 }, X);
eq(r.valeur, 5250, "transport ouvrier 10 ans : légal 2,5 mois de 2 100 €");
r = C.rupture(ccn("3239"), { anc: 24, sal: 1000, choix: { ligne: "indemnites.am#0" }, activite: "Assistants maternels" }, X);
eq(r.valeur, 300, "assistant maternel : 1/80 de 24 mois à 1 000 €");
/* Préavis */
const pv = (i, s) => { const p = C.preavis(ccn(i), s, X); return p.valeur ? p.valeur.duree + " " + p.valeur.unite : p.titre };
const es = (v, w) => { n++; assert.strictEqual(v, w) };
es(pv("1486", { anc: 30, cat: "cadre" }), "3 mois"); es(pv("1486", { anc: 30, cat: "etam" }), "2 mois"); es(pv("1486", { anc: 6, cat: "etam" }), "1 mois");
es(pv("1979", { anc: 36, cat: "employe" }), "2 mois"); es(pv("1979", { anc: 36, cat: "employe", handicap: true }), "3 mois"); es(pv("1486", { anc: 6, cat: "etam", handicap: true }), "2 mois");
/* Règle choisie d'après le niveau nommé dans le texte */
r = C.rupture(ccn("3248"), { anc: 175, niv: "F11", s12: 3100, s3: 3250, age: 52 }, X);
eq(r.valeur, 3250 * (7 / 5 + (175 / 12 - 7) * 3 / 5) * 1.2, "métallurgie F11, 52 ans : 1/5 puis 3/5, majoré de 20 %"); es(r.choix, null);
const vn = (t, l) => C.viseNiv(t, { libelle: l });
es(vn("Groupes d'emplois A à E", "Groupe F, classe 11"), 0); es(vn("Niveaux I à III", "Niveau 2, échelon 4"), 1); es(vn("Classes 2 et 3", "Classe 3"), 1);
es(vn("(coefficient < 250)", "Palier 14, coefficient 250"), 0); es(vn("coefficient > 602 ou salarié logé", "Coefficient 580"), null); es(vn("Cadres", "Niveau 2"), null);
/* Prime d'ancienneté */
const pa = (i, s) => C.anciennete(ccn(i), s, X);
eq(pa("0675", { anc: 80, niv: "e1", tps: 80 }).valeur, 61.52 * .8, "0675 employé 1, 6 ans, 80 %");
eq(pa("0787", { anc: 120, cat: "employe" }).valeur, 1183.86 / 12, "0787, 9 ans");
eq(pa("0044", { anc: 75, niv: "205" }).valeur, 205 * 8.9 * .06, "chimie, coefficient 205, 6 ans");
eq(pa("1518", { anc: 60, niv: "c" }).valeur, 72.3, "animation, 5 ans : 10 points");
eq(pa("1527", { anc: 100 }).valeur, 64, "immobilier, 8 ans : 2 périodes");
eq(pa("1672", { anc: 300, niv: "C3", adherent: true }).valeur, 2558, "assurances classe 3, plafond 10 ans");
eq(pa("3109", { anc: 40, niv: "N1E1" }).valeur, 29.12, "3109 : 3 % de 970,63");
eq(pa("3222", { anc: 72, niv: "TAM-N5E1" }).valeur, 90.16, "3222 coefficient 185, 6 ans");
eq(pa("1517", { anc: 108, niv: "V" }).valeur, 1829 * .09, "1517 : minimum du niveau I");
eq(pa("3248", { anc: 130, niv: "C5", valeurs: { point: 5 } }).valeur, 110, "métallurgie C5, 10 ans, point 5 €");
eq(pa("3127", { anc: 60, tps: 50, valeurs: { heures: 70 } }).valeur, 10.5, "3127 : 0,15 € par heure, sans prorata");
es(pa("1486", { anc: 60, cat: "cadre" }).titre, "Pas de prime prévue");
/* Maintien : 40 jours, 2 400 € brut, 2 ans d'ancienneté. Légal : 7 jours de carence, 30 jours à 90 %, 3 jours à 2/3 */
const j = 2400 * 12 / 365, ij = 39.45;
r = C.maladie(ccn("1486"), { anc: 24, cat: "etam", sal: 2400, jours: 40 }, X);
eq(r.legal, 30 * (j * .9 - ij) + 3 * (j * 2 / 3 - ij), "maintien légal");
eq(r.conventionnel, 3 * j + 27 * (j - ij) + 10 * (j * .8 - ij), "maintien Syntec ETAM : 30 jours à 100 %, puis 80 %");
r = C.maladie(ccn("1979"), { anc: 24, cat: "employe", sal: 2400, jours: 20 }, X);
eq(r.valeur, 13 * (j * .9 - ij), "HCR 2 ans : seul le légal joue");
r = C.maladie(ccn("1486"), { anc: 80, cat: "cadre", sal: 5000, jours: 10 }, X);
eq(r.conventionnel, 10 * 5000 * 12 / 365 - 7 * 42.97, "IJ plafonnée à 42,97 €");
r = C.maladie(ccn("1486"), { anc: 24, cat: "etam", sal: 2400, jours: 30, deja: 60 }, X);
eq(r.conventionnel, 3 * j * .8 + 27 * (j * .8 - ij), "60 jours déjà pris : 30 jours à 80 %");

/* Toutes les conventions */
const vu = { titre: 0, manque: {} }, F = fs.readdirSync(path.join(R, "ccn")).filter(f => f.endsWith(".json"));
for (const f of F) {
  const c = lire("ccn/" + f), N = [undefined, ...c.classifications.flatMap(g => g.niveaux.map(z => z.id))];
  for (const niv of N) for (const anc of [3, 18, 61, 130, 260, 480]) for (const adherent of [false, true]) {
    const s = { niv, anc, adherent, sal: 2500, net: 1950, age: 58, jours: 45, tps: 100 }, T = [];
    for (const motif of ["licenciement", "demission"]) T.push(["préavis", C.preavis(c, { ...s, motif }, X)]);
    T.push(["ancienneté", C.anciennete(c, s, X)]);
    for (const arret of ["maladie", "hospitalisation", "pro", "maternite"]) T.push(["maintien", C.maladie(c, { ...s, arret }, X)]);
    for (const rupture of Object.keys(C.MOTR)) T.push(["rupture", C.rupture(c, { ...s, rupture }, X)]);
    for (const [k, z] of T) {
      n++; const t = `${c.idcc} ${k} ${niv} ${anc} ${adherent} : ${z.titre} ${z.manque || ""}`;
      assert.ok(z.titre || z.manque, t); assert.ok(!/NaN|undefined|null/.test(JSON.stringify([z.titre, z.sous, z.detail, z.choix, z.manque].map(q => q ?? ""))), t + JSON.stringify(z.detail));
      if (typeof z.valeur === "number") { assert.ok(z.valeur >= 0 && Number.isFinite(z.valeur), t); if (k === "ancienneté" && !/garanti/.test(z.sous)) assert.ok(z.valeur < 5000, t); if (k === "maintien") assert.ok(z.valeur <= 2500 * 12 / 365 * 45 + .02, t) }
      if (k === "rupture" && z.valeur != null && z.legal != null) assert.ok(z.valeur >= z.legal - .01, t);
      if (z.titre) vu.titre++; else vu.manque[k + " : " + z.manque] = (vu.manque[k + " : " + z.manque] || 0) + 1;
      if (process.argv[2] === "-v" && z.manque && niv && !/Classification/.test(z.manque)) (vu.ccn ??= {})[k + " " + c.idcc] = z.manque;
    }
  }
}
console.log(`${n} contrôles réussis, ${F.length} conventions. Résultats donnés : ${vu.titre}. Saisie demandée :`, vu.manque); if (vu.ccn) console.log(vu.ccn);
