
# Migration de MongoDB vers un Replica Set — ServiceQrib

## 1. Introduction

Dans le cadre du Sprint 02 — Feature 03 : Authentication & Authorization,
le projet ServiceQrib nécessite une évolution de son environnement MongoDB.

Les fonctionnalités d'inscription, de connexion et de génération des JWT
Access Tokens ont déjà été implémentées et testées.

La prochaine étape concerne la gestion des Refresh Tokens, leur rotation,
leur révocation et la détection de leur réutilisation.

Ces mécanismes nécessitent des opérations cohérentes sur plusieurs documents
MongoDB. Pour permettre l'utilisation de transactions multidocuments,
l'instance MongoDB locale a été migrée du mode Standalone vers un Replica Set
à un seul membre.

## 2. Objectifs de la migration

Les objectifs de cette migration sont les suivants :

- Activer les transactions multidocuments MongoDB.
- Préparer l'implémentation de la rotation des Refresh Tokens.
- Garantir l'atomicité des futures opérations de rotation.
- Préserver les données existantes.
- Préserver les collections, les validateurs et les index.
- Maintenir la compatibilité avec le backend Node.js.
- Vérifier l'absence de régression sur les fonctionnalités existantes.
- Adapter l'environnement GitHub Actions.
- Maintenir une documentation reproductible.

## 3. Standalone et Replica Set

### 3.1. MongoDB Standalone

Une instance Standalone correspond à un serveur MongoDB indépendant.

Elle permet notamment :

- Les opérations CRUD.
- La validation des documents.
- L'utilisation des index.
- Les pipelines d'agrégation.
- Les requêtes géospatiales.
- Les opérations atomiques sur un document unique.

Cependant, elle ne permet pas l'utilisation des transactions
multidocuments MongoDB.

### 3.2. MongoDB Replica Set

Un Replica Set est un ensemble de processus MongoDB appartenant
à une même configuration de réplication.

Dans une architecture classique, il comprend :

- Un membre PRIMARY.
- Un ou plusieurs membres SECONDARY.

Le PRIMARY reçoit les opérations d'écriture.

Les membres SECONDARY répliquent les opérations du PRIMARY.

MongoDB permet également de configurer un Replica Set à un seul membre,
notamment pour les environnements de développement et de test.

### 3.3. Comparaison

| Critère | Standalone | Replica Set à un membre |
|---|---|---|
| Opérations CRUD | Oui | Oui |
| Validation JSON Schema | Oui | Oui |
| Index géospatiaux | Oui | Oui |
| Agrégations | Oui | Oui |
| Atomicité sur un document | Oui | Oui |
| Transactions multidocuments | Non | Oui |
| Haute disponibilité | Non | Non |
| Redondance des données | Non | Non |
| Adapté au développement local | Oui | Oui |

### 3.4. Architecture retenue

```mermaid
flowchart TD
    A[Backend Node.js] --> B[MongoDB Driver]
    B --> C[Replica Set rs0]
    C --> D[PRIMARY localhost:27017]
    D --> E[(local_services)]
    D --> F[(local_services_integration_test)]
    D --> G[(local_services_test)]
```

Le Replica Set retenu contient un seul membre.

Cette configuration permet d'utiliser les transactions sans introduire
la complexité d'une infrastructure distribuée à plusieurs serveurs.

Elle ne fournit cependant ni redondance ni haute disponibilité.

## 4. Justification technique

### 4.1. Rotation des Refresh Tokens

La future rotation d'un Refresh Token nécessite notamment :

1. La vérification du Refresh Token présenté.
2. La vérification de son état et de sa date d'expiration.
3. La création d'un nouveau Refresh Token.
4. L'invalidation de l'ancien Refresh Token.
5. L'association de l'ancien token à son remplaçant.

Ces opérations concernent plusieurs documents de la collection
`refresh_tokens`.

### 4.2. Risque sans transaction

Si la création du nouveau token réussit mais que l'invalidation
de l'ancien échoue, plusieurs tokens pourraient rester utilisables.

Inversement, si l'ancien token est révoqué mais que la création
du nouveau échoue, la session de l'utilisateur pourrait être interrompue.

### 4.3. Principe de la transaction

```mermaid
flowchart TD
    A[Demarrer une transaction] --> B[Verifier ancien token]
    B --> C[Creer nouveau token]
    C --> D[Invalider ancien token]
    D --> E{Operations reussies}
    E -->|Oui| F[Commit]
    E -->|Non| G[Rollback]
```

