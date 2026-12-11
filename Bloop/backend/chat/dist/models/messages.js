import mongoose, { Schema, Types } from "mongoose";
const schema = new Schema({
    chatId: {
        type: Schema.Types.ObjectId,
        ref: "Chat",
        required: true,
    },
    sender: {
        type: String,
        required: true,
    },
    image: {
        url: String,
        publicId: String,
    },
    messageType: {
        type: String,
        enum: ["text", "image"],
        default: "text"
    },
    seen: {
        type: Boolean,
        default: false,
    },
    seenAt: {
        type: Date,
        default: null
    },
}, {
    timestamps: true
});
export const Message = mongoose.model("Message", schema);
export const Messages = Message;
export const message = Message;
//# sourceMappingURL=messages.js.map