# Modèle de données MongoDB — ServiceQrib

La Feature 06 ajoute des compteurs internes de synchronisation transactionnelle sur les comptes, professions et prestataires et une date d'invalidation des JWT sur les comptes désactivés. Ces champs restent exclus des projections publiques. Le cycle des avis et la migration d'index sont documentés dans [Avis et administration](../development/reviews-administration.md).

La Feature 04 utilise le schéma `providers` existant pour la gestion des profils professionnels ; ses règles de visibilité et de mise à jour sont décrites dans [Gestion des prestataires](../development/provider-management.md).

## 1. Introduction

Le modèle de données de ServiceQrib repose sur une architecture documentaire MongoDB adaptée à une marketplace géolocalisée de services de proximité.

Cette documentation décrit les collections, les champs, les types BSON, les relations et les contraintes de validation implémentés dans le cadre du Sprint 02, Feature 02 — Database Initialization.

La version de référence est la version v0.3.0.

## 2. Stratégie de modélisation

### 2.1. Approche documentaire

Contrairement aux bases de données relationnelles, MongoDB organise les données sous forme de documents BSON regroupés dans des collections.

Cette approche permet de stocker des structures complexes, notamment des objets imbriqués et des tableaux.

### 2.2. Approche hybride

ServiceQrib combine deux stratégies de modélisation :

- Embedding : intégration de sous-documents dans un document principal.
- Referencing : utilisation d'identifiants ObjectId pour référencer des documents appartenant à d'autres collections.

Les informations fréquemment consultées avec un prestataire sont intégrées directement dans son document.

Les entités possédant leur propre cycle de vie, telles que les utilisateurs, les professions et les avis, sont stockées dans des collections distinctes.

### 2.3. Identification des documents

Chaque document possède un identifiant `_id` de type BSON `ObjectId`.

MongoDB crée automatiquement un index unique sur ce champ.

Les références entre collections utilisent également le type `ObjectId`.

## 3. Présentation des collections

| Collection | Responsabilité | Fichier de validation |
|---|---|---|
| `users` | Comptes utilisateurs | `user.schema.js` |
| `professions` | Catalogue des métiers | `profession.schema.js` |
| `providers` | Profils des prestataires | `provider.schema.js` |
| `reviews` | Avis et évaluations | `review.schema.js` |
| `refresh_tokens` | Jetons de renouvellement | `refresh-token.schema.js` |

Les fichiers de validation sont regroupés dans le dossier `backend/src/models/`.

Ils exportent des objets de validation MongoDB basés sur `$jsonSchema`.

Il ne s'agit pas de modèles Mongoose : le projet utilise directement le driver officiel MongoDB pour Node.js.

## 4. Collection users

### 4.1. Responsabilité

La collection `users` centralise les comptes utilisateurs de ServiceQrib.

Elle distingue trois catégories d'utilisateurs :

- `CLIENT` : utilisateur recherchant des prestataires.
- `PROVIDER` : utilisateur proposant des services.
- `ADMIN` : utilisateur chargé de l'administration de la plateforme.

### 4.2. Structure du document

| Champ | Type BSON | Obligatoire | Description |
|---|---|---|---|
| `_id` | objectId | Automatique | Identifiant du compte |
| `email` | string | Oui | Adresse électronique |
| `passwordHash` | string | Oui | Empreinte du mot de passe |
| `role` | string | Oui | Rôle de l'utilisateur |
| `profile` | object | Oui | Informations personnelles |
| `profile.firstName` | string | Oui | Prénom |
| `profile.lastName` | string | Oui | Nom |
| `profile.phone` | string | Non | Numéro de téléphone |
| `isActive` | bool | Oui | État du compte |
| `createdAt` | date | Oui | Date de création |
| `updatedAt` | date | Oui | Date de modification |

### 4.3. Contraintes de validation

- L'adresse électronique doit respecter le format défini par le validateur.
- Le champ `passwordHash` doit être une chaîne non vide.
- Le rôle doit appartenir à l'ensemble CLIENT, PROVIDER ou ADMIN.
- Le prénom et le nom doivent être des chaînes non vides.
- Le champ `isActive` doit être un booléen.
- Les dates doivent être de type BSON date.

Un index unique sur `email` empêche l'insertion de deux comptes possédant exactement la même adresse électronique.

La normalisation des adresses électroniques devra être assurée par la future logique applicative.

### 4.4. Exemple de document

Exemple illustratif au format MongoDB Shell :