Une transaction permet de valider les opérations ensemble ou de les annuler
en cas d'échec.

Les transactions constituent une base technique pour la rotation sécurisée.

La gestion de la concurrence, la révocation des familles de tokens et la
détection de réutilisation devront également être implémentées et testées.

### 4.4. Périmètre pédagogique

La migration vers un Replica Set constitue un choix technique du projet.

Elle n'est pas une exigence explicitement imposée dans le sujet P22.

Elle a été retenue afin de préparer une implémentation cohérente des
mécanismes d'authentification.

## 5. Environnement technique

| Composant | Configuration |
|---|---|
| Système local | Windows |
| Terminal | PowerShell |
| MongoDB Server | 9.0.4 |
| MongoDB Shell | 2.14.4 |
| MongoDB Database Tools | 100.20.1 |
| Node.js | 24.15.0 |
| MongoDB Node.js Driver | 7.10.0 |
| Port MongoDB | 27017 |
| Adresse locale | 127.0.0.1 |
| Replica Set | rs0 |
| Nombre de membres | 1 |
| Branche Git | feature/authentication |
| Version publiée de référence | v0.3.0 |
| Version cible | v0.4.0 |

La migration a été réalisée le 12 décembre 2026.

## 6. Vérification de l'environnement initial

### 6.1. Identification du service MongoDB

Depuis PowerShell :

```powershell
Get-Service *Mongo*
```

Résultat observé :

```text
Status   Name      DisplayName
Running  MongoDB   MongoDB Server (MongoDB)
```

### 6.2. Identification de la configuration

```powershell
Get-CimInstance Win32_Service -Filter "Name='MongoDB'" |
    Select-Object Name, State, PathName |
    Format-List
```

Le service utilise le fichier suivant :

```text
C:\Program Files\MongoDB\Server\9.0\bin\mongod.cfg
```

### 6.3. Identification de la topologie

Une vérification réalisée avec le pilote MongoDB de Node.js a confirmé
la configuration initiale suivante :

```text
Replica Set: None
Server type: Standalone
```

Cette configuration ne permettait pas les transactions multidocuments.

## 7. Installation des outils de sauvegarde

### 7.1. MongoDB Database Tools

Les commandes `mongodump` et `mongorestore` ne sont pas fournies
systématiquement avec MongoDB Server.

MongoDB Database Tools a donc été installé séparément.

Répertoire d'installation :

```text
C:\Program Files\MongoDB\Tools\100\bin
```

Ce répertoire a été ajouté à la variable d'environnement PATH.

### 7.2. Vérification

```powershell
mongodump --version
mongorestore --version
```

Version observée :

```text
100.20.1
```

### 7.3. Responsabilités

| Outil | Responsabilité |
|---|---|
| mongodump | Sauvegarde logique des données MongoDB |
| mongorestore | Restauration d'une sauvegarde BSON |
| mongosh | Administration et exécution des requêtes |
| mongod | Processus serveur MongoDB |

## 8. Sauvegarde avant migration

### 8.1. Objectif

Avant toute modification de la configuration MongoDB, une sauvegarde
des données et du fichier de configuration a été réalisée.

Cette précaution permet de disposer d'une possibilité de récupération
en cas de problème.

### 8.2. Création du répertoire

```powershell
$backupDir = "$env:USERPROFILE\Documents\MongoDB-Backups\ServiceQrib-$(Get-Date -Format 'yyyy-MM-dd_HH-mm-ss')"

New-Item -ItemType Directory -Path $backupDir
```

### 8.3. Sauvegarde de la configuration

```powershell
Copy-Item `
    "C:\Program Files\MongoDB\Server\9.0\bin\mongod.cfg" `
    "$backupDir\mongod.cfg"
```

### 8.4. Sauvegarde des données

```powershell
mongodump --uri="mongodb://127.0.0.1:27017" --out="$backupDir\dump"
```

Vérification du code de sortie :

```powershell
$LASTEXITCODE
```

Résultat :

```text
0
```

### 8.5. Répertoire de sauvegarde obtenu

```text
MongoDB-Backups/
└── ServiceQrib-2026-12-12_20-04-06/
    ├── mongod.cfg
    └── dump/
        ├── admin/
        ├── db1/
        ├── db2/
        ├── db3/
        ├── local_services/
        ├── local_services_integration_test/
        └── local_services_test/
```

Les fichiers BSON et les fichiers de métadonnées ont été vérifiés
par consultation du contenu du répertoire.

