# Matrice de traçabilité — Feature 08

Sources : livrables Sprint 01 v3 fournis par l'étudiant, `01-analyse-besoins.md` (BF et exigences non fonctionnelles), `02-acteurs-user-stories.md` (US01–US25), `08-specification-api.md` (contrats), `12-catalogue-operations-nosql.md` (Q1–Q6). La fiche P22 a été retrouvée dans `Projets_NoSQL.pdf`, page 10, et les consignes communes dans `Consignes pédagogiques.pdf`. Les copies de Téléchargements et du dossier de cours ont les mêmes empreintes respectives. Le fichier nommé exactement `Consignes pédagogiques(2).pdf` n'a pas été retrouvé : l'identité de cette variante éventuelle reste NOT VERIFIED.

Les statuts reflètent les résultats de test et lectures effectivement exécutés, avec les limites ci-dessous. `E2E` désigne `frontend/e2e/journeys.spec.js`, `geo` le test backend `tests/integration/geospatial.test.js`, et `admin` le test `tests/integration/administration.test.js`.

| Exigence | Réalisation et preuve | État / limite |
|---|---|---|
| US01 / BF01 | Inscription CLIENT, `auth.test.js`, E2E | SATISFIED |
| US02 / BF01 | Inscription PROVIDER active, `auth.test.js` | SATISFIED |
| US03 / BF02 | Login JWT, `auth.test.js`, E2E ; essai ADMIN manuel rapporté par l'étudiant | SATISFIED dans le périmètre testé |
| US04 / BF03 | Révocation refresh et cookies, `auth-security.test.js` | SATISFIED |
| US05 / BF05 | `users/me`, `personal.test.js`, E2E | PARTIALLY SATISFIED : changement d'e-mail non fourni, politique de vérification non définie |
| US06 / BF08–09 | `providers/nearby`, `geo`, E2E | SATISFIED |
| US07 / BF09 | Rayon borné en mètres, `geo` | SATISFIED |
| US08 / BF10 | Filtre profession, `geo` | SATISFIED |
| US09 / BF11 | Filtre note minimale, `geo` | SATISFIED |
| US10 / BF12 | Filtre disponibilité, `geo` | SATISFIED |
| US11 / BF06 | Création et publication du profil, `providers.test.js` | SATISFIED |
| US12 / BF07 | Modification propriétaire / ADMIN, `providers.test.js`, `admin` | SATISFIED |
| US13 / BF15 | Statut et date disponibilité, `providers.test.js` | SATISFIED |
| US14 / BF13 | Détail et projections, `providers.test.js`, E2E | SATISFIED ; contacts fictifs non cliquables |
| US15 / BF16 | Avis unique, modération, agrégat transactionnel, `reviews.test.js` | SATISFIED |
| US16 / BF14 | Carte Leaflet et marqueurs, E2E | SATISFIED ; tuiles réseau |
| US17 / BF14 | Marqueur focalisé et activé au clavier, popup et lien de profil, E2E | SATISFIED pour le parcours testé ; exploration manuelle de la carte à approfondir |
| US18 / BF09 | `distanceMeters` par `$geoNear`, `geo` | SATISFIED |
| US19 / BF08 | États vide et erreur, `ui.test.jsx`, `geo` | SATISFIED |
| US20 / BF17, BF20 | Liste ADMIN paginée, `admin` | SATISFIED en intégration |
| US21 / BF17 | Création/modification ADMIN, `admin` | SATISFIED en intégration |
| US22 / BF18 | Désactivation/révocation, `admin` | SATISFIED en intégration |
| US23 / BF19 | Unicité normalisée et protection des références, `admin` | SATISFIED en intégration |
| US24 / BF22 | `admin/dataset`, `admin`, contrôle réel agrégé | SATISFIED en intégration ; ADMIN local distinct nécessite autorisation |
| US25 / BF17 | Suppression ADMIN et avis associés, `admin`, E2E | SATISFIED en intégration |
| BF04 | JWT, RBAC et propriété, `auth-security.test.js`, `providers.test.js` | SATISFIED dans le périmètre testé |
| BF20 | Pagination stable, `geo`, `providers.test.js` | SATISFIED ; décalage à grande échelle non mesuré |
| BF21 | Validateurs API et `$jsonSchema`, tests unitaires et `database.test.js` | SATISFIED dans les cas testés |
| BF22 | Jeu fictif de 100 profils dont 20 Khouribga, lecture locale et `khouribga.test.js` | SATISFIED pour le minimum ≥ 80 ; les profils ajoutés ultérieurement ne sont pas compris dans le jeu initial |
| Q1–Q6 | [Catalogue exécuté](../database/nosql-operations.md), tests MongoDB | SATISFIED sur l'échantillon actuel |
| ENF sécurité / confidentialité | Argon2id, JWT, CSRF, RBAC, projections et audits npm | PARTIALLY SATISFIED : audit proportionné, pas de pentest ni configuration de production validée |
| ENF performance / scalabilité | [Mesures locales](performance-analysis.md) | PARTIALLY SATISFIED : 100 profils, pas de benchmark sous charge |
| ENF responsive / accessibilité | E2E sept largeurs, Axe et focus clavier | PARTIALLY SATISFIED : aucun audit WCAG exhaustif |
| ENF intégrité / fiabilité | index, validateurs, transactions, tests et lecture locale | SATISFIED pour le périmètre contrôlé ; Replica Set sans redondance |
| Paiement / réservation / messagerie | Exclus du périmètre initial Sprint 01 | OUT OF SCOPE |
| Fiche P22 et consignes communes retrouvées | Voir la matrice ci-dessous | PARTIALLY SATISFIED : livrables académiques et revue humaine en attente |