```javascript
{
  _id: ObjectId("650000000000000000000001"),
  email: "provider001@serviceqrib.test",
  passwordHash: "!SEED_ACCOUNT_DISABLED!",
  role: "PROVIDER",
  profile: {
    firstName: "Mohamed",
    lastName: "El Idrissi",
    phone: "FICTIF-001"
  },
  isActive: true,
  createdAt: ISODate("2026-12-12T00:00:00Z"),
  updatedAt: ISODate("2026-12-12T00:00:00Z")
}
```

Les identifiants et les dates utilisés dans les exemples de cette documentation sont illustratifs.

### 4.5. Sécurité

Les comptes fictifs utilisent une valeur sentinelle à la place d'une véritable empreinte de mot de passe.

Cette valeur est explicitement rejetée par le mécanisme d'authentification.

Les mots de passe des comptes créés par l'API sont hachés avec Argon2id.

Fichier source : [user.schema.js](../../backend/src/models/user.schema.js).

## 5. Collection professions

### 5.1. Responsabilité

La collection `professions` représente le catalogue centralisé des métiers proposés sur ServiceQrib.

Elle permet d'éviter la multiplication de différentes appellations pour un même métier.

### 5.2. Structure du document

| Champ | Type BSON | Obligatoire | Description |
|---|---|---|---|
| `_id` | objectId | Automatique | Identifiant du métier |
| `name` | string | Oui | Nom du métier |
| `slug` | string | Oui | Identifiant textuel normalisé |
| `isActive` | bool | Oui | État du métier |
| `createdAt` | date | Oui | Date de création |

### 5.3. Contraintes de validation

- Le nom doit être une chaîne non vide.
- Le slug doit contenir des lettres minuscules non accentuées, des chiffres et éventuellement des tirets séparant les groupes de caractères.
- Le champ `isActive` doit être un booléen.
- La date de création doit être de type BSON date.

Le slug respecte l'expression régulière suivante :

```text
^[a-z0-9]+(-[a-z0-9]+)*$
```

Un index unique garantit l'unicité du slug.

### 5.4. Exemple de document

```javascript
{
  _id: ObjectId("650000000000000000000002"),
  name: "Plombier",
  slug: "plombier",
  isActive: true,
  createdAt: ISODate("2026-12-12T00:00:00Z")
}
```

### 5.5. Justification de la modélisation

Le stockage des professions dans une collection indépendante permet de gérer un catalogue commun à tous les prestataires.

Le champ `isActive` permet de représenter la désactivation d'un métier sans supprimer nécessairement son document.

Fichier source : [profession.schema.js](../../backend/src/models/profession.schema.js).

## 6. Collection providers

### 6.1. Responsabilité

La collection `providers` constitue la collection centrale du projet.

Elle contient les informations professionnelles, géographiques et statistiques nécessaires à la recherche de prestataires.

### 6.2. Structure principale

| Champ | Type BSON | Obligatoire | Description |
|---|---|---|---|
| `_id` | objectId | Automatique | Identifiant du prestataire |
| `userId` | objectId | Oui | Référence vers users |
| `fullName` | string | Oui | Nom complet |
| `profession` | object | Oui | Informations sur le métier |
| `description` | string | Oui | Description des services |
| `contact` | object | Oui | Informations de contact |
| `location` | object | Oui | Position géographique |
| `address` | object | Non | Informations géographiques textuelles |
| `rating` | object | Oui | Évaluation agrégée |
| `availability` | object | Oui | Disponibilité |
| `isPublished` | bool | Oui | Visibilité du profil |
| `createdAt` | date | Oui | Date de création |
| `updatedAt` | date | Oui | Date de modification |

### 6.3. Sous-document profession

| Champ | Type BSON | Obligatoire | Description |
|---|---|---|---|
| `profession.id` | objectId | Oui | Référence vers professions |
| `profession.name` | string | Oui | Nom du métier |

Exemple :

```javascript
profession: {
  id: ObjectId("650000000000000000000002"),
  name: "Plombier"
}
```

Cette structure combine une référence vers le catalogue des métiers et une duplication contrôlée du nom du métier.

Elle permet d'afficher le métier du prestataire sans effectuer systématiquement une opération de jointure.

La synchronisation du nom du métier en cas de modification du catalogue devra être prise en charge par la logique applicative.

### 6.4. Sous-document contact

| Champ | Type BSON | Obligatoire |
|---|---|---|
| `contact.phone` | string | Oui |
| `contact.email` | string | Non |

