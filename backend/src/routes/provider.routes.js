const express = require("express");
const service = require("../services/provider.service");
const reviews = require("../services/review.service");
const { authenticate } = require("../middleware/auth.middleware");
const { authorize } = require("../middleware/rbac.middleware");
const router = express.Router();
const owner = [authenticate, authorize("PROVIDER")];

router.get("/", async (req, res, next) => {
    try { res.json(await service.list(req.query)); } catch (error) { next(error); }
});
router.get("/nearby", async (req, res, next) => {
    try { res.json(await service.nearby(req.query)); } catch (error) { next(error); }
});
router.get("/me", ...owner, async (req, res, next) => {
    try { res.json({ data: await service.own(req.auth.userId) }); } catch (error) { next(error); }
});
router.get("/:id/reviews", async (req, res, next) => {
    try { res.json(await reviews.listPublic(req.params.id, req.query)); } catch (error) { next(error); }
});
router.post("/:id/reviews", authenticate, authorize("CLIENT"), async (req, res, next) => {
    try { res.status(201).json({ data: await reviews.create(req.params.id, req.auth.userId, req.body) }); } catch (error) { next(error); }
});
router.get("/:id", async (req, res, next) => {
    try { res.json({ data: await service.detail(req.params.id) }); } catch (error) { next(error); }
});
router.post("/", ...owner, async (req, res, next) => {
    try { res.status(201).json({ data: await service.create(req.auth.userId, req.body) }); } catch (error) { next(error); }
});
for (const [path, mode] of [["/:id", "profile"], ["/:id/publication", "publication"], ["/:id/availability", "availability"]]) {
    router.patch(path, ...owner, async (req, res, next) => {
        try { res.json({ data: await service.update(req.auth.userId, req.params.id, req.body, mode) }); } catch (error) { next(error); }
    });
}
module.exports = router;