La sauvegarde a été conservée en dehors du dépôt Git.

### 8.6. Limites de la validation

La commande de sauvegarde s'est terminée avec succès.

La présence des fichiers générés a été confirmée.

Cependant, aucune restauration expérimentale complète n'a été réalisée.

La capacité de restauration n'a donc pas encore été validée de bout en bout.

## 9. Configuration du Replica Set

### 9.1. Configuration initiale

Le fichier `mongod.cfg` contenait notamment :

```yaml
storage:
  dbPath: C:\Program Files\MongoDB\Server\9.0\data

systemLog:
  destination: file
  logAppend: true
  path: C:\Program Files\MongoDB\Server\9.0\log\mongod.log

net:
  port: 27017
  bindIp: 127.0.0.1

#replication:
```

### 9.2. Modification de la configuration

Depuis PowerShell exécuté en tant qu'administrateur :

```powershell
notepad "C:\Program Files\MongoDB\Server\9.0\bin\mongod.cfg"
```

La ligne suivante :

```yaml
#replication:
```

A été remplacée par :

```yaml
replication:
  replSetName: rs0
```

Les autres paramètres ont été conservés.

Le répertoire de stockage et le port MongoDB n'ont pas été modifiés.

### 9.3. Redémarrage du service

```powershell
Restart-Service -Name MongoDB
```

Vérification :

```powershell
Get-Service -Name MongoDB
```

Résultat :

```text
Running
```

### 9.4. Initialisation du Replica Set

Connexion au serveur :

```powershell
mongosh "mongodb://127.0.0.1:27017/?directConnection=true"
```

Initialisation :

```javascript
rs.initiate({
    _id: "rs0",
    members: [
        {
            _id: 0,
            host: "localhost:27017"
        }
    ]
})
```

Résultat :

```javascript
{ ok: 1 }
```

### 9.5. Vérification de l'état

```javascript
rs.status()
```

Principaux résultats observés :

| Propriété | Valeur |
|---|---|
| set | rs0 |
| myState | 1 |
| stateStr | PRIMARY |
| health | 1 |
| Nombre de membres | 1 |

La valeur `myState: 1` correspond à l'état PRIMARY.

### 9.6. Vérification complémentaire

```javascript
db.hello()
```

Les propriétés attendues sont :

```javascript
{
    setName: "rs0",
    isWritablePrimary: true
}
```

L'initialisation du Replica Set ne doit pas être répétée à chaque
redémarrage normal du serveur.

## 10. Vérification des données après migration

### 10.1. Vérification des bases

```javascript
show dbs
```

Les bases existantes ont été retrouvées après la migration.

Les bases internes `config` et `local` sont également présentes.

### 10.2. Vérification des collections

```javascript
use local_services
show collections
```

Les cinq collections du projet sont présentes :

- users
- professions
- providers
- reviews
- refresh_tokens

### 10.3. Vérification des documents et des index

```javascript
db.getCollectionNames().sort().forEach(name => {
    const collection = db.getCollection(name);

    print(
        name +
        " | Documents: " +
        collection.countDocuments({}) +
        " | Indexes: " +
        collection.getIndexes().length
    );
});
```

Résultats observés :

| Collection | Documents | Index |
|---|---:|---:|
| users | 101 | 2 |
| professions | 10 | 2 |
| providers | 80 | 6 |
| reviews | 234 | 3 |
| refresh_tokens | 0 | 3 |
| **Total** | **425** | **16** |

Les quantités de documents et d'index correspondent aux valeurs
attendues avant la migration.

Cette vérification a été complétée par les tests d'intégration
de la base de données.

Elle ne constitue pas une comparaison exhaustive de chaque document
avant et après migration.

## 11. Validation des transactions avec mongosh

### 11.1. Base temporaire

Une base indépendante a été utilisée afin de ne pas modifier
les données de ServiceQrib.

```javascript
use serviceqrib_transaction_test
db.createCollection("operations")
```

### 11.2. Création d'une session

```javascript
var session = db.getMongo().startSession()

var testDB = session.getDatabase(
    "serviceqrib_transaction_test"
)
```

### 11.3. Test de Commit

```javascript
session.startTransaction()

testDB.operations.insertOne({
    operation: "commit_1"
})

testDB.operations.insertOne({
    operation: "commit_2"
})

session.commitTransaction()
```

Vérification :

```javascript
db.operations.find()
```

Les deux documents ont été retrouvés après le Commit.

### 11.4. Test de Rollback

