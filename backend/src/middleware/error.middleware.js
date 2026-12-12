
const DEFAULT_ERRORS = {
    400: {
        code: "BAD_REQUEST",
        message: "Bad request"
    },
    401: {
        code: "UNAUTHORIZED",
        message: "Authentication required"
    },
    403: {
        code: "FORBIDDEN",
        message: "Access forbidden"
    },
    404: {
        code: "NOT_FOUND",
        message: "Resource not found"
    },
    409: {
        code: "CONFLICT",
        message: "Resource conflict"
    },
    413: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body too large"
    },
    429: {
        code: "TOO_MANY_REQUESTS",
        message: "Too many requests"
    }
};

const APPLICATION_ERRORS = {
    VALIDATION_ERROR: {
        statusCode: 400,
        message: "Validation failed"
    },
    INVALID_CREDENTIALS: {
        statusCode: 401,
        message: "Invalid credentials"
    },
    EMAIL_ALREADY_EXISTS: {
        statusCode: 409,
        message: "Email already registered"
    },
    AUTHENTICATION_REQUIRED: {
        statusCode: 401,
        message: "Authentication required"
    },
    INVALID_ACCESS_TOKEN: {
        statusCode: 401,
        message: "Invalid or expired access token"
    },
    INVALID_REFRESH_TOKEN: {
        statusCode: 401,
        message: "Invalid refresh token"
    },
    REFRESH_TOKEN_REUSED: {
        statusCode: 401,
        message: "Refresh token reuse detected"
    },
    INSUFFICIENT_PERMISSIONS: {
        statusCode: 403,
        message: "Insufficient permissions"
    },
    CSRF_VALIDATION_FAILED: {
        statusCode: 403,
        message: "CSRF validation failed"
    }
};

function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    const status = error.statusCode || error.status;

    const statusCode =
        Number.isInteger(status) && status >= 400 && status <= 599
            ? status
            : 500;

    if (statusCode >= 500) {
        console.error("Internal server error", {
            statusCode,
            method: req.method
        });

        return res.status(statusCode).json({
            error: {
                code: "INTERNAL_SERVER_ERROR",
                message: "Internal server error"
            }
        });
    }

    if (statusCode === 400 && error.type === "entity.parse.failed") {
        return res.status(400).json({
            error: {
                code: "INVALID_JSON",
                message: "Invalid JSON request body"
            }
        });
    }

    const applicationError = Object.hasOwn(
        APPLICATION_ERRORS,
        error.code
    )
        ? APPLICATION_ERRORS[error.code]
        : null;

    if (
        applicationError &&
        applicationError.statusCode === statusCode
    ) {
        const response = {
            error: {
                code: error.code,
                message: applicationError.message
            }
        };

        if (
            error.code === "VALIDATION_ERROR" &&
            Array.isArray(error.details)
        ) {
            response.error.details = error.details;
        }

        return res.status(statusCode).json(response);
    }

    const defaultError = DEFAULT_ERRORS[statusCode] || {
        code: "REQUEST_ERROR",
        message: "Request failed"
    };

    return res.status(statusCode).json({
        error: defaultError
    });
}

module.exports = errorHandler;
