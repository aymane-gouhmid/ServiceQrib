# Livraison finale et démonstration — v1.0.0 en préparation

Cette branche prépare une revue humaine ; elle ne constitue ni une release ni le rapport académique. La fiche P22 du document `Projets_NoSQL.pdf`, page 10, et la copie accessible de `Consignes pédagogiques.pdf` ont été examinées. Le fichier nommé exactement `Consignes pédagogiques(2).pdf` n'a pas été retrouvé ; son identité avec la copie consultée n'est pas établie. Les exigences et preuves sont détaillées dans [la matrice](requirements-traceability.md).

## Prérequis et installation neuve

Prévoir Git, Node.js 24, npm, MongoDB Community 9.0.4, `mongosh`, et MongoDB Compass pour l'exploration. Le serveur MongoDB doit être un Replica Set opérationnel : les transactions ne fonctionnent pas sur un serveur autonome. Réserver le port 27017 et un répertoire de données vide à une installation neuve ; ne pas réinitialiser une instance existante.

Exemple pour une **nouvelle instance locale dédiée** : créer son répertoire de données hors dépôt, lancer `mongod --dbpath <repertoire-vide> --bind_ip 127.0.0.1 --port 27017 --replSet rs0`, puis, une seule fois, `mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"`. Remplacer le paramètre de chemin par le chemin réel. Attendre le primaire et vérifier `mongosh --quiet --eval "db.hello().isWritablePrimary"`. Si un service MongoDB existe déjà, utiliser sa configuration validée ; ne pas lancer `rs.initiate` ni modifier sa configuration à l'aveugle. Voir [le guide Replica Set](mongodb-replica-set.md).

Cloner le dépôt puis installer les dépendances :

```powershell
git clone https://github.com/aymane-gouhmid/ServiceQrib.git
cd ServiceQrib
cd backend
npm ci
cd ../frontend
npm ci
cd ..
```

Dans `backend`, créer `.env` depuis `.env.example`, sans écraser un fichier existant, et renseigner `JWT_ACCESS_SECRET` avec 64 octets aléatoires encodés en 128 caractères hexadécimaux. Ne jamais publier ce secret. Par exemple, depuis `backend`, cette commande crée le fichier uniquement s'il n'existe pas et n'affiche pas le secret :

```powershell
node -e "const fs=require('node:fs'),c=require('node:crypto');const t=fs.readFileSync('.env.example','utf8');if(!/^JWT_ACCESS_SECRET=$/m.test(t))throw Error('Modèle inattendu');fs.writeFileSync('.env',t.replace(/^JWT_ACCESS_SECRET=$/m,'JWT_ACCESS_SECRET='+c.randomBytes(64).toString('hex')),{flag:'wx'});"
```

La configuration locale de référence est `MONGODB_URI=mongodb://127.0.0.1:27017`, `MONGODB_DB_NAME=local_services`, `NODE_ENV=development` et `AUTH_ALLOWED_ORIGIN=http://localhost:3000`. L'origine est une comparaison exacte : `http://127.0.0.1:3000` est différente. L'URL de l'API est locale ; aucune clé réelle n'appartient au dépôt.

## Base et données fictives

Sur une **base neuve explicitement réservée à ServiceQrib**, depuis la racine :

```powershell
node database/scripts/init-db.js
node database/scripts/seed-db.js
```

L'initialisation crée collections, validateurs et index, mais peut modifier les validateurs d'une base existante. Le seed initial ajoute 101 utilisateurs, 10 professions, 80 prestataires et 234 avis : 425 documents, cinq collections et 17 index. Les comptes fictifs sont désactivés pour l'authentification. Ne pas relancer ces scripts sur une base déjà utilisée sans autorisation, sauvegarde et analyse : le seed peut recalculer des notes.

L'ajout Khouribga est distinct et ajoute 20 comptes et 20 profils fictifs. Sa migration de développement nécessite une autorisation explicite, une fenêtre sans écritures et une sauvegarde restaurée et vérifiée. Les empreintes enregistrées dans le script correspondent à une installation historique et peuvent différer sur une installation neuve. Ce script ne charge pas `.env` lui-même : définir explicitement sa cible avant l'inspection en lecture seule :

