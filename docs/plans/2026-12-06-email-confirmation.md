# Email Confirmation Implementation Plan

**Goal:** New accounts must type a 6-digit emailed code before they can sign in.

**Architecture:** The code lives on the `users` row (hash, expiry, send time, tries). Pure rules sit in
`ConfirmationCodes`; `AuthController` gains confirm and resend endpoints and gates login; a background
sweeper deletes stale unconfirmed accounts. The app shows a code screen after signup or a gated login.

**Tech Stack:** ASP.NET Core 10 + EF Core (MySQL, in-memory in tests), xUnit, React + Vite, node:test.

**Spec:** docs/specs/2026-12-06-email-confirmation-design.md

## Global Constraints

- Code: 6 digits, valid 15 minutes, stored only as a hash, 5 wrong tries kill it, resend cooldown 60 seconds.
- Unconfirmed accounts are deleted 24 hours after signup. Existing accounts count as confirmed.
- Login on an unconfirmed account: 403 with `code: "email_unconfirmed"`, only after the right password.
- Resend answers identically whether or not the address exists.
- Email subject: "Your VAWES code: 123456".
- UI text in Hungarian, English and Chinese.

## Review Focus

- Signup while SMTP is down: the account exists and resend works later.
- Email typed with different case or spaces on the code screen: still matches.
- Code pasted with spaces or a dash ("123 456"): accepted.
- Signup with the address of a still-unconfirmed account: the usual "already registered" conflict.
- Repeated gated logins: never more than one email per 60 seconds.

---

### Task 1: Code rules, storage and the sign-in gate (server)

**Files:**
- Create: `backend/Vawes/Services/ConfirmationCodes.cs`, `backend/Vawes/Services/IEmailSender.cs`,
  `backend/migrations/2026-12-06-email-confirmation.sql`, `backend/Vawes.Tests/EmailConfirmationTests.cs`
- Modify: `Models/User.cs`, `Models/VaweContext.cs`, `Services/SchemaUpgrades.cs`, `Services/EmailService.cs`,
  `Controllers/AuthController.cs`, `Program.cs`, `Vawes.Tests/VawesApplicationFactory.cs`, `docker-compose.test.yml`

**Interfaces:**
- `User`: `bool EmailConfirmed`, `string? ConfirmCodeHash`, `DateTime? ConfirmCodeExpiresAt`,
  `DateTime? ConfirmCodeSentAt`, `int ConfirmAttempts` (columns `email_confirmed`, `confirm_code_hash`,
  `confirm_code_expires_at`, `confirm_code_sent_at`, `confirm_attempts`). `email_confirmed` is added NULL,
  filled with 1, then made `NOT NULL DEFAULT 0`.
- `ConfirmationCodes`: `string Issue(User user, DateTime now)` (sets hash, expiry, sent time, resets tries;
  returns the raw code), `ConfirmResult Check(User user, string input, DateTime now)` with
  `enum ConfirmResult { Ok, Wrong, Expired, TooManyTries }` (counts a wrong try; ignores spaces and dashes),
  `bool CanResend(User user, DateTime now)`, constant `UnconfirmedLifetime = 24h`.
- `IEmailSender`: `SendPasswordResetEmailAsync(string, string, CancellationToken)`,
  `SendConfirmationCodeAsync(string recipient, string code, CancellationToken)`. `EmailService` implements it;
  with `Email:LogCodes=true` (test stack only) it also logs the code.
- Endpoints: `POST /api/auth/confirm-email {email, code, rememberMe}` → 200 `{user}` + cookie, or 400 with a
  message per result; `POST /api/auth/resend-code {email}` → always 200. Register → 201
  `{ needsConfirmation: true, email }`.
- Config `Auth:RequireEmailConfirmation` (default true). The test factory turns it off unless a test asks
  for it, so the existing sign-in tests keep working; register then creates confirmed users with no email.

- [ ] **Step 1: Write the failing tests** in `EmailConfirmationTests` (factory with confirmation on and a
  capturing `IEmailSender`):
  `SignupSendsACodeAndLoginWaitsForIt` (201, one email with a 6-digit code, login → 403 `email_unconfirmed`),
  `RightCodeConfirmsAndSignsIn` (200, cookie set, `/api/auth/me` 200, login then 200),
  `FiveWrongCodesKillTheCode` (after 5 wrong, the right code → 400),
  `ExpiredCodeIsRejected`, `CodeWithSpacesAndUpperCaseEmailStillMatches`,
  `ResendWaitsSixtySecondsAndHidesUnknownAddresses` (second resend within 60 s sends nothing; unknown
  address → 200, no email), `GatedLoginsSendAtMostOneEmailAMinute`,
  `SignupStillWorksWhenEmailFails` (throwing sender → 201, user exists).
