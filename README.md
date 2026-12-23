# Évariste CCN

**La convention collective exécutable & libre** : une base ouverte, versionnée et sourcée article par article des règles conventionnelles utiles à la paie.

Page de consultation : https://lasiatdescotisations.github.io/evariste-ccn/

Pour chaque convention collective (IDCC) : minima par classification, prime d'ancienneté, maintien de salaire maladie, majorations, préavis, période d'essai, primes, congés et absences, jours fériés, temps de travail, travail de nuit, et **absences comptées ou déduites de l'ancienneté**. Un onglet « Code du travail » donne les règles légales de référence.

Chaque règle porte sa période d'effet, son statut de relecture et sa source (identifiant KALI de l'article, lien Légifrance).

## Organisation

| Chemin | Contenu |
|---|---|
| `ccn/<IDCC>.json` | Une convention par fichier |
| `schema/ccn.schema.json` | Schéma JSON d'une convention |
| `reference/` | Règles légales (`code-travail.json`) et SMIC (`smic.json`) |
| `outils/valider.py` | Validation du schéma et de la cohérence |
| `outils/consultation.py` | Génération de la page |
| `outils/calculs.js` | Calculateurs (préavis, maladie, ancienneté, rupture) |

## Contribuer

Chaque règle de la page a un lien **« Modifier sur GitHub »** qui ouvre le fichier de la convention dans l'éditeur de GitHub, et un lien **« Signaler une erreur »**. Voir [CONTRIBUTING.md](CONTRIBUTING.md).

À chaque modification de `main`, la page est régénérée et publiée automatiquement (GitHub Actions).

## En local

```sh
pip install jsonschema
python3 outils/valider.py
python3 outils/consultation.py --site Lasiatdescotisations/evariste-ccn site/index.html
```

## Avertissement

Évariste CCN ne remplace pas la lecture des textes officiels publiés sur Légifrance. Les règles au statut `brouillon` n'ont pas été relues.

## Licences

- Données (`ccn/`, `reference/`, `schema/`) : [Licence Ouverte 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/). Les textes conventionnels cités proviennent de la base KALI (DILA), elle-même sous Licence Ouverte.
- Code (`outils/`, page) : licence MIT, voir [LICENSE](LICENSE).
