import axios from "axios";
import mongoose from "mongoose";
import TryCatch from "../config/trycatch.js";
import type { AuthenticatedRequest } from "../middleware/isAuth.js";
import { Message, Messages } from "../models/messages.js";
import { Chat } from "../models/chat.js";

export const createNewChat = TryCatch(async (req: AuthenticatedRequest, res) => {
    const userId = req.user?._id;

    const { otherUserId } = req.body;

    if (!otherUserId) {
        res.status(400).json({
            message: "Other UserId is required",
        });
        return; 
    }

    const existingChat = await Chat.findOne({
        users: { $all: [userId, otherUserId], $size: 2 },
    });

    if (existingChat) {
        res.json({
            message: "Chat already exists",
            chatId: existingChat._id,
        });
        return;
    }

    const newChat = await Chat.create({
        users: [userId, otherUserId],
    });

    // creating the chat 
    res.status(201).json({
        message: "New chat created",
        chatId: newChat._id,
    });
});

// fetch all chats 

export const getAllChats = TryCatch(async (req: AuthenticatedRequest, res) => {
    const userId = req.user?._id;
    if (!userId) {
        res.status(400).json({
            message: "UserId missing",
        });
        return; 
    }

    const chats = await Chat.find({
        users: userId,
    }).sort({ updatedAt: -1 });

    const chatwithUserData = await Promise.all(
        chats.map(async (chat) => {
            const otherUserId = chat.users.find((id) => id.toString() !== userId.toString());

            const unseenCount = await Messages.countDocuments({
                chatId: chat._id,
                sender: { $ne: userId },
                seen: false, 
            });

            let userData = {
                _id: otherUserId || "",
                name: "Unknown User",
            };

            if (otherUserId && mongoose.isValidObjectId(otherUserId)) {
                try {
                    const { data } = await axios.get(`${process.env.USER_SERVICE}/api/v1/user/${otherUserId}`);
                    if (data) userData = data;
                } catch (e) {
                    console.log("Failed to fetch user data for", otherUserId);
                }
            }

            return {
                user: userData, 
                chat: {
                    ...chat.toObject(),
                    latestMessage: chat.latestMessage || null, 
                    unseenCount, 
                },
            };
        })
    );

    res.json({
        chats: chatwithUserData, 
    });
});

// send message 
export const sendMessage = TryCatch(async (req: AuthenticatedRequest, res) => {
    const senderId = req.user?._id;
    const { chatId, text } = req.body; 
    const imageFile = req.file;

    if (!senderId) {
        res.status(401).json({
            message: "Unauthorized",
        });
        return;
    }
    if (!chatId || !mongoose.isValidObjectId(chatId)) {
        res.status(400).json({
            message: "A valid Chat ID is required",
        });
        return;
    }

    if (!text && !imageFile) {
        res.status(400).json({
            message: "Either text or image is required",
        });
        return;
    }

    const chat = await Chat.findById(chatId);

    if (!chat) {
        res.status(404).json({
            message: "Chat not found",
        });
        return; 
    }

    const isUserInChat = chat.users.some(
        (userId) => userId.toString() === senderId.toString()
    );

    if (!isUserInChat) {
        res.status(403).json({
            message: "You are not a participant of this chat",
        });
        return; 
    }
    
    const otherUserId = chat.users.find(
        (userId) => userId.toString() !== senderId.toString()
    );

    if (!otherUserId) {
        res.status(400).json({
            message: "No other user in chat",
        });
        return;
    }

    // Socket Setup --> Remaining

    let messageData: any = {
        chatId: chatId,
        sender: senderId,
        seen: false,
        seenAt: undefined,
    };

    if (imageFile) {
        messageData.image = {
            url: imageFile.path,
            publicId: imageFile.filename,
        };

        messageData.messageType = "image";
        messageData.text = text || "";
    } else {
        messageData.text = text;
        messageData.messageType = "text";
    }

    const newMessage = new Message(messageData);

    const savedMessage = await newMessage.save();

    const latestMessageText = imageFile ? "Image" : text;

    await Chat.findByIdAndUpdate(chatId, {
        latestMessage: {
            text: latestMessageText, 
            sender: senderId, 
        },
        updatedAt: new Date(),
    }, {
        new: true,
    });

    // emit to sockets

    res.status(201).json({
        message: savedMessage, 
        sender: senderId,
    });
});

export const getMessagesByChat = TryCatch(
    async (req: AuthenticatedRequest, res) => {
        const userId = req.user?._id;
        const rawChatId = req.params.chatId || req.params.child;
        const chatId = Array.isArray(rawChatId) ? rawChatId[0] : (rawChatId as string | undefined);

        if (!userId) {
            res.status(401).json({
                message: "Unauthorized",
            });
            return;
        }

        if (!chatId || !mongoose.isValidObjectId(chatId)) {
            res.status(400).json({
                message: "A valid Chat ID is required",
            });
            return;
        }

        const chat = await Chat.findById(chatId);

        if (!chat) {
            res.status(404).json({
                message: "Chat not found",
            });
            return;
        }

        const isUserInChat = chat.users.some(
            (u) => u.toString() === userId.toString()
        );

        if (!isUserInChat) {
            res.status(403).json({
                message: "You are not a participant of this chat",
            });
            return; 
        }

        const chatObjectId = new mongoose.Types.ObjectId(chatId);

        await Messages.updateMany({
            $or: [{ chatId: chatId }, { chatId: chatObjectId }],
            sender: { $ne: userId.toString() },
            seen: false, 
        }, {
            seen: true, 
            seenAt: new Date(),
        });
        
        const messages = await Messages.find({
            $or: [{ chatId: chatId }, { chatId: chatObjectId }],
        }).sort({
            createdAt: 1,
        });

        const otherUserId = chat.users.find((id) => id.toString() !== userId.toString());

        let userData: any = { _id: otherUserId || "", name: "Unknown User" };
        if (otherUserId && mongoose.isValidObjectId(otherUserId)) {
            try {
                const { data } = await axios.get(
                    `${process.env.USER_SERVICE}/api/v1/user/${otherUserId}`
                );
                if (data) userData = data;
            } catch (error) {
                console.error("Failed to fetch other user data:", error);
            }
        }

        res.json({
            messages,
            user: userData,
        });
    }
);