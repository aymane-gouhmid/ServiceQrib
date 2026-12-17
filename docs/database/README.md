# Documentation de la base de données — ServiceQrib

## 1. Introduction

ServiceQrib utilise MongoDB comme système de gestion de base de données NoSQL orienté documents.

La base de données constitue le socle du fonctionnement de l'application. Elle stocke les utilisateurs, les professions, les profils des prestataires, les avis et les sessions de renouvellement d'authentification.

Cette documentation couvre les Features 02 et 03 du Sprint 02, jusqu'à la version v0.4.0.

## 2. Choix de MongoDB

MongoDB a été retenu pour les raisons suivantes :

- Stockage flexible des données sous forme de documents BSON.
- Possibilité d'intégrer des sous-documents dans un même document.
- Prise en charge native des données géographiques au format GeoJSON.
- Disponibilité des index géospatiaux `2dsphere`.
- Exécution de recherches géographiques avec `$near` et `$geoNear`.
- Possibilité de réaliser des agrégations complexes.
- Validation des documents avec `$jsonSchema`.
- Intégration avec Node.js grâce au driver officiel MongoDB.

Ces fonctionnalités répondent aux besoins de recherche géolocalisée et multicritère de ServiceQrib.

## 3. Environnement technique

| Composant | Configuration |
|---|---|
| SGBD NoSQL | MongoDB Community Server |
| Version de référence | 9.0.4 |
| Driver | MongoDB Node.js Driver |
| Environnement backend | Node.js 24 |
| Interface graphique | MongoDB Compass |
| Interface en ligne de commande | MongoDB Shell (mongosh) |
| Format de stockage | BSON |
| Format géographique | GeoJSON |
| Validation | JSON Schema |
| Intégration continue | GitHub Actions |
| Image MongoDB utilisée en CI | mongo:9.0.4 |

## 4. Organisation de la base de données

La base de données repose sur cinq collections principales.

Le tableau suivant décrit le peuplement initial historique. Après l'ajout autorisé du jeu Khouribga le 15 décembre 2026, la base contenait 121 utilisateurs, 100 prestataires et 465 documents ; les autres quantités étaient inchangées. Les inscriptions, avis et sessions ultérieurs font évoluer ces chiffres. Voir [Frontend polish et démonstration](../development/frontend-polish.md).

| Collection | Responsabilité | Documents après peuplement initial |
|---|---|---:|
| `users` | Gestion des comptes et des rôles | 101 |
| `professions` | Catalogue des métiers | 10 |
| `providers` | Profils et positions des prestataires | 80 |
| `reviews` | Avis et évaluations des prestataires | 234 |
| `refresh_tokens` | Sessions de renouvellement hachées | 0 |
| **Total** | | **425** |

La collection `refresh_tokens` est vide après le peuplement, puis utilisée par l'authentification pour stocker uniquement les empreintes SHA-256 des Refresh Tokens.

### 4.1. Relations entre les collections

Le modèle utilise une approche hybride combinant les références entre documents et les sous-documents intégrés.

Les principales relations sont :

- Un utilisateur de rôle `PROVIDER` peut être associé à un profil prestataire.
- Une profession peut être associée à plusieurs prestataires.
- Un prestataire peut recevoir plusieurs avis.
- Un utilisateur de rôle `CLIENT` peut publier plusieurs avis concernant différents prestataires.
- Un utilisateur peut être associé à plusieurs jetons de renouvellement.

Les références utilisent des identifiants BSON de type `ObjectId`.

Certaines informations, telles que le nom de la profession, les coordonnées géographiques et les évaluations agrégées, sont directement intégrées dans les documents des prestataires.

L'intégrité référentielle est contrôlée par les scripts et les tests d'intégration. MongoDB n'impose pas automatiquement des contraintes de clés étrangères comme une base de données relationnelle.

## 5. Validation des documents

Chaque collection possède un validateur basé sur `$jsonSchema`.

Les validateurs sont configurés avec :

- `validationLevel: strict`
- `validationAction: error`

Cette configuration permet de rejeter les insertions et les modifications qui ne respectent pas les règles de validation applicables.

Les règles portent notamment sur les champs obligatoires, les types BSON, les valeurs autorisées, les coordonnées géographiques, les notes et les dates.

## 6. Indexation

La base de référence v0.6.0 contenait 16 index. Après application autorisée de la migration Feature 06 le 14 décembre 2026, la base de développement locale comporte 17 index :

| Type | Nombre |
|---|---:|
| Index automatiques sur `_id` | 5 |
| Index personnalisés classiques | 11 |
| Index géospatial `2dsphere` | 1 |
| **Total** | **17** |

La migration et sa validation sont décrites dans [Avis et administration](../development/reviews-administration.md). Les tests automatisés continuent à utiliser exclusivement la base d'intégration.

Les index permettent notamment de garantir certaines contraintes d'unicité et d'optimiser les opérations de recherche.

