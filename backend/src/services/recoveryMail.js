import nodemailer from "nodemailer";

export function recoveryConfigured() {
    const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM, CLIENT_URL } = process.env;
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !SMTP_FROM || !CLIENT_URL) return false;
    try {
        const origin = new URL(CLIENT_URL);
        return origin.protocol === "https:" ||
            (origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname));
    } catch {
        return false;
    }
}

export async function sendRecovery(email, token) {
    const port = Number(process.env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST, port,
        secure: port === 465, requireTLS: true,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        disableFileAccess: true, disableUrlAccess: true
    });
    // Fragments stay out of HTTP requests and server access logs.
    const url = new URL("/", process.env.CLIENT_URL);
    url.hash = "reset=" + token;
    await transport.sendMail({
        from: process.env.SMTP_FROM, to: { address: email, name: "" },
        subject: "Reset your MandiSetu password",
        text: "Open this one-time link within 15 minutes to choose a new password.\n\n" +
            url.href + "\n\nIf you didn't request a reset, ignore this email."
    });
}