```powershell
$env:NODE_ENV = 'development'
$env:MONGODB_URI = 'mongodb://127.0.0.1:27017'
$env:MONGODB_DB_NAME = 'local_services'
node database/scripts/seed-khouribga.js --inspect-development-baseline
```

Si les empreintes diffèrent, la procédure contrôlée accepte uniquement les trois valeurs vérifiées ensemble avec `--confirm-custom-baseline`, `--baseline-documents-sha256=...`, `--baseline-indexes-sha256=...`, `--baseline-options-sha256=...`, en plus de `--confirm-development-khouribga --confirm-backup-and-maintenance`. Remplacer chaque ellipse par la valeur examinée, après sauvegarde et autorisation ; ne pas remplacer ces vérifications par une acceptation arbitraire. Détails : [frontend polish](frontend-polish.md) et [scripts](database-scripts.md).

Le mode `--check-development-khouribga` vérifie une **installation stricte**, y compris les empreintes, comptages et champs attendus des fixtures. Des avis, comptes, sessions ou changements métier légitimes peuvent donc le faire refuser après utilisation : ce refus ne prouve pas à lui seul une corruption. Pour une base vivante, examiner séparément les relations, validateurs, index, positions et notes ; ne pas rétablir les fixtures par écrasement. Un jeu de 100 profils frais n'est pas l'état courant d'une base utilisée.

Pour l'audit Feature 09, `serviceqrib_final_delivery_test` était absent avant création. Avec `NODE_ENV=test`, URI `mongodb://127.0.0.1:27017` et ce nom exact, le seed initial exige `--confirm-isolated-delivery-test` ; le seed Khouribga exige aussi `--confirm-test-khouribga`. L'installation a donné 425 puis 465 documents, et une deuxième exécution Khouribga a ajouté zéro profil. Cette base de test est conservée ; aucune base existante n'a été supprimée.

## Démarrage, tests et sécurité

Dans deux terminaux : `cd backend; npm start` et `cd frontend; npm run dev`. Ouvrir **http://localhost:3000** et contrôler `http://127.0.0.1:5000/api/health`. Si une inscription confirme la création mais que la session échoue, ne pas réinscrire le compte : vérifier l'origine et se connecter. Le rate limiter couvre également les renouvellements ; attendre la fin de sa fenêtre en cas de 429.

Backend : `npm run test:all` et `npm audit`. Frontend : `npm test`, `npm run lint`, `npm run build`, `npm run test:e2e` et `npm audit`. Les suites MongoDB et Playwright écrivent dans `local_services_integration_test` : les lancer séquentiellement et ne jamais les pointer vers la base de développement. Les tests Playwright utilisent un backend de test dédié. La CI et les résultats détaillés sont décrits dans [tests et QA](testing-quality-assurance.md).

La configuration historique MongoDB en boucle locale sans authentification n'est pas une configuration de production. Un déploiement exige notamment authentification, rôles minimaux, TLS, réseau restreint, sauvegardes testées et supervision. Ne pas changer silencieusement `mongod.cfg` ou les comptes MongoDB. Les contrôles JWT, RBAC, CSRF, Origin et rate limiting doivent rester actifs.

## Démonstration et remise

Suivre le [scénario de 8 à 10 minutes](demo-guide.md) et exécuter le [catalogue NoSQL](../database/nosql-operations.md). Si un compte ADMIN distinct est nécessaire, sa [procédure interactive](demo-administration.md) nécessite une autorisation séparée avant toute écriture sur `local_services` ; ne pas modifier les comptes ou sessions déjà présents. La démonstration doit montrer des requêtes réelles et au moins un test, pas seulement des captures.

Avant remise : vérifier la PR et la CI, relire la matrice et les exigences, préparer séparément le rapport de 8 à 12 pages et les 8 à 10 diapositives, sélectionner des captures réelles sans données privées, puis vérifier les modalités et liens de dépôt communiqués par l'enseignant. L'étudiant reste responsable de comprendre le modèle, le code et les requêtes. Les outils d'IA ont assisté l'analyse, le code, les tests et la documentation ; les 14 illustrations sont générées par IA et signalées dans l'interface. Les usages principaux doivent être déclarés dans le rapport.

Les performances à grande échelle, un audit WCAG complet, la sécurité de production et les modalités Classroom ne sont pas validés par cette livraison. Aucun tag ni release v1.0.0 ne doit être créé avant revue et autorisation humaines.
