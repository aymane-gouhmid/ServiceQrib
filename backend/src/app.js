const express = require("express");
const healthRoutes = require("./routes/health.routes");

const app = express();

// Middlewares
app.use(express.json());

// Routes
app.use("/api/health", healthRoutes);

app.get("/", (req, res) => {
    res.status(200).json({
        message: "Bienvenue sur l'API ServiceQrib !",
        status: "success"
    });
});

module.exports = app;