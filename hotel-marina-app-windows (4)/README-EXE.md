# Packager Windows (.exe) — Hôtel & Marina

## Prérequis
- Windows 10/11
- Node.js LTS (v18+)
- Accès réseau (pour télécharger les dépendances)

## Étapes
```powershell
cd hotel-marina-app
npm install
npm run dist
```
- Le dossier `dist/` contiendra :
  - Un **installateur NSIS** (`.exe`) en un clic
  - Une version **portable** (`.exe`) sans installation

## Astuces
- Pour changer le nom/ID produit : `package.json -> build.productName` et `build.appId`
- Pour ajouter une icône personnalisée Windows (`.ico`) :
  1. Crée un dossier `build/`
  2. Ajoute `build/icon.ico`
  3. Dans `package.json -> build.win`, ajoute `"icon": "build/icon.ico"`
- Si tu veux signer numériquement l’EXE, configure les variables d'environnement de signature ou les champs `win.certificateSubjectName`/`win.certificateSha1` selon ta PKI.

## Commandes utiles
- `npm start` : lance l'app en mode développement
- `npm run dist` : génère l'installeur et l'exécutable portable