```javascript
session.startTransaction()

testDB.operations.insertOne({
    operation: "rollback_1"
})

testDB.operations.insertOne({
    operation: "rollback_2"
})

session.abortTransaction()
```

Vérification :

```javascript
db.operations.find()
db.operations.countDocuments({})
```

Résultat :

```text
2
```

Seuls les deux documents validés lors du premier test sont présents.

Les documents de la transaction annulée n'ont pas été conservés.

### 11.5. Fermeture de la session

```javascript
session.endSession()
```

### 11.6. Bilan

| Test | Résultat |
|---|---|
| Création d'une session | Réussi |
| Démarrage d'une transaction | Réussi |
| Commit de deux insertions | Réussi |
| Rollback de deux insertions | Réussi |
| Vérification des documents | Réussie |

## 12. Compatibilité avec le backend Node.js

### 12.1. URI de connexion

L'URI existante a été conservée :

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017
```

Le pilote MongoDB est capable de découvrir la topologie du Replica Set.

Aucune modification de cette URI n'a été nécessaire pour
l'environnement local testé.

### 12.2. Vérification de la connexion

Depuis le dossier `backend/` :

```powershell
node -e "require('dotenv').config(); const { MongoClient } = require('mongodb'); (async () => { const client = new MongoClient(process.env.MONGODB_URI); try { await client.connect(); const result = await client.db('admin').command({ hello: 1 }); console.log('Replica Set:', result.setName || 'None'); console.log('Server type:', result.setName ? 'Replica Set' : 'Standalone'); console.log('Primary:', result.isWritablePrimary); } finally { await client.close(); } })().catch(console.error);"
```

Résultat observé :

```text
Replica Set: rs0
Server type: Replica Set
Primary: true
```

La connexion du backend à MongoDB reste fonctionnelle.

## 13. Validation des transactions avec Node.js

### 13.1. Objectif

Après la validation avec mongosh, un second test a été réalisé
avec le pilote MongoDB natif de Node.js.

Ce test permet de vérifier que les futures transactions pourront
être exécutées depuis le backend.

### 13.2. Script temporaire

Un fichier `backend/transaction-check.js` a été créé pour cette
validation expérimentale.

```javascript
const { MongoClient } = require("mongodb");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const URI = "mongodb://127.0.0.1:27017";
const DB_NAME = "serviceqrib_transaction_test";

