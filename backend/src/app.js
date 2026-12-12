const express = require("express");
const cookieParser = require("cookie-parser");
const healthRoutes = require("./routes/health.routes");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const errorHandler = require("./middleware/error.middleware");

const app = express();

// Middlewares
app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());

// Routes
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);

app.get("/", (req, res) => {
    res.status(200).json({
        message: "Bienvenue sur l'API ServiceQrib !",
        status: "success"
    });
});

// Error handling middleware
app.use(errorHandler);

module.exports = app;