L'index géospatial est appliqué au champ `location` de la collection `providers`.

## 7. Environnements de base de données

Trois bases distinctes sont utilisées pendant le développement.

| Base de données | Environnement | Utilisation |
|---|---|---|
| `local_services` | Development | Développement local |
| `local_services_test` | Test | Vérifications et tests manuels |
| `local_services_integration_test` | Test | Tests d'intégration automatisés |

Cette séparation permet d'éviter que les tests automatisés modifient les données utilisées pour le développement.

Les tests d'intégration utilisent une base dédiée dont le nom et l'adresse de connexion sont contrôlés par des mécanismes de sécurité.

## 8. Initialisation et peuplement

Les scripts MongoDB sont situés dans le dossier `database/scripts/`.

| Script | Responsabilité |
|---|---|
| `indexes.js` | Définition centralisée des index |
| `init-db.js` | Création des collections, validateurs et index |
| `seed-db.js` | Génération et insertion des données fictives |

Depuis la racine du projet, après installation des dépendances backend et configuration des variables d'environnement :

```bash
node database/scripts/init-db.js
node database/scripts/seed-db.js
```

Les scripts sont conçus pour être réexécutés sans créer de doublons.

Le script de peuplement est limité aux environnements locaux autorisés. Il peut également actualiser les évaluations agrégées lorsque les données correspondantes ont changé.

## 9. Fonctionnalités MongoDB exploitées

| Fonctionnalité | Utilisation |
|---|---|
| `$jsonSchema` | Validation des documents |
| GeoJSON | Représentation des positions géographiques |
| `2dsphere` | Indexation géospatiale |
| `$near` | Recherche de prestataires à proximité |
| `$geoNear` | Recherche géographique avec calcul des distances |
| `$lookup` | Vérification des relations entre collections |
| `$match` | Filtrage des documents |
| `$group` | Regroupement et calcul des statistiques |
| `$avg` | Calcul des notes moyennes |
| `$round` | Arrondi des évaluations et des distances |
| `bulkWrite()` | Exécution groupée des opérations d'écriture |
| `$setOnInsert` | Insertion conditionnelle des données |
| `upsert` | Insertion d'un document lorsqu'il n'existe pas |

Ces fonctionnalités sont utilisées dans les scripts, les vérifications MongoDB et les tests d'intégration.

Les endpoints REST de recherche géospatiale seront développés dans une prochaine version.

## 10. Validation de l'implémentation

La base de données a été vérifiée à travers plusieurs méthodes :

- Exploration des collections avec MongoDB Compass.
- Exécution de requêtes avec MongoDB Shell.
- Vérification des quantités et de la distribution des données.
- Vérification de l'intégrité référentielle.
- Vérification des contraintes de validation et d'unicité.
- Vérification de l'idempotence des scripts.
- Exécution de requêtes géospatiales.
- Exécution de 41 tests d'intégration MongoDB.
- Exécution du pipeline GitHub Actions dans un environnement Ubuntu indépendant.

Les 41 tests d'intégration MongoDB et les 4 tests HTTP ont été validés localement sans échec.

Le workflow GitHub Actions Backend CI #7 a également été exécuté avec succès.

## 11. Sécurité et limites actuelles

Les données générées sont fictives et destinées exclusivement au développement, aux tests et à la démonstration.

Les principales mesures mises en place sont :

- Validation des documents.
- Contraintes d'unicité.
- Isolation des bases de test.
- Restriction des environnements autorisés pour le peuplement.
- Restriction des adresses MongoDB autorisées pour le peuplement.
- Utilisation d'une valeur sentinelle pour les mots de passe des comptes fictifs.
- Exclusion du fichier `.env` du dépôt Git.

L'authentification applicative utilise désormais Argon2id, JWT, Refresh Tokens opaques, cookies et CSRF. Voir [Authentification et autorisation](../development/authentication.md).

La configuration locale de MongoDB n'est pas destinée à la production. Une configuration sécurisée des accès, des permissions et du réseau sera nécessaire avant tout déploiement réel.

Les scripts d'initialisation et de peuplement ne constituent pas une migration transactionnelle globale.

## 12. Documentation complémentaire

| Document | Contenu |
|---|---|
| [Modèle de données](data-model.md) | Collections, champs, relations et validateurs |
| [Index MongoDB](indexes.md) | Définition et justification des index |
| [Données fictives](seed-data.md) | Génération, distribution et cohérence des données |
| [Requêtes géospatiales](geospatial-queries.md) | GeoJSON, recherches par rayon et filtrage multicritère |
| [Authentification et autorisation](../development/authentication.md) | Sessions, cookies, CSRF, JWT et RBAC |

Pour revenir à la présentation générale du projet, consulter le [README principal](../../README.md).

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Features 02 et 03

**Version de référence :** v0.4.0 — Authentication & Authorization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027