async function main() {
    const client = new MongoClient(URI);
    const runId = randomUUID();

    let session;
    let collection;

    try {
        await client.connect();

        const hello = await client.db("admin").command({
            hello: 1
        });

        assert.equal(hello.setName, "rs0");
        assert.equal(hello.isWritablePrimary, true);

        console.log("Replica Set: rs0");
        console.log("Primary: true");

        const db = client.db(DB_NAME);

        collection = db.collection("node_transactions");

        await collection.insertOne({
            runId,
            operation: "initialization"
        });

        session = client.startSession();

        session.startTransaction();

        await collection.insertOne(
            { runId, operation: "commit_1" },
            { session }
        );

        await collection.insertOne(
            { runId, operation: "commit_2" },
            { session }
        );

        await session.commitTransaction();

        const committed = await collection.countDocuments({
            runId,
            operation: {
                $in: ["commit_1", "commit_2"]
            }
        });

        assert.equal(committed, 2);

        console.log("Commit test: PASSED");

        session.startTransaction();

        await collection.insertOne(
            { runId, operation: "rollback_1" },
            { session }
        );

        await collection.insertOne(
            { runId, operation: "rollback_2" },
            { session }
        );

        await session.abortTransaction();

        const rolledBack = await collection.countDocuments({
            runId,
            operation: {
                $in: ["rollback_1", "rollback_2"]
            }
        });

        assert.equal(rolledBack, 0);

        console.log("Rollback test: PASSED");
        console.log("All transaction tests passed");

    } finally {
        try {
            if (session) {
                await session.endSession();
            }

            if (collection) {
                await collection.deleteMany({ runId });
            }
        } finally {
            await client.close();
        }
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
```

### 13.3. Exécution

```powershell
node transaction-check.js
```

Résultat observé :

```text
Replica Set: rs0
Primary: true
Commit test: PASSED
Rollback test: PASSED
All transaction tests passed
```

### 13.4. Méthodes utilisées

| Méthode | Responsabilité |
|---|---|
| startSession() | Créer une session MongoDB |
| startTransaction() | Démarrer une transaction |
| commitTransaction() | Valider les opérations |
| abortTransaction() | Annuler les opérations |
| endSession() | Fermer la session |
| assert.equal() | Vérifier les résultats |
| deleteMany() | Nettoyer les documents temporaires |
| close() | Fermer la connexion MongoDB |

### 13.5. Interprétation

Les tests confirment le fonctionnement local des transactions
avec le pilote MongoDB natif.

Ils ne valident pas encore la logique métier de rotation des Refresh Tokens.

Le script est expérimental et ne fait pas partie des tests automatisés
permanents du backend.

## 14. Tests de non-régression

### 14.1. Commande exécutée

```powershell
npm run test:all
```

### 14.2. Résultats

| Catégorie | Réussis | Échecs |
|---|---:|---:|
| Tests HTTP | 4 | 0 |
| Tests unitaires JWT | 25 | 0 |
| Tests d'intégration MongoDB | 41 | 0 |
| Tests d'authentification | 39 | 0 |
| **Total** | **109** | **0** |

Taux de réussite :

```text
100 %
```

Aucun test n'a été ignoré ou annulé.

### 14.3. Fonctionnalités vérifiées

Les tests existants couvrent notamment :

- La disponibilité du backend.
- Le Health Check.
- La génération et la vérification des JWT.
- La validation des documents MongoDB.
- Les contraintes d'unicité.
- Les index géospatiaux.
- Les requêtes $near et $geoNear.
- Les recherches multicritères.
- L'intégrité référentielle.
- Les scripts d'initialisation et de peuplement.
- L'inscription des utilisateurs.
- La connexion des utilisateurs.
- Le hachage des mots de passe avec Argon2id.
- Le rejet des tentatives d'injection NoSQL.
- Le rejet des inscriptions publiques avec le rôle ADMIN.

### 14.4. Conclusion

Aucune régression n'a été détectée par les 109 tests existants.

La migration est compatible avec les fonctionnalités actuellement
couvertes par ces tests.

## 15. Adaptation de GitHub Actions

### 15.1. Problème identifié

Le workflow de la Feature 02 utilisait un conteneur MongoDB déclaré
dans le bloc `services` de GitHub Actions.

MongoDB était démarré en mode Standalone.

Le Health Check vérifiait uniquement la disponibilité du serveur
avec la commande `ping`.

Cette configuration ne permettait pas de tester les futures
transactions multidocuments.

### 15.2. Solution retenue

Le workflow a été modifié afin de démarrer explicitement MongoDB
avec Docker.

La nouvelle configuration prévoit :

- Le démarrage du conteneur avec `--replSet rs0`.
- L'utilisation du réseau du runner Ubuntu.
- Une écoute limitée à l'adresse locale.
- L'attente de la disponibilité de MongoDB.
- L'initialisation du Replica Set.
- L'attente de l'élection du PRIMARY.
- L'exécution des tests existants.
- L'audit des dépendances.
- Le nettoyage du conteneur.

### 15.3. Fichier concerné

```text
.github/workflows/backend-ci.yml
```

### 15.4. Nouvelle configuration

```yaml
name: Backend CI

on:
  push:
    branches:
      - main
      - "feature/**"

  pull_request:
    branches:
      - main

permissions:
  contents: read

jobs:
  backend-tests:
    name: Backend Tests
    runs-on: ubuntu-latest

    defaults:
      run:
        working-directory: backend

    steps:
      - name: Checkout repository
        uses: actions/checkout@v7

      - name: Setup Node.js
        uses: actions/setup-node@v7
        with:
          node-version: "24"
          cache: npm
          cache-dependency-path: backend/package-lock.json

      - name: Start MongoDB Replica Set
        run: |
          docker run -d \
            --name serviceqrib-mongodb \
            --network host \
            mongo:9.0.4 \
            --replSet rs0 \
            --bind_ip 127.0.0.1

      - name: Wait for MongoDB
        run: |
          for i in {1..30}; do
            if docker exec serviceqrib-mongodb mongosh \
              --quiet --eval "db.adminCommand('ping')" > /dev/null 2>&1; then
              echo "MongoDB is ready"
              exit 0
            fi
            sleep 2
          done

          docker logs serviceqrib-mongodb
          exit 1

      - name: Initialize Replica Set
        run: |
          docker exec serviceqrib-mongodb mongosh \
            --quiet \
            --eval 'rs.initiate({
              _id: "rs0",
              members: [
                { _id: 0, host: "localhost:27017" }
              ]
            })'

      - name: Wait for Replica Set Primary
        run: |
          for i in {1..30}; do
            if docker exec serviceqrib-mongodb mongosh \
              --quiet \
              --eval 'quit(db.hello().isWritablePrimary ? 0 : 1)'; then
              echo "Replica Set PRIMARY is ready"
              exit 0
            fi
            sleep 2
          done

          docker logs serviceqrib-mongodb
          exit 1

      - name: Install dependencies
        run: npm ci

      - name: Run all backend tests
        run: npm run test:all

      - name: Security audit
        run: npm audit --audit-level=high

      - name: Stop MongoDB
        if: always()
        run: docker rm -f serviceqrib-mongodb
