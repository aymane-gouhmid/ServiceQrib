const express = require("express");
const authController = require("../controllers/auth.controller");
const { protectWithCsrf } = require("../middleware/csrf.middleware");
const {
    authenticationRateLimiter
} = require("../middleware/rate-limit.middleware");

const router = express.Router();

router.post("/register", authenticationRateLimiter, authController.register);
router.post("/login", authenticationRateLimiter, authController.login);
router.post(
    "/refresh",
    authenticationRateLimiter,
    protectWithCsrf,
    authController.refresh
);
router.post(
    "/logout",
    authenticationRateLimiter,
    protectWithCsrf,
    authController.logout
);

module.exports = router;
