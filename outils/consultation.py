#!/usr/bin/env python3
"""Génère la page de consultation autonome des fichiers ccn/*.json.

  python3 outils/consultation.py                      -> consultation.html (page privée)
  python3 outils/consultation.py --site DEPOT [SORTIE] -> page publique Évariste CCN avec liens d'édition GitHub
                                                         (DEPOT = propriétaire/dépôt ; SORTIE par défaut site/index.html)
"""
import glob, json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def charger(f):
    txt = open(f, encoding="utf-8").read()
    c = json.loads(txt)
    lignes = txt.split("\n")
    for r in c.get("regles", []):  # ligne de la règle dans le fichier, pour le lien « Voir la règle »
        cle = '"id": ' + json.dumps(r["id"], ensure_ascii=False)
        r["_l"] = next((i + 1 for i, l in enumerate(lignes) if l.strip().startswith(cle)), None)
    return c

data = [charger(f) for f in sorted(glob.glob(os.path.join(R, "ccn", "*.json")))]
site = None
if "--site" in sys.argv:
    i = sys.argv.index("--site")
    site = {"depot": sys.argv[i + 1], "branche": "main", "titre": "Évariste CCN", "sous_titre": "La convention collective exécutable & libre",
            "licence_donnees": "Licence Ouverte 2.0 (Etalab)", "licence_code": "licence MIT",
            # Formulaire de signalement : adresse publique et numéro de chaque question (voir README)
            "formulaire": {"url": "https://docs.google.com/forms/d/e/1FAIpQLScjBUZPZL2US6_g4dRDF3maBJN_XL3u3NjC2V6N8n-rsLqMiA/viewform",
                           "champs": {"regle": "entry.482907536", "erreur": "entry.870996808", "source": "entry.675058504", "joint": "entry.2093488997"}}}
    out = sys.argv[i + 2] if len(sys.argv) > i + 2 else os.path.join(R, "site", "index.html")
else:
    out = os.path.join(R, "consultation.html")
import subprocess
def git(*a):
    try: return subprocess.run(["git", "-C", R, *a], capture_output=True, text=True, check=True).stdout.strip()
    except Exception: return ""
ver = None
if git("rev-list", "--count", "HEAD"):
    h, d = (git("log", "-1", "--format=%h %cs") + " ").split(" ")[:2]
    ver = {"num": "1." + git("rev-list", "--count", "HEAD"), "commit": h, "date": d}
notes = json.load(open(os.path.join(R, "reference", "notes.json"), encoding="utf-8"))
for n in notes["notes"]:  # version publiée en fin de journée = nombre de commits à cette date
    nb = git("rev-list", "--count", "--before=" + n["date"] + "T23:59:59+0100", "HEAD")
    if nb and nb != "0": n["version"] = "1." + nb
blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
lire = lambda *p: json.dumps(json.load(open(os.path.join(R, *p), encoding="utf-8")), ensure_ascii=False)
html = (open(os.path.join(R, "outils", "consultation.tpl.html"), encoding="utf-8").read()
        .replace("/*CALCULS*/", open(os.path.join(R, "outils", "calculs.js"), encoding="utf-8").read())
        .replace("/*LOGO3D*/", open(os.path.join(R, "outils", "logo3d.js"), encoding="utf-8").read())
        .replace("/*DATA*/[]", blob).replace("/*CT*/null", lire("reference", "code-travail.json"))
        .replace("/*SMIC*/null", lire("reference", "smic.json")).replace("/*SITE*/null", json.dumps(site, ensure_ascii=False)).replace("/*VER*/null", json.dumps(ver))
        .replace("/*NOTES*/null", json.dumps(notes, ensure_ascii=False).replace("</", "<\\/"))
        .replace("/*ART*/null", lire("reference", "articulation.json").replace("</", "<\\/"))
        .replace("/*SRC*/null", lire("reference", "sources.json").replace("</", "<\\/"))
        .replace("/*ALE*/null", lire("reference", "alertes.json").replace("</", "<\\/"))
        .replace("/*PIC*/null", lire("reference", "pictogrammes.json")))
if site:
    html = re.sub(r"<title>.*?</title>", "<title>Évariste CCN · La convention collective exécutable &amp; libre</title>", html, count=1)
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, "w", encoding="utf-8").write(html)
print(out, len(html))