Exemple :

```javascript
contact: {
  phone: "FICTIF-001",
  email: "provider001@serviceqrib.test"
}
```

Le numéro de téléphone doit être une chaîne non vide.

L'adresse électronique, lorsqu'elle est présente, doit respecter le format défini par le validateur.

La validation actuelle du téléphone ne garantit pas qu'il s'agit d'un véritable numéro joignable.

### 6.5. Sous-document location

La position géographique est représentée au format GeoJSON Point.

| Champ | Type BSON | Obligatoire |
|---|---|---|
| `location.type` | string | Oui |
| `location.coordinates` | array | Oui |

Exemple :

```javascript
location: {
  type: "Point",
  coordinates: [-7.5898, 33.577597]
}
```

L'ordre des coordonnées est :

```text
[longitude, latitude]
```

Les contraintes sont les suivantes :

- Le type GeoJSON doit être `Point`.
- Le tableau doit contenir exactement deux coordonnées numériques.
- La longitude doit être comprise entre -180 et 180.
- La latitude doit être comprise entre -90 et 90.

Les types numériques autorisés par le validateur sont double, int, long et decimal.

Le champ `location` possède un index géospatial `2dsphere`.

### 6.6. Sous-document address

| Champ | Type BSON | Obligatoire si address existe |
|---|---|---|
| `address.city` | string | Oui |
| `address.region` | string | Oui |

Exemple :

```javascript
address: {
  city: "Casablanca",
  region: "Casablanca-Settat"
}
```

Le sous-document `address` est facultatif au niveau du document principal.

Lorsqu'il est présent, la ville et la région doivent être des chaînes non vides.

### 6.7. Sous-document rating

| Champ | Type BSON | Obligatoire |
|---|---|---|
| `rating.average` | numérique ou null | Oui |
| `rating.count` | int ou long | Oui |

Le sous-document contient la moyenne des notes et le nombre d'avis publiés.

Prestataire sans évaluation :

```javascript
rating: {
  average: null,
  count: 0
}
```

Prestataire évalué :

```javascript
rating: {
  average: 4.5,
  count: 2
}
```

Les contraintes sont les suivantes :

- Le nombre d'avis doit être supérieur ou égal à zéro.
- Si le nombre d'avis est nul, la moyenne doit être null.
- Si le nombre d'avis est supérieur ou égal à un, la moyenne doit être numérique et comprise entre 1 et 5.

Le validateur utilise notamment `oneOf` pour contrôler la cohérence entre les deux champs.

Les valeurs agrégées sont calculées à partir des avis publiés.

La présence de ces contraintes ne garantit pas à elle seule que la moyenne correspond réellement aux avis stockés dans la collection reviews.

### 6.8. Sous-document availability

| Champ | Type BSON | Obligatoire |
|---|---|---|
| `availability.status` | string | Oui |
| `availability.updatedAt` | date | Oui |

Les valeurs autorisées sont :

| Valeur | Signification |
|---|---|
| `available` | Disponible |
| `busy` | Occupé |
| `unavailable` | Indisponible |

Exemple :

```javascript
availability: {
  status: "available",
  updatedAt: ISODate("2026-12-12T00:00:00Z")
}
```

### 6.9. Exemple de document complet

```javascript
{
  _id: ObjectId("650000000000000000000003"),
  userId: ObjectId("650000000000000000000001"),
  fullName: "Mohamed El Idrissi",
  profession: {
    id: ObjectId("650000000000000000000002"),
    name: "Plombier"
  },
  description: "Services de plomberie à Casablanca et ses environs.",
  contact: {
    phone: "FICTIF-001",
    email: "provider001@serviceqrib.test"
  },
  location: {
    type: "Point",
    coordinates: [-7.5898, 33.577597]
  },
  address: {
    city: "Casablanca",
    region: "Casablanca-Settat"
  },
  rating: {
    average: null,
    count: 0
  },
  availability: {
    status: "available",
    updatedAt: ISODate("2026-12-12T00:00:00Z")
  },
  isPublished: true,
  createdAt: ISODate("2026-12-12T00:00:00Z"),
  updatedAt: ISODate("2026-12-12T00:00:00Z")
}
```

### 6.10. Contraintes métier

Un index unique sur `userId` empêche la création de plusieurs profils prestataires associés au même identifiant utilisateur.

Les tests d'intégration vérifient que chaque prestataire généré est associé à un utilisateur actif de rôle PROVIDER et à une profession active.