```

### 15.5. Architecture du nouveau pipeline

```mermaid
flowchart TD
    A[Push ou Pull Request] --> B[Runner Ubuntu]
    B --> C[Checkout repository]
    C --> D[Setup Node.js]
    D --> E[Start MongoDB Replica Set]
    E --> F[Wait for MongoDB]
    F --> G[Initialize rs0]
    G --> H[Wait for PRIMARY]
    H --> I[npm ci]
    I --> J[npm run test:all]
    J --> K[npm audit]
    K --> L[Stop MongoDB]
```

Le diagramme représente le déroulement normal.

L'étape de nettoyage est également configurée pour être exécutée
après un échec.

### 15.6. Comparaison des workflows

| Critère | Ancien workflow | Nouveau workflow |
|---|---|---|
| MongoDB | 9.0.4 | 9.0.4 |
| Topologie | Standalone | Replica Set |
| Démarrage | Service GitHub Actions | Docker explicite |
| Réseau | Publication du port | Réseau host |
| Vérification | Ping | Ping et PRIMARY |
| Transactions | Non supportées | Support attendu |
| Node.js | 24 | 24 |
| Installation | npm ci | npm ci |
| Audit | Niveau high | Niveau high |
| Nettoyage | GitHub Actions | docker rm -f |

### 15.7. Vérification Git

```powershell
git --no-pager diff -- ../.github/workflows/backend-ci.yml
git diff --check
git status --short
```

Les modifications du workflow ont été examinées.

La commande `git diff --check` n'a signalé aucune erreur.

Cette commande ne constitue toutefois pas un validateur complet
de la syntaxe YAML ou du fonctionnement de GitHub Actions.

### 15.8. État de validation

| Vérification | État |
|---|---|
| Modification du workflow | Réalisée |
| Relecture de la configuration | Réalisée |
| Vérification des différences Git | Réalisée |
| Tests locaux | 109/109 réussis |
| Exécution réelle du nouveau workflow | En attente |
| Validation des transactions dans la CI | En attente |

Le résultat de GitHub Actions devra être ajouté après le push
du commit correspondant.

## 16. Nettoyage des ressources temporaires

### 16.1. Suppression du script expérimental

Depuis le dossier `backend/` :

```powershell
Remove-Item .\transaction-check.js
```

### 16.2. Suppression de la base temporaire

Connexion :

```powershell
mongosh "mongodb://127.0.0.1:27017"
```

Sélection de la base :

```javascript
use serviceqrib_transaction_test
```

Suppression conditionnelle :

```javascript
if (db.getName() === "serviceqrib_transaction_test") {
    db.dropDatabase()
}
```

Résultat observé :

```javascript
{
    ok: 1,
    dropped: "serviceqrib_transaction_test"
}
```

### 16.3. Vérification finale

```javascript
show dbs
```

La base temporaire n'apparaît plus dans la liste.

Les bases suivantes restent présentes :

- local_services
- local_services_integration_test
- local_services_test

### 16.4. Vérification Git

```powershell
git status --short
```

Avant la création de cette documentation, seul le fichier
`backend-ci.yml` apparaissait comme modifié.

Aucun script expérimental n'a été ajouté au dépôt.

## 17. Sécurité et limites

### 17.1. Configuration réseau locale

MongoDB écoute sur :

```text
127.0.0.1:27017
```

Cette configuration limite l'accès réseau à la machine locale.

### 17.2. Authentification MongoDB

L'avertissement suivant reste présent :

```text
Access control is not enabled for the database.
```

L'authentification MongoDB n'est pas activée dans
l'environnement de développement actuel.

Tout processus local capable de se connecter au serveur
peut accéder aux données sans authentification MongoDB.

Cette configuration ne doit pas être utilisée telle quelle
dans un environnement de production.

### 17.3. Absence de haute disponibilité

Le Replica Set contient un seul membre.

Il ne fournit donc :

- Aucune redondance.
- Aucun basculement vers un SECONDARY.
- Aucune protection contre la perte du serveur unique.

Son objectif principal est de permettre l'utilisation
des transactions pendant le développement.

### 17.4. Protection des sauvegardes

Les sauvegardes MongoDB doivent être conservées en dehors
du dépôt Git.

Elles peuvent contenir des données sensibles.

Les fichiers `.env`, les secrets JWT et les futurs Refresh Tokens
ne doivent pas être publiés dans le dépôt.

### 17.5. Limites des transactions

Les transactions ne remplacent pas :

- La validation des entrées.
- Les contrôles d'autorisation.
- Les contraintes d'unicité.
- La gestion des erreurs.
- La gestion des conflits d'écriture.
- La protection contre la réutilisation des tokens.
- Les tests de concurrence.

Les futures transactions devront être courtes et limitées
aux opérations nécessaires.

## 18. Procédure de retour arrière

### 18.1. Conditions

Un retour vers le mode Standalone peut être envisagé en cas
de problème lié à la configuration du Replica Set.

Cette procédure n'a pas été exécutée pendant la migration.

Elle constitue une procédure de récupération proposée.

### 18.2. Précautions

Avant toute opération :

1. Arrêter le backend.
2. Arrêter les écritures sur MongoDB.
3. Effectuer une nouvelle sauvegarde.
4. Vérifier les sauvegardes existantes.
5. Identifier la cause du problème.
6. Préserver le répertoire de données existant.

### 18.3. Restauration de la configuration initiale

Depuis PowerShell administrateur, arrêter le service :

```powershell
Stop-Service -Name MongoDB
```

Restaurer le fichier de configuration sauvegardé :

```powershell
Copy-Item `
    "$backupDir\mongod.cfg" `
    "C:\Program Files\MongoDB\Server\9.0\bin\mongod.cfg" `
    -Force
```

