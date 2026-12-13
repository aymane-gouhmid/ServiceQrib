const { id, invalid } = require("./provider.validator");

const FILTERS = ["page", "limit", "professionId", "availability", "minRating"];
const STATUSES = ["available", "busy", "unavailable"];

function parseProviderFilters(query, extraKeys = []) {
    const allowed = [...FILTERS, ...extraKeys];
    if (Object.keys(query).some(key => !allowed.includes(key) || typeof query[key] !== "string")) {
        invalid("query");
    }

    function positiveInteger(key, fallback, max) {
        if (query[key] === undefined) return fallback;
        if (!/^[1-9][0-9]*$/.test(query[key])) invalid(key);
        const value = Number(query[key]);
        if (!Number.isSafeInteger(value) || value > max) invalid(key);
        return value;
    }

    const page = positiveInteger("page", 1, Number.MAX_SAFE_INTEGER);
    const limit = positiveInteger("limit", 20, 100);
    if (!Number.isSafeInteger((page - 1) * limit)) invalid("page");

    const match = {};
    if (query.professionId !== undefined) match["profession.id"] = id(query.professionId, "professionId");
    if (query.availability !== undefined) {
        if (!STATUSES.includes(query.availability)) invalid("availability");
        match["availability.status"] = query.availability;
    }
    if (query.minRating !== undefined) {
        if (!/^(?:[1-4](?:\.\d+)?|5(?:\.0+)?)$/.test(query.minRating)) invalid("minRating");
        match["rating.average"] = { $gte: Number(query.minRating) };
    }
    return { page, limit, match };
}

function parseNearbyQuery(query) {
    const filters = parseProviderFilters(query, ["longitude", "latitude", "radius"]);

    function decimal(key, fallback, minimum, maximum, exclusiveMinimum = false) {
        const raw = query[key];
        if (raw === undefined && fallback !== undefined) return fallback;
        if (typeof raw !== "string" || !/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) invalid(key);
        const value = Number(raw);
        if (!Number.isFinite(value) || value > maximum ||
            (exclusiveMinimum ? value <= minimum : value < minimum)) invalid(key);
        return value;
    }

    return {
        ...filters,
        longitude: decimal("longitude", undefined, -180, 180),
        latitude: decimal("latitude", undefined, -90, 90),
        radius: decimal("radius", 10000, 0, 100000, true)
    };
}

module.exports = { parseProviderFilters, parseNearbyQuery };
