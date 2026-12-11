import jwt, {} from "jsonwebtoken";
// Middleware to check whether the user is authenticated
export const isAuth = async (req, res, next) => {
    try {
        // Get the Authorization header from the incoming request
        const authHeader = req.headers.authorization;
        // Check whether the Authorization header exists
        // and contains a Bearer token
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            res.status(401).json({
                message: "Please Login - No auth header",
            });
            return;
        }
        // Extract the JWT token from the "Bearer <token>" format
        const token = authHeader.split(" ")[1];
        // Check whether a token was provided
        if (!token) {
            res.status(401).json({
                message: "Token is missing",
            });
            return;
        }
        // Get the JWT secret from environment variables
        const secret = process.env.JWT_SECRET;
        // Ensure the JWT secret is configured before verifying the token
        if (!secret) {
            res.status(500).json({
                message: "JWT secret is not configured",
            });
            return;
        }
        // Verify the token's signature and expiration
        // jwt.verify() throws an error if the token is invalid or expired
        const decodedValue = jwt.verify(token, secret);
        // Check whether the decoded token contains user information
        if (!decodedValue || !decodedValue.user) {
            res.status(401).json({
                message: "Invalid Token",
            });
            return;
        }
        // Attach the user information from the token to the request
        // so protected routes can access it using req.user
        req.user = decodedValue.user;
        // Pass control to the next middleware or route handler
        next();
    }
    catch (error) {
        // Handle invalid, malformed, or expired JWT errors
        res.status(401).json({
            message: "Please login - Invalid or expired token",
        });
    }
};
//# sourceMappingURL=isAuth.js.map