#!/usr/bin/env python3
"""Valide les fichiers ccn/*.json.

1. Conformité au schéma (schema/ccn.schema.json).
2. Cohérence interne : identifiants uniques, niveaux référencés existants,
   périodes d'effet d'un même thème et d'un même champ sans chevauchement.
3. Option --kali <dossier data de @socialgouv/kali-data> : chaque article cité
   existe dans la convention et son état est relevé (alerte s'il n'est plus en vigueur).
4. Alerte pour chaque niveau de grille en vigueur aujourd'hui inférieur au SMIC
   (reference/smic.json, voir outils/smic.py).

Usage : python3 outils/valider.py [--kali /chemin/kali-data/data] [ccn/1486.json ...]
"""
import argparse, glob, json, os, re, sys
from jsonschema import Draft202012Validator
import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import smic

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def charger_kali(dossier, cont):
    chemin = os.path.join(dossier, cont + ".json")
    if not os.path.exists(chemin):
        return None
    arts = {}
    def parcourir(n, texte):
        d = n.get("data", {})
        if n["type"] == "section" and str(d.get("id", "")).startswith("KALITEXT"):
            texte = d["id"]
        if n["type"] == "article":
            arts[d.get("cid") or d.get("id")] = (texte, d.get("etat"))
        for c in n.get("children", []):
            parcourir(c, texte)
    with open(chemin, encoding="utf-8") as f:
        parcourir(json.load(f), None)
    return arts


def lire_courbe(courbes, mois, age):
    c = [x for x in courbes if x.get("age_min", 0) <= age][-1]
    s = [[float(y) for y in x.split(":")] for x in c["segments"].split()]
    s = [x for x in s if x[0] <= mois][-1]
    return s[1] + (s[2] if len(s) > 2 else 0) * (mois - s[0])


def valider(chemin, validateur, kali):
    erreurs, alertes = [], []
    with open(chemin, encoding="utf-8") as f:
        doc = json.load(f)
    for e in sorted(validateur.iter_errors(doc), key=lambda e: list(e.path)):
        erreurs.append(f"schéma {'/'.join(map(str, e.path))} : {e.message}")
    if erreurs:
        return erreurs, alertes
    if os.path.basename(chemin) != doc["idcc"] + ".json":
        erreurs.append("le nom du fichier doit être <idcc>.json")
    grilles = {}
    for g in doc["classifications"]:
        ids = [n["id"] for n in g["niveaux"]]
        if len(ids) != len(set(ids)):
            erreurs.append(f"grille {g['id']} : identifiants de niveau en double")
        for n in g["niveaux"]:
            for a in n.get("alias_dsn", []):
                try:
                    re.compile(a)
                except re.error as ex:
                    erreurs.append(f"grille {g['id']} niveau {n['id']} : alias invalide ({ex})")
        grilles[g["id"]] = set(ids)
    tous_niveaux = set().union(*grilles.values()) if grilles else set()
    vus, periodes = set(), {}
    for r in doc["regles"]:
        if r["id"] in vus:
            erreurs.append(f"règle {r['id']} en double")
        vus.add(r["id"])
        champ = r.get("champ", {})
        g = champ.get("grille")
        if g and g not in grilles:
            erreurs.append(f"règle {r['id']} : grille inconnue {g}")
        connus = grilles.get(g, tous_niveaux)
        cites = list(champ.get("niveaux", []))
        p = r["parametres"]
        cites += [v["niveau"] for v in p.get("valeurs", [])]
        cites += [x["niveau"] for x in p.get("taux_par_niveau", [])]
        for l in p.get("lignes", []):
            cites += l.get("niveaux", [])
            if l.get("courbes") and "bareme" in l:   # la courbe du calculateur redonne le barème affiché
                for b in l["bareme"]:
                    for age, cle in ((45, "mois"), (58, "mois_58")):
                        if b.get(cle) is not None and abs(lire_courbe(l["courbes"], b["anciennete_mois"], age) - b[cle]) > 2e-4:
                            erreurs.append(f"règle {r['id']} : courbe différente du barème à {b['anciennete_mois']} mois ({cle})")
        calcul = p.get("calcul", {})
        cites += list(calcul.get("niveaux", [])) + list(calcul.get("table", {}))
        cites += [v["ref"][8:] for v in calcul.get("variables", []) if v.get("ref", "").startswith("minimum:")]
        for n in cites:
            if n not in connus:
                erreurs.append(f"règle {r['id']} : niveau inconnu {n}")
        if r["theme"] == "minima" and g:
            manquants = grilles[g] - {v["niveau"] for v in p["valeurs"]}
            if manquants:
                alertes.append(f"règle {r['id']} : pas de minimum pour {sorted(manquants)}")
        cle = (r["theme"], json.dumps(champ, sort_keys=True), p.get("origine", "toutes"), p.get("type") if r["theme"] == "taux" else None, p.get("cas") if r["theme"] == "maladie" else None)
        debut, fin = r["effet"]["debut"], r["effet"].get("fin") or "9999-12-31"
        for (d2, f2, id2) in periodes.get(cle, []):
            if debut <= f2 and d2 <= fin:
                erreurs.append(f"règles {id2} et {r['id']} : périodes d'effet qui se chevauchent")
        periodes.setdefault(cle, []).append((debut, fin, r["id"]))
        if r["statut"] != "brouillon" and "verifie_le" not in r:
            erreurs.append(f"règle {r['id']} : statut {r['statut']} sans date verifie_le")
    auj = datetime.date.today().isoformat()
    for r in doc["regles"]:
        if r["theme"] == "minima":
            for c in smic.comparer(r, auj):
                alertes.append(f"{r['id']} : sous le SMIC ({c['smic_horaire']} €/h, soit {c['smic_equivalent']} en {r['parametres']['unite']}) : "
                               + ", ".join(n["niveau"] for n in c["niveaux"]))
    if kali and "cont" not in doc["kali"]:
        alertes.append("CCN absente de KALI (accords lus au Bulletin officiel) : contrôle des articles non fait")
    elif kali and "piste" in doc["kali"] and "kali_data" not in doc["kali"]:
        alertes.append("CCN absente de kali-data (sources lues via PISTE) : contrôle des articles non fait")
    elif kali:
        arts = charger_kali(kali, doc["kali"]["cont"])
        if arts is None:
            alertes.append(f"{doc['kali']['cont']} absent des données KALI fournies")
        else:
            sources = [s for r in doc["regles"] for s in r["source"]] + [g["source"] for g in doc["classifications"] if "source" in g]
            for s in sources:
                if "article" not in s:
                    continue
                a = arts.get(s["article"])
                if a is None:
                    erreurs.append(f"article {s['article']} introuvable dans {doc['kali']['cont']}")
                elif a[0] != s["texte"]:
                    erreurs.append(f"article {s['article']} rattaché à {a[0]}, pas à {s['texte']}")
                elif not str(a[1]).startswith("VIGUEUR"):
                    alertes.append(f"article {s['article']} : état {a[1]}")
    return erreurs, alertes


