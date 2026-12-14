const { getDB } = require("../config/database");
const { createAppError } = require("../utils/errors");
const { id, invalid, object } = require("../validators/provider.validator");
const { pagination } = require("./review.service");
const providers = require("./provider.service");

async function list(query) {
    const { page, limit } = pagination(query, ["status", "city", "professionId"]);
    const filter = {};
    if (query.status !== undefined) {
        if (!["published", "unpublished"].includes(query.status)) invalid("status");
        filter.isPublished = query.status === "published";
    }
    if (query.city !== undefined) {
        if (!query.city.trim() || query.city.trim().length > 100) invalid("city");
        filter["address.city"] = query.city.trim();
    }
    if (query.professionId !== undefined) filter["profession.id"] = id(query.professionId, "professionId");
    const [result] = await getDB().collection("providers").aggregate([
        { $match: filter },
        { $project: { ...providers.projection, userId: 1 } },
        { $facet: {
            data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
            count: [{ $count: "total" }]
        } }
    ]).toArray();
    return { data: result.data, pagination: { page, limit, total: result.count[0]?.total || 0 } };
}

async function create(body) {
    object(body, "body", ["userId", "fullName", "professionId", "description", "contact", "location", "address"], ["userId"]);
    const { userId: rawUserId, ...profile } = body;
    return providers.create(id(rawUserId, "userId"), profile);
}

async function remove(rawId) {
    const providerId = id(rawId);
    await providers.transaction(async session => {
        const result = await getDB().collection("providers").deleteOne({ _id: providerId }, { session });
        if (!result.deletedCount) throw createAppError("NOT_FOUND", 404, "Resource not found");
        await getDB().collection("reviews").deleteMany({ providerId }, { session });
    });
}

module.exports = { list, create, remove };
