import mongoose from "mongoose";
import { generateToken } from "../config/generateToken.js";
import { publishToQueue } from "../config/rabbitMq.js";
import TryCatch from "../config/trycatch.js";
import { redisClient } from "../index.js";
import { User } from "../model/user.js";
import { randomInt } from "node:crypto";
// Controller for requesting OTP
export const loginUser = TryCatch(async (req, res) => {
    const { email } = req.body;
    // Validate email input
    if (!email || typeof email !== "string") {
        res.status(400).json({
            message: "Valid email is required",
        });
        return;
    }
    // Convert email to lowercase and remove extra spaces
    const normalizedEmail = email.trim().toLowerCase();
    // Rate limiting: allow only one OTP request per 60 seconds
    const rateLimitKey = `otp:ratelimit:${normalizedEmail}`;
    const rateLimit = await redisClient.get(rateLimitKey);
    // If a rate limit key exists, the user must wait
    if (rateLimit) {
        res.status(429).json({
            message: "Too many requests. Please wait before requesting again.",
        });
        return;
    }
    // Generate a secure six-digit OTP
    const otp = randomInt(100000, 1000000).toString();
    // Create a Redis key to store the OTP
    const otpKey = `otp:${normalizedEmail}`;
    // Store OTP in Redis for five minutes
    await redisClient.set(otpKey, otp, {
        EX: 300,
    });
    // Set rate limit for 60 seconds
    await redisClient.set(rateLimitKey, "true", {
        EX: 60,
    });
    // Prepare the email message for the RabbitMQ consumer
    const message = {
        to: normalizedEmail,
        subject: "Your OTP code",
        body: `Your OTP is ${otp}. It is valid for 5 minutes.`,
    };
    // Publish the email message to the RabbitMQ queue
    await publishToQueue("send-otp", message);
    // Send success response to the client
    res.status(200).json({
        message: "OTP sent to your email",
    });
});
// Controller for verifying OTP and creating/logging in a user
export const verifyUser = TryCatch(async (req, res) => {
    const { email, otp: enteredOtp } = req.body;
    // Validate email and OTP input
    if (typeof email !== "string" ||
        typeof enteredOtp !== "string" ||
        !/^\d{6}$/.test(enteredOtp)) {
        res.status(400).json({
            message: "Valid email and six-digit OTP are required",
        });
        return;
    }
    // Normalize email so the Redis key matches loginUser
    const normalizedEmail = email.trim().toLowerCase();
    // Create the same Redis key used when storing the OTP
    const otpKey = `otp:${normalizedEmail}`;
    // Retrieve the stored OTP from Redis
    const storedOtp = await redisClient.get(otpKey);
    // Check whether the OTP exists and matches the entered OTP
    if (!storedOtp || storedOtp !== enteredOtp) {
        res.status(400).json({
            message: "Invalid or expired OTP",
        });
        return;
    }
    // Delete OTP after successful verification to prevent reuse
    await redisClient.del(otpKey);
    // Find the user in the database using their email
    let user = await User.findOne({
        email: normalizedEmail,
    });
    // If the user does not exist, create a new account
    if (!user) {
        // Use the first eight characters of the email as the name
        const name = normalizedEmail.slice(0, 8);
        // Save the new user in MongoDB
        user = await User.create({
            name,
            email: normalizedEmail,
        });
    }
    // Generate an authentication token for the verified user
    const token = generateToken(user);
    // Return the user details and token to the client
    res.status(200).json({
        message: "User verified successfully",
        user,
        token,
    });
});
// to fectch the user profile 
export const myProfile = TryCatch(async (req, res) => {
    const user = req.user;
    if (!user) {
        res.status(401).json({
            message: "Unauthorized - User profile not available",
        });
        return;
    }
    res.json(user);
});
// update the name of user 
export const updateName = TryCatch(async (req, res) => {
    if (!req.user?._id) {
        res.status(401).json({
            message: "Please Login",
        });
        return;
    }
    const { name } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
        res.status(400).json({
            message: "A valid name is required",
        });
        return;
    }
    const user = await User.findById(req.user._id);
    if (!user) {
        res.status(404).json({
            message: "User not found",
        });
        return;
    }
    user.name = name.trim();
    await user.save();
    const token = generateToken(user);
    res.json({
        message: "User Updated",
        user,
        token,
    });
});
export const getAllUsers = TryCatch(async (req, res) => {
    const users = await User.find();
    res.json(users);
});
export const getAUsers = TryCatch(async (req, res) => {
    const { id } = req.params;
    if (!id || !mongoose.isValidObjectId(id)) {
        res.status(400).json({
            message: "A valid User ID is required",
        });
        return;
    }
    const user = await User.findById(id);
    if (!user) {
        res.status(404).json({
            message: "User not found",
        });
        return;
    }
    res.json(user);
});
//# sourceMappingURL=user.js.map