// Explicit, interactive local maintenance tool. Never changes a seed account.
const { MongoClient } = require("mongodb");
const { hashPassword, verifyPassword } = require("../src/utils/password");
const { validateRegister } = require("../src/validators/auth.validator");

const uri = "mongodb://127.0.0.1:27017";
const testDatabase = "local_services_integration_test";
const marker = "serviceqrib-demo-admin-v1";
const profile = { firstName: "Demo", lastName: "Admin" };

function validateCredentials(email, password) {
    if (typeof password !== "string" || password.length < 16 || password.length > 128 ||
        validateRegister({ email, password, profile }).length) throw new Error("Invalid credentials format");
    return email.trim().toLowerCase();
}

async function create(client, database, email, password) {
    const normalized = validateCredentials(email, password);
    const passwordHash = await hashPassword(password);
    const db = client.db(database), session = client.startSession();
    try {
        await session.withTransaction(async () => {
            if (await db.collection("users").findOne({ email: normalized }, { session })) throw new Error("Account already exists; no account was changed");
            const now = new Date();
            await db.collection("users").insertOne({ email: normalized, passwordHash, role: "ADMIN", profile,
                isActive: true, demoAdmin: marker, createdAt: now, updatedAt: now }, { session });
        });
    } finally { await session.endSession(); }
}

async function deactivate(client, database, email, password) {
    const normalized = validateCredentials(email, password);
    const db = client.db(database), users = db.collection("users");
    const user = await users.findOne({ email: normalized, role: "ADMIN", isActive: true, demoAdmin: marker,
        passwordHash: { $ne: "!SEED_ACCOUNT_DISABLED!" } });
    if (!user || !(await verifyPassword(user.passwordHash, password))) throw new Error("Account unavailable or credentials invalid");
    const session = client.startSession();
    try {
        await session.withTransaction(async () => {
            const now = new Date();
            const result = await users.updateOne({ _id: user._id, role: "ADMIN", isActive: true, demoAdmin: marker,
                passwordHash: user.passwordHash }, { $set: { isActive: false, updatedAt: now, tokensInvalidBefore: now } }, { session });
            if (result.matchedCount !== 1) throw new Error("Account changed; no deactivation performed");
            await db.collection("refresh_tokens").updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: now } }, { session });
        });
    } finally { await session.endSession(); }
}

// Public test helpers cannot target the development database.
const createTestAdmin = (client, email, password) => create(client, testDatabase, email, password);
const deactivateTestAdmin = (client, email, password) => deactivate(client, testDatabase, email, password);

function secret(prompt, input = process.stdin, output = process.stdout) {
    return new Promise((resolve, reject) => {
        if (!input.isTTY || !output.isTTY || !input.setRawMode) return reject(new Error("Interactive terminal required"));
        let value = "";
        output.write(prompt);
        input.setEncoding("utf8"); input.setRawMode(true); input.resume();
        function cleanup() { input.removeListener("data", onData); input.setRawMode(false); input.pause(); output.write("\n"); }
        function onData(chunk) {
            for (const char of chunk) {
                if (char === "\u0003") { cleanup(); reject(new Error("Cancelled")); return; }
                if (char === "\r" || char === "\n") { cleanup(); resolve(value); return; }
                if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
                else if (char >= " " && value.length < 254) value += char;
            }
        }
        input.on("data", onData);
    });
}

async function main() {
    const args = process.argv.slice(2);
    if (args.length !== 3 || !["--create", "--deactivate"].includes(args[0]) ||
        args[1] !== "--allow-development" || args[2] !== "--confirm-database=local_services" ||
        process.env.NODE_ENV !== "development" || process.env.MONGODB_URI !== uri || process.env.MONGODB_DB_NAME !== "local_services") {
        throw new Error("Refusing unconfirmed development target");
    }
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Interactive terminal required");
    const email = await secret("Identifiant e-mail (saisie masquée) : ");
    const password = await secret("Mot de passe (saisie masquée) : ");
    if (args[0] === "--create" && password !== await secret("Confirmer le mot de passe : ")) throw new Error("Passwords do not match");
    validateCredentials(email, password);
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    try {
        await client.connect();
        const hello = await client.db("admin").command({ hello: 1 });
        if (hello.setName !== "rs0" || !hello.isWritablePrimary) throw new Error("Expected writable rs0 primary");
        if (args[0] === "--create") await create(client, "local_services", email, password);
        else await deactivate(client, "local_services", email, password);
        console.log(args[0] === "--create" ? "Demo administrator created." : "Demo administrator deactivated; sessions revoked.");
    } finally { await client.close(); }
}
if (require.main === module) main().catch(() => { console.error("Operation refused or failed; check target, credentials and account state."); process.exitCode = 1; });
module.exports = { createTestAdmin, deactivateTestAdmin, marker, secret };
