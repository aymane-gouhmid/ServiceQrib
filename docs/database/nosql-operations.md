# Catalogue NoSQL reproductible

Ce catalogue suit les six opérations du livrable Sprint 01, `12-catalogue-operations-nosql.md`. Le script [demo-nosql-readonly.js](../../database/scripts/demo-nosql-readonly.js) refuse toute base autre que `local_services` et tout serveur initial différent de `127.0.0.1:27017`. Il ne contient que des lectures et n'affiche ni données de compte ni identifiants de session.

Depuis la racine du dépôt :

```powershell
mongosh --quiet mongodb://127.0.0.1:27017/local_services --file database/scripts/demo-nosql-readonly.js
```

La référence est `[longitude, latitude] = [-6.90407, 32.87008]`, rayon 10 000 m. Les résultats ci-dessous ont été observés le 16 décembre 2026 sur `local_services`, avec 100 profils et sans écritures pendant cette lecture. Ils dépendent du contenu et des publications au moment de l'exécution.

| ID | Collection et objectif | Étapes / paramètres | Résultat observé | Limites et index |
|---|---|---|---|---|
| Q1 | `providers` : candidats proches | `find`, `isPublished`, `$near`, `$geometry`, `$maxDistance:10000` | 20 | `idx_providers_location` ; ordre par distance, sans distance retournée. Ce comptage de démonstration ne joint pas les comptes. |
| Q2 | `providers` : distance calculée | `$geoNear` premier, `distanceMeters`, projection et tri distance puis `_id` | 20, mêmes identifiants que Q1/Q3 | `idx_providers_location` ; mètres. L'API ajoute un `$lookup` et filtre les propriétaires actifs. |
| Q3 | `providers` : appartenance à un disque | `$geoWithin`, `$centerSphere:[centre,10000/6378100]` | 20 | Rayon angulaire en radians ; pas de tri garanti. Approximations de rayon terrestre et points sur la frontière peuvent différer. |
| Q4 | `providers` : filtre métier | `$match` profession Menuisier, note ≥ 4, disponible et publié ; `$lookup` utilisateur actif ; `$facet` compte et page de 5 | total 2, page 2 | Sélection actuelle `idx_providers_rating` puis jointure `_id_` ; pas de filtre géographique dans cet exemple. |
| Q5 | `reviews` : avis publiés | `$match` published ; `$group` par prestataire avec `$avg` et `$sum` ; second `$group` | 67 prestataires évalués, 183 avis publiés | Résumé global ; l'API calcule et arrondit chaque note dans une transaction. |
| Q6 | `providers` : distribution | `$group` par profession avec `$sum`, `$sort` | 10 professions, 10 profils chacune | Comptage de tous les profils, y compris non publiés ; ne prouve pas leur visibilité publique. |

Les mêmes définitions de requêtes sont utilisées par des tests MongoDB réels sur la base d'intégration. Les tests comparent notamment les ensembles Q1/Q2/Q3 à 1, 3, 5 et 10 km. Aucun endpoint n'a été ajouté pour la démonstration. Les requêtes de comptage ne sont pas des projections publiques : les données retournées dans les API restent contrôlées par leurs propres services.

Le 17 décembre, après les essais métier de l'étudiant, une nouvelle exécution en lecture seule a donné 21 résultats pour chacune des trois requêtes à 10 km, avec les mêmes identifiants ; Q4 a donné 2, et Q5 68 prestataires évalués et 184 avis publiés. La distribution par profession comprend désormais 101 profils. Ces valeurs décrivent une base utilisée et ne remplacent pas les valeurs historiques du jeu fictif initial.

## Requêtes à expliquer ou adapter dans mongosh / Compass

Les exemples suivants sont en lecture seule. Ils évitent les identifiants propres à une installation ; les noms de champs et les étapes correspondent aux requêtes exécutées par le script. Dans Compass, utiliser le filtre `find` ou les étapes d'agrégation selon le cas. `centre` est `[longitude, latitude]` et le rayon est exprimé en mètres, sauf conversion en radians pour Q3.

```javascript
const centre = [-6.90407, 32.87008];
const point = { type: "Point", coordinates: centre };
const rayon = 10000;

// Q1 : candidats proches, ordonnés par MongoDB selon la distance.
db.providers.find({ isPublished: true,
  location: { $near: { $geometry: point, $maxDistance: rayon } }
}, { _id: 1 });

// Q2 : distance en mètres et ordre déterministe en cas d'égalité.
db.providers.aggregate([
  { $geoNear: { near: point, distanceField: "distanceMeters", maxDistance: rayon,
      spherical: true, key: "location", query: { isPublished: true } } },
  { $project: { _id: 1, distanceMeters: 1 } },
  { $sort: { distanceMeters: 1, _id: 1 } }
]);

// Q3 : appartenance au disque ; aucun ordre n'est garanti.
db.providers.find({ isPublished: true,
  location: { $geoWithin: { $centerSphere: [centre, rayon / 6378100] } }
}, { _id: 1 });

// Q4 : métier, disponibilité et note ; propriétaire actif ; total et première page.
db.providers.aggregate([
  { $match: { isPublished: true, "profession.name": "Menuisier",
      "availability.status": "available", "rating.average": { $gte: 4 } } },
  { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "owner" } },
  { $match: { owner: { $elemMatch: { role: "PROVIDER", isActive: true } } } },
  { $facet: { data: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 },
      { $project: { _id: 1 } }], count: [{ $count: "total" }] } }
]);

// Q5 : moyenne et nombre des seuls avis publiés, puis résumé global.
db.reviews.aggregate([
  { $match: { status: "published" } },
  { $group: { _id: "$providerId", average: { $avg: "$score" }, count: { $sum: 1 } } },
  { $group: { _id: null, ratedProviders: { $sum: 1 }, reviews: { $sum: "$count" } } },
  { $project: { _id: 0 } }
]);

// Q6 : répartition de tous les profils par profession.
db.providers.aggregate([
  { $group: { _id: "$profession.name", count: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]);
```

Q1 et Q2 utilisent l'index `2dsphere` ; Q3 ne trie pas par distance. Q4 illustre un comptage et une page cohérents mais sans filtre géographique ; Q5 résume les avis publiés et ne remplace pas la transaction de recalcul des notes. Pour une page ultérieure, insérer `$skip` avant `$limit` après un tri stable. L'API ajoute ses propres règles de visibilité. Les résultats varient avec les documents de la base.
