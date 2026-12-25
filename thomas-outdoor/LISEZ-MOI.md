# THOMAS Outdoor

Voile, parapente et cyclisme réunis dans une application web installable, faite pour Thomas.
Aucune dépendance à installer, aucune clé, aucun compte : des fichiers statiques servis par GitHub Pages.

## Mettre en ligne

1. Fusionner la branche dans `main`. L'application est alors à l'adresse `https://<compte>.github.io/<dépôt>/thomas-outdoor/`.
2. La collecte démarre avec la fusion (`.github/workflows/thomas-outdoor.yml`), puis passe toutes les 30 minutes. Elle dépose les actualités, les sites de vol et les positions dans une branche à part, `thomas-donnees`. Elle n'écrit jamais dans `main`.
3. Sur iPhone : ouvrir l'adresse dans Safari, puis Partager, « Sur l'écran d'accueil ».

Tout est en chemins relatifs : le dossier peut vivre dans son propre dépôt sans rien changer au code (déplacer aussi le workflow et y remplacer `thomas-outdoor/outils` par `outils`).

Pour l'essayer sur un ordinateur : `python3 -m http.server` à la racine du dépôt, puis `http://localhost:8000/thomas-outdoor/`.

## Compléter sans toucher au code

| Pour ajouter | Fichier |
|---|---|
| une source d'actualités (RSS ou Atom) | `donnees/flux.json` |
| une course à la voile, un relevé, un résultat | `donnees/courses.json` |
| un skipper | `donnees/skippers.json` |
| une compétition ou un coureur cycliste | `donnees/cyclisme.json` |

Dans l'application, Thomas peut aussi ajouter ses courses, ses marins, ses coureurs et ses sites de vol.

Un relevé de course se note ainsi, avec sa source : `{ "date", "leader", "bateau", "parcouru", "restant", "ecart", "second", "texte", "source", "url" }`. L'écran l'affiche toujours avec sa date, jamais comme une position en direct.

## D'où viennent les données

| Donnée | Source | Rythme |
|---|---|---|
| Prévisions, altitude, vagues, lieux | Open-Meteo (Météo-France, DWD, ECMWF, NOAA) | à l'ouverture, copie de 30 min |
| Vent mesuré | OpenWindMap, winds.mobi | à l'ouverture, copie de 4 min |
| Classements, biographies, photos | Wikipédia et Wikidata | à l'ouverture |
| Actualités | flux RSS des médias (titre, court extrait, lien, date) | collecte toutes les 30 min |
| Sites de vol, statuts, consignes | FFVL, base « Terrains de pratique » sur data.gouv.fr, Licence Ouverte 2.0 | une fois par jour |
| Positions du Vendée Globe | classements officiels publiés sur vendeeglobe.org | relecture 2024-2025 livrée, puis toutes les 4 heures en 2028 |
| Calendriers, parcours, relevés | sites cités sur chaque fiche | vérifiés à la main |
| Fonds de carte | IGN, OpenStreetMap, Natural Earth | |

Une source en panne est signalée. La dernière copie peut s'afficher, avec son âge. Rien n'est inventé.

## Organisation

- `js/app.js` : navigation, alertes, recherche. `js/vues/` : un fichier par écran. `js/sources/` : un fichier par type de source.
- `js/reseau.js` : cache daté et état de chaque source. `js/reglages.js` : favoris et préférences, gardés sur l'appareil.
- `js/alertes.js` : calcul des alertes. `js/assistant.js` : questions et réponses, avec sources.
- `outils/collecte.mjs` : collecte lancée par GitHub Actions. Une source en panne n'empêche pas les autres, et l'ancienne copie est gardée.
- `outils/ffvl.mjs` : base des sites de vol. `outils/vendee.mjs` et `outils/relecture-vendee.mjs` : positions du Vendée Globe.

## Notifications : ce qui est possible

Les alertes s'affichent dans l'application, et par le système tant qu'elle est ouverte. Sur Android avec l'application installée, une veille en arrière-plan prend le relais pour les départs. Sur iPhone, un envoi application fermée demande un serveur : à la place, le calendrier s'exporte dans l'agenda du téléphone, avec rappels.
