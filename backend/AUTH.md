# MandiSetu account access

Keep the existing Firebase Admin service account under backend/secrets. Supply secrets through the backend environment. Never add credentials to frontend configuration or commit them.

## Email recovery

Set CLIENT_URL to the frontend origin, using HTTPS outside local development. Configure SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM with the mail provider’s settings. SMTP_PORT defaults to 587 with STARTTLS. Port 465 uses implicit TLS. Restart the backend after configuration. Missing settings disable email recovery for all addresses with the same response.

Use a controlled test mailbox to verify delivery. Reset links expire after 15 minutes. A newer link replaces the earlier one. A password change invalidates all previously issued MandiSetu sessions. Delivery runs in the web process, so monitor the recovery failure log and use a durable queue for deployments that stop processes between requests.

## Sign-in and access

The authProvider field records how the account was created. A password hash enables password login and a Firebase UID enables Google login. A linked user can set or replace their password from the dashboard by confirming the same Google account within five minutes of Google authentication.

The web client uses an HttpOnly, SameSite=Strict cookie and a non-secret session flag in sessionStorage. The API checks the frontend origin and a custom header. Browser logout clears the cookie. Non-browser clients can still request a bearer JWT. Use HTTPS in production. Rate limits are per client IP per process. Use a shared limiter store for multiple instances and configure trusted proxies for the actual deployment.

A UID on a different account is never reassigned by a password reset or login. If the UID and verified email point to separate users, verify ownership of both accounts before any manual reconciliation. Preserve each user's permissions and business records.

## Checks

Run npm test in backend and frontend with Node 24.15 or compatible. Run npm run lint and npm run build in frontend. The automated tests substitute Firebase, SMTP and database operations and do not require live accounts.