La future API devra également contrôler ces conditions lors de la création et de la modification des profils.

Fichier source : [provider.schema.js](../../backend/src/models/provider.schema.js).

## 7. Collection reviews

### 7.1. Responsabilité

La collection `reviews` stocke les avis attribués par les clients aux prestataires.

Elle permet de conserver les évaluations individuelles indépendamment des statistiques agrégées stockées dans les profils des prestataires.

### 7.2. Structure du document

| Champ | Type BSON | Obligatoire | Description |
|---|---|---|---|
| `_id` | objectId | Automatique | Identifiant de l'avis |
| `providerId` | objectId | Oui | Référence vers providers |
| `clientId` | objectId | Oui | Référence vers users |
| `score` | int ou long | Oui | Note attribuée |
| `comment` | string | Oui | Commentaire |
| `status` | string | Oui | Statut de modération |
| `createdAt` | date | Oui | Date de création |
| `updatedAt` | date | Oui | Date de modification |

### 7.3. Contraintes de validation

- Les identifiants du prestataire et du client doivent être de type ObjectId.
- La note doit être un entier compris entre 1 et 5.
- Le commentaire doit être une chaîne non vide.
- Le statut doit appartenir aux valeurs autorisées.
- Les dates doivent être de type BSON date.

### 7.4. Statuts de modération

| Statut | Signification | Inclus dans la moyenne |
|---|---|---|
| `pending` | En attente de modération | Non |
| `published` | Avis publié | Oui |
| `rejected` | Avis rejeté | Non |

Le modèle prépare le futur mécanisme de modération des avis.

Les transitions de statut et les autorisations associées seront contrôlées par la future API.

### 7.5. Exemple de document

```javascript
{
  _id: ObjectId("650000000000000000000005"),
  providerId: ObjectId("650000000000000000000003"),
  clientId: ObjectId("650000000000000000000004"),
  score: 5,
  comment: "Service de qualité et intervention rapide.",
  status: "pending",
  createdAt: ISODate("2026-12-12T00:00:00Z"),
  updatedAt: ISODate("2026-12-12T00:00:00Z")
}
```

### 7.6. Contrainte d'unicité

Un index composé unique sur les champs `providerId` et `clientId` garantit qu'un même client ne peut pas posséder plusieurs documents d'avis concernant le même prestataire.

Cette contrainte s'applique indépendamment du statut de l'avis.

Fichier source : [review.schema.js](../../backend/src/models/review.schema.js).

## 8. Collection refresh_tokens

### 8.1. Responsabilité

La collection `refresh_tokens` stocke les sessions de renouvellement utilisées par le système d'authentification.

Elle est créée pendant l'initialisation de la base, mais reste vide après le peuplement initial.

### 8.2. Structure du document

| Champ | Type BSON | Obligatoire | Description |
|---|---|---|---|
| `_id` | objectId | Automatique | Identifiant du document |
| `userId` | objectId | Oui | Référence vers users |
| `tokenHash` | string | Oui | Empreinte du jeton |
| `familyId` | objectId | Oui | Identifiant de la famille de jetons |
| `replacedByTokenId` | objectId ou null | Oui | Référence vers le jeton de remplacement |
| `expiresAt` | date | Oui | Date d'expiration |
| `revokedAt` | date ou null | Oui | Date de révocation |
| `createdAt` | date | Oui | Date de création |

### 8.3. Contraintes de validation

- Les identifiants doivent respecter les types BSON définis.
- L'empreinte du jeton doit être une chaîne non vide.
- La date d'expiration doit être de type BSON date.
- La date de révocation peut être null.
- L'identifiant du jeton de remplacement peut être null.

Un index unique est défini sur `tokenHash`.

Un index classique est défini sur `familyId`.

### 8.4. Exemple illustratif

```javascript
{
  _id: ObjectId("650000000000000000000006"),
  userId: ObjectId("650000000000000000000004"),
  tokenHash: "EXAMPLE_TOKEN_HASH",
  familyId: ObjectId("650000000000000000000007"),
  replacedByTokenId: null,
  expiresAt: ISODate("2027-01-12T00:00:00Z"),
  revokedAt: null,
  createdAt: ISODate("2026-12-12T00:00:00Z")
}
```

Cet exemple représente uniquement la structure d'un document. Il ne contient pas de véritable jeton d'authentification.

### 8.5. Fonctionnalités implémentées

- Stockage exclusif des empreintes SHA-256 des jetons opaques.
- Rotation des Refresh Tokens dans une transaction MongoDB.
- Révocation de la famille du jeton présenté à la déconnexion.
- Révocation de famille à la détection d'une réutilisation.

Aucun index TTL n'est défini sur `expiresAt`. Les documents sont conservés afin de détecter les rejouements ; une durée de rétention explicite devra précéder toute purge.

Fichier source : [refresh-token.schema.js](../../backend/src/models/refresh-token.schema.js).

## 9. Relations entre les collections

### 9.1. Tableau des relations

| Collection source | Champ de référence | Collection cible | Cardinalité logique |
|---|---|---|---|
| providers | `userId` | users | Un utilisateur vers zéro ou un profil prestataire |
| providers | `profession.id` | professions | Une profession vers plusieurs prestataires |
| reviews | `providerId` | providers | Un prestataire vers plusieurs avis |
| reviews | `clientId` | users | Un client vers plusieurs avis |
| refresh_tokens | `userId` | users | Un utilisateur vers plusieurs jetons |
| refresh_tokens | `replacedByTokenId` | refresh_tokens | Un jeton vers zéro ou un jeton de remplacement |

### 9.2. Diagramme des relations

```mermaid
erDiagram
    USERS ||--o| PROVIDERS : "possede"
    PROFESSIONS ||--o{ PROVIDERS : "categorise"
    PROVIDERS ||--o{ REVIEWS : "recoit"
    USERS ||--o{ REVIEWS : "redige"
    USERS ||--o{ REFRESH_TOKENS : "possede"
    REFRESH_TOKENS o|--o| REFRESH_TOKENS : "remplace"
```

Ce diagramme représente les relations logiques du modèle documentaire.

Les cardinalités ne constituent pas des contraintes de clés étrangères automatiquement imposées par MongoDB.

### 9.3. Intégrité référentielle

Les validateurs JSON Schema vérifient les types des identifiants, mais ne vérifient pas automatiquement l'existence des documents référencés.

L'intégrité référentielle des données fictives est vérifiée à travers des agrégations utilisant `$lookup`.

Les tests d'intégration contrôlent notamment :

- L'existence des utilisateurs associés aux prestataires.
- Le rôle PROVIDER et l'état actif de ces utilisateurs.
- L'existence et l'état actif des professions.
- La correspondance entre les noms des professions.
- L'existence des prestataires associés aux avis.
- L'existence des utilisateurs de rôle CLIENT associés aux avis.

La future API devra appliquer les contrôles nécessaires lors des opérations métier.

## 10. Validation MongoDB avec JSON Schema

### 10.1. Principe

MongoDB permet de définir des règles de validation directement au niveau des collections.

Les schémas de ServiceQrib utilisent principalement les propriétés suivantes :

| Propriété | Responsabilité |
|---|---|
| `bsonType` | Contrôle du type BSON |
| `required` | Définition des champs obligatoires |
| `properties` | Description des champs |
| `enum` | Définition des valeurs autorisées |
| `pattern` | Validation par expression régulière |
| `minLength` | Longueur minimale d'une chaîne |
| `minimum` | Valeur numérique minimale |
| `maximum` | Valeur numérique maximale |
| `minItems` | Nombre minimal d'éléments |
| `maxItems` | Nombre maximal d'éléments |
| `items` | Validation des éléments d'un tableau |
| `oneOf` | Validation selon une seule des alternatives définies |

### 10.2. Configuration des validateurs

Le script `init-db.js` applique les paramètres suivants :

```javascript
{
  validator: schema,
  validationLevel: "strict",
  validationAction: "error"
}
```

Le niveau strict applique la validation aux insertions et aux mises à jour concernées.

L'action error entraîne le rejet des opérations qui ne respectent pas les règles de validation.

### 10.3. Gestion des erreurs

Une opération rejetée par un validateur MongoDB peut produire l'erreur suivante :

```text
MongoServerError: Document failed validation
```

Code d'erreur MongoDB :

```text
121
```

Les tests automatisés vérifient le rejet de plusieurs documents ou modifications invalides.

### 10.4. Limites des validateurs

Les schémas actuels ne définissent pas `additionalProperties: false`.

Des champs supplémentaires peuvent donc être acceptés lorsqu'ils ne violent pas les autres contraintes.

La validation MongoDB ne remplace pas :

- La validation des requêtes HTTP.
- La vérification des références entre collections.
- La normalisation des données.
- Les contrôles de cohérence métier.
- La protection contre les accès non autorisés.