- [ ] **Step 2: Run** `dotnet test backend/Vawes.Tests --filter EmailConfirmationTests` → fails to compile.
- [ ] **Step 3: Implement** the interfaces above. Code from `RandomNumberGenerator.GetInt32(0, 1_000_000)`,
  zero-padded; hash = SHA-256 hex of `"{userId}:{code}"`. Factor login's cookie sign-in into
  `SignInUserAsync(User, bool rememberMe)` and reuse it for confirm.
- [ ] **Step 4: Run** the full `dotnet test backend/Vawes.Tests` → all pass.
- [ ] **Step 5: Commit** `feat: confirm new accounts with a 6-digit emailed code`.

### Task 2: Cleanup and real visitor address (server)

**Files:**
- Create: `backend/Vawes/Services/UnconfirmedAccountSweeper.cs`, `backend/Vawes/Security/ClientAddress.cs`
- Modify: `Program.cs`, `Vawes.Tests/EmailConfirmationTests.cs`

**Interfaces:**
- `UnconfirmedAccountSweeper : BackgroundService`, hourly; `static Task<int> SweepAsync(VaweContext, DateTime now)`
  deletes users with `!EmailConfirmed && CreatedAt < now - 24h`.
- `ClientAddress.For(HttpContext) -> string`: `CF-Connecting-IP` if present, else the connection address.
  The `auth` rate limiter partitions by it.

- [ ] **Step 1: Failing tests** `SweeperDeletesOnlyStaleUnconfirmedAccounts` (25 h unconfirmed gone; 1 h
  unconfirmed and 25 h confirmed kept) and `ClientAddressPrefersCloudflareHeader`.
- [ ] **Step 2: Run** them → fail.
- [ ] **Step 3: Implement**, register the sweeper with `AddHostedService`.
- [ ] **Step 4: Run** the full server suite → all pass.
- [ ] **Step 5: Commit** `feat: delete stale unconfirmed accounts and rate-limit by the real visitor address`.

### Task 3: Code screen (app)

**Files:**
- Create: `src/auth/code.js`, `src/components/ConfirmCodeForm.jsx`, `tests/authCode.test.js`
- Modify: `src/api/client.js` (ApiError carries the problem's `code`), `src/AuthContext.jsx`
  (`register` returns the result, new `confirmEmail(email, code, rememberMe)` and `resendCode(email)`),
  `src/pages/AuthPage.jsx`, `src/LanguageContext.jsx`, `package.json` (test list)

**Interfaces:**
- `cleanCode(input: string) -> string`: digits only, at most 6. `isCompleteCode(input) -> boolean`.
- `ConfirmCodeForm({ email, rememberMe, onBack })`: one numeric input (`autoComplete="one-time-code"`,
  `inputMode="numeric"`), confirm button, resend button with a 60-second countdown, back link.
- AuthPage shows it after signup, and after a login that fails with `code === 'email_unconfirmed'`.

- [ ] **Step 1: Failing test** `tests/authCode.test.js`: `cleanCode('123 456') === '123456'`,
  `cleanCode('12-34-56-78') === '123456'`, `isCompleteCode('12345') === false`, `isCompleteCode('123456') === true`.
- [ ] **Step 2: Run** `node --test tests/authCode.test.js` → fails.
- [ ] **Step 3: Implement** the helpers, form, context calls and translations
  (`authCodeTitle`, `authCodeSent`, `authCodeLabel`, `authCodeConfirm`, `authCodeResend`, `authCodeResendIn`,
  `authCodeResent`, `authCodeBack`).
- [ ] **Step 4: Run** `npm test` and `npm run build` → pass.
- [ ] **Step 5: Commit** `feat: code screen after signup and unconfirmed sign-in`.

### Task 4: End to end on the test stack

- [ ] Start the test stack, sign up a fresh account at localhost:5174, read the code from the API log
  (`Email:LogCodes`), confirm it, and check: wrong code message, resend countdown, gated login shows the
  code screen, an existing account signs in normally.
- [ ] Stop the test stack and Docker Desktop.
