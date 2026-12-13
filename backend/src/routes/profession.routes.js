const express = require("express");
const { listProfessions } = require("../services/profession.service");
const router = express.Router();

router.get("/", async (req, res, next) => {
    try {
        res.json({ data: await listProfessions(req.query) });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
