# Email confirmation with a 6-digit code

## Why

Keep fake accounts out. Today signup creates a working account for any address, real or not.

## Goals

- A new account cannot sign in until its owner types the 6-digit code emailed to them.
- Typing the right code confirms the account and signs it straight in.
- Unconfirmed accounts disappear after 24 hours, so fakes don't hold usernames or addresses.

## Non-goals

- No confirmation for existing accounts: all of them count as confirmed.
- No change-email flow, no link-based confirmation.

## Anti-goals

- Never reveal whether an address is registered to someone who doesn't know the password.
- Never lock real users out because an email failed to send.

## Approaches considered

1. Link in the email, like password reset: least new code, works across devices.
2. 6-digit code typed into the app: the user stays on one screen and one device. **Chosen by the user.**

## Design

- **Signup** creates the user with `email_confirmed = 0`, makes a random 6-digit code and emails it.
  Subject: "Your VAWES code: 123456". The response tells the app to show the code screen.
- **Code rules:** valid 15 minutes, stored only as a hash, 5 wrong tries kill it, resend has a
  60-second cooldown and replaces the old code.
- **Confirm** (email + code) marks the account confirmed, clears the code and signs in like login does.
- **Login** with the right password on an unconfirmed account answers 403 with
  `code: "email_unconfirmed"` and sends a fresh code (cooldown permitting); the app shows the code screen.
  Wrong passwords still get the usual 401, so the code screen proves nothing about an address.
- **Resend** (email) always answers the same way, whether or not the address exists.
- **Cleanup:** a background job deletes users that are still unconfirmed 24 hours after signup.
- **Existing users:** a schema upgrade adds the column and sets it to confirmed for everyone already there.
- **Email failure:** the account is still created; the error is logged and the code screen offers resend.
- **Real visitor address:** the API reads Cloudflare's `CF-Connecting-IP` header for the sign-in rate
  limit, so visitors behind the tunnel no longer share one allowance of 10 attempts a minute.
- The code screen is translated (Hungarian, English, Chinese) and suggests one-time-code autofill.

## Left to the builder

Storage shape, endpoint names, the cleanup interval, the exact wording of messages and the email body.