def valider_notes():
    """Notes de mise à jour : dates en ordre décroissant, types connus, conventions présentes dans ccn/."""
    with open(os.path.join(RACINE, "reference", "notes.json"), encoding="utf-8") as f:
        notes = json.load(f)["notes"]
    erreurs = []
    dates = [n["date"] for n in notes]
    for d in dates:
        try:
            datetime.date.fromisoformat(d)
        except ValueError:
            erreurs.append(f"date invalide : {d}")
    if dates != sorted(set(dates), reverse=True):
        erreurs.append("une seule entrée par date, la plus récente en premier")
    for n in notes:
        for p in n["points"]:
            if p["type"] not in ("conventions", "regles", "travail", "page", "corrections"):
                erreurs.append(f"{n['date']} : type inconnu « {p['type']} »")
            for i in p.get("idcc", []):
                if not os.path.exists(os.path.join(RACINE, "ccn", i + ".json")):
                    erreurs.append(f"{n['date']} : convention {i} absente de ccn/")
    return erreurs


def valider_articulation():
    """« Convention ou loi » : textes cités connus, thèmes et conventions présents dans la base."""
    with open(os.path.join(RACINE, "reference", "articulation.json"), encoding="utf-8") as f:
        a = json.load(f)
    themes = set()
    for ch in glob.glob(os.path.join(RACINE, "ccn", "*.json")):
        with open(ch, encoding="utf-8") as f:
            themes |= {r["theme"] for r in json.load(f)["regles"]}
    erreurs = [f"thème {t} sans classement" for t in sorted(themes - set(a["themes"]))]
    for k, t in a["themes"].items():
        if t["regime"] not in ("branche", "entreprise", "partage"):
            erreurs.append(f"{k} : régime inconnu « {t['regime']} »")
        if (t["regime"] == "partage") != bool(t.get("partage")):
            erreurs.append(f"{k} : « partage » attendu seulement pour le régime partage")
    for r in [r for t in a["themes"].values() for r in t["raisonnement"]] + a["general"]:
        erreurs += [f"texte inconnu {x}" for x in r["textes"] if x not in a["textes"]]
    for i, c in a["conventions"].items():
        if not os.path.exists(os.path.join(RACINE, "ccn", i + ".json")):
            erreurs.append(f"convention {i} absente de ccn/")
        erreurs += [f"{i} : matière inconnue {m}" for m in c.get("reserves", {}).get("matieres", []) if m not in a["matieres"]]
        erreurs += [f"{i} : thème inconnu {t}" for t in c.get("precisions", {}) if t not in a["themes"]]
    return erreurs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kali")
    ap.add_argument("fichiers", nargs="*")
    args = ap.parse_args()
    with open(os.path.join(RACINE, "schema", "ccn.schema.json"), encoding="utf-8") as f:
        validateur = Draft202012Validator(json.load(f))
    fichiers = args.fichiers or sorted(glob.glob(os.path.join(RACINE, "ccn", "*.json")))
    total = 0
    for chemin in fichiers:
        erreurs, alertes = valider(chemin, validateur, args.kali)
        total += len(erreurs)
        etat = "KO" if erreurs else "ok"
        print(f"{os.path.basename(chemin)} : {etat}")
        for e in erreurs:
            print("  erreur :", e)
        for a in alertes:
            print("  alerte :", a)
    if not args.fichiers:
        erreurs = valider_notes()
        total += len(erreurs)
        print("notes.json :", "KO" if erreurs else "ok")
        for e in erreurs:
            print("  erreur :", e)
        erreurs = valider_articulation()
        total += len(erreurs)
        print("articulation.json :", "KO" if erreurs else "ok")
        for e in erreurs:
            print("  erreur :", e)
    sys.exit(1 if total else 0)


if __name__ == "__main__":
    main()
