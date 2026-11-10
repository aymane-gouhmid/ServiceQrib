# ServiceQrib

**Marketplace géolocalisée de services de proximité**

## 1. Présentation du projet

ServiceQrib est une application web permettant aux utilisateurs de rechercher des prestataires de services à proximité selon leur métier, leur localisation géographique, leur disponibilité et leurs évaluations.

## 2. Technologies utilisées

- **Base de données :** MongoDB
- **Backend :** Node.js et Express.js
- **Frontend :** React
- **Cartographie :** Leaflet
- **Géolocalisation :** GeoJSON et index 2dsphere

## 3. Structure du projet

```text
ServiceQrib/
├── backend/
├── frontend/
├── database/
├── docs/
├── .gitignore
└── README.md
```

## 4. Installation et exécution

### Backend

```bash
cd backend
npm install
npm run dev
```

Le serveur sera accessible à l'adresse :

http://localhost:5000

## 5. État du développement

- [x] Initialisation du projet
- [x] Configuration initiale du Backend
- [x] Premier serveur Express
- [ ] Connexion à MongoDB
- [ ] Développement des fonctionnalités géospatiales
- [ ] Développement du Frontend
- [ ] Tests et validation

## 6. Auteur

Projet académique réalisé dans le cadre du module Bases de données NoSQL.