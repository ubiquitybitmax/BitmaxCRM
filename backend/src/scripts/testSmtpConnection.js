"use strict";

const nodemailer = require("nodemailer");
require("dotenv").config({ path: require("path").resolve(__dirname, "../../.env") });

async function testSmtpConnection() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.EMAIL_FROM || user;

  console.log("Testing SMTP connection...");
  console.log("Host:", host);
  console.log("Port:", port);
  console.log("User:", user);
  console.log("From:", from);
  console.log("Password length:", pass ? pass.length : 0);

  if (!host || !user || !pass) {
    console.error("ERROR: Missing SMTP credentials");
    console.error("Please ensure SMTP_HOST, SMTP_USER, and SMTP_PASS are set in .env");
    process.exit(1);
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
    tls: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: false,
    },
    debug: true,
    logger: true,
  });

  try {
    console.log("\nVerifying SMTP connection...");
    await transporter.verify();
    console.log("✓ SMTP connection verified successfully");

    console.log("\nSending test email...");
    const testResult = await transporter.sendMail({
      from,
      to: user,
      subject: "SMTP Test Email",
      text: "This is a test email to verify SMTP configuration.",
    });
    console.log("✓ Test email sent successfully");
    console.log("Message ID:", testResult.messageId);
  } catch (error) {
    console.error("\n✗ SMTP connection failed");
    console.error("Error code:", error.code);
    console.error("Response code:", error.responseCode);
    console.error("Response:", error.response);
    console.error("\nPossible causes:");
    console.error("1. Incorrect SMTP username or password");
    console.error("2. SMTP server IP restrictions (check if your IP is allowed)");
    console.error("3. Email account disabled or locked");
    console.error("4. SMTP server requires different authentication method");
    console.error("5. SMTP server requires SSL/TLS with specific settings");
    console.error("\nPlease verify your SMTP credentials with your email provider.");
    process.exit(1);
  }
}

testSmtpConnection();
