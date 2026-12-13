
const authService = require("../services/auth.service");
const {
    clearAuthCookies,
    setAuthCookies
} = require("../utils/auth-cookies");
const {
    getRefreshTokenConfig
} = require("../config/security.config");

async function register(req, res, next) {
    try {
        const result = await authService.register(req.body);

        setAuthCookies(res, result.refreshToken);

        return res.status(201).json({
            data: {
                user: result.user
            }
        });
    } catch (error) {
        next(error);
    }
}

async function login(req, res, next) {
    try {
        const result = await authService.login(req.body);

        setAuthCookies(res, result.refreshToken);

        return res.status(200).json({
            data: {
                user: result.user,
                accessToken: result.accessToken
            }
        });
    } catch (error) {
        next(error);
    }
}

async function refresh(req, res, next) {
    try {
        const { cookieName } = getRefreshTokenConfig();
        const result = await authService.refresh(req.cookies[cookieName]);

        setAuthCookies(res, result.refreshToken);

        return res.status(200).json({
            data: {
                user: result.user,
                accessToken: result.accessToken
            }
        });
    } catch (error) {
        clearAuthCookies(res);
        next(error);
    }
}

async function logout(req, res, next) {
    try {
        const { cookieName } = getRefreshTokenConfig();
        await authService.logout(req.cookies[cookieName]);
        clearAuthCookies(res);

        return res.status(204).send();
    } catch (error) {
        clearAuthCookies(res);
        next(error);
    }
}

module.exports = {
    register,
    login,
    refresh,
    logout
};
