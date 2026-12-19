# ServiceQrib

**Plateforme géolocalisée de services de proximité au Maroc** · Version 1.0.0

ServiceQrib permet de trouver un professionnel par métier, distance, disponibilité et note minimale. Les résultats apparaissent sur une carte interactive et dans une liste classée par proximité. La recherche est accessible sans compte.

**Aymane GOUHMID** · Projet P22 · Bases de données NoSQL  
Licence d’excellence en Systèmes d’Information et Intelligence Artificielle · 2026–2027

[Installation](#installation) · [Démarrage](#démarrage) · [Démonstration](#démonstration) · [MongoDB](#mongodb) · [API](#api) · [Tests](#tests) · [Dépannage](#dépannage)

## Fonctionnalités

| Profil | Actions |
| --- | --- |
| Visiteur | Choisir une ville ou un point sur la carte, utiliser sa position, filtrer les résultats et consulter les avis publiés. |
| Client | Déposer un avis par prestataire, suivre sa modération et supprimer ses propres avis. |
| Prestataire | Créer sa fiche, localiser son activité, modifier ses coordonnées et sa disponibilité, dépublier son profil. |
| Administrateur | Gérer les comptes, les professions et les fiches, republier un profil et modérer les avis. |

## Installation

Les commandes suivantes utilisent **PowerShell**. Prévoir Git, Node.js 24 avec npm, MongoDB Community 9.0.4 (version testée) et `mongosh`. MongoDB Compass est facultatif. Le téléchargement des dépendances et l’affichage du fond de carte OpenStreetMap nécessitent une connexion Internet.

### 1. Récupérer le projet

Pour cloner le dépôt privé, utiliser un compte GitHub disposant d’un accès en lecture.

```powershell
git clone https://github.com/aymane-gouhmid/ServiceQrib.git
cd ServiceQrib
npm ci --prefix backend
npm ci --prefix frontend
```

Sauf indication contraire, exécuter les commandes depuis la racine du dépôt.

### 2. Vérifier MongoDB

Les transactions multidocuments nécessitent un **replica set**. Sur une installation existante, vérifier que le serveur local est le membre primaire d’un replica set.

```powershell
mongosh --quiet "mongodb://127.0.0.1:27017" --eval "const h = db.hello(); printjson({setName: h.setName, primary: h.isWritablePrimary})"
```

Si le résultat indique un nom de replica set et `primary: true`, passer à l’étape 3. Pour un serveur autonome déjà installé, consulter le [guide de configuration MongoDB](docs/development/mongodb-replica-set.md).

<details>
<summary>Première installation uniquement — créer une instance locale dédiée</summary>

Vérifier que le port 27017 est libre et que le répertoire de données à créer n’existe pas. Ne pas lancer cette procédure sur un service existant. Dans un terminal distinct, exécuter les commandes suivantes et laisser le serveur ouvert.

```powershell
$data = Join-Path $HOME 'ServiceQrib-mongo-data'
New-Item -ItemType Directory -Path $data -ErrorAction Stop
mongod --dbpath $data --bind_ip 127.0.0.1 --port 27017 --replSet rs0
```

Dans le terminal du projet, initialiser le replica set **une seule fois**.

```powershell
mongosh --quiet "mongodb://127.0.0.1:27017" --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
```

Attendre quelques secondes puis refaire la vérification de l’étape 2. Aux démarrages suivants, réutiliser le même chemin avec `mongod`, sans recréer le répertoire ni relancer `rs.initiate()`.

</details>

### 3. Configurer le serveur

La commande suivante crée `backend/.env` à partir du [modèle fourni](backend/.env.example). Elle génère une clé JWT aléatoire de 64 octets, sans l’afficher ni remplacer un fichier existant.

```powershell
node -e "const fs=require('node:fs'),c=require('node:crypto');const t=fs.readFileSync('backend/.env.example','utf8');if(!/^JWT_ACCESS_SECRET=$/m.test(t))throw Error('Modele inattendu');fs.writeFileSync('backend/.env',t.replace(/^JWT_ACCESS_SECRET=$/m,'JWT_ACCESS_SECRET='+c.randomBytes(64).toString('hex')),{flag:'wx'});"
```

Si le fichier existe déjà, conserver la clé et vérifier les paramètres locaux suivants. Ne jamais publier `backend/.env`.

| Variable | Valeur de développement |
| --- | --- |
| `NODE_ENV` | `development` |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017` |
| `MONGODB_DB_NAME` | `local_services` |
| `PORT` | `5000` |
| `AUTH_ALLOWED_ORIGIN` | `http://localhost:3000` |

### 4. Initialiser une base de démonstration

Sur une base **neuve et dédiée à ServiceQrib**, exécuter les deux scripts dans cet ordre.

```powershell
node database/scripts/init-db.js
node database/scripts/seed-db.js
```

Le premier script crée les cinq collections, leurs règles de validation et douze index supplémentaires. Le second génère les données fictives et calcule les notes. Sur une base déjà utilisée, ces scripts peuvent modifier les validateurs ou recalculer les évaluations. Ils ne font pas partie du démarrage quotidien.

| Jeu de données | Villes | Prestataires | Utilisateurs, prestataires inclus | Professions | Avis |
| --- | ---: | ---: | ---: | ---: | ---: |
| Installation initiale | 6 | 80 | 101 | 10 | 234 |
| Après ajout de Khouribga | 7 | 100 | 121 | 10 | 234 |

**Khouribga est facultative.** Pour reproduire les exemples du rapport, effectuer la [procédure d’ajout contrôlé](docs/development/final-delivery.md#base-et-données-fictives) avant toute inscription ou modification. Le [script de Khouribga](database/scripts/seed-khouribga.js) vérifie l’état de la base avant d’ajouter 20 comptes et 20 fiches. En cas d’écart, vérifier la base cible et sa sauvegarde avant de poursuivre.

## Démarrage

MongoDB doit être actif. Ouvrir deux terminaux à la racine du projet.

**Terminal 1 — API Express**

```powershell
npm start --prefix backend
```

Vérifier [l’état de l’API et de MongoDB](http://127.0.0.1:5000/api/health).

**Terminal 2 — Interface React**

```powershell
npm run dev --prefix frontend
```

Ouvrir **[http://localhost:3000](http://localhost:3000)**. Vite transmet les requêtes `/api` au serveur sur le port 5000. Utiliser exactement cette adresse pour que l’origine corresponde à la configuration des sessions.

## Démonstration

1. Sur la page d’accueil, choisir **Casablanca**, garder **Tous les services** et lancer la recherche.
2. Sélectionner un rayon de **5 km**, sans filtre de note ni de disponibilité. Avec le jeu initial intact, la recherche autour du centre de Casablanca renvoie **15 profils** au total, répartis sur plusieurs pages.
3. Cliquer sur un marqueur puis sur **Voir le profil**. Modifier le rayon ou la profession et observer la liste et la carte.
4. Pour tester les avis ou la création d’une fiche, créer un compte avec **Trouver des services** ou **Proposer mes services**.

Les comptes fictifs ne permettent pas de se connecter. L’inscription publique ne crée pas de compte administrateur. Pour tester la modération, suivre le [guide de l’administrateur temporaire](docs/development/demo-administration.md).

## MongoDB

| Collection | Rôle dans l’application |
| --- | --- |
| `users` | Identité, rôle et état du compte. |
| `professions` | Référentiel des métiers. |
| `providers` | Fiche, position GeoJSON, disponibilité et synthèse des évaluations. |
| `reviews` | Note, commentaire et statut de modération. Un index unique limite chaque client à un avis par prestataire. |
| `refresh_tokens` | Empreintes des jetons de renouvellement et suivi de leur rotation. |

Les points GeoJSON utilisent l’ordre **[longitude, latitude]**. L’index `2dsphere` sur `providers.location` permet à `$geoNear` de calculer la distance en mètres. Seuls les avis publiés contribuent à la moyenne. Une transaction associe la modification des avis concernés à la mise à jour de `providers.rating`.

Pour comparer `$near`, `$geoNear` et `$geoWithin` sur les mêmes données, exécuter le script de démonstration en lecture seule.

```powershell
mongosh --quiet "mongodb://127.0.0.1:27017/local_services" --file database/scripts/demo-nosql-readonly.js
```

Le script utilise un rayon de **10 km autour de la faculté à Khouribga**. Sur le jeu complet intact, chaque recherche renvoie 20 profils et `sameIds` vaut `true`. Avec le jeu initial de six villes, les trois recherches peuvent être vides. Vérifier les compteurs en plus de `sameIds`.

[Modèle documentaire](docs/database/data-model.md) · [Index](docs/database/indexes.md) · [Catalogue des opérations NoSQL](docs/database/nosql-operations.md) · [Mesures de performance](docs/development/performance-analysis.md)

## API

Exemple de recherche publique à Casablanca, depuis PowerShell, une fois le serveur démarré.

```powershell
$url = 'http://127.0.0.1:5000/api/providers/nearby?longitude=-7.5898&latitude=33.5731&radius=5000'
$result = Invoke-RestMethod -Uri $url
$result.pagination
$result.data | Select-Object fullName, distanceMeters
```

L’interface affiche le rayon en kilomètres. L’API reçoit `radius` en mètres. Les paramètres facultatifs `professionId`, `availability` et `minRating` peuvent être combinés avec `page` et `limit`.

<details>
<summary>Routes de l’API REST</summary>

| Méthode | Route | Description |
|---|---|---|
| GET | `/` | Vérification de l'accessibilité de l'API |
| GET | `/api/health` | Vérification de l'état de l'API et de MongoDB |
| POST | `/api/auth/register` | Inscription publique CLIENT ou PROVIDER |
| POST | `/api/auth/login` | Connexion et émission du JWT d'accès |
| POST | `/api/auth/refresh` | Rotation de la session avec cookie et CSRF |
| POST | `/api/auth/logout` | Révocation de la session courante |
| GET, PATCH | `/api/users/me` | Consultation et modification du profil personnel |
| GET | `/api/users/me/reviews` | Avis du client connecté |
| GET | `/api/professions` | Catalogue public des professions |
| POST | `/api/providers` | Création du profil par le PROVIDER |
| GET | `/api/providers` | Catalogue public filtré et paginé |
| GET | `/api/providers/nearby` | Recherche publique par proximité, rayon et distances en mètres |
| GET | `/api/providers/me` | Fiche du prestataire connecté |
| GET | `/api/providers/:id` | Détail d'un profil public |
| PATCH | `/api/providers/:id` | Modification par le propriétaire |
| PATCH | `/api/providers/:id/publication` | Dépublication par le propriétaire |
| PATCH | `/api/providers/:id/availability` | Modification de la disponibilité |
| POST | `/api/providers/:id/reviews` | Dépôt d'un avis CLIENT en attente |
| GET | `/api/providers/:id/reviews` | Avis publiés d'un prestataire visible |
| DELETE | `/api/reviews/:id` | Suppression d'un avis par son auteur |
| GET | `/api/admin/reviews` | Consultation administrative des avis |
| PATCH | `/api/admin/reviews/:id/moderation` | Modération d'un avis |
| DELETE | `/api/admin/reviews/:id` | Suppression administrative d'un avis |
| GET, POST | `/api/admin/providers` | Liste et création administratives |
| PATCH, DELETE | `/api/admin/providers/:id` | Modification et suppression administratives |
| PATCH | `/api/admin/providers/:id/publication` | Publication administrative |
| PATCH | `/api/admin/providers/:id/availability` | Disponibilité administrative |
| GET, POST | `/api/admin/professions` | Liste et création administratives |
| PATCH, DELETE | `/api/admin/professions/:id` | Modification et suppression administratives |
| GET | `/api/admin/users` | Consultation administrative des comptes |
| GET | `/api/admin/dataset` | Indicateurs de qualité des données, réservés aux administrateurs |
| PATCH | `/api/admin/users/:id/status` | Activation ou désactivation d'un compte |

</details>

## Tests

Utiliser un replica set local et réserver la base `local_services_integration_test` aux tests. Arrêter les serveurs de développement avec `Ctrl+C` avant Playwright, qui démarre ses propres serveurs sur les ports 3000 et 5000. Exécuter les suites **l’une après l’autre** car elles partagent la base de test.

```powershell
npm run test:all --prefix backend
cd frontend
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
cd ..
```

La [campagne de validation documentée](docs/development/testing-quality-assurance.md) a comptabilisé 221 tests backend, 31 tests frontend et 16 scénarios Playwright réussis sur une copie isolée du projet.

## Dépannage

| Symptôme | Vérification |
| --- | --- |
| Erreur de transaction ou de connexion à MongoDB | Vérifier le port 27017, le nom du replica set et l’état du primaire avec la commande de l’étape 2. |
| Erreur `EEXIST` lors de la configuration | Le fichier `backend/.env` existe déjà. Vérifier ses valeurs sans écraser la clé. |
| Session refusée après inscription | Ouvrir `http://localhost:3000`, vérifier `AUTH_ALLOWED_ORIGIN`, puis se connecter avec le compte déjà créé. |
| Aucun profil à Khouribga | Essayer Casablanca sans filtre ou vérifier si les données complémentaires ont été ajoutées. |

## Repères dans le dépôt

| Répertoire | Contenu |
| --- | --- |
| [backend](backend/) | API Node.js et Express, pilote MongoDB, authentification et tests d’intégration. |
| [frontend](frontend/) | Interface React, carte Leaflet, tests Vitest et parcours Playwright. |
| [database](database/) | [Données fictives](database/data/), [initialisation et scripts de démonstration](database/scripts/). |
| [docs](docs/) | [Guide de démonstration](docs/development/demo-guide.md), [traçabilité des exigences](docs/development/requirements-traceability.md), [authentification](docs/development/authentication.md) et [intégration continue](docs/development/continuous-integration.md). |

La configuration fournie est destinée à une démonstration locale. Conserver MongoDB sur l’interface de boucle locale et les secrets hors du dépôt.
