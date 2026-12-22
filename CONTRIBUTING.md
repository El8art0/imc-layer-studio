# Comment on travaille

Projet perso de Nicolas, mené comme un petit projet d'équipe : chaque fil de travail (humain ou Claude)
joue un des rôles ci-dessous. Le but est que chaque changement soit petit, relu, testé et réversible.

## Rôles

| Rôle | Fait | Ne fait pas |
|---|---|---|
| **Lead / archi** | Tient `ROADMAP.md`, découpe le travail en issues, écrit les ADR (`docs/adr/`). | Pas de code sans issue. |
| **Dev** | Une issue → une branche → une PR, petite et testée. | Jamais de commit direct sur `main`. |
| **Revue / QA** | Relit chaque PR, vérifie la CI et compare les mesures sur de vraies images si la détection change. | Ne fusionne pas : c'est Nicolas qui décide. |

## Flux

1. **Issue** : modèle « Bug » ou « Idée », avec un critère « c'est fini quand… ».
2. **Branche** depuis `main` : `<numéro>-<sujet-court>`, ex. `1-calque-annotations`.
3. **PR** vers `main`, qui remplit le modèle : `Ferme #<numéro>`, vérification, retour arrière,
   `CHANGELOG.md` (section « Non publié ») et `README.md` à jour.
4. **Revue** : CI verte + relecture. Les remarques se traitent dans la même PR.
5. **Fusion** : par Nicolas uniquement (squash).

## Règles du code

- **Aucune nouvelle donnée réelle sans l'accord de Nicolas** : ni micrographie, ni mesure, ni rapport. Le dépôt est public ;
  seules les images de `samples/` y sont publiées. Les tests utilisent
  des images de synthèse (`tests/synthetic.mjs`).
- Les images ne sont jamais envoyées hors du navigateur (voir [ADR 0001](docs/adr/0001-calcul-dans-le-navigateur.md)).
- `core.js` est le portage du panneau Fiji (IMC Layer Panel 1.7) et doit donner les mêmes nombres.
  Un changement qui modifie une épaisseur le dit dans la PR et dans le `CHANGELOG.md`.
- `dist/` se régénère avec `npm run build`, dans le même commit que la modification de `app/`.
- Les anciens fichiers `.imcstack` et les réglages enregistrés doivent rester lisibles.

## Vérifier avant d'ouvrir une PR

```bash
npm test
npm run build
npm run check
```

La CI GitHub Actions lance les tests et `check` sur chaque PR.

## Versions

`CHANGELOG.md` suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Une version = un tag `vX.Y.Z`
posé sur `main` quand Nicolas le décide, après avoir mis le même numéro dans `package.json` et `CHANGELOG.md`.
Nicolas publie la release sur GitHub ; `.github/workflows/release.yml` y ajoute alors `IMC_layer_studio.zip`.
