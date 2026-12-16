# Authentification et autorisation — ServiceQrib

Les réponses API désactivent `X-Powered-By` et définissent `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` et `Referrer-Policy: strict-origin-when-cross-origin`. La terminaison TLS et les en-têtes du frontend ou du proxy restent à configurer et valider pour tout déploiement ; ces mesures ne remplacent pas une politique CSP ni un audit de sécurité complet.

## Périmètre

La Feature 03 du Sprint 02 implémente l’authentification backend de ServiceQrib : inscription, connexion, JWT d’accès, sessions de renouvellement, déconnexion et accès au profil courant.

Les endpoints sont les suivants :

| Méthode | Endpoint | Protection | Réponse principale |
|---|---|---|---|
| POST | `/api/auth/register` | Limitation de débit | `201`, `data.user` et cookies de session |
| POST | `/api/auth/login` | Limitation de débit | `200`, `data.user`, `data.accessToken` et cookies de session |
| POST | `/api/auth/refresh` | Cookie + CSRF + limitation | `200`, nouveau `data.accessToken` et cookies renouvelés |
| POST | `/api/auth/logout` | Cookie + CSRF + limitation | `204`, cookies effacés |
| GET | `/api/users/me` | JWT Bearer + RBAC | `200`, `data.user` |

Les erreurs applicatives sont toujours structurées ainsi :

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [
      { "field": "profile.firstName", "message": "Invalid first name" }
    ]
  }
}
```

`details` n’est présent que pour les erreurs de validation. Une syntaxe JSON invalide produit `INVALID_JSON`.

## Inscription et connexion

L’inscription publique accepte les rôles `CLIENT` et `PROVIDER`. Sans rôle, le compte est un `CLIENT`. La création publique d’un `ADMIN` est refusée. Les champs d’identité sont contenus dans `profile` : `firstName`, `lastName` et, facultativement, `phone`.

Les mots de passe sont hachés avec Argon2id. Les réponses publiques n’exposent pas `password`, `passwordHash`, le Refresh Token ou son empreinte. Les comptes de démonstration contenant la sentinelle `!SEED_ACCOUNT_DISABLED!` sont rejetés sans transmettre cette valeur à Argon2 ; une vérification factice est effectuée pour réduire l'écart de temps avec un mot de passe incorrect, sans garantir un temps constant.

Le JWT est signé en HS256 et ne contient que `sub`, `role`, `iat` et `exp`. Sa durée est strictement de 15 minutes. Le middleware lit aussi le compte en base : un compte désactivé, supprimé, de rôle modifié ou correspondant à la sentinelle ne peut pas utiliser un ancien JWT.

Depuis la Feature 06, la désactivation administrative révoque les sessions de renouvellement et enregistre une date d'invalidation des JWT d'accès. Ces jetons restent invalides après réactivation ; une nouvelle connexion est nécessaire. La connexion et la désactivation utilisent des transactions pour éviter qu'une session concurrente survive à la désactivation. La précision à la seconde du JWT peut retarder brièvement l'émission d'un nouveau jeton après réactivation. Voir [Reviews & Administration](reviews-administration.md).

## Sessions de renouvellement

Un Refresh Token est une valeur opaque aléatoire de 64 octets, générée avec `crypto.randomBytes`. Seule l’empreinte SHA-256 hexadécimale est stockée dans `refresh_tokens`.

Chaque document contient :

- `userId` : utilisateur de la session ;
- `tokenHash` : empreinte SHA-256, unique ;
- `familyId` : identifiant stable de la famille de rotation ;
- `replacedByTokenId` : jeton successeur, ou `null` ;
- `expiresAt`, `revokedAt` et `createdAt`.

`POST /api/auth/refresh` effectue la rotation dans une transaction MongoDB : l’ancien jeton est révoqué et relié au nouveau, qui appartient à la même famille. Deux tentatives concurrentes ne peuvent donc pas toutes deux conserver une session active. Si un jeton déjà remplacé ou révoqué est rejoué, tous les jetons encore actifs de sa famille sont révoqués ; l’API retourne `REFRESH_TOKEN_REUSED`.

Les documents expirés ne reçoivent volontairement pas d’index TTL. Les conserver permet de diagnostiquer et de bloquer la réutilisation d’un jeton expiré ou ancien. Une politique de purge dédiée pourra être ajoutée ultérieurement, après définition de la durée de rétention de sécurité.

## Cookies et CSRF

Le Refresh Token n’est transmis que dans le cookie `refreshToken` : `HttpOnly`, chemin `/api/auth`, `SameSite=Lax` hors production et `SameSite=Strict` en production. L’attribut `Secure` est activé en production.

Un second cookie `csrfToken`, lisible par JavaScript sur le chemin `/`, est généré avec chaque création ou rotation de session. Pour `/refresh` et `/logout`, le client doit recopier exactement sa valeur dans l’en-tête `X-CSRF-Token` et envoyer l'en-tête `Origin` correspondant exactement à `AUTH_ALLOWED_ORIGIN`. Une origine absente, `null` ou différente est refusée, y compris pour les clients non navigateurs. La comparaison des tokens est réalisée avec `timingSafeEqual`. Le token double-submit n'est pas lié cryptographiquement à la session ; le contrôle strict de l'origine et les cookies sans attribut Domain limitent les risques d'injection.

En production, le frontend doit être servi sur le même site HTTPS, ou la stratégie de cookies et de déploiement doit être revue avant d’autoriser un frontend cross-site. Les cookies `SameSite=Strict` retenus par défaut privilégient la sécurité des sessions first-party.

## RBAC et configuration

Le middleware `authenticate` valide le Bearer JWT puis l’état réel du compte. Le middleware `authorize(...roles)` applique les rôles `CLIENT`, `PROVIDER` et `ADMIN`. `/api/users/me` autorise ces trois rôles ; les futurs endpoints métier devront déclarer le sous-ensemble minimal nécessaire.

Les endpoints d’authentification sont protégés par `express-rate-limit`. En test, une limite élevée est utilisée pour ne pas fausser la suite automatisée ; la limite de production est configurée par environnement.

| Variable | Valeur attendue |
|---|---|
| `JWT_ACCESS_SECRET` | 128 caractères hexadécimaux secrets |
| `JWT_ACCESS_EXPIRES_IN` | `15m` |
| `REFRESH_TOKEN_EXPIRES_IN_DAYS` | entier de 1 à 30, défaut `7` |
| `REFRESH_TOKEN_COOKIE_NAME` | nom de cookie sûr, défaut `refreshToken` |
| `CSRF_COOKIE_NAME` | nom de cookie sûr, défaut `csrfToken` |
| `AUTH_ALLOWED_ORIGIN` | origine exacte du frontend ; défaut `http://localhost:3000` hors production, HTTPS obligatoire en production |
| `AUTH_RATE_LIMIT_WINDOW_MS` | entier positif, défaut `900000` |
| `AUTH_RATE_LIMIT_MAX` | entier positif, défaut `10` |

