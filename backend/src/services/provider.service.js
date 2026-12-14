const { getDB, getClient } = require("../config/database");
const { createAppError } = require("../utils/errors");
const validate = require("../validators/provider.validator");
const { parseProviderFilters, parseNearbyQuery } = require("../validators/search.validator");

const projection = {
    _id: 1, fullName: 1, "profession.id": 1, "profession.name": 1,
    description: 1, "contact.phone": 1, "contact.email": 1,
    "location.type": 1, "location.coordinates": 1, "address.city": 1,
    "address.region": 1, "rating.average": 1, "rating.count": 1,
    "availability.status": 1, "availability.updatedAt": 1,
    isPublished: 1, createdAt: 1, updatedAt: 1
};
const statuses = ["available", "busy", "unavailable"];

async function transaction(callback) {
    const session = getClient().startSession();
    try { return await session.withTransaction(() => callback(session)); }
    finally { await session.endSession(); }
}

async function lockUser(userId, session) {
    const user = await getDB().collection("users").findOneAndUpdate(
        { _id: userId, role: "PROVIDER", isActive: true },
        { $inc: { providerRevision: 1 } },
        { session, returnDocument: "after", projection: { _id: 1 } }
    );
    if (!user) throw createAppError("NOT_FOUND", 404, "Resource not found");
}

async function profession(id, session) {
    const found = await getDB().collection("professions").findOneAndUpdate(
        { _id: id, isActive: true },
        { $inc: { providerRevision: 1 } },
        { session, returnDocument: "after" }
    );
    if (!found) validate.invalid("professionId", "Profession must exist and be active");
    return { id: found._id, name: found.name };
}

async function create(userId, body) {
    const fields = validate.profile(body);
    try {
        return await transaction(async session => {
            await lockUser(userId, session);
            const now = new Date();
            const doc = {
                userId, fullName: fields.fullName, description: fields.description,
                profession: await profession(fields.professionId, session),
                contact: { phone: fields["contact.phone"] }, location: fields.location,
                rating: { average: null, count: 0 }, availability: { status: "available", updatedAt: now },
                isPublished: true, createdAt: now, updatedAt: now
            };
            if (fields["contact.email"]) doc.contact.email = fields["contact.email"];
            if (fields.address) doc.address = fields.address;
            await getDB().collection("providers").insertOne(doc, { session });
            const { userId: ignored, ...publicDoc } = doc;
            return publicDoc;
        });
    } catch (error) {
        if (error.code === 11000) throw createAppError("CONFLICT", 409, "Resource conflict");
        throw error;
    }
}

function visibility(match, extraProjection = {}) {
    return [
        { $match: { ...match, isPublished: true } },
        { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "owner" } },
        { $match: { owner: { $elemMatch: { role: "PROVIDER", isActive: true } } } },
        { $project: { ...projection, ...extraProjection } }
    ];
}

async function list(query) {
    const { page, limit, match } = parseProviderFilters(query);
    const [result] = await getDB().collection("providers").aggregate([
        ...visibility(match),
        { $facet: {
            data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
            count: [{ $count: "total" }]
        } }
    ]).toArray();
    return { data: result.data, pagination: { page, limit, total: result.count[0]?.total || 0 } };
}

async function nearby(query) {
    const { page, limit, match, longitude, latitude, radius } = parseNearbyQuery(query);
    const [result] = await getDB().collection("providers").aggregate([
        {
            $geoNear: {
                near: { type: "Point", coordinates: [longitude, latitude] },
                distanceField: "distanceMeters",
                maxDistance: radius,
                spherical: true,
                key: "location",
                query: { ...match, isPublished: true }
            }
        },
        ...visibility({}, { distanceMeters: 1 }),
        { $facet: {
            data: [{ $sort: { distanceMeters: 1, _id: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
            count: [{ $count: "total" }]
        } }
    ]).toArray();
    return { data: result.data, pagination: { page, limit, total: result.count[0]?.total || 0 } };
}

async function detail(rawId) {
    const id = validate.id(rawId);
    const [item] = await getDB().collection("providers").aggregate(visibility({ _id: id })).toArray();
    if (!item) throw createAppError("NOT_FOUND", 404, "Resource not found");
    return item;
}

async function own(userId) {
    const item = await getDB().collection("providers").findOne({ userId }, { projection });
    if (!item) throw createAppError("NOT_FOUND", 404, "Resource not found");
    return item;
}

async function update(userId, rawId, body, mode, admin = false) {
    const id = validate.id(rawId);
    let fields;
    if (mode === "profile") {
        fields = validate.profile(body, true);
    } else if (mode === "publication") {
        validate.object(body, "body", ["isPublished"], ["isPublished"]);
        if (typeof body.isPublished !== "boolean" || (!admin && body.isPublished !== false)) validate.invalid("isPublished");
        fields = { isPublished: body.isPublished };
    } else {
        validate.object(body, "body", ["status"], ["status"]);
        if (!statuses.includes(body.status)) validate.invalid("status");
        fields = { "availability.status": body.status, "availability.updatedAt": new Date() };
    }
    return transaction(async session => {
        const providers = getDB().collection("providers");
        const existing = await providers.findOne({ _id: id }, { session });
        if (!existing) throw createAppError("NOT_FOUND", 404, "Resource not found");
        if (!admin && !existing.userId.equals(userId)) throw createAppError("INSUFFICIENT_PERMISSIONS", 403, "Insufficient permissions");
        if (!admin || (mode === "publication" && body.isPublished)) await lockUser(existing.userId, session);
        if (admin && mode === "publication" && body.isPublished) await profession(existing.profession.id, session);
        const updates = { ...fields, updatedAt: new Date() };
        if (updates.professionId) {
            updates.profession = await profession(updates.professionId, session);
            delete updates.professionId;
        }
        return providers.findOneAndUpdate(
            { _id: id, ...(admin ? {} : { userId }) },
            { $set: updates }, { session, returnDocument: "after", projection }
        );
    });
}

module.exports = { create, list, nearby, detail, own, update, transaction, projection };
