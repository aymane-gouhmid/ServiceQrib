const express = require("express");
const userController = require("../controllers/user.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorize } = require("../middleware/rbac.middleware");

const router = express.Router();

router.get(
    "/me",
    authenticate,
    authorize("CLIENT", "PROVIDER", "ADMIN"),
    userController.getMe
);

module.exports = router;