La variable `$backupDir` doit correspondre au répertoire
réel de la sauvegarde initiale.

Redémarrer le service :

```powershell
Start-Service -Name MongoDB
```

### 18.4. Vérifications après retour arrière

Il convient de vérifier :

- L'état du service MongoDB.
- La connexion au serveur.
- La présence des bases.
- Les collections et les index.
- La cohérence des données.
- Les tests compatibles avec le mode Standalone.

Le retour arrière de la configuration ne restaure pas
automatiquement l'état historique des données.

Une restauration logique avec `mongorestore` devra être
étudiée séparément si une récupération des données est nécessaire.

Il est recommandé de tester la restauration dans une instance
isolée avant toute restauration destructive.

### 18.5. Conséquences sur le backend

Le retour vers le mode Standalone désactive la possibilité
d'utiliser les transactions multidocuments.

Les futures fonctionnalités dépendant des transactions
ne pourront donc pas fonctionner normalement dans cette configuration.

## 19. Matrice de validation

| Exigence | Mécanisme | Résultat |
|---|---|---|
| Sauvegarder les données | mongodump | Réalisé |
| Sauvegarder la configuration | Copy-Item | Réalisé |
| Activer le Replica Set | mongod.cfg | Validé localement |
| Initialiser rs0 | rs.initiate() | Validé |
| Vérifier le PRIMARY | rs.status() | Validé |
| Préserver les quantités de documents | countDocuments() | 425 documents |
| Préserver les quantités d'index | getIndexes() | 16 index |
| Tester le Commit avec mongosh | commitTransaction() | Réussi |
| Tester le Rollback avec mongosh | abortTransaction() | Réussi |
| Vérifier le pilote Node.js | hello | Réussi |
| Tester le Commit avec Node.js | MongoDB Driver | Réussi |
| Tester le Rollback avec Node.js | MongoDB Driver | Réussi |
| Vérifier les régressions | npm run test:all | 109/109 |
| Adapter GitHub Actions | backend-ci.yml | Réalisé |
| Valider GitHub Actions | Exécution distante | En attente |
| Nettoyer les ressources temporaires | Remove-Item et dropDatabase | Réalisé |
| Tester une restauration complète | mongorestore | Non réalisé |
| Implémenter la rotation des tokens | Transactions MongoDB | À réaliser |

## 20. Résolution des problèmes courants

### 20.1. mongodump non reconnu

Vérifier l'installation de MongoDB Database Tools et la variable PATH.

