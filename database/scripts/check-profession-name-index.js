// Read-only preflight. It never creates an index or changes any document.
const path = require("node:path");
const backendPath = path.resolve(__dirname, "../../backend");
require(require.resolve("dotenv", { paths: [backendPath] })).config({
    path: path.join(backendPath, ".env"), quiet: true
});
const { connectDB, closeDB } = require("../../backend/src/config/database");

async function check() {
    try {
        const db = await connectDB();
        const professions = db.collection("professions");
        const duplicates = await professions.aggregate([
            { $group: { _id: "$name", count: { $sum: 1 } } },
            { $match: { count: { $gt: 1 } } },
            { $count: "groups" }
        ], { collation: { locale: "fr", strength: 2 } }).toArray();
        let nonNormalized = 0;
        for await (const item of professions.find({}, { projection: { name: 1 } })) {
            if (typeof item.name !== "string" || item.name !== item.name.normalize("NFC").trim().replace(/\s+/gu, " ")) nonNormalized++;
        }
        const duplicateGroups = duplicates[0]?.groups || 0;
        console.log(`Duplicate name groups: ${duplicateGroups}; non-normalized names: ${nonNormalized}`);
        if (duplicateGroups || nonNormalized) {
            console.error("Preflight failed; resolve data conflicts before authorizing index creation.");
            process.exitCode = 1;
        }
    } catch (error) {
        console.error("Preflight failed; database could not be checked.");
        process.exitCode = 1;
    } finally {
        await closeDB();
    }
}

check();
