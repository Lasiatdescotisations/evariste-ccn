# Contribuer à Évariste CCN

## Corriger ou compléter une règle

1. Sur la page, cliquez sur **« Modifier sur GitHub »** sous la règle. GitHub ouvre `ccn/<IDCC>.json` dans son éditeur (il vous propose de créer une copie du dépôt si vous n'avez pas les droits).
2. Modifiez la règle. Le lien **« Voir la règle dans le fichier »** donne la ligne exacte.
3. Indiquez la source : identifiant `KALIARTI…` de l'article (dans l'adresse Légifrance `legifrance.gouv.fr/conv_coll/id/KALIARTI…`), numéro d'article, texte `KALITEXT…`.
4. Proposez la modification (pull request). La validation automatique vérifie le schéma ; la page est republiée après fusion.

Vous ne voulez pas modifier vous-même ? Utilisez **« Signaler une erreur »** : le signalement est prérempli avec la convention et la règle, à envoyer par formulaire (sans compte, réponse privée) ou par ticket GitHub (public).

## Règles de rédaction

- **Une nouvelle version ne remplace pas l'ancienne** : on clôt la règle précédente (`effet.fin`) et on en ajoute une nouvelle, avec le même identifiant, date mise à part (`minima.2025`, `minima.2026`) : la page range l'ancienne sous la nouvelle. Seule la correction d'une erreur modifie une règle en place.
- **Date d'effet** : celle qui s'applique à toutes les entreprises de la branche (en général après l'extension). Un texte non étendu va dans `champ.adherents`.
- **Statut** : `brouillon` (extrait, non relu), `relu` (recoupé avec le texte, avec `verifie_le`), `valide`.
- **sans_disposition** : thème vérifié pour lequel la convention ne prévoit rien de plus que la loi.

## Absences et ancienneté

Thème `anciennete_absences` : pour chaque absence, `prise_en_compte` vaut `totale`, `moitie`, `limitee` ou `aucune`. Une limite se décrit avec `mode` (`excedent` : seul l'excédent au-delà de `limite_jours` est déduit ; `plafond_cumule` ; `seuil` : comptée si l'absence continue ne dépasse pas la limite). Les absences non citées suivent le Code du travail (`reference/code-travail.json`, clé `anciennete_absences`).

## Calculateurs

`outils/calculs.js` contient les quatre calculateurs de la page (préavis, maintien de salaire en maladie, prime d'ancienneté, indemnités de rupture). Ce sont des fonctions pures : elles reçoivent une convention, la situation du salarié et les valeurs légales, et rendent le résultat avec le détail du calcul. Rien n'est enregistré ni envoyé. Chaque résultat compare la convention au Code du travail et retient le plus favorable au salarié.

- **`courbes`** (lignes d'indemnités) : montant en mois de salaire pour chaque ancienneté, en segments « mois:valeur:pente ». Le validateur vérifie que la courbe redonne le `bareme` affiché. Sans courbe, la page affiche la formule du texte et le minimum légal.
- **`calcul`** (règles d'ancienneté) : formule propre à la convention. Sans ce champ : minimum du niveau × taux, salaire × taux ou montant du palier, au prorata du temps de travail.
- **Préavis** : la ligne la plus précise l'emporte (niveau, puis catégorie, puis tous), et à précision égale l'ancienneté minimale la plus élevée. Si le texte ne permet pas de trancher, la page demande la situation.

Après toute modification d'une convention ou d'un calculateur : `node outils/test_calculs.js` (cas recalculés à la main, puis toutes les conventions et tous les niveaux).

## Échéances et alertes

L'onglet « Échéances et alertes » suit les conventions favorites (enregistrées dans le navigateur).

- **Échéancier (12 mois)** : règles dont `effet.debut` est à venir, règles dont `effet.fin` approche sans suite connue, valeurs légales `suivant`, et primes annuelles dont les lignes portent `echeances` : `nature` (`paie`, `limite` ou `appreciation`), `mois`, `jour`, `texte`, et `exercice: "precedent"` si la prime versée se rapporte à l'année d'avant. Si l'article ne fixe pas de date, ne rien inventer : décrire la modalité dans `versement`.
- **Alertes** : `reference/alertes.json` (textes parus, articles à venir, Journal officiel) et les notes de type `regles` ou `corrections` qui visent 6 conventions au plus. Un texte cité par une règle est affiché « Repris dans les règles » ; sinon, ajouter `"suite": "repris"` ou une courte explication à son alerte.

## Notes de mise à jour

L'onglet « Nouveautés » affiche `reference/notes.json` : une entrée par jour de publication, la plus récente en premier. À chaque changement visible (convention ajoutée, règle actualisée, nouvelle fonction, correction), ajoutez un point à l'entrée du jour, ou créez-la. `type` vaut `conventions`, `regles`, `travail`, `page` ou `corrections` ; `idcc` (facultatif) liste les conventions concernées, affichées en boutons. Le numéro de version est calculé à la génération.

## Vérifier avant d'envoyer

```sh
pip install jsonschema
python3 outils/valider.py
node outils/test_calculs.js
```