```powershell
Get-Command mongodump
mongodump --version
```

### 20.2. Service MongoDB arrêté

```powershell
Get-Service MongoDB
```

Consulter les journaux du serveur et vérifier la syntaxe
du fichier `mongod.cfg`.

### 20.3. Replica Set non initialisé

```javascript
rs.status()
```

Si le Replica Set n'a jamais été initialisé, vérifier la
configuration avant d'exécuter `rs.initiate()`.

### 20.4. PRIMARY indisponible

```javascript
db.hello()
```

Vérifier la propriété `isWritablePrimary`.

Les écritures et les transactions nécessitent un serveur
capable de traiter les opérations concernées.

### 20.5. Transactions non supportées

Vérifier que MongoDB ne fonctionne pas en mode Standalone.

Vérifier également que le pilote utilise correctement
la session associée à chaque opération.

### 20.6. MODULE_NOT_FOUND

Lors de la validation expérimentale, une première exécution
du script temporaire a échoué avec :

```text
Error: Cannot find module '...\transaction-check.js'
```

Le fichier n'avait pas encore été enregistré dans le dossier backend.

La création explicite du fichier et son enregistrement
ont résolu le problème.

Cette erreur n'était pas liée à MongoDB ni aux transactions.

### 20.7. Échec de GitHub Actions

Vérifier successivement :

- Le démarrage du conteneur Docker.
- Les journaux MongoDB.
- La disponibilité du serveur.
- L'initialisation de rs0.
- L'élection du PRIMARY.
- La connexion du pilote Node.js.
- Les résultats des tests.
- Le rapport de l'audit npm.

## 21. Référence rapide des commandes

| Objectif | Commande |
|---|---|
| Vérifier le service | Get-Service MongoDB |
| Redémarrer MongoDB | Restart-Service MongoDB |
| Vérifier les outils | mongodump --version |
| Connexion au serveur | mongosh |
| Vérifier le Replica Set | rs.status() |
| Vérifier le PRIMARY | db.hello() |
| Lister les bases | show dbs |
| Lister les collections | show collections |
| Compter les documents | countDocuments({}) |
| Consulter les index | getIndexes() |
| Exécuter les tests | npm run test:all |
| Vérifier les modifications Git | git diff --check |

## 22. Conclusion

La migration locale de MongoDB Standalone vers un Replica Set
à un seul membre a été réalisée avec succès.

Les principales validations ont confirmé :

- Le fonctionnement du Replica Set rs0.
- La disponibilité du PRIMARY.
- La présence des 425 documents attendus.
- La présence des 16 index attendus.
- Le fonctionnement du Commit et du Rollback avec mongosh.
- Le fonctionnement des transactions avec Node.js.
- La réussite des 109 tests de non-régression.
- La suppression des ressources temporaires.

Le workflow GitHub Actions a également été adapté afin de
préparer l'utilisation des transactions dans l'environnement CI.

Sa validation distante reste à effectuer.

Cette migration constitue un prérequis technique pour la
poursuite de la Feature 03, notamment la gestion des Refresh Tokens
et leur rotation sécurisée.

## 23. Documentation complémentaire

### Documentation interne

- [README principal](../../README.md)
- [Intégration continue](continuous-integration.md)
- [Scripts MongoDB](database-scripts.md)
- [Tests automatisés](testing.md)
- [Modèle de données](../database/data-model.md)
- [Index MongoDB](../database/indexes.md)
- [Workflow Backend CI](../../.github/workflows/backend-ci.yml)

La documentation historique de l'intégration continue correspond
à la Feature 02 et devra être actualisée à la finalisation
de la Feature 03.

### Documentation officielle

- [MongoDB Replica Sets](https://www.mongodb.com/docs/manual/replication/)
- [MongoDB Transactions](https://www.mongodb.com/docs/manual/core/transactions/)
- [MongoDB Node.js Driver](https://www.mongodb.com/docs/drivers/node/current/)
- [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/)
- [GitHub Actions](https://docs.github.com/en/actions)
- [Docker](https://docs.docker.com/)

---

**Projet :** ServiceQrib — P22

**Sprint :** Sprint 02

**Feature :** Feature 03 — Authentication & Authorization

**Version de référence :** v0.3.0

**Version cible :** v0.4.0

**Auteur :** Aymane GOUHMID

**Filière :** Systèmes d'Information et Intelligence Artificielle

**Module :** Bases de données NoSQL

**Date :** 12 décembre 2026

**Année universitaire :** 2026-2027
