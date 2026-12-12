# Documentation des requêtes géospatiales — ServiceQrib

## 1. Introduction

La recherche géospatiale constitue la fonctionnalité principale du projet ServiceQrib.

L'objectif est de permettre aux utilisateurs de rechercher des prestataires de services situés à proximité d'une position géographique, en tenant compte de plusieurs critères tels que le métier, la disponibilité et les évaluations.

MongoDB fournit des fonctionnalités natives permettant de stocker, d'indexer et d'interroger des données géographiques.

Cette documentation présente les fonctionnalités géospatiales mises en place et vérifiées dans le cadre du Sprint 02, Feature 02 — Database Initialization.

La version de référence est la version cible v0.3.0.

À ce stade, les requêtes sont exécutées directement dans MongoDB Shell, MongoDB Compass et les tests d'intégration. Leur exposition à travers une API REST sera réalisée ultérieurement.

## 2. Objectifs de la recherche géospatiale

Les fonctionnalités géospatiales de ServiceQrib répondent aux objectifs suivants :

- Stocker les positions géographiques des prestataires.
- Rechercher les prestataires autour d'une position donnée.
- Définir un rayon de recherche configurable.
- Trier les résultats selon leur distance.
- Calculer la distance entre l'utilisateur et chaque prestataire.
- Combiner la recherche géographique avec des filtres métier.
- Préparer l'affichage des prestataires sur une carte interactive.
- Exploiter les fonctionnalités natives de MongoDB.
- Éviter le calcul manuel de toutes les distances au niveau du backend.

## 3. Concepts géographiques fondamentaux

### 3.1. Latitude

La latitude représente la position d'un point au nord ou au sud de l'équateur.

Elle est exprimée en degrés et comprise entre -90 et 90.

Une latitude positive représente une position dans l'hémisphère nord.

### 3.2. Longitude

La longitude représente la position d'un point à l'est ou à l'ouest du méridien de Greenwich.

Elle est exprimée en degrés et comprise entre -180 et 180.

Une longitude négative représente une position à l'ouest du méridien de Greenwich.

### 3.3. Coordonnées de référence

Les données fictives utilisent les coordonnées de référence suivantes :

| Ville | Longitude | Latitude |
|---|---:|---:|
| Casablanca | -7.5898 | 33.5731 |
| Rabat | -6.8498 | 34.0209 |
| Marrakech | -7.9811 | 31.6295 |
| Fès | -4.9995 | 34.0331 |
| Tanger | -5.8340 | 35.7595 |
| Agadir | -9.5981 | 30.4278 |

Ces coordonnées constituent les centres de référence utilisés par l'algorithme de génération des positions fictives.

### 3.4. Distance géographique

Les opérations géospatiales utilisées dans ServiceQrib calculent des distances sur une représentation sphérique de la Terre.

Ces distances ne correspondent pas nécessairement :

- À la distance parcourue sur une route.
- Au temps de déplacement.
- À la distance d'un itinéraire automobile.
- À l'accessibilité réelle d'une position.

Le calcul d'itinéraires routiers ne fait pas partie de l'implémentation actuelle.

## 4. Représentation des données avec GeoJSON

### 4.1. Définition

GeoJSON est un format de représentation de données géographiques basé sur JSON.

Il permet notamment de représenter des points, des lignes et des surfaces.

ServiceQrib utilise exclusivement le type `Point` pour représenter les positions des prestataires.

### 4.2. Structure d'un point

Exemple :

```json
{
  "type": "Point",
  "coordinates": [-7.5898, 33.577597]
}
```

Le champ `type` indique la nature de la géométrie.

Le champ `coordinates` contient les coordonnées géographiques.

### 4.3. Ordre des coordonnées

L'ordre des coordonnées GeoJSON est :

```text
[longitude, latitude]
```

Cet ordre doit être respecté lors de l'insertion des documents et de l'exécution des requêtes géospatiales.

L'inversion des coordonnées peut produire des résultats géographiques incorrects, même lorsque les deux valeurs respectent leurs intervalles numériques autorisés.

### 4.4. Intégration dans les documents providers

Le champ `location` est intégré directement dans les documents de la collection `providers`.

Extrait illustratif :