Le démarrage du serveur valide ces paramètres ; aucune valeur de secret n’est affichée dans les logs.

## Vérification

Depuis `backend/` :

```bash
npm run test:unit
npm run test:auth
npm run test:all
```

La dernière validation locale a exécuté 140 tests réussis (4 HTTP, 32 unitaires, 41 MongoDB et 63 d'authentification). La suite couvre notamment les 19 scénarios Register, la connexion et les JWT, les cookies, le hachage SHA-256, la rotation transactionnelle, les courses, le rollback à l'inscription, la détection de réutilisation, CSRF, logout, RBAC et `/api/users/me`.

## Limites connues

- Aucun fournisseur d’identité externe ni réinitialisation de mot de passe n’est inclus.
- La révocation d’un JWT d’accès déjà émis repose sur sa durée courte et sur la relecture du compte et de sa date d'invalidation, pas sur une liste noire de JWT.
- Les Refresh Tokens expirés sont conservés jusqu’à l’introduction d’une politique de rétention documentée.
- La limitation de débit est en mémoire ; un déploiement multi-instance doit utiliser un store partagé compatible avec `express-rate-limit`.
- La durée du refresh est glissante : chaque rotation donne un nouveau délai complet, sans limite absolue de session.
- Logout révoque la famille de la session présentée. Les JWT déjà émis restent utilisables jusqu'à leur expiration (15 minutes maximum), sauf suppression, désactivation ou changement de rôle du compte.
- Le frontend doit être de même origine pour lire le cookie CSRF. Un frontend sur une origine distincte nécessite une conception explicite de CORS et de la distribution du token ; aucun CORS n'est activé actuellement.
- Le proxy inverse doit être configuré explicitement avant d'activer `trust proxy`, après définition de la topologie ; en l'état le rate limiter voit l'adresse du proxy.
- L'inscription et la création de session partagent une transaction. MongoDB doit exposer un Replica Set avec sessions ; le serveur vérifie cette condition au démarrage.
- L'IA a assisté l'analyse du code, la proposition et la rédaction des modifications, des tests et de cette documentation ; les résultats sont ceux des vérifications exécutées.
