const express = require("express");
const { getDB } = require("../config/database");
const router = express.Router();

function qualityPipeline() {
    const point = { $arrayElemAt: ["$coordinates", 0] };
    const latitude = { $arrayElemAt: ["$coordinates", 1] };
    const valid = { $and: [
        { $eq: ["$location.type", "Point"] }, { $eq: [{ $size: "$coordinates" }, 2] },
        { $isNumber: point }, { $isNumber: latitude },
        { $gte: [point, -180] }, { $lte: [point, 180] },
        { $gte: [latitude, -90] }, { $lte: [latitude, 90] }
    ] };
    return [{ $facet: {
        total: [{ $count: "count" }],
        invalidCoordinates: [
            { $set: { coordinates: { $cond: [{ $isArray: "$location.coordinates" }, "$location.coordinates", []] } } },
            { $match: { $expr: { $not: [valid] } } }, { $count: "count" }
        ],
        cities: [{ $group: { _id: { $ifNull: ["$address.city", "Non renseignée"] }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }],
        professions: [{ $group: { _id: { $ifNull: ["$profession.name", "Non renseignée"] }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]
    } }];
}

router.get("/", async (_req, res, next) => {
    try {
        const [result] = await getDB().collection("providers").aggregate(qualityPipeline()).toArray();
        res.set("Cache-Control", "no-store").json({ data: {
            providers: result.total[0]?.count || 0,
            invalidCoordinates: result.invalidCoordinates[0]?.count || 0,
            cities: result.cities.map(item => ({ name: item._id, count: item.count })),
            professions: result.professions.map(item => ({ name: item._id, count: item.count }))
        } });
    } catch (error) { next(error); }
});
router.qualityPipeline = qualityPipeline;
module.exports = router;