Les scripts d'initialisation et de seed existants sont documentés dans [scripts MongoDB](database-scripts.md). Les tests ne les appliquent qu'à la base d'intégration ; `local_services` n'est ni vidé ni réinitialisé par cette feature.

## Conformité P22 et consignes communes

| Exigence et source | Preuve | État |
|---|---|---|
| P22 : MongoDB, Node.js, Express, React, Leaflet et Compass | Dépendances, application, MongoDB réel ; Compass est un outil de consultation proposé | SATISFIED pour la pile implémentée ; manipulation Compass à présenter |
| P22 : GeoJSON, `2dsphere`, `$near`, `$geoNear`, filtres et agrégations | Tests géographiques, index et [catalogue](../database/nosql-operations.md) | SATISFIED sur les cas exécutés |
| P22 : 80 prestataires fictifs, rayon configurable, filtres métier et évaluation, carte | Seed 80, recherche, tests d'intégration et navigateur | SATISFIED dans le périmètre testé |
| P22 : application, modèle géospatial, API, carte et rapport | Code, documents techniques ; rapport académique non rédigé | PARTIALLY SATISFIED |
| Consignes §3.1 : moteur réel, modèle justifié, CRUD pertinent, cinq opérations et deux fonctionnalités spécifiques | MongoDB, schémas, index, transactions et six opérations | SATISFIED dans le périmètre testé |
| Consignes §3.2–3.4 : application, validation, erreurs, données fictives, sécurité et Git | Tests, validateurs, authentification, seed et dépôt | PARTIALLY SATISFIED : sécurité MongoDB de production et confidentialité des données de démonstration à valider |
| Consignes §4 : code, scripts, README, rapport de 8–12 pages et présentation de 8–10 diapositives | Code et documentation présents ; rapport et présentation réservés à l'étudiant | PARTIALLY SATISFIED |
| Consignes §4–5 : démonstration réelle et scénario de test | [Guide](demo-guide.md), tests réels ; soutenance non encore réalisée | PARTIALLY SATISFIED |
| Consignes §6 : responsabilité et déclaration de l'IA | Utilisation documentée ; l'étudiant doit comprendre et déclarer ses usages dans son rapport | PARTIALLY SATISFIED |
| Consignes §7 : dates et modalités Classroom | Dates communiquées par l'étudiant ; plateforme non consultée | NOT VERIFIED |
