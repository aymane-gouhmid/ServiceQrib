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
        console.error(error);
    }

    const response = {
        success: false,
        message: statusCode >= 500
            ? "Internal server error"
            : error.message
    };

    if (statusCode === 400 && Array.isArray(error.details)) {
        response.details = error.details;
    }

    return res.status(statusCode).json(response);
}

module.exports = errorHandler;