# Mes fiches qui parlent

Un petit site gratuit pour que les élèves qui ne lisent pas encore écoutent leurs fiches sur une tablette.

- **Côté enseignants** (`prof.html`) : on dépose une fiche (PDF ou photo). Le site la découpe en morceaux, ajoute la lettre de page et les pastilles jaunes, enregistre la voix et fabrique le PDF à imprimer.
- **Côté élèves** (`index.html`) : l'élève touche son héros, puis sa page, puis le numéro, et il écoute.

Aucun prénom n'est enregistré. Le texte des fiches est lu, et la voix fabriquée, dans le navigateur de l'enseignant : aucune IA en ligne ne reçoit les fiches.

---

## Mise en ligne (une seule fois, environ 30 minutes)

### 1. Créer le compte GitHub (l'hébergeur du site)
1. Va sur <https://github.com/signup> et crée un compte, si possible avec ton adresse académique. Ton « username » apparaîtra dans l'adresse du site (exemple : `lucas-ulis`).
2. Crée un dépôt : bouton **New repository**. Nom : `fiches`. Coche **Public** (le site doit être lisible par la tablette ; il ne contient aucune donnée d'élève). Clique sur **Create repository**.
3. Sur la page du dépôt, clique sur **uploading an existing file**. Fais glisser **tout le contenu** du dossier `fiches-qui-parlent` (pas le dossier lui-même), puis clique sur **Commit changes**.
   - Le dossier `.github` est caché sur Mac et Windows. S'il ne s'envoie pas, ce n'est pas grave : il ne sert qu'au réveil automatique (étape 5).
4. Va dans **Settings > Pages**. Sous « Branch », choisis `main`, puis `/ (root)`, et clique sur **Save**. Une ou deux minutes plus tard, le site est à l'adresse `https://TON-USERNAME.github.io/fiches/`.

### 2. Créer la base Supabase (l'armoire : fiches, sons, comptes)
1. Va sur <https://supabase.com>, clique sur **Start your project** puis **Continue with GitHub**.
2. Clique sur **New project**. Nom : `fiches`. Choisis un mot de passe de base de données et garde-le de côté (il ne sert presque jamais). Pour la **Region**, choisis l'Europe : Paris si elle est proposée, sinon Frankfurt. Clique sur **Create**.
3. Une fois le projet prêt, ouvre **SQL Editor > New query**. Colle tout le fichier `supabase/schema.sql`, puis clique sur **Run**.
4. Va dans **Authentication > Sign In / Providers** (ou **Settings**) et **désactive « Allow new users to sign up »**. C'est important : seul toi peux créer des comptes.

### 3. Brancher le site sur Supabase
1. Dans Supabase, ouvre **Project Settings > API** (ou le bouton **Connect**). Copie la **Project URL** et la clé **anon public**, qui peut aussi s'appeler « publishable ». Ces deux valeurs sont faites pour être publiques.
2. Dans GitHub, ouvre le fichier `config.js`, clique sur le crayon ✏️, colle les deux valeurs entre les guillemets, puis clique sur **Commit changes**.

### 4. Créer les comptes enseignants
1. Dans Supabase, va dans **Authentication > Users > Add user > Create new user**. Mets l'e-mail et un mot de passe provisoire, et coche **Auto Confirm User**.
2. Commence par **ton** compte. Ensuite, dans **SQL Editor**, lance les 2 lignes écrites tout en bas de `schema.sql`, avec ton adresse : c'est ce qui te donne les droits d'administrateur.
3. Ouvre `https://TON-USERNAME.github.io/fiches/prof.html`, connecte-toi, puis va dans l'onglet **Élèves** pour créer Sean et Gabano.
4. Crée ensuite un compte pour Mme Bensalloua, M. Ledda et Mme Cossaro, puis écris leur nom dans l'onglet **Collègues**. Ils peuvent changer leur mot de passe avec « Mon mot de passe ».

### 5. Le réveil automatique
Supabase gratuit se met en pause après une semaine sans activité (pendant les vacances, par exemple). Le fichier `.github/workflows/reveil.yml` fait une petite lecture deux fois par semaine pour l'éviter. Pour vérifier qu'il marche, va dans l'onglet **Actions** de GitHub.
Si le projet est quand même en pause : dans Supabase, clique sur **Restore project**.

### 6. La tablette
- Ouvre `https://TON-USERNAME.github.io/fiches/` (choisir « Élève ») dans le navigateur de la tablette, puis **Ajouter à l'écran d'accueil**.
- Pour qu'un élève arrive directement sur ses fiches, prends son **lien tablette** dans l'onglet Élèves (`…/fiches/eleve.html?e=…`).
- La tablette n'a besoin d'aucun compte : elle peut seulement écouter.

---

## Les voix
- La page **Essayer les voix** permet de comparer Siwis, Jessica, Pierre, Tom et Gilles sur une vraie fiche.
- La première fois, chaque voix se télécharge (environ 60 Mo) depuis huggingface.co, puis elle reste dans le navigateur.
- Si le réseau de l'école bloque huggingface.co, voir `voix/LISEZMOI.txt`.

## Bon à savoir
- **PDF fait à l'ordinateur** : le texte est récupéré exactement. **Photo** : le texte est reconnu automatiquement. Il faut le relire, car il peut y avoir des erreurs.
- On dépose la fiche **vierge**, sans le prénom de l'élève.
- **Retirer de la tablette** cache la fiche sans la perdre. **Supprimer** l'efface pour de bon.
- Sans `config.js` rempli, le site marche en **mode démo** : tout reste dans le navigateur de l'ordinateur.
- RGPD : informer le directeur d'école (registre des traitements). Les données sont hébergées en Europe. Les enseignants ont un compte, les élèves non.

## Bibliothèques utilisées (libres)
pdf.js, Tesseract.js, Piper (voix) avec onnxruntime-web, pdf-lib, lamejs, supabase-js. Leurs versions sont dans `vendor/VERSIONS.txt`.
