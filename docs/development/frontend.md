# Feature 07 — Interface web ServiceQrib

## Objectif et traçabilité

L'interface React relie les parcours du Sprint 01 aux API existantes ; les profils de seed sont des données de démonstration. Les décisions de périmètre suivent les livrables validés et le comportement réel du serveur.

| Exigences | Parcours et API | Vérifications |
|---|---|---|
| US01–04 | `/register`, `/login`, déconnexion ; `/api/auth/*` | tests de session et parcours navigateur CLIENT/PROVIDER |
| US05 / BF05 | `/account` ; `GET/PATCH /api/users/me` | intégration MongoDB : validation, refus des champs sensibles, conservation des champs imbriqués |
| US06–10, US16–19 | `/search` ; `/api/professions`, `/api/providers`, `/api/providers/nearby` | filtres, rayon en mètres, état vide, conversion GeoJSON ; navigation et carte dans le navigateur |
| US11–13 | `/provider/dashboard`, `/provider/profile` ; `/api/providers/me` et routes propriétaires | tests backend et création/dépublication réelles en base d'intégration |
| US14–15 | `/providers/:id`, `/account/reviews` ; routes avis et `/api/users/me/reviews` | tests d'API et parcours navigateur avis en attente/suppression |
| US20–23, US25 | `/admin/*` ; API administratives | tests backend, composants et parcours navigateur avec compte ADMIN de test |
| US24 | `/admin` et `GET /api/admin/dataset` : nombre de profils, coordonnées invalides, distributions par ville et profession | agrégation MongoDB et tests d'autorisation et de données invalides en base isolée |

Les endpoints personnels de lecture du profil professionnel et des avis sont des extensions du contrat, nécessaires aux écrans ; ils n'élargissent pas les routes publiques. `PATCH /api/users/me` accepte uniquement `{profile:{firstName?,lastName?,phone?}}`, sans email, mot de passe, rôle ni statut. Le changement d'e-mail est reporté car les livrables ne définissent pas de vérification sécurisée de la nouvelle adresse.

## Architecture et design

`frontend/src` regroupe les pages publiques, `Account.jsx`, `Admin.jsx`, les composants communs, la carte, `AuthContext` et le client HTTP `services/api.js`. Le routeur applique des protections CLIENT, PROVIDER et ADMIN ; l'API reste la frontière de sécurité. Les styles définissent la palette et les composants, avec Plus Jakarta Sans et des polices système de secours. Les boutons principaux utilisent un vert plus sombre que la couleur d'accent pour la lisibilité. L'interface indique explicitement les statuts et la nature fictive des données de démonstration.

Le contraste calculé du texte blanc sur `#047857` est d'environ **5,48:1** ; celui de `#52675b` sur `#f5faf8` est d'environ **5,77:1**. Le vert d'accent `#059669` sur blanc atteint environ **3,77:1** et sert notamment au texte de grande taille ; ce calcul ne remplace pas les contrôles des autres combinaisons et états.

Routes : `/`, `/search`, `/providers/:id`, `/login`, `/register`, `/account`, `/account/reviews`, `/provider/dashboard`, `/provider/profile`, `/admin`, `/admin/providers`, `/admin/professions`, `/admin/reviews`, `/admin/users`, avec page introuvable et refus de rôle.

## Authentification et sécurité

L'access token reste en mémoire ; le Refresh Token reste dans son cookie HttpOnly. Le client envoie le cookie `csrfToken` dans `X-CSRF-Token` aux routes de rotation et de déconnexion, en same-origin. Une promesse unique coordonne les refreshs d'un onglet ; Web Locks sérialise entre onglets connexion, inscription, rotation et déconnexion lorsqu'il est disponible et BroadcastChannel signale déconnexions et changements d'identité. Une requête n'est pas rejouée si le compte a changé pendant le renouvellement. Chaque requête protégée est retentée au plus une fois après un 401. Un test Playwright réel recharge deux onglets simultanément et vérifie une seule session active dans la famille de refresh tokens.

Limite : sans Web Locks ou BroadcastChannel, la coordination inter-onglets n'est pas garantie ; des rotations simultanées peuvent entraîner la révocation d'une famille et imposer une reconnexion. La modification d'un avis, le changement de rôle et la republication par son propriétaire ne sont pas exposés.

Le frontend utilise le nom de cookie CSRF par défaut `csrfToken`. Si le backend est configuré avec un autre `CSRF_COOKIE_NAME`, l'intégration doit être adaptée avant déploiement. La consultation des avis personnels filtre par client sans nouvel index ; son coût doit être surveillé si le volume augmente.

## Recherche et carte

