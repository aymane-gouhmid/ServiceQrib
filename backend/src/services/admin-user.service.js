const { getDB } = require("../config/database");
const { createAppError } = require("../utils/errors");
const { id, invalid, object } = require("../validators/provider.validator");
const { toPublicUser } = require("../utils/public-user");
const { transaction } = require("./provider.service");
const { pagination } = require("./review.service");

async function list(query) {
    const { page, limit } = pagination(query, ["role", "isActive"]);
    const match = {};
    if (query.role !== undefined) {
        if (!["CLIENT", "PROVIDER", "ADMIN"].includes(query.role)) invalid("role");
        match.role = query.role;
    }
    if (query.isActive !== undefined) {
        if (!["true", "false"].includes(query.isActive)) invalid("isActive");
        match.isActive = query.isActive === "true";
    }
    const [result] = await getDB().collection("users").aggregate([
        { $match: match },
        { $project: {
            _id: 1, email: 1, role: 1, isActive: 1, createdAt: 1, updatedAt: 1,
            "profile.firstName": 1, "profile.lastName": 1, "profile.phone": 1
        } },
        { $facet: {
            data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
            count: [{ $count: "total" }]
        } }
    ]).toArray();
    return { data: result.data, pagination: { page, limit, total: result.count[0]?.total || 0 } };
}

async function setStatus(rawId, actorId, body) {
    const userId = id(rawId);
    object(body, "body", ["isActive"], ["isActive"]);
    if (typeof body.isActive !== "boolean") invalid("isActive");
    if (!body.isActive && userId.equals(actorId)) {
        throw createAppError("INSUFFICIENT_PERMISSIONS", 403, "Insufficient permissions");
    }
    const result = await transaction(async session => {
        // Revalidate and write the acting admin: concurrent mutual deactivations
        // cannot both commit after one administrator has become inactive.
        const actor = await getDB().collection("users").findOneAndUpdate(
            { _id: actorId, role: "ADMIN", isActive: true },
            { $inc: { adminRevision: 1 } },
            { session, returnDocument: "after", projection: { _id: 1 } }
        );
        if (!actor) throw createAppError("AUTHENTICATION_REQUIRED", 401, "Authentication required");
        const now = new Date();
        const changes = { isActive: body.isActive, updatedAt: now };
        if (!body.isActive) changes.tokensInvalidBefore = now;
        const user = await getDB().collection("users").findOneAndUpdate(
            { _id: userId }, { $set: changes }, { session, returnDocument: "after" }
        );
        if (!user) throw createAppError("NOT_FOUND", 404, "Resource not found");
        if (!body.isActive) {
            await getDB().collection("refresh_tokens").updateMany(
                { userId, revokedAt: null }, { $set: { revokedAt: now } }, { session }
            );
        }
        const result = toPublicUser(user);
        result.profile = {
            firstName: user.profile.firstName,
            lastName: user.profile.lastName,
            ...(user.profile.phone !== undefined ? { phone: user.profile.phone } : {})
        };
        return result;
    });
    // Never log the request body, credentials, or token values.
    console.info("Account status changed", { actorId: actorId.toHexString(), userId: userId.toHexString(), isActive: body.isActive });
    return result;
}

module.exports = { list, setStatus };
