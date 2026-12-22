# imc-layer-studio

Mesure des couches intermétalliques (IMC) et métalliques sur des micrographies de coupes : Ni, IMC, Cu₆Sn₅, Cu₃Sn…
On ouvre les images, les lignes entre couches sont détectées, on les corrige à la main si besoin,
puis on lit et on exporte les épaisseurs.

Tout le calcul se fait dans le navigateur : **les images ne quittent pas le PC**. Ni Fiji ni Java ne sont nécessaires.

## Utilisation

**Hors ligne** : [télécharger `IMC_layer_studio.zip`](https://github.com/El8art0/imc-layer-studio/releases/latest/download/IMC_layer_studio.zip)
(67 Mo), le décompresser, puis double-cliquer sur `IMC_layer_studio_offline.html`. Il s'ouvre dans Chrome ou Edge, sans internet.

```text
IMC_layer_studio/
├── IMC_layer_studio_offline.html   l'application
├── LISEZ-MOI.txt
├── samples/                        9 images d'exemple et leurs valeurs attendues
└── exports/                        pour ranger ce que l'application exporte
    ├── results/  series/  training/
    ├── stacks/                     piles de couches, avec deux exemples
    └── annotations_settings/
```

**En ligne** : [page IMC layer studio](https://claude.ai/artifact/9cXMZ23EzmyyqsxzTWCZce) sur claude.ai,
réservée aux personnes avec qui elle est partagée.

| Étape | Ce qu'on y fait |
|---|---|
| **1 Set up** | Choisir la pile de couches, vérifier l'échelle (lue sur la barre verte en T, ou px/µm saisis), redresser l'image. |
| **2 View** | Image, phases, fausses couleurs, mélange ou contours ; lignes affichées ; luminosité (affichage seulement). |
| **3 Fix lines** | Dessiner par-dessus une ligne, puis l'accrocher au contour ou la garder telle quelle ; mesure manuelle de contrôle. |
| **4 Results** | Profil, dispersion, tableau de série, exports (zip, CSV, PNG, données d'entraînement). |

**Annotate** ajoute du texte, des flèches, des formes et une barre d'échelle sur un calque séparé, modifiable et exporté avec l'image.

Les piles de couches s'exportent en fichiers `.imcstack`, au même format que le panneau Fiji.

**Échelle** : toutes les épaisseurs en dépendent. Pour comparer avec un rapport, saisir le même px/µm que lui.

## Contenu

| Dossier | Rôle |
|---|---|
| `app/` | L'application : `index.html`, `app.js` (interface), `core.js` (détection), `worker.js` (calcul en arrière-plan). |
| `dist/` | Version hors ligne en un seul fichier, **générée** : ne pas la modifier à la main. |
| `samples/` | [9 micrographies d'exemple](samples/README.md), avec les valeurs attendues. |
| `scripts/` | `build-offline.mjs` génère `dist/` ; `package-release.mjs` prépare le zip de release. |
| `release/` | Texte d'accueil du zip. |
| `tests/` | Tests de la détection sur des micrographies de synthèse. |
| `vendor/` | JSZip 3.10.1, intégré à la version hors ligne. |
| `docs/adr/` | Décisions d'architecture. |

À part les images de `samples/`, publiées exprès, les micrographies, mesures et rapports réels **ne doivent pas être ajoutés** à ce dépôt.

## Développement

Node 22 ou plus récent, aucune dépendance à installer.

```bash
npm test         # tests de la détection
npm run build    # régénère dist/ après toute modification de app/
npm run check    # syntaxe, et dist/ à jour
```

Pour essayer une modification, lancer `npm run build` puis ouvrir le fichier de `dist/`.

Voir [CONTRIBUTING.md](CONTRIBUTING.md), [ROADMAP.md](ROADMAP.md) et [CHANGELOG.md](CHANGELOG.md).

## Licence

Le code et les images de `samples/` sont sous [licence MIT](LICENSE) : on peut les réutiliser et les redistribuer
en gardant la mention de copyright.
JSZip garde sa propre licence ([`vendor/jszip-LICENSE.md`](vendor/jszip-LICENSE.md)).
