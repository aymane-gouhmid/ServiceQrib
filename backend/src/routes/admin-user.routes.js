const express = require("express");
const service = require("../services/admin-user.service");
const router = express.Router();

router.get("/", async (req, res, next) => {
    try { res.json(await service.list(req.query)); } catch (error) { next(error); }
});
router.patch("/:id/status", async (req, res, next) => {
    try { res.json({ data: { user: await service.setStatus(req.params.id, req.auth.userId, req.body) } }); }
    catch (error) { next(error); }
});
module.exports = router;
