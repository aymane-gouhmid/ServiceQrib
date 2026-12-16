const express = require("express");
const cookieParser = require("cookie-parser");
const healthRoutes = require("./routes/health.routes");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const professionRoutes = require("./routes/profession.routes");
const providerRoutes = require("./routes/provider.routes");
const reviewRoutes = require("./routes/review.routes");
const adminReviewRoutes = require("./routes/admin-review.routes");
const adminProfessionRoutes = require("./routes/admin-profession.routes");
const adminProviderRoutes = require("./routes/admin-provider.routes");
const adminUserRoutes = require("./routes/admin-user.routes");
const adminDatasetRoutes = require("./routes/admin-dataset.routes");
const { authenticate } = require("./middleware/auth.middleware");
const { authorize } = require("./middleware/rbac.middleware");
const errorHandler = require("./middleware/error.middleware");

const app = express();
app.disable("x-powered-by");

// Middlewares
app.use((_req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin" });
    next();
});
app.use(["/api/auth", "/api/users"], (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});
app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());

// Routes
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/professions", professionRoutes);
app.use("/api/providers", providerRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin/reviews", authenticate, authorize("ADMIN"), adminReviewRoutes);
app.use("/api/admin/professions", authenticate, authorize("ADMIN"), adminProfessionRoutes);
app.use("/api/admin/providers", authenticate, authorize("ADMIN"), adminProviderRoutes);
app.use("/api/admin/users", authenticate, authorize("ADMIN"), adminUserRoutes);
app.use("/api/admin/dataset", authenticate, authorize("ADMIN"), adminDatasetRoutes);

app.get("/", (req, res) => {
    res.status(200).json({
        message: "Bienvenue sur l'API ServiceQrib !",
        status: "success"
    });
});

// Error handling middleware
app.use((req, res, next) => {
    const error = new Error("Not found");
    error.statusCode = 404;
    next(error);
});
app.use(errorHandler);

module.exports = app;
