// E2E starts a dedicated process with hard-coded test database safeguards.
const { randomBytes } = require("node:crypto");
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017";
process.env.MONGODB_DB_NAME = "local_services_integration_test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.AUTH_ALLOWED_ORIGIN = `http://127.0.0.1:${process.env.SERVICEQRIB_E2E_FRONTEND_PORT || 3000}`;
process.env.CSRF_COOKIE_NAME = "csrfToken";
process.env.REFRESH_TOKEN_COOKIE_NAME = "refreshToken";
process.env.PORT = process.env.SERVICEQRIB_E2E_BACKEND_PORT || "5000";
require("../../backend/src/server.js");
