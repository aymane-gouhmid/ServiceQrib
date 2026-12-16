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
