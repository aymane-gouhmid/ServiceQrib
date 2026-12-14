const { getDB, getClient } = require("../config/database");
const { createAppError } = require("../utils/errors");
const { id, invalid } = require("../validators/provider.validator");
const validator = require("../validators/review.validator");

function notFound() {
    return createAppError("NOT_FOUND", 404, "Resource not found");
}

function conflict() {
    return createAppError("CONFLICT", 409, "Resource conflict");
}

async function transaction(callback) {
    const session = getClient().startSession();
    try {
        return await session.withTransaction(() => callback(session));
    } finally {
        await session.endSession();
    }
}

function pagination(query, extra = []) {
    const allowed = ["page", "limit", ...extra];
    if (Object.keys(query).some(key => !allowed.includes(key) || typeof query[key] !== "string")) invalid("query");
    function integer(key, fallback, max) {
        if (query[key] === undefined) return fallback;
        if (!/^[1-9][0-9]*$/.test(query[key])) invalid(key);
        const value = Number(query[key]);
        if (!Number.isSafeInteger(value) || value > max) invalid(key);
        return value;
    }
    const page = integer("page", 1, Number.MAX_SAFE_INTEGER);
    const limit = integer("limit", 20, 100);
    if (!Number.isSafeInteger((page - 1) * limit)) invalid("page");
    return { page, limit };
}

async function lockProvider(providerId, session, publishedOnly = false) {
    const providers = getDB().collection("providers");
    const filter = { _id: providerId };
    if (publishedOnly) filter.isPublished = true;
    // The shared write forces a retry if another transaction modifies this provider.
    const provider = await providers.findOneAndUpdate(
        filter,
        { $inc: { reviewRevision: 1 } },
        { session, returnDocument: "after" }
    );
    if (!provider) throw notFound();
    if (publishedOnly) {
        const owner = await getDB().collection("users").findOneAndUpdate(
            { _id: provider.userId, role: "PROVIDER", isActive: true },
            { $inc: { reviewRevision: 1 } },
            { session, projection: { _id: 1 }, returnDocument: "after" }
        );
        if (!owner) throw notFound();
    }
    return provider;
}

async function recalculate(providerId, session) {
    const [result] = await getDB().collection("reviews").aggregate([
        { $match: { providerId, status: "published" } },
        { $group: { _id: null, average: { $avg: "$score" }, count: { $sum: 1 } } },
        { $project: { _id: 0, average: { $round: ["$average", 2] }, count: 1 } }
    ], { session }).toArray();
    const rating = result || { average: null, count: 0 };
    await getDB().collection("providers").updateOne(
        { _id: providerId }, { $set: { rating, updatedAt: new Date() } }, { session }
    );
    return rating;
}

async function create(providerRawId, clientId, body) {
    const providerId = id(providerRawId);
    const fields = validator.review(body);
    const now = new Date();
    const review = { providerId, clientId, ...fields, status: "pending", createdAt: now, updatedAt: now };
    try {
        await transaction(async session => {
            await lockProvider(providerId, session, true);
            const client = await getDB().collection("users").findOneAndUpdate(
                { _id: clientId, role: "CLIENT", isActive: true },
                { $inc: { reviewRevision: 1 } },
                { session, projection: { _id: 1 }, returnDocument: "after" }
            );
            if (!client) throw createAppError("AUTHENTICATION_REQUIRED", 401, "Authentication required");
            await getDB().collection("reviews").insertOne(review, { session });
        });
    } catch (error) {
        if (error.code === 11000) throw conflict();
        throw error;
    }
    return review;
}

async function listPublic(providerRawId, query) {
    const providerId = id(providerRawId);
    const { page, limit } = pagination(query);
    const [result] = await getDB().collection("providers").aggregate([
        { $match: { _id: providerId, isPublished: true } },
        { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "owner" } },
        { $match: { owner: { $elemMatch: { role: "PROVIDER", isActive: true } } } },
        { $lookup: {
            from: "reviews", localField: "_id", foreignField: "providerId", as: "reviews",
            pipeline: [
                { $match: { status: "published" } },
                { $project: { _id: 1, score: 1, comment: 1, createdAt: 1, updatedAt: 1 } },
                { $facet: {
                    data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
                    count: [{ $count: "total" }]
                } }
            ]
        } },
        { $project: { _id: 0, reviews: 1 } }
    ]).toArray();
    if (!result) throw notFound();
    const matches = result.reviews[0] || { data: [], count: [] };
    return { data: matches.data, pagination: { page, limit, total: matches.count[0]?.total || 0 } };
}

async function listAdmin(query) {
    const { page, limit } = pagination(query, ["status", "providerId"]);
    const match = {};
    if (query.status !== undefined) {
        if (!["pending", "published", "rejected"].includes(query.status)) invalid("status");
        match.status = query.status;
    }
    if (query.providerId !== undefined) match.providerId = id(query.providerId, "providerId");
    const [result] = await getDB().collection("reviews").aggregate([
        { $match: match },
        { $project: { _id: 1, providerId: 1, clientId: 1, score: 1, comment: 1, status: 1, createdAt: 1, updatedAt: 1 } },
        { $facet: {
            data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
            count: [{ $count: "total" }]
        } }
    ]).toArray();
    return { data: result.data, pagination: { page, limit, total: result.count[0]?.total || 0 } };
}

async function moderate(rawId, body) {
    const reviewId = id(rawId);
    const status = validator.moderation(body);
    return transaction(async session => {
        const reviews = getDB().collection("reviews");
        const review = await reviews.findOne({ _id: reviewId }, { session });
        if (!review) throw notFound();
        if (review.status === status) return review;
        await lockProvider(review.providerId, session);
        const updated = await reviews.findOneAndUpdate(
            { _id: reviewId }, { $set: { status, updatedAt: new Date() } },
            { session, returnDocument: "after" }
        );
        if (review.status === "published" || status === "published") await recalculate(review.providerId, session);
        return updated;
    });
}

async function remove(rawId, clientId) {
    const reviewId = id(rawId);
    return transaction(async session => {
        const reviews = getDB().collection("reviews");
        const review = await reviews.findOne({ _id: reviewId }, { session });
        if (!review) throw notFound();
        if (clientId && !review.clientId.equals(clientId)) {
            throw createAppError("INSUFFICIENT_PERMISSIONS", 403, "Insufficient permissions");
        }
        await lockProvider(review.providerId, session);
        await reviews.deleteOne({ _id: reviewId }, { session });
        if (review.status === "published") await recalculate(review.providerId, session);
    });
}

module.exports = { create, listPublic, listAdmin, moderate, remove, transaction, lockProvider, pagination };
