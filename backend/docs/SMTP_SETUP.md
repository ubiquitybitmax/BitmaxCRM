# SMTP outbound email

The backend sends queued transactional ticket notifications through the mailbox SMTP server. The settings below use the SSL/TLS connection shown in the supplied account screenshot.

Configure these values in `backend/.env` for local development or in the Render service's Environment settings:

```env
EMAIL_PROVIDER=smtp
EMAIL_FROM=your-mailbox@yourdomain.com
SMTP_HOST=mail.btclienterminal.com
SMTP_PORT=465
SMTP_USER=your-mailbox@yourdomain.com
SMTP_PASS=your-mailbox-password
```

Use the mailbox username and password from your email provider. Never put the password in source control or chat; `.env` is ignored and `.env.example` contains placeholders. The SMTP password was not included in the screenshot, so it must be entered locally before sending can start.

Port `465` uses implicit SSL/TLS. If your provider requires STARTTLS instead, use port `587`; the backend requires TLS for that connection as well.

Email notifications are persisted in MongoDB and processed asynchronously. If SMTP credentials or sender settings are missing, the worker logs a configuration warning and pauses delivery without discarding queued notifications. SMTP acceptance means the server accepted the message; it does not confirm inbox delivery.

## SMTP authentication failures

An SMTP `EAUTH` response with status `535` means the server rejected the supplied login. The worker marks that notification failed without retrying it; the queue record is retained. Verify the production service has these exact environment variable names:

- `EMAIL_PROVIDER=smtp`
- `EMAIL_FROM` set to a sender address authorized for the mailbox
- `SMTP_HOST=mail.btclienterminal.com`
- `SMTP_PORT=465`
- `SMTP_USER` set to the full mailbox login
- `SMTP_PASS` set to the mailbox's SMTP password

The backend uses SMTP username/password authentication over implicit TLS on port `465`; it does not use OAuth or an API key. The local `.env` variable names match the backend. Production environment values are managed separately in Render and cannot be inspected from this workspace. If the names are correct, confirm the username/password pair and that SMTP authentication is enabled for the mailbox. Do not rename `SMTP_PASS` to `SMTP_PASSWORD`; the backend reads only `SMTP_PASS`.