```javascript
{
  fullName: "Mohamed El Idrissi",
  profession: {
    name: "Plombier"
  },
  location: {
    type: "Point",
    coordinates: [-7.5898, 33.577597]
  },
  address: {
    city: "Casablanca",
    region: "Casablanca-Settat"
  },
  isPublished: true
}
```

Cet extrait ne représente pas un document complet pouvant être inséré directement dans la collection.

### 4.5. Compatibilité avec Leaflet

GeoJSON utilise l'ordre longitude, latitude.

Certaines méthodes de Leaflet, notamment la création directe d'un marqueur avec `L.marker()`, utilisent l'ordre latitude, longitude.

Exemple de conversion pour la future interface :

```javascript
const [longitude, latitude] = provider.location.coordinates;

const markerPosition = [latitude, longitude];
```

Cette conversion concerne les méthodes Leaflet qui attendent une position de type LatLng.

Les fonctionnalités Leaflet traitant directement des objets GeoJSON respectent les conventions GeoJSON.

L'intégration de Leaflet n'est pas encore réalisée dans la version actuelle.

## 5. Validation des coordonnées géographiques

### 5.1. Règles de validation

Le fichier `provider.schema.js` définit les contraintes applicables au champ `location`.

Les règles imposent :

- La présence du sous-document `location`.
- La présence du champ `type`.
- La valeur `Point` pour le type.
- La présence du tableau `coordinates`.
- Exactement deux coordonnées.
- Des coordonnées de type numérique BSON autorisé.
- Une longitude comprise entre -180 et 180.
- Une latitude comprise entre -90 et 90.

### 5.2. Exemples de positions invalides

Longitude hors limites :

```javascript
{
  type: "Point",
  coordinates: [200, 33.5731]
}
```

Latitude hors limites :

```javascript
{
  type: "Point",
  coordinates: [-7.5898, 100]
}
```

Nombre incorrect de coordonnées :

```javascript
{
  type: "Point",
  coordinates: [-7.5898]
}
```

Type géographique non autorisé :

```javascript
{
  type: "LineString",
  coordinates: [
    [-7.5898, 33.5731],
    [-7.5900, 33.5800]
  ]
}
```

Ces structures ne respectent pas le modèle de validation de ServiceQrib.

Le rejet d'une modification contenant une longitude hors limites a notamment été vérifié dans les tests d'intégration.

### 5.3. Limites de la validation

La validation des intervalles numériques ne garantit pas qu'une position correspond à une adresse réelle.

Elle ne garantit pas non plus que la position se trouve dans la ville indiquée dans le document.

Ces contrôles nécessiteraient des données géographiques complémentaires.

## 6. Index géospatial 2dsphere

### 6.1. Définition

L'index `2dsphere` permet à MongoDB d'exécuter des opérations géospatiales sur des données représentant des positions à la surface de la Terre.

Il est adapté aux données GeoJSON utilisées dans ServiceQrib.

### 6.2. Définition dans le projet

L'index est défini dans le fichier `database/scripts/indexes.js`.

```javascript
{
  key: {
    location: "2dsphere"
  },
  name: "idx_providers_location"
}
```

Il est installé automatiquement par le script `init-db.js`.

### 6.3. Équivalent MongoDB Shell

La commande suivante représente l'équivalent de la création de cet index :

```javascript
db.providers.createIndex(
  { location: "2dsphere" },
  { name: "idx_providers_location" }
)
```

Il n'est pas nécessaire de recréer manuellement cet index lorsque le script d'initialisation a déjà été exécuté correctement.

### 6.4. Vérification de l'index

```javascript
db.providers.getIndexes().find(
  index => index.name === "idx_providers_location"
)
```

Les propriétés essentielles attendues sont :

```javascript
{
  key: {
    location: "2dsphere"
  },
  name: "idx_providers_location"
}
```

Lors de la vérification locale, MongoDB a également retourné la propriété `2dsphereIndexVersion` avec la valeur 4.

Cette valeur constitue une métadonnée de la version MongoDB utilisée et n'est pas imposée explicitement par le script du projet.

## 7. Préparation des requêtes géospatiales

### 7.1. Environnement nécessaire

Les exemples suivants supposent :

- Un serveur MongoDB local démarré.
- Une base initialisée.
- Un jeu de données fictives installé.
- La présence de l'index `idx_providers_location`.

Depuis la racine du projet :

```bash
node database/scripts/init-db.js
node database/scripts/seed-db.js
```

La configuration doit cibler un environnement local autorisé.

### 7.2. Connexion avec MongoDB Shell

```bash
mongosh
```

Sélectionner la base de développement :

```javascript
use local_services
```

### 7.3. Point de référence

Les principaux tests géospatiaux utilisent le point de référence de Casablanca.

```javascript
const referencePoint = {
  type: "Point",
  coordinates: [-7.5898, 33.5731]
};
```

Ce point représente une position de recherche simulée.

Il ne correspond pas à la position réelle d'un utilisateur de l'application.

### 7.4. Unités de distance

Avec les opérations utilisées sur les données GeoJSON, les distances sont exprimées en mètres.

| Rayon en kilomètres | Rayon en mètres |
|---:|---:|
| 1 | 1000 |
| 5 | 5000 |
| 10 | 10000 |
| 20 | 20000 |
| 50 | 50000 |

La conversion repose sur la relation suivante :

```text
Distance en mètres = Distance en kilomètres × 1000
```

## 8. Recherche géospatiale avec $near

### 8.1. Principe

L'opérateur `$near` permet de rechercher des documents situés à proximité d'un point géographique.

Les résultats sont retournés du plus proche au plus éloigné.

L'opérateur nécessite un index géospatial approprié.

### 8.2. Recherche dans un rayon de 5 kilomètres

```javascript
db.providers.find({
  location: {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      $maxDistance: 5000
    }
  },
  isPublished: true
})
```

### 8.3. Explication des paramètres

| Paramètre | Responsabilité |
|---|---|
| `location` | Champ géographique interrogé |
| `$near` | Opérateur de recherche par proximité |
| `$geometry` | Géométrie du point de référence |
| `type` | Type GeoJSON |
| `coordinates` | Longitude et latitude du point |
| `$maxDistance` | Distance maximale en mètres |
| `isPublished` | Filtrage des profils publiés |

### 8.4. Projection des résultats

Il est possible de limiter les champs retournés.

```javascript
db.providers.find(
  {
    location: {
      $near: {
        $geometry: {
          type: "Point",
          coordinates: [-7.5898, 33.5731]
        },
        $maxDistance: 5000
      }
    },
    isPublished: true
  },
  {
    _id: 0,
    fullName: 1,
    "profession.name": 1,
    location: 1,
    rating: 1
  }
)
```

La projection permet de sélectionner les informations utiles à l'affichage.

### 8.5. Limitation du nombre de résultats

```javascript
db.providers.find({
  location: {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      $maxDistance: 5000
    }
  },
  isPublished: true
}).limit(5)
```

Cette requête retourne au maximum les cinq prestataires publiés les plus proches parmi ceux situés dans le rayon défini.

### 8.6. Résultat expérimental

La recherche effectuée autour du point de référence de Casablanca dans un rayon de 5 kilomètres a retourné 15 prestataires fictifs.

Le premier résultat était :

- Nom : Mohamed El Idrissi.
- Profession : Plombier.

Les résultats ont été vérifiés avec MongoDB Compass et les tests d'intégration.

### 8.7. Limites de $near

L'opérateur `$near` ne retourne pas directement un champ contenant la distance calculée.

Il permet de classer les documents par proximité, mais ne suffit pas à lui seul pour afficher la distance de chaque prestataire dans l'interface.

Pour obtenir cette information directement depuis MongoDB, ServiceQrib exploite également `$geoNear`.

## 9. Recherche géospatiale avec $geoNear

### 9.1. Principe

`$geoNear` est une étape du pipeline d'agrégation MongoDB.

Elle permet de rechercher les documents proches d'une position géographique et d'ajouter leur distance calculée dans les résultats.

Elle doit être placée au début du pipeline d'agrégation.

### 9.2. Recherche dans un rayon de 5 kilomètres

```javascript
db.providers.aggregate([
  {
    $geoNear: {
      near: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      distanceField: "distance",
      maxDistance: 5000,
      spherical: true,
      key: "location",
      query: {
        isPublished: true
      }
    }
  }
])
```

### 9.3. Explication des paramètres

| Paramètre | Responsabilité |
|---|---|
| `near` | Point géographique de référence |
| `distanceField` | Nom du champ contenant la distance |
| `maxDistance` | Rayon maximal en mètres |
| `spherical` | Utilisation des calculs sphériques |
| `key` | Champ géographique utilisé |
| `query` | Conditions supplémentaires de filtrage |

Le paramètre `key` indique explicitement que la recherche utilise le champ `location`.

Le champ `distance` est ajouté aux résultats de l'agrégation.

Il n'est pas enregistré automatiquement dans les documents de la collection.

### 9.4. Projection et arrondi des distances

```javascript
db.providers.aggregate([
  {
    $geoNear: {
      near: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      distanceField: "distance",
      maxDistance: 5000,
      spherical: true,
      key: "location",
      query: {
        isPublished: true
      }
    }
  },
  {
    $project: {
      _id: 0,
      fullName: 1,
      "profession.name": 1,
      distance: {
        $round: ["$distance", 2]
      }
    }
  }
])
```

L'étape `$project` sélectionne les champs retournés.

L'opérateur `$round` arrondit la distance à deux décimales.

### 9.5. Résultats expérimentaux

Les cinq premiers résultats observés sont les suivants :

| Rang | Prestataire | Profession | Distance en mètres |
|---:|---|---|---:|
| 1 | Mohamed El Idrissi | Plombier | 500,60 |
| 2 | Anas El Idrissi | Technicien informatique | 653,75 |
| 3 | Karim El Idrissi | Maçon | 806,85 |
| 4 | Fatima El Idrissi | Électricien | 960,02 |
| 5 | Ahmed El Idrissi | Électricien | 1881,09 |

Le nombre total de prestataires retournés était de 15.

Les distances sont calculées par MongoDB à partir du point de référence.

Les identités et les positions des prestataires sont fictives.

### 9.6. Conversion des distances en kilomètres

Une étape de projection peut convertir les distances en kilomètres.

Exemple complémentaire :

```javascript
{
  $project: {
    _id: 0,
    fullName: 1,
    distanceKm: {
      $round: [
        { $divide: ["$distance", 1000] },
        2
      ]
    }
  }
}
```

Cette étape doit être placée après `$geoNear` dans un pipeline.

Elle prépare un format de distance plus adapté à l'affichage dans une interface utilisateur.

Cet exemple constitue une possibilité d'exploitation des résultats et non une fonctionnalité REST déjà implémentée.

## 10. Comparaison entre $near et $geoNear

| Critère | `$near` | `$geoNear` |
|---|---|---|
| Type | Opérateur de requête | Étape d'agrégation |
| Méthode principale | `find()` | `aggregate()` |
| Index géospatial nécessaire | Oui | Oui |
| Recherche par rayon | Oui | Oui |
| Tri par proximité | Oui | Oui |
| Distance calculée dans les résultats | Non | Oui |
| Filtres supplémentaires | Oui | Oui |
| Étapes d'agrégation supplémentaires | Non directement | Oui |

### 10.1. Cas d'utilisation de $near

L'opérateur `$near` est adapté aux recherches simples lorsque l'objectif principal est de récupérer les documents les plus proches.

### 10.2. Cas d'utilisation de $geoNear

L'étape `$geoNear` est particulièrement adaptée lorsque les résultats doivent contenir :

- La distance calculée.
- Des champs projetés.
- Des valeurs calculées.
- Des résultats filtrés.
- Des statistiques ou des transformations supplémentaires.

### 10.3. Orientation pour la future API

L'utilisation de `$geoNear` constitue une orientation technique pertinente pour la future API de recherche géospatiale de ServiceQrib.

Elle permettra notamment de retourner les distances nécessaires à l'affichage des résultats.

Le choix définitif et l'implémentation de l'endpoint seront réalisés pendant le développement de la fonctionnalité de recherche.

## 11. Recherche avec un rayon configurable

### 11.1. Principe

Le rayon de recherche représente la distance maximale entre la position de référence et les prestataires recherchés.

L'augmentation du rayon permet d'élargir la zone de recherche.

### 11.2. Fonction de vérification

Exemple de fonction MongoDB Shell permettant de comparer plusieurs rayons :

```javascript
function countNearbyProviders(radius) {
  const results = db.providers.aggregate([
    {
      $geoNear: {
        near: {
          type: "Point",
          coordinates: [-7.5898, 33.5731]
        },
        distanceField: "distance",
        maxDistance: radius,
        spherical: true,
        key: "location",
        query: {
          isPublished: true
        }
      }
    },
    {
      $count: "total"
    }
  ]).toArray();

  return results.length > 0 ? results[0].total : 0;
}
```

Exécution :

```javascript
countNearbyProviders(1000)
countNearbyProviders(5000)
countNearbyProviders(10000)
```

### 11.3. Résultats obtenus

| Rayon | Distance maximale | Prestataires trouvés |
|---|---:|---:|
| 1 km | 1000 m | 4 |
| 5 km | 5000 m | 15 |
| 10 km | 10000 m | 24 |

Les résultats correspondent au jeu de données fictives validé.

### 11.4. Analyse des résultats

L'augmentation du rayon entraîne une augmentation du nombre de prestataires trouvés dans les scénarios testés.

Les quatre prestataires situés dans le rayon de 1 kilomètre sont également présents dans les résultats du rayon de 5 kilomètres.

Les quinze prestataires du rayon de 5 kilomètres sont également présents dans les résultats du rayon de 10 kilomètres.

Cette propriété d'inclusion a été vérifiée dans les tests d'intégration.

### 11.5. Limites du rayon

MongoDB permet de définir différentes distances maximales.

Cependant, la future API devra imposer des limites adaptées aux besoins de l'application.

La validation des rayons reçus par HTTP n'est pas encore implémentée.

## 12. Recherche multicritère

### 12.1. Principe

La proximité géographique ne constitue pas le seul critère de recherche de ServiceQrib.

L'utilisateur doit également pouvoir rechercher des prestataires selon :

- Leur profession.
- Leur disponibilité.
- Leur note moyenne.
- Leur état de publication.

Ces conditions peuvent être combinées avec une recherche géospatiale.

### 12.2. Recherche par profession

La profession est identifiée à partir de son slug.

```javascript
const profession = db.professions.findOne({
  slug: "menuisier",
  isActive: true
});
```

Son identifiant peut ensuite être utilisé dans les conditions de recherche.

Les exemples suivants supposent que cette profession existe dans le jeu de données initialisé.

### 12.3. Recherche par disponibilité

```javascript
{
  "availability.status": "available"
}
```

Cette condition sélectionne les prestataires dont le statut de disponibilité est `available`.

Elle ne représente pas un système de réservation ou de vérification d'un calendrier.

### 12.4. Recherche par note minimale

```javascript
{
  "rating.average": { $gte: 4 }
}
```

Cette condition sélectionne les prestataires dont la note moyenne est supérieure ou égale à 4.

Les prestataires sans évaluation ne satisfont pas cette condition numérique.

### 12.5. Recherche par état de publication

```javascript
{
  isPublished: true
}
```

Cette condition permet de sélectionner les profils publiés.

La future API publique devra également vérifier l'état actif des comptes utilisateurs associés.

### 12.6. Combinaison des critères

Scénario de recherche :

- Position de référence : Casablanca.
- Rayon : 10 kilomètres.
- Profession : Menuisier.
- Disponibilité : disponible.
- Note minimale : 4.
- Profil publié.

```javascript
const profession = db.professions.findOne({
  slug: "menuisier",
  isActive: true
});

db.providers.aggregate([
  {
    $geoNear: {
      near: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      distanceField: "distance",
      maxDistance: 10000,
      spherical: true,
      key: "location",
      query: {
        "profession.id": profession._id,
        "availability.status": "available",
        "rating.average": { $gte: 4 },
        isPublished: true
      }
    }
  },
  {
    $project: {
      _id: 0,
      fullName: 1,
      "profession.name": 1,
      rating: 1,
      availability: 1,
      distance: {
        $round: ["$distance", 2]
      }
    }
  }
])
```

### 12.7. Résultat expérimental

Le scénario multicritère a retourné un seul prestataire dans le jeu de données validé.

| Critère | Résultat |
|---|---|
| Prestataire | Youssef El Idrissi |
| Profession | Menuisier |
| Disponibilité | available |
| Note moyenne | Supérieure ou égale à 4 |
| Distance | Inférieure ou égale à 10 km |
| Profil publié | Oui |

Ce scénario a été vérifié dans les tests d'intégration MongoDB.

Il démontre la possibilité de combiner les conditions géographiques avec les critères métier.

## 13. Recherche avec $geoWithin

### 13.1. Présentation

MongoDB propose également l'opérateur `$geoWithin`.

Cet opérateur permet de rechercher les documents dont la géométrie se trouve à l'intérieur d'une zone géographique définie.

Contrairement à `$near`, il ne garantit pas un classement des résultats par distance.

### 13.2. Exemple complémentaire

Une zone circulaire peut être représentée à l'aide de `$centerSphere`.

```javascript
const earthRadiusKm = 6378.1;
const radiusKm = 5;

db.providers.find({
  location: {
    $geoWithin: {
      $centerSphere: [
        [-7.5898, 33.5731],
        radiusKm / earthRadiusKm
      ]
    }
  },
  isPublished: true
})
```

Dans cet exemple, le rayon doit être converti en radians.

### 13.3. État de validation

L'opérateur `$geoWithin` constitue une fonctionnalité complémentaire identifiée pendant la conception du projet.

L'exemple précédent est fourni comme référence pour les développements futurs.

Il ne fait pas partie des six scénarios géospatiaux automatisés validés dans cette fonctionnalité.

Aucun résultat expérimental spécifique à cet exemple n'est revendiqué dans cette documentation.

## 14. Agrégations complémentaires

### 14.1. Distribution des prestataires par ville

```javascript
db.providers.aggregate([
  {
    $group: {
      _id: "$address.city",
      total: { $sum: 1 }
    }
  },
  {
    $sort: {
      total: -1,
      _id: 1
    }
  }
])
```

Résultats observés :

| Ville | Prestataires |
|---|---:|
| Casablanca | 24 |
| Rabat | 16 |
| Marrakech | 14 |
| Fès | 10 |
| Agadir | 8 |
| Tanger | 8 |
| **Total** | **80** |

Cette agrégation a notamment été vérifiée dans MongoDB Compass.

Elle utilise la ville déclarée dans le document et non une analyse des limites géographiques administratives.

### 14.2. Distribution par profession

```javascript
db.providers.aggregate([
  {
    $group: {
      _id: "$profession.name",
      total: { $sum: 1 }
    }
  },
  {
    $sort: {
      _id: 1
    }
  }
])
```

Le jeu de données initial comprend dix professions, chacune associée à huit prestataires.

### 14.3. Statistiques dans une zone géographique

Il est possible de combiner `$geoNear` avec des étapes d'agrégation supplémentaires.

Exemple complémentaire :

```javascript
db.providers.aggregate([
  {
    $geoNear: {
      near: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      distanceField: "distance",
      maxDistance: 10000,
      spherical: true,
      key: "location",
      query: {
        isPublished: true
      }
    }
  },
  {
    $group: {
      _id: "$profession.name",
      total: { $sum: 1 },
      averageDistance: {
        $avg: "$distance"
      }
    }
  },
  {
    $project: {
      total: 1,
      averageDistance: {
        $round: ["$averageDistance", 2]
      }
    }
  },
  {
    $sort: {
      total: -1,
      _id: 1
    }
  }
])
```

Cette requête illustre la possibilité de produire des statistiques par profession à l'intérieur d'une zone géographique.

Elle est proposée comme extension des requêtes existantes et n'est pas présentée comme un scénario déjà validé par les tests automatisés.

## 15. Utilisation dans MongoDB Compass

### 15.1. Recherche avec $near

Pour exécuter une recherche géospatiale dans MongoDB Compass :

1. Se connecter au serveur MongoDB local.
2. Sélectionner la base `local_services`.
3. Ouvrir la collection `providers`.
4. Accéder à l'onglet Documents.
5. Saisir la requête dans le champ Filter.
6. Exécuter la recherche.

Exemple de filtre :

```javascript
{
  location: {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      $maxDistance: 5000
    }
  },
  isPublished: true
}
```

### 15.2. Recherche avec $geoNear

Pour exécuter une agrégation géospatiale :

1. Ouvrir la collection `providers`.
2. Accéder à l'onglet Aggregations.
3. Créer une première étape `$geoNear`.
4. Définir le point de référence et le rayon.
5. Ajouter éventuellement une étape `$project`.
6. Exécuter le pipeline.

Les deux opérateurs ont été vérifiés avec MongoDB Compass pendant la validation de la base de données.

## 16. Tests d'intégration géospatiaux

### 16.1. Organisation des tests

Les tests géospatiaux sont regroupés dans le fichier :

[database.test.js](../../backend/tests/integration/database.test.js)

Ils utilisent une instance réelle de MongoDB et la base dédiée :

```text
local_services_integration_test
```

