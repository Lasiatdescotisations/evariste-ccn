#!/usr/bin/env python3
"""Compare les minima conventionnels (règles de thème minima) au SMIC légal en vigueur.

Un minimum conventionnel inférieur au SMIC n'est pas applicable : c'est le SMIC qui joue.
La comparaison est brute (montant de la grille contre SMIC × durée de référence) :
elle ne tient pas compte des différences d'assiette (primes incluses, avantages en nature…).

Usage : python3 outils/smic.py [--date AAAA-MM-JJ] [ccn/1979.json ...]
"""
import argparse, datetime, glob, json, os

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SMIC = json.load(open(os.path.join(R, "reference", "smic.json"), encoding="utf-8"))


def smic_au(date):
    """Période SMIC en vigueur à la date (AAAA-MM-JJ), ou None avant la table."""
    ok = [p for p in SMIC["periodes"] if p["debut"] <= date]
    return ok[-1] if ok else None


def equivalent(regle, horaire):
    """SMIC exprimé dans l'unité du minimum de la règle."""
    p = regle["parametres"]
    base = p.get("base_horaire_mensuelle", SMIC["base_mensuelle"])
    if abs(base - 151.67) < 0.02:
        base = 35 * 52 / 12  # méthode du SMIC mensuel officiel (1 801,80 € pour 11,88 €/h)
    return round(horaire * {"horaire": 1, "mensuel": base, "annuel": base * 12}[p["unite"]], 2)


def periodes_smic(regle):
    """Périodes SMIC qui recouvrent la période d'effet de la règle : [(debut, fin, periode)]."""
    d0, d1 = regle["effet"]["debut"], regle["effet"].get("fin") or "9999-12-31"
    ps, out = SMIC["periodes"], []
    for i, p in enumerate(ps):
        fin = (datetime.date.fromisoformat(ps[i + 1]["debut"]) - datetime.timedelta(days=1)).isoformat() if i + 1 < len(ps) else "9999-12-31"
        if p["debut"] <= d1 and fin >= d0:
            out.append((max(p["debut"], d0), min(fin, d1), p))
    return out


def comparer(regle, date=None):
    """Niveaux sous le SMIC, à une date (par défaut : toute la période d'effet).

    Retourne [{debut, fin, smic_horaire, smic_equivalent, niveaux: [{niveau, montant, ecart}]}],
    une entrée par période SMIC où au moins un niveau est en dessous."""
    out = []
    if regle["parametres"].get("hors_smic"):
        return out
    for d0, d1, p in periodes_smic(regle):
        if date and not (d0 <= date <= d1):
            continue
        eq = equivalent(regle, p["horaire"])
        sous = [{"niveau": v["niveau"], "montant": v["montant"], "ecart": round(eq - v["montant"], 2)}
                for v in regle["parametres"]["valeurs"] if v["montant"] < eq]
        if sous:
            out.append({"debut": d0, "fin": None if d1 == "9999-12-31" else d1, "smic_horaire": p["horaire"],
                        "smic_equivalent": eq, "niveaux": sous})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date")
    ap.add_argument("fichiers", nargs="*")
    a = ap.parse_args()
    for f in a.fichiers or sorted(glob.glob(os.path.join(R, "ccn", "*.json"))):
        doc = json.load(open(f, encoding="utf-8"))
        for r in doc["regles"]:
            if r["theme"] != "minima":
                continue
            for c in comparer(r, a.date):
                print(f"{doc['idcc']} {r['id']} du {c['debut']} au {c['fin'] or '…'} : SMIC {c['smic_horaire']} €/h "
                      f"= {c['smic_equivalent']} ({r['parametres']['unite']}) ; sous le SMIC : "
                      + ", ".join(f"{n['niveau']} ({n['montant']}, -{n['ecart']})" for n in c["niveaux"]))


if __name__ == "__main__":
    main()
