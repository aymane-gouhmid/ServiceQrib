const express = require("express");
const service = require("../services/admin-profession.service");
const router = express.Router();

router.get("/", async (req, res, next) => {
    try { res.json({ data: await service.list(req.query) }); } catch (error) { next(error); }
});
router.post("/", async (req, res, next) => {
    try { res.status(201).json({ data: await service.create(req.body) }); } catch (error) { next(error); }
});
router.patch("/:id", async (req, res, next) => {
    try { res.json({ data: await service.update(req.params.id, req.body) }); } catch (error) { next(error); }
});
router.delete("/:id", async (req, res, next) => {
    try { await service.remove(req.params.id); res.status(204).send(); } catch (error) { next(error); }
});
module.exports = router;
