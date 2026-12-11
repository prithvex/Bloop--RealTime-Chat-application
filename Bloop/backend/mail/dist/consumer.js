import amqp from "amqplib";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { json } from "express";
dotenv.config();
export const sartSendOtpConsumer = async () => {
    try {
        const connection = await amqp.connect({
            protocol: "amqp",
            hostname: process.env.RABBITMQ_HOST || "localhost",
            port: 5672,
            username: process.env.RABBITMQ_USERNAME || "admin",
            password: process.env.RABBITMQ_PASSWORD || "admin123",
        });
        const channel = await connection.createChannel();
        const queueName = "send-otp";
        await channel.assertQueue(queueName, { durable: true });
        console.log("💌 Mail service Cosumer started and listing for OTP emails");
        channel.consume(queueName, async (msg) => {
            if (msg) {
                try {
                    const { to, subject, body } = JSON.parse(msg.content.toString());
                    const transporter = nodemailer.createTransport({
                        host: "smtp.gmail.com",
                        port: 465,
                        secure: true,
                        auth: {
                            user: process.env.GMAIL_USER,
                            pass: process.env.GMAIL_APP_PASSWORD,
                        },
                    });
                    await transporter.sendMail({
                        from: "Chat APP",
                        to,
                        subject,
                        text: body,
                    });
                    //display the otp 
                    console.log(`OTP mail send to ${to}`);
                    channel.ack(msg);
                }
                catch (e) {
                    console.log(`failed OTP mail not send, ${e}`);
                }
            }
        });
    }
    catch (e) {
        console.log(`Failed to start RabbitMQ consumer${e}`);
    }
};
//# sourceMappingURL=consumer.js.map