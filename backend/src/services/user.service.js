const { getDB } = require("../config/database");
const { createAppError } = require("../utils/errors");
const { toPublicUser } = require("../utils/public-user");
const { object, invalid } = require("../validators/provider.validator");
const { pagination } = require("./review.service");

async function getCurrentUser(userId) {
    const user = await getDB().collection("users").findOne({
        _id: userId,
        isActive: true
    });

    if (!user || user.passwordHash === "!SEED_ACCOUNT_DISABLED!") {
        throw createAppError(
            "AUTHENTICATION_REQUIRED",
            401,
            "Authentication required"
        );
    }

    return toPublicUser(user);
}

async function updateCurrentUser(userId, body) {
    object(body, "body", ["profile"], ["profile"]);
    object(body.profile, "profile", ["firstName", "lastName", "phone"]);
    if (!Object.keys(body.profile).length) invalid("profile");
    const fields = { updatedAt: new Date() };
    for (const key of ["firstName", "lastName"]) {
        if (body.profile[key] !== undefined) {
            const value = body.profile[key];
            if (typeof value !== "string" || value.trim().length < 2 || value.trim().length > 50) invalid(`profile.${key}`);
            fields[`profile.${key}`] = value.trim();
        }
    }
    if (body.profile.phone !== undefined) {
        if (typeof body.profile.phone !== "string" || !/^\+?[0-9]{9,15}$/.test(body.profile.phone.trim())) invalid("profile.phone");
        fields["profile.phone"] = body.profile.phone.trim();
    }
    const user = await getDB().collection("users").findOneAndUpdate(
        { _id: userId, isActive: true, passwordHash: { $ne: "!SEED_ACCOUNT_DISABLED!" } },
        { $set: fields }, { returnDocument: "after" }
    );
    if (!user) throw createAppError("AUTHENTICATION_REQUIRED", 401, "Authentication required");
    return toPublicUser(user);
}

async function listCurrentReviews(userId, query) {
    const { page, limit } = pagination(query);
    const [result] = await getDB().collection("reviews").aggregate([
        { $match: { clientId: userId } },
        { $sort: { createdAt: -1, _id: -1 } },
        { $facet: {
            data: [
                { $skip: (page - 1) * limit }, { $limit: limit },
                { $lookup: { from: "providers", localField: "providerId", foreignField: "_id", as: "provider", pipeline: [{ $project: { fullName: 1, "profession.name": 1 } }] } },
                { $unwind: { path: "$provider", preserveNullAndEmptyArrays: true } },
                { $project: { _id: 1, providerId: 1, score: 1, comment: 1, status: 1, createdAt: 1, updatedAt: 1, provider: 1 } }
            ],
            count: [{ $count: "total" }]
        } }
    ]).toArray();
    return { data: result.data, pagination: { page, limit, total: result.count[0]?.total || 0 } };
}

module.exports = {
    getCurrentUser, updateCurrentUser, listCurrentReviews
};
