# SMTP outbound email

The backend sends queued transactional ticket notifications through the mailbox SMTP server. The settings below use the SSL/TLS connection shown in the supplied account screenshot.

Configure these values in `backend/.env` for local development or in the Render service's Environment settings:

```env
EMAIL_PROVIDER=smtp
EMAIL_FROM=your-mailbox@yourdomain.com
SMTP_HOST=mail.btclientterminal.com
SMTP_PORT=465
SMTP_USER=your-mailbox@yourdomain.com
SMTP_PASS=your-mailbox-password
```

Use the mailbox username and password from your email provider. Never put the password in source control or chat; `.env` is ignored and `.env.example` contains placeholders. The SMTP password was not included in the screenshot, so it must be entered locally before sending can start.

Port `465` uses implicit SSL/TLS. If your provider requires STARTTLS instead, use port `587`; the backend requires TLS for that connection as well.

Email notifications are persisted in MongoDB and processed asynchronously. If SMTP credentials or sender settings are missing, the worker logs a configuration warning and pauses delivery without discarding queued notifications. SMTP acceptance means the server accepted the message; it does not confirm inbox delivery.