### 16.2. Scénarios automatisés

| Référence | Scénario | Résultat local |
|---|---|---|
| GEO-01 | Vérification des 80 positions GeoJSON | Réussi |
| GEO-02 | Recherche avec `$near` dans un rayon de 5 km | Réussi |
| GEO-03 | Recherche avec `$geoNear` et vérification des distances | Réussi |
| GEO-04 | Comparaison des résultats de `$near` et `$geoNear` | Réussi |
| GEO-05 | Comparaison des rayons de 1, 5 et 10 km | Réussi |
| GEO-06 | Recherche géospatiale multicritère | Réussi |

Les références GEO-01 à GEO-06 sont utilisées ici pour faciliter la présentation des scénarios. Elles ne correspondent pas nécessairement aux intitulés exacts des tests dans le code source.

### 16.3. Vérification des positions

Les tests contrôlent notamment :

- La présence des 80 positions.
- Le type GeoJSON Point.
- La présence de deux coordonnées numériques.
- Le caractère fini des valeurs numériques.
- Le respect des limites de longitude et de latitude.

### 16.4. Vérification des distances

Les tests utilisant `$geoNear` contrôlent notamment :

- Le nombre de résultats.
- La présence du champ de distance.
- L'absence de distances négatives.
- Le respect du rayon maximal.
- Le classement des résultats par distance croissante.
- L'identité du premier prestataire attendu.

La distance du premier résultat est également comparée à la valeur de référence de 500,60 mètres, avec une tolérance d'un mètre.

### 16.5. Comparaison des opérateurs

Les identifiants des documents retournés par `$near` et `$geoNear` ont été comparés dans leur ordre de proximité.

Les résultats étaient identiques pour le scénario testé.

Cette observation ne garantit pas un ordre identique pour toutes les situations possibles, notamment lorsque plusieurs documents possèdent exactement la même distance.

### 16.6. Exécution des tests

Depuis le dossier `backend/` :

```bash
npm run test:integration
```

Pour exécuter également les tests HTTP :

```bash
npm run test:all
```

La dernière validation locale a confirmé :

- 6 scénarios géospatiaux réussis.
- 41 tests d'intégration MongoDB réussis.
- 4 tests HTTP réussis.
- 45 tests réussis au total.
- Aucun échec.

Le pipeline GitHub Actions utilisant MongoDB 9.0.4 a également été exécuté avec succès.

## 17. Préparation de la future API REST

### 17.1. Endpoint prévu

La conception du projet prévoit un endpoint de recherche géospatiale de la forme suivante :

```http
GET /api/providers/nearby
```

Cet endpoint n'est pas encore implémenté dans la version v0.3.0 en préparation.

### 17.2. Paramètres envisagés

| Paramètre | Responsabilité |
|---|---|
| `longitude` | Longitude de l'utilisateur |
| `latitude` | Latitude de l'utilisateur |
| `radius` | Rayon de recherche en mètres |
| `professionId` | Identifiant de la profession |
| `minRating` | Note moyenne minimale |
| `availability` | Statut de disponibilité |
| `page` | Numéro de page |
| `limit` | Nombre maximal de résultats par page |

Exemple de requête HTTP envisagée :

```http
GET /api/providers/nearby?longitude=-7.5898&latitude=33.5731&radius=5000&minRating=4&availability=available&page=1&limit=20
```

Cet exemple décrit le contrat envisagé et ne constitue pas une URL fonctionnelle dans l'implémentation actuelle.

### 17.3. Validation des paramètres

La future API devra notamment vérifier :

- La présence des coordonnées obligatoires.
- La conversion correcte des paramètres numériques.
- Le caractère fini des valeurs numériques.
- Les intervalles de longitude et de latitude.
- La validité du rayon.
- Les limites maximales de recherche.
- La validité des identifiants de profession.
- Les valeurs autorisées de disponibilité.
- L'intervalle de la note minimale.
- Les paramètres de pagination.

### 17.4. Construction sécurisée des requêtes

Les paramètres HTTP devront être validés et transformés en conditions MongoDB contrôlées.

Les objets de requête fournis directement par un utilisateur ne devront pas être transmis sans validation à MongoDB.

Cette approche contribuera à limiter les risques d'injection NoSQL et les recherches excessivement coûteuses.

### 17.5. Contrôle de la visibilité

