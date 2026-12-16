# Analyse de performance — Feature 08

Mesures locales du 16 décembre 2026 : MongoDB 9.0.4, Replica Set à un membre, 100 profils et 234 avis ; une exécution, sans charge concurrente contrôlée. Elles ne constituent ni un benchmark statistique ni une garantie à grande échelle.

| Requête | Index observé | Documents examinés | Clés examinées | Temps observé | Résultat |
|---|---|---:|---:|---:|---:|
| Q2 `$geoNear`, projection et tri, rayon 10 km à la faculté | `idx_providers_location` | 40 | 43 | 1 ms | 20 |
| Q4 filtres métier et `$lookup`/`$facet` | `idx_providers_rating`, `_id_` pour la jointure | 8 côté curseur principal | 8 côté curseur principal | 6 ms | 2 |

Les chiffres proviennent d'`explain("executionStats")` sur les définitions de [la démonstration](../../database/scripts/demo-nosql-readonly.js). La seconde ligne inclut une jointure ; le temps et les compteurs peuvent varier, certains compteurs des étapes imbriquées ne s'additionnant pas simplement. Q2 n'est pas l'endpoint HTTP complet avec son `$lookup` de visibilité ; ne pas extrapoler sa latence à l'API. Aucun nouvel index n'a été ajouté.

Le build Vite local a produit 477,67 Ko JavaScript et 35,31 Ko CSS avant gzip ; les 14 images locales occupent 805 938 octets. Ce sont des tailles d'artefacts, pas des temps de chargement. Lighthouse n'était pas installé dans l'environnement inspecté ; aucun score ni LCP/CLS/TBT n'a été mesuré. Les tuiles OpenStreetMap et la police distante restent dépendantes du réseau.

La pagination par décalage, les agrégations de comptage et les `$lookup` doivent être remesurés avec des volumes et charges réalistes avant déploiement. Un nouvel index nécessiterait des tests isolés et une migration explicitement autorisée.
