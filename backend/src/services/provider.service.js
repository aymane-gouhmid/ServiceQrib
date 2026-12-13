const { getDB } = require("../config/database");
const { createAppError } = require("../utils/errors");
const validate = require("../validators/provider.validator");

const projection = {
    _id: 1, fullName: 1, "profession.id": 1, "profession.name": 1,
    description: 1, "contact.phone": 1, "contact.email": 1,
    "location.type": 1, "location.coordinates": 1, "address.city": 1,
    "address.region": 1, "rating.average": 1, "rating.count": 1,
    "availability.status": 1, "availability.updatedAt": 1,
    isPublished: 1, createdAt: 1, updatedAt: 1
};
const statuses = ["available", "busy", "unavailable"];

async function profession(id) {
    const found = await getDB().collection("professions").findOne({ _id: id, isActive: true });
    if (!found) validate.invalid("professionId", "Profession must exist and be active");
    return { id: found._id, name: found.name };
}

async function create(userId, body) {
    const fields = validate.profile(body);
    const now = new Date();
    const doc = {
        userId, fullName: fields.fullName, description: fields.description,
        profession: await profession(fields.professionId),
        contact: { phone: fields["contact.phone"] }, location: fields.location,
        rating: { average: null, count: 0 }, availability: { status: "available", updatedAt: now },
        isPublished: true, createdAt: now, updatedAt: now
    };
    if (fields["contact.email"]) doc.contact.email = fields["contact.email"];
    if (fields.address) doc.address = fields.address;
    try {
        await getDB().collection("providers").insertOne(doc);
    } catch (error) {
        if (error.code === 11000) throw createAppError("CONFLICT", 409, "Resource conflict");
        throw error;
    }
    const { userId: ignored, ...publicDoc } = doc;
    return publicDoc;
}

function visibility(match) {
    return [
        { $match: { ...match, isPublished: true } },
        { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "owner" } },
        { $match: { owner: { $elemMatch: { role: "PROVIDER", isActive: true } } } },
        { $project: projection }
    ];
}

async function list(query) {
    const allowed = ["page", "limit", "professionId", "availability", "minRating"];
    if (Object.keys(query).some(key => !allowed.includes(key) || typeof query[key] !== "string")) validate.invalid("query");
    const number = (key, fallback, max) => {
        if (query[key] === undefined) return fallback;
        if (!/^[1-9][0-9]*$/.test(query[key])) validate.invalid(key);
        const value = Number(query[key]);
        if (!Number.isSafeInteger(value) || value > max) validate.invalid(key);
        return value;
    };
    const page = number("page", 1, Number.MAX_SAFE_INTEGER);
    const limit = number("limit", 20, 100);
    if (!Number.isSafeInteger((page - 1) * limit)) validate.invalid("page");
    const match = {};
    if (query.professionId !== undefined) match["profession.id"] = validate.id(query.professionId, "professionId");
    if (query.availability !== undefined) {
        if (!statuses.includes(query.availability)) validate.invalid("availability");
        match["availability.status"] = query.availability;
    }
    if (query.minRating !== undefined) {
        if (!/^(?:[1-4](?:\.\d+)?|5(?:\.0+)?)$/.test(query.minRating)) validate.invalid("minRating");
        match["rating.average"] = { $gte: Number(query.minRating) };
    }
    const [result] = await getDB().collection("providers").aggregate([
        ...visibility(match),
        { $facet: {
            data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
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

async function update(userId, rawId, body, mode) {
    const id = validate.id(rawId);
    let fields;
    if (mode === "profile") {
        fields = validate.profile(body, true);
        if (fields.professionId) {
            fields.profession = await profession(fields.professionId);
            delete fields.professionId;
        }
    } else if (mode === "publication") {
        validate.object(body, "body", ["isPublished"], ["isPublished"]);
        if (body.isPublished !== false) validate.invalid("isPublished");
        fields = { isPublished: false };
    } else {
        validate.object(body, "body", ["status"], ["status"]);
        if (!statuses.includes(body.status)) validate.invalid("status");
        fields = { "availability.status": body.status, "availability.updatedAt": new Date() };
    }
    fields.updatedAt = new Date();
    const providers = getDB().collection("providers");
    const result = await providers.findOneAndUpdate({ _id: id, userId }, { $set: fields }, { returnDocument: "after", projection });
    if (!result) {
        const existing = await providers.findOne({ _id: id }, { projection: { _id: 1 } });
        if (existing) throw createAppError("INSUFFICIENT_PERMISSIONS", 403, "Insufficient permissions");
        throw createAppError("NOT_FOUND", 404, "Resource not found");
    }
    return result;
}

module.exports = { create, list, detail, update };
