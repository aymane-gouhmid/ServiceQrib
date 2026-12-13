require("dotenv").config();

const { connectDB, closeDB } = require("./config/database");
const {
    validateSecurityConfig
} = require("./config/security.config");

const PORT = process.env.PORT || 5000;

let server;
let isShuttingDown = false;

// Server startup
async function startServer() {
    try {
        validateSecurityConfig();
        const db = await connectDB();
        const hello = await db.admin().command({ hello: 1 });
        if (!hello.setName || !hello.logicalSessionTimeoutMinutes) {
            throw new Error("MongoDB replica set with sessions is required");
        }
        const app = require("./app");

        server = app.listen(PORT, () => {
            console.log(
                `ServiceQrib API running on http://localhost:${PORT}`
            );
        });

        server.on("error", async (error) => {
            console.error("HTTP server error:", error.message);
            await shutdown("SERVER_ERROR", 1);
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        await closeDB();
        process.exit(1);
    }
}

// Graceful shutdown
async function shutdown(signal, exitCode = 0) {
    if (isShuttingDown) {
        return;
    }

    isShuttingDown = true;

    console.log(`${signal} received. Shutting down...`);

    const timeout = setTimeout(() => {
        console.error("Shutdown timeout exceeded");
        process.exit(1);
    }, 10000);

    timeout.unref();

    try {
        if (server && server.listening) {
            await new Promise((resolve, reject) => {
                server.close((error) => {
                    if (error) {
                        reject(error);
                    } else {
                        resolve();
                    }
                });
            });
        }

        await closeDB();

        clearTimeout(timeout);

        console.log("Server stopped successfully");

        process.exit(exitCode);

    } catch (error) {
        console.error("Shutdown failed:", error.message);
        process.exit(1);
    }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