L'application d'un nouveau validateur à une collection existante ne constitue pas une migration automatique de ses anciens documents.

## 11. Dénormalisation et cohérence des données

### 11.1. Informations dénormalisées

Certaines informations sont directement stockées dans les documents providers :

- Le nom complet du prestataire.
- Le nom de sa profession.
- Les informations de contact.
- La moyenne des évaluations.
- Le nombre d'avis publiés.

Cette approche réduit le nombre de lectures et d'opérations de jointure nécessaires à l'affichage des résultats de recherche.

### 11.2. Calcul des évaluations

La moyenne des notes est calculée uniquement à partir des avis dont le statut est `published`.

La formule est :

```text
Moyenne = Somme des notes publiées / Nombre d'avis publiés
```

La moyenne est arrondie à deux décimales à l'aide de l'opérateur MongoDB `$round`.

En l'absence d'avis publié, les valeurs suivantes sont utilisées :

```javascript
{
  average: null,
  count: 0
}
```

Le script de peuplement calcule et actualise ces statistiques.

La future gestion des avis devra maintenir leur cohérence après chaque opération métier pertinente.

### 11.3. Compromis de conception

La dénormalisation améliore la simplicité des lectures, mais introduit un risque de divergence entre les données dupliquées et leurs sources.

La cohérence de ces informations doit donc être maintenue par les scripts et les services applicatifs.

## 12. Validation expérimentale du modèle

Le modèle a été vérifié à l'aide de MongoDB Compass, MongoDB Shell et de tests d'intégration automatisés.

Les tests couvrent notamment :

| Cas testé | Résultat local |
|---|---|
| Rôle utilisateur invalide | Rejeté |
| Slug de profession invalide | Rejeté |
| Coordonnées GeoJSON invalides | Rejetées |
| Évaluation incohérente | Rejetée |
| Statut de disponibilité invalide | Rejeté |
| Note d'avis supérieure à 5 | Rejetée |
| Date d'expiration de jeton invalide | Rejetée |
| Adresse électronique dupliquée | Rejetée |
| Slug de profession dupliqué | Rejeté |
| Profil prestataire dupliqué | Rejeté |
| Avis client-prestataire dupliqué | Rejeté |
| Empreinte de jeton dupliquée | Rejetée |

Les violations des contraintes d'unicité sont notamment identifiées par le code d'erreur MongoDB 11000.

La suite complète comprend 41 tests d'intégration MongoDB, tous réussis lors de la dernière validation locale de cette fonctionnalité.

## 13. Sessions de renouvellement — Feature 03

La collection `refresh_tokens` contient les sessions de renouvellement. Les jetons bruts ne sont jamais stockés : `tokenHash` contient exclusivement leur empreinte SHA-256.

| Champ | Type BSON | Obligatoire | Description |
|---|---|---|---|
| `_id` | objectId | Oui | Identifiant du jeton stocké |
| `userId` | objectId | Oui | Compte propriétaire |
| `tokenHash` | string | Oui | Empreinte SHA-256 unique du jeton opaque |
| `familyId` | objectId | Oui | Famille conservée lors de la rotation |
| `replacedByTokenId` | objectId/null | Oui | Successeur après rotation |
| `expiresAt` | date | Oui | Expiration applicative |
| `revokedAt` | date/null | Oui | Date de révocation |
| `createdAt` | date | Oui | Date de création |

La rotation est exécutée dans une transaction MongoDB. La réutilisation d'un jeton remplacé révoque les jetons actifs de la même famille.

## 14. Limites et évolutions prévues

Les collections, les validateurs et les index constituent la fondation de la future application.

Les fonctionnalités suivantes restent à développer :

- Gestion des profils prestataires.
- Gestion du cycle de vie des professions.
- Modération des avis.
- Synchronisation des données dénormalisées.
- Recherche géospatiale exposée par une API REST.
- Configuration sécurisée de MongoDB pour la production.

Les règles métier prévues ne doivent pas être considérées comme entièrement implémentées uniquement parce que les collections correspondantes existent.

## 15. Documentation complémentaire

- [Présentation générale de la base MongoDB](README.md)
- [Documentation des index](indexes.md)
- [Documentation des données fictives](seed-data.md)
- [Documentation des requêtes géospatiales](geospatial-queries.md)
- [README principal du projet](../../README.md)
- [Authentification et autorisation](../development/authentication.md)

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Features 02 et 03

**Version de référence :** v0.4.0 — Authentication & Authorization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027
