const { describe, test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const jwt = require("jsonwebtoken");

const {
    getAccessTokenConfig,
    generateAccessToken,
    verifyAccessToken,
    waitUntilAfterRevocation
} = require("../../src/services/token.service");

const TEST_SECRET = randomBytes(64).toString("hex");

test("waits again if the timer wakes before the JWT revocation boundary", async () => {
    let clock = 1001;
    const waits = [];
    await waitUntilAfterRevocation(new Date(1001), () => clock, async ms => {
        waits.push(ms);
        clock += waits.length === 1 ? ms - 1 : ms;
    });
    assert.deepEqual(waits, [999, 1]);
    assert.equal(clock, 2000);
});

const TEST_USER = {
    _id: "674a12345678901234567890",
    role: "CLIENT"
};

beforeEach(() => {
    process.env.JWT_ACCESS_SECRET = TEST_SECRET;
    process.env.JWT_ACCESS_EXPIRES_IN = "15m";
});

describe("JWT - Configuration", () => {

    test("Should accept a valid JWT configuration", () => {
        const config = getAccessTokenConfig();

        assert.equal(config.secret, TEST_SECRET);
        assert.equal(config.expiresIn, "15m");
    });

    test("Should reject a missing JWT secret", () => {
        delete process.env.JWT_ACCESS_SECRET;

        assert.throws(
            () => getAccessTokenConfig(),
            /Invalid JWT_ACCESS_SECRET configuration/
        );
    });

    test("Should reject a short JWT secret", () => {
        process.env.JWT_ACCESS_SECRET = "short-secret";

        assert.throws(
            () => getAccessTokenConfig(),
            /Invalid JWT_ACCESS_SECRET configuration/
        );
    });

    test("Should reject a non-hexadecimal JWT secret", () => {
        process.env.JWT_ACCESS_SECRET = "z".repeat(128);

        assert.throws(
            () => getAccessTokenConfig(),
            /Invalid JWT_ACCESS_SECRET configuration/
        );
    });

    test("Should reject a missing expiration configuration", () => {
        delete process.env.JWT_ACCESS_EXPIRES_IN;

        assert.throws(
            () => getAccessTokenConfig(),
            /Invalid JWT_ACCESS_EXPIRES_IN configuration/
        );
    });

    test("Should reject an invalid expiration configuration", () => {
        process.env.JWT_ACCESS_EXPIRES_IN = "24h";

        assert.throws(
            () => getAccessTokenConfig(),
            /Invalid JWT_ACCESS_EXPIRES_IN configuration/
        );
    });
});

describe("JWT - Generation", () => {

    test("Should generate a JWT with three parts", () => {
        const token = generateAccessToken(TEST_USER);

        assert.equal(typeof token, "string");
        assert.equal(token.split(".").length, 3);
    });

    test("Should generate a JWT using HS256", () => {
        const token = generateAccessToken(TEST_USER);

        const decoded = jwt.decode(token, {
            complete: true
        });

        assert.equal(decoded.header.alg, "HS256");
        assert.equal(decoded.header.typ, "JWT");
    });

    test("Should include the user ID and role", () => {
        const token = generateAccessToken(TEST_USER);
        const payload = verifyAccessToken(token);

        assert.equal(payload.sub, TEST_USER._id);
        assert.equal(payload.role, TEST_USER.role);
    });

    test("Should generate a token valid for 900 seconds", () => {
        const token = generateAccessToken(TEST_USER);
        const payload = verifyAccessToken(token);

        assert.ok(Number.isInteger(payload.iat));
        assert.ok(Number.isInteger(payload.exp));
        assert.equal(payload.exp - payload.iat, 900);
    });

    test("Should support all authorized user roles", () => {
        const roles = ["CLIENT", "PROVIDER", "ADMIN"];

        for (const role of roles) {
            const token = generateAccessToken({
                ...TEST_USER,
                role
            });

            const payload = verifyAccessToken(token);

            assert.equal(payload.role, role);
        }
    });

    test("Should not include sensitive user information", () => {
        const token = generateAccessToken({
            ...TEST_USER,
            email: "test@example.com",
            passwordHash: "sensitive-password-hash",
            password: "TestPassword123!"
        });

        const payload = verifyAccessToken(token);

        assert.deepEqual(
            Object.keys(payload).sort(),
            ["exp", "iat", "role", "sub"]
        );
    });
});

describe("JWT - Verification", () => {

    test("Should verify a valid access token", () => {
        const token = generateAccessToken(TEST_USER);
        const payload = verifyAccessToken(token);

        assert.equal(payload.sub, TEST_USER._id);
        assert.equal(payload.role, TEST_USER.role);
    });

    test("Should reject a malformed token", () => {
        assert.throws(
            () => verifyAccessToken("invalid-token"),
            { name: "JsonWebTokenError" }
        );
    });

    test("Should reject an expired token", () => {
        const now = Math.floor(Date.now() / 1000);

        const token = jwt.sign(
            {
                sub: TEST_USER._id,
                role: TEST_USER.role,
                iat: now - 1000,
                exp: now - 100
            },
            TEST_SECRET,
            { algorithm: "HS256" }
        );

        assert.throws(
            () => verifyAccessToken(token),
            { name: "TokenExpiredError" }
        );
    });

    test("Should reject a token signed with another secret", () => {
        const otherSecret = randomBytes(64).toString("hex");

        const token = jwt.sign(
            {
                sub: TEST_USER._id,
                role: TEST_USER.role
            },
            otherSecret,
            {
                algorithm: "HS256",
                expiresIn: "15m"
            }
        );

        assert.throws(
            () => verifyAccessToken(token),
            /invalid signature/
        );
    });

    test("Should reject a manipulated token payload", () => {
        const token = generateAccessToken(TEST_USER);

        const [header, payload, signature] = token.split(".");

        const decodedPayload = JSON.parse(
            Buffer.from(payload, "base64url").toString("utf8")
        );

        decodedPayload.role = "ADMIN";

        const modifiedPayload = Buffer.from(
            JSON.stringify(decodedPayload)
        ).toString("base64url");

        const modifiedToken =
            `${header}.${modifiedPayload}.${signature}`;

        assert.throws(
            () => verifyAccessToken(modifiedToken),
            /invalid signature/
        );
    });

    test("Should reject an unauthorized signing algorithm", () => {
        const token = jwt.sign(
            {
                sub: TEST_USER._id,
                role: TEST_USER.role
            },
            TEST_SECRET,
            {
                algorithm: "HS384",
                expiresIn: "15m"
            }
        );

        assert.throws(
            () => verifyAccessToken(token),
            /invalid algorithm/
        );
    });

    test("Should reject a token with an invalid role", () => {
        const token = jwt.sign(
            {
                sub: TEST_USER._id,
                role: "SUPERADMIN"
            },
            TEST_SECRET,
            {
                algorithm: "HS256",
                expiresIn: "15m"
            }
        );

        assert.throws(
            () => verifyAccessToken(token),
            /Invalid access token claims/
        );
    });

    test("Should reject a token without expiration", () => {
        const token = jwt.sign(
            {
                sub: TEST_USER._id,
                role: TEST_USER.role
            },
            TEST_SECRET,
            { algorithm: "HS256" }
        );

        assert.throws(
            () => verifyAccessToken(token),
            /Invalid access token claims/
        );
    });
    test("Should reject a token with an invalid user ID", () => {
    const token = jwt.sign(
        {
            sub: "invalid-user-id",
            role: "CLIENT"
        },
        TEST_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "15m"
        }
    );

    assert.throws(
        () => verifyAccessToken(token),
        /Invalid access token claims/
    );
});

test("Should reject a token without a user ID", () => {
    const token = jwt.sign(
        {
            role: "CLIENT"
        },
        TEST_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "15m"
        }
    );

    assert.throws(
        () => verifyAccessToken(token),
        /Invalid access token claims/
    );
});

test("Should reject a token without an issued-at claim", () => {
    const token = jwt.sign(
        {
            sub: TEST_USER._id,
            role: TEST_USER.role
        },
        TEST_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "15m",
            noTimestamp: true
        }
    );

    assert.throws(
        () => verifyAccessToken(token),
        /Invalid access token claims/
    );
});

test("Should reject a token issued in the future", () => {
    const now = Math.floor(Date.now() / 1000);

    const token = jwt.sign(
        {
            sub: TEST_USER._id,
            role: TEST_USER.role,
            iat: now + 3600,
            exp: now + 4500
        },
        TEST_SECRET,
        {
            algorithm: "HS256"
        }
    );

    assert.throws(
        () => verifyAccessToken(token),
        /Invalid access token claims/
    );
});

test("Should reject a token with an invalid lifetime", () => {
    const token = jwt.sign(
        {
            sub: TEST_USER._id,
            role: TEST_USER.role
        },
        TEST_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "30m"
        }
    );

    assert.throws(
        () => verifyAccessToken(token),
        /Invalid access token claims/
    );
});
});