Une position provient de la géolocalisation déclenchée par l'utilisateur, d'un clic sur la carte ou de la saisie accessible de latitude et longitude. Le curseur utilise 1 à 100 km et convertit en mètres pour `/api/providers/nearby`, avec filtres et pagination côté serveur. Les réponses obsolètes sont annulées. GeoJSON conserve `[longitude, latitude]`, Leaflet reçoit `[latitude, longitude]`. Les marqueurs représentent la page courante ; survol et focus synchronisent la carte et les fiches. Le recentrage et le redimensionnement mobile sont pris en charge.

Les tuiles utilisent `tile.openstreetmap.org`, avec attribution visible, sans préchargement massif. Leur disponibilité et leurs [conditions d'utilisation](https://operations.osmfoundation.org/policies/tiles/) dépendent du fournisseur. Les coordonnées approximatives des villes proposées à l'accueil sont des points de départ, pas un géocodage d'adresse.

La géolocalisation nécessite un contexte sécurisé : `localhost` est généralement considéré sûr, mais une adresse IP locale en HTTP sur smartphone ne l'est pas. Pour une démonstration distante utiliser une origine HTTPS valide et configurer exactement l'origine autorisée du backend. Le refus, le délai et l'indisponibilité sont distingués ; la sélection manuelle reste disponible. Les images générées sont illustratives et ne représentent pas les prestataires fictifs.

## Installation et déploiement

Node.js 24 et MongoDB en Replica Set sont nécessaires pour le backend. Dans `backend`, installer avec `npm ci`, configurer localement à partir de `.env.example` et lancer `npm start`. Dans `frontend`, exécuter `npm ci` puis `npm run dev`. Ouvrir **http://localhost:3000** : Vite transmet `/api` à `127.0.0.1:5000` sans changer l'origine. L'origine autorisée du backend doit correspondre exactement à celle du navigateur.

`npm run build` produit `frontend/dist` ; `npm run preview` le sert localement sur le port 3000 avec le même proxy. En production, servir `dist` en HTTPS avec un serveur ou reverse proxy qui transmet `/api` au backend et renvoie `index.html` pour les routes React. Configurer `AUTH_ALLOWED_ORIGIN` avec l'origine HTTPS publique exacte ; conserver les contrôles CSRF, Origin, cookies sécurisés et RBAC. Le proxy Vite est un outil de vérification, pas une infrastructure de production validée.

## Tests et limites

Depuis `backend` : `npm run test:all` et `npm audit`. Depuis `frontend` : `npm test`, `npm run lint`, `npm run build`, `npm audit`. La validation locale après corrections a réussi 213 tests backend, 30 tests Vitest et 13 scénarios Playwright. Les tests Vitest utilisent jsdom et des réponses simulées ; ils ne sont pas des tests end-to-end. Les tests Playwright `npm run test:e2e` utilisent le build, le vrai backend et exclusivement `local_services_integration_test` ; installer Chromium avec `npx playwright install chromium`, initialiser la base de test via la suite backend et construire le frontend auparavant. Les processus E2E fixent explicitement l'URI et le nom de la base de test, créent leurs propres données et les suppriment par identifiant. Les fichiers de rapport et captures éventuels sont ignorés par Git. La CI conserve les tests backend et exécute les tests, le lint, le build et l'audit frontend ainsi que Playwright avec MongoDB.

Les parcours Playwright CLIENT, PROVIDER et ADMIN et l'absence de débordement non justifié ont été vérifiés à 320, 360, 390, 768, 1024, 1440 et 1920 px. Axe contrôle des pages publiques et connectées selon les règles automatisables WCAG 2 A/AA et 2.1 A/AA ; les tests vérifient aussi le focus, la préférence de mouvement réduit et une confirmation annulée. Ces contrôles ne constituent pas un audit WCAG exhaustif. Les confirmations sensibles utilisent les dialogues natifs du navigateur. Les formulaires de coordonnées complètent l'interaction avec la carte au clavier.

Un premier affichage mobile de la carte était vide après la bascule depuis la liste : Leaflet avait été initialisé dans un conteneur masqué. Le changement de vue déclenche désormais une nouvelle mesure de la carte ; le résultat a été revérifié dans le navigateur. Lors d'une exécution locale antérieure, un sous-processus Windows du script de seed a quitté avec le code `3221226505` ; le test isolé et la suite complète relancés ensuite ont réussi. La cause de cet incident ponctuel n'a pas été établie.

L'IA a aidé à l'analyse, au code, aux tests et à la documentation ; les résultats déclarés correspondent aux exécutions locales. La CI distante et le déploiement final doivent être vérifiés séparément.
