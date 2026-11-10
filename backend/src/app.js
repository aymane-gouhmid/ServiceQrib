
const express = require("express");

const app = express();

const PORT = 5000;

// Middleware pour lire les données JSON
app.use(express.json());

// Route de test
app.get("/", (req, res) => {
    res.status(200).json({
        message: "Bienvenue sur l'API ServiceQrib !",
        status: "success"
    });
});

// Démarrage du serveur
app.listen(PORT, () => {
    console.log(`ServiceQrib API running on http://localhost:${PORT}`);
});

// Test auto-restart with Nodemon