# Option B — EXE Portable (zéro installation) via GitHub (ultra simple)

## Ce que ça fait
Tu vas **uploader** ce dossier sur GitHub, cliquer **un bouton**, et GitHub te fabrique le **.exe portable** pour toi. Tu n’as **rien** à installer.

## Étapes (3–5 minutes)
1. Va sur https://github.com et crée un compte (ou connecte-toi).
2. Clique **New** (nouveau repo) → nomme-le `hotel-marina` → **Create repository**.
3. Dans la page du repo, clique **Upload files** → **Drag & drop** **tout le dossier** (ou le ZIP décompressé) → **Commit changes**.
4. Crée un **tag** pour déclencher la build :
   - Clique **Create a new release** (onglet *Releases*) → **Draft a new release**.
   - Tag version: `v1.0.0` → **Publish release**.
5. Va dans l’onglet **Actions** → ouvre le workflow **Build Windows Portable EXE** → tu verras la progression.
6. À la fin, tu as 2 options pour récupérer le `.exe` :
   - **Releases** : le `.exe` est attaché à la *release* que tu viens de publier.
   - **Actions** : clique le job terminé → *Artifacts* → télécharge **portable-exe**.

## Résultat
Tu récupères un fichier `HotelMarina-<version>-win32-<arch>.exe` **portable** (pas besoin d’installer). Tu peux le mettre sur ton Bureau et **double-cliquer**.

## Remarques
- Si GitHub te demande d’“enabler” les actions, accepte.
- Tu peux refaire une release plus tard (ex. `v1.0.1`) pour regénérer un nouvel EXE.
- Pour une icône personnalisée, ajoute `build/icon.ico` et mets `"icon": "build/icon.ico"` dans `package.json → build.win`.
