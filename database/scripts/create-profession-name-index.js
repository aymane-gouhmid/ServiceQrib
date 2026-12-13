// Explicit, idempotent migration; never run automatically at server startup.
const path = require("node:path");
const backendPath = path.resolve(__dirname, "../../backend");
require(require.resolve("dotenv", { paths: [backendPath] })).config({
    path: path.join(backendPath, ".env"), quiet: true
});
const { connectDB, closeDB } = require("../../backend/src/config/database");
const { professions } = require("./indexes");

async function migrate() {
    const args = new Set(process.argv.slice(2));
    const dbName = process.env.MONGODB_DB_NAME;
    const isTest = process.env.NODE_ENV === "test" && dbName === "local_services_integration_test";
    const isDevelopment = process.env.NODE_ENV === "development" && dbName === "local_services" && args.has("--allow-development");
    if (process.env.MONGODB_URI !== "mongodb://127.0.0.1:27017" ||
        !args.has("--apply") || !args.has(`--confirm-database=${dbName}`) || (!isTest && !isDevelopment)) {
        console.error("Migration refused: explicit environment, database confirmation and --apply are required.");
        process.exitCode = 1;
        return;
    }
    try {
        const db = await connectDB();
        if (db.databaseName !== dbName) throw new Error("Database mismatch");
        const collection = db.collection("professions");
        const duplicates = await collection.aggregate([
            { $group: { _id: "$name", count: { $sum: 1 } } },
            { $match: { count: { $gt: 1 } } },
            { $count: "groups" }
        ], { collation: { locale: "fr", strength: 2 } }).toArray();
        let nonNormalized = 0;
        for await (const item of collection.find({}, { projection: { name: 1 } })) {
            if (typeof item.name !== "string" || item.name !== item.name.normalize("NFC").trim().replace(/\s+/gu, " ")) nonNormalized++;
        }
        if (duplicates.length || nonNormalized) throw new Error("Profession names require review before migration");
        const definition = professions.find(item => item.name === "idx_professions_name_unique");
        await collection.createIndexes([definition]);
        console.log("Profession name index verified.");
    } catch (error) {
        console.error("Migration failed; inspect data and index configuration before retrying.");
        process.exitCode = 1;
    } finally {
        await closeDB();
    }
}

migrate();
