# DUNC: setup that is not complete

**Purpose:** This document lists the outside services and the manual steps that are not complete.
**Language:** ASD-STE100 Simplified Technical English, the same as `BUSINESS_LOGIC.md`.
**Rule:** Change this document when the status of an item changes. Do not write keys, passwords or account numbers here.

Last change: 2026-12-09.

## 1. Brevo (alert emails)

| Item | Status |
|---|---|
| Brevo account | Made. |
| Domain verification in GoDaddy DNS | Not done. The owner and the founder will do it. |
| Mobile number in the Brevo account | Not done. The owner and the founder will do it. |
| Sender address verified in Brevo | Not done. It needs the domain verification. |
| `BREVO_API_KEY` and `ALERT_FROM_EMAIL` in Vercel and in `.env.local` | Not set. |
| Alert addresses in Settings, Alert emails | Empty. |

Procedure after the domain verification:

1. Make an API key in Brevo.
2. Set `BREVO_API_KEY` and `ALERT_FROM_EMAIL` in Vercel and in `.env.local`.
3. Deploy again, or start the local server again.
4. Save the alert addresses in Settings.
5. Push the button Send test email in Settings. The badge must show "Email service connected".

Until then, alerts show only in the admin portal.

## 2. Razorpay (website payments)

| Item | Status |
|---|---|
| Razorpay KYC | Not complete. |
| Test keys and live keys | Not available. Razorpay gives the two sets only after KYC. |
| Website checkout | Stops before payment with the message that payment is not available. This is correct. |
| Payment, stock removal after payment, payment record | Not tested. |

Procedure after KYC:

1. Set the Razorpay test keys in `.env.local` and do one test order.
2. Make sure that the order shows as Paid and Confirmed in Sales, Orders.
3. Set the live keys in Vercel.

## 3. Other items for the owner

| Item | Status |
|---|---|
| Bank account number in Settings | A dummy number (`000000000000`). Replace it before you send an invoice to a customer. |
| First lot of real stock | Not entered. The shop shows each pack as sold out until a lot is received. |
| Sleeve for each product | Not linked. Link it in Products so that a receipt removes sleeves. |
| Daily job (`CRON_SECRET` in Vercel) | Not set. The job is off. Use Check now in Notifications. |
| GST on the delivery charge | Not confirmed with the accountant. |
| Database password in the Google Doc "Work Log" | Remove it from the document and change the password. |
| Automatic tax invoice for a paid website order | Not made. An admin issues the invoice from the order. |
