const express = require("express");
const service = require("../services/review.service");
const { authenticate } = require("../middleware/auth.middleware");
const { authorize } = require("../middleware/rbac.middleware");
const router = express.Router();

router.delete("/:id", authenticate, authorize("CLIENT"), async (req, res, next) => {
    try { await service.remove(req.params.id, req.auth.userId); res.status(204).send(); } catch (error) { next(error); }
});
module.exports = router;
