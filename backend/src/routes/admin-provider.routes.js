const express = require("express");
const service = require("../services/admin-provider.service");
const providerService = require("../services/provider.service");
const router = express.Router();

router.get("/", async (req, res, next) => {
    try { res.json(await service.list(req.query)); } catch (error) { next(error); }
});
router.post("/", async (req, res, next) => {
    try { res.status(201).json({ data: await service.create(req.body) }); } catch (error) { next(error); }
});
router.patch("/:id", async (req, res, next) => {
    try { res.json({ data: await providerService.update(null, req.params.id, req.body, "profile", true) }); } catch (error) { next(error); }
});
router.patch("/:id/publication", async (req, res, next) => {
    try { res.json({ data: await providerService.update(null, req.params.id, req.body, "publication", true) }); } catch (error) { next(error); }
});
router.patch("/:id/availability", async (req, res, next) => {
    try { res.json({ data: await providerService.update(null, req.params.id, req.body, "availability", true) }); } catch (error) { next(error); }
});
router.delete("/:id", async (req, res, next) => {
    try { await service.remove(req.params.id); res.status(204).send(); } catch (error) { next(error); }
});
module.exports = router;
