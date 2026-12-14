const express = require("express");
const service = require("../services/review.service");
const router = express.Router();

router.get("/", async (req, res, next) => {
    try { res.json(await service.listAdmin(req.query)); } catch (error) { next(error); }
});
router.patch("/:id/moderation", async (req, res, next) => {
    try { res.json({ data: await service.moderate(req.params.id, req.body) }); } catch (error) { next(error); }
});
router.delete("/:id", async (req, res, next) => {
    try { await service.remove(req.params.id); res.status(204).send(); } catch (error) { next(error); }
});
module.exports = router;