La recherche publique devra prendre en compte les règles métier définies pendant la conception.

Un profil public devra notamment être publié et associé à un compte utilisateur actif.

Les requêtes géospatiales actuellement testées filtrent principalement les profils selon `isPublished`.

L'intégration du contrôle de l'état actif des utilisateurs dans la recherche publique reste à réaliser.

### 17.6. Architecture envisagée

```mermaid
flowchart TD
    A[Interface React] --> B[API REST Express]
    B --> C[Validation des parametres]
    C --> D[Service de recherche geospatiale]
    D --> E[MongoDB geoNear]
    E --> F[Resultats avec distances]
    F --> G[Reponse JSON]
    G --> A
    A --> H[Carte Leaflet]
```

Ce diagramme représente l'architecture fonctionnelle envisagée pour la future fonctionnalité de recherche.

Les composants React, Leaflet et l'endpoint de recherche ne sont pas encore implémentés.

## 18. Performances et limites actuelles

### 18.1. Avantages de l'approche

L'utilisation des fonctionnalités natives de MongoDB permet :

- D'éviter le chargement systématique de tous les prestataires dans Node.js.
- De déléguer les opérations géographiques au moteur de base de données.
- D'exploiter un index spécialisé.
- De combiner les critères géographiques et métier.
- De calculer directement les distances.
- De préparer des résultats adaptés à une API REST.

### 18.2. Analyse des performances

Les performances pourront être étudiées à l'aide de `explain()`.

Exemple complémentaire :

```javascript
db.providers.find({
  location: {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      $maxDistance: 5000
    }
  },
  isPublished: true
}).explain("executionStats")
```

Cette analyse pourra permettre d'examiner les plans d'exécution, les documents examinés et les temps de traitement.

Aucun benchmark géospatial comparatif à grande échelle n'a encore été réalisé.

### 18.3. Limites du jeu de données

Le jeu de données contient 80 prestataires fictifs.

Les positions sont générées mathématiquement autour de six villes.

Elles ne représentent pas nécessairement des adresses réelles ou accessibles.

Les résultats ne constituent donc pas une mesure de la disponibilité réelle des services au Maroc.

### 18.4. Limites fonctionnelles

Les fonctionnalités suivantes restent à développer :

- Acquisition de la position réelle de l'utilisateur.
- Validation des paramètres de recherche HTTP.
- Endpoint REST de recherche géospatiale.
- Vérification de l'état actif des utilisateurs associés.
- Pagination des résultats.
- Gestion des erreurs de recherche.
- Affichage des résultats sur une carte Leaflet.
- Gestion des permissions de géolocalisation.
- Optimisation des recherches à grande échelle.

## 19. Bilan de l'implémentation

| Fonctionnalité | État |
|---|---|
| Stockage GeoJSON Point | Implémenté |
| Validation des coordonnées | Implémentée |
| Index géospatial 2dsphere | Implémenté |
| Génération de 80 positions fictives | Implémentée |
| Recherche avec `$near` | Validée |
| Recherche avec `$geoNear` | Validée |
| Calcul des distances | Validé |
| Recherche par rayon configurable | Validée au niveau MongoDB |
| Filtrage multicritère | Validé au niveau MongoDB |
| Agrégations par ville et profession | Validées |
| Recherche avec `$geoWithin` | Exemple complémentaire, non validé |
| Tests géospatiaux automatisés | 6/6 réussis |
| Intégration continue MongoDB | Validée |
| API REST géospatiale | Planifiée |
| Interface cartographique Leaflet | Planifiée |

La fondation géospatiale de ServiceQrib est opérationnelle au niveau de la base de données.

Elle constitue une base technique pour le développement ultérieur des services métier, de l'API REST et de l'interface cartographique.

## 20. Documentation complémentaire

- [Présentation générale de la base MongoDB](README.md)
- [Modèle de données](data-model.md)
- [Documentation des index](indexes.md)
- [Documentation des données fictives](seed-data.md)
- [Schéma des prestataires](../../backend/src/models/provider.schema.js)
- [Définition des index](../../database/scripts/indexes.js)
- [Script de peuplement](../../database/scripts/seed-db.js)
- [Tests d'intégration MongoDB](../../backend/tests/integration/database.test.js)
- [README principal du projet](../../README.md)

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Feature 02

**Version cible :** v0.3.0 — Database Initialization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027