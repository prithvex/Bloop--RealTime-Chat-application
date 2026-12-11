import express from "express";
import dotenv from "dotenv";
import { sartSendOtpConsumer } from "./consumer.js";
dotenv.config();
sartSendOtpConsumer();
const app = express();
const port = process.env.PORT || 5001;
app.listen(port, () => {
    console.log(`Server is Running on the port ${port}`);
});
//# sourceMappingURL=index.js.map