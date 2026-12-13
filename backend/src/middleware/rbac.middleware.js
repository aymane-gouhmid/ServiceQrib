const { createAppError } = require("../utils/errors");

const VALID_ROLES = new Set(["CLIENT", "PROVIDER", "ADMIN"]);

function authorize(...roles) {
    if (
        roles.length === 0 ||
        roles.some(role => !VALID_ROLES.has(role))
    ) {
        throw new Error("Invalid RBAC role configuration");
    }

    return (req, res, next) => {
        if (!req.auth || !roles.includes(req.auth.role)) {
            return next(
                createAppError(
                    "INSUFFICIENT_PERMISSIONS",
                    403,
                    "Insufficient permissions"
                )
            );
        }

        return next();
    };
}

module.exports = {
    authorize
};
