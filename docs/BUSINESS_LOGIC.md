# DUNC business logic

**Language:** This document obeys ASD-STE100 (Simplified Technical English). Sentences are short. Each word has one meaning. Instructions use the active voice.

**Audience:** DUNC staff, developers and AI agents.

**Source of truth for the rules:** `supabase/migrations/0005_operations.sql`, `0005a_shop_read.sql` and `0007_modules.sql`. If this document and the database are different, the database is correct. Then correct this document.

**Last update:** 2026-12-13

---

## 1. How to change this document

1. Change the rule in the database or the code first.
2. Change the applicable section of this document in the same change.
3. Add one line to section 16 (Change record).
4. Obey the writing rules in section 15.

---

## 2. Terms

Use these terms only with these meanings. Do not use a different word for the same thing.

| Term | Meaning |
|---|---|
| Can | One 250 ml can of kombucha. The can is the unit for all stock quantities. |
| Box | 24 cans of one flavour. |
| Item | One thing that DUNC stocks and sells, for example Mint Mojito. The database table is `items`. |
| Flavour | An item. The two words have the same meaning in this document. Each flavour has one SKU. |
| SKU | The item ID, for example `DUNC-001`. The invoice shows the SKU. |
| Sleeve | The printed wrap on one can. A sleeve is a raw material. |
| Batch | One vat at the manufacturer. A batch has an ID and a description only. |
| Purchase order | One order that DUNC gives to a vendor. There are two types: cans and sleeves. |
| Lot | A purchase order for cans. The database table is `lots`. A lot has one line for each flavour. |
| Reorder level | The quantity at which the system asks for a new purchase order. |
| Module | One part of the admin portal, for example Sales. Access is given for each module. |
| Lot line | One flavour in one lot. A lot line has a batch, a manufacturing date and a quantity of cans. |
| Manufacturing date | The date when the manufacturer put the drink into the cans. |
| Best-before date | The manufacturing date plus the shelf life of the product (6 months). |
| Warehouse | A location where DUNC keeps cans and from which DUNC sends orders. |
| Sellable stock | Cans that DUNC can sell to D2C and B2B customers. |
| Sampling stock | Cans that DUNC can give as samples only. DUNC must not sell these cans. |
| D2C | Sales to persons through the website or WhatsApp. The portal module for the website is Online Store. |
| B2B | Sales to businesses, for example a hotel or a shop. |
| Pack | A D2C sales unit of 6 or 12 cans of one flavour. |
| Order | A request for cans from one customer through one channel. |
| Channel | The source of an order: `website`, `whatsapp`, `b2b`, `sampling` or `replacement`. |
| FEFO | First expired, first out. The cans with the earliest best-before date go out first. |
| Stock movement | One record of a change in the quantity of cans. |
| Tax invoice | The GST document that DUNC gives to a customer for a sale. |
| Quotation | A price offer to a B2B customer. A quotation is not a tax invoice. |

---

## 3. Structure of the stock

1. The manufacturer makes kombucha in a batch.
2. DUNC gives an order to the manufacturer. This order is a lot.
3. A lot contains boxes. Each box contains 24 cans of one flavour.
4. Example: one lot of 30 boxes has 10 boxes of each of 3 flavours. This is 720 cans.

Rules:

- A batch has an ID and a description. A batch does not have a date.
- The manufacturing date is a property of the lot line. It is not a property of the batch.
- Two lots can have the same batch ID and different manufacturing dates.
- Two flavours can have the same batch ID.
- The best-before date of a lot line is its manufacturing date plus 6 months.

---

## 4. Vendors and sleeves

DUNC has two primary vendors:

- The sleeve vendor prints the sleeves.
- The manufacturer makes the drink, fills the cans and puts the sleeves on the cans.

Flow:

1. An admin makes a sleeve purchase order in Purchases, Sleeves. The minimum order is 15,000 sleeves for each flavour.
2. The state of the order is Open. The sleeve stock does not change.
3. When the vendor accepts the order, the admin sets the state to In progress.
4. The sleeve vendor sends the sleeves to the manufacturer.
5. The admin marks the order done and enters the quantity counted. The system adds this quantity to the sleeve stock. The state is Completed.
6. When DUNC completes a purchase order for cans, the system removes one sleeve for each can received.
7. If the manufacturer damages sleeves, an admin records the quantity as `wasted`.
8. If a count shows a different quantity, an admin records a correction. A note is mandatory.

Rules:

- Each item links to one sleeve.
- If an item has no sleeve link, the system does not remove sleeves for that item.
- Each vendor has a type: manufacturer, sleeve printer, packaging, logistics, service or other.
- A purchase order for cans offers the manufacturers. A sleeve purchase order offers the sleeve printers.
- Only the function `complete_sleeve_order` sets the received quantity of a sleeve purchase order.
- Use the stock record `received` without a purchase order only for opening stock.
- The system never changes a sleeve quantity directly. Each change is a new record.
- When sleeve stock is at or below its alert level, the system makes an alert.

---

## 5. Life of a purchase order

All stock comes into DUNC through a purchase order. The screens are in the Purchases module.

A purchase order has one of these states:

| State on the screen | Value in the database for cans (`lots`) | Value for sleeves (`sleeve_orders`) | Stock |
|---|---|---|---|
| Open | `ordered` | `open` | No change. |
| In progress | `in_transit` | `in_progress` | No change. |
| Completed | `received` | `completed` | The system adds the stock. |
| Cancelled | `cancelled` | `cancelled` | No change. |

Sequence for cans:

1. An admin makes the purchase order. The admin selects the warehouse, the manufacturer and the boxes for each flavour.
2. The admin can enter the price for each can and the expected date.
3. The state is Open.
4. When the manufacturer accepts the order, the admin sets the state to In progress.
5. When the cans arrive, the admin marks the order done. For each flavour, the admin enters:
   - the batch ID on the cans,
   - the manufacturing date on the cans,
   - the number of cans counted.
6. The system adds the cans to stock and removes the sleeves. The state is Completed.

Rules:

- An admin can cancel a purchase order only in the states Open and In progress.
- The system refuses stock that is past its best-before date. The error shows in red.
- A completed purchase order cannot go back to a different state. Correct a wrong count with a correction record.
- DUNC enters the cans that it has today as the first purchase order. Old stock numbers are not moved automatically.
- The price for each can is before GST. The dashboard uses it for the purchase value and the gross profit.

### Reorder suggestions

- Each item has a reorder level and an order quantity. Each sleeve has an alert level.
- A reorder level of 0 sets the suggestion off for that item.
- The system makes a suggestion when the sellable cans of an item are at or below its reorder level.
- The system makes a suggestion when the stock of a sleeve is at or below its alert level.
- The system does not make a suggestion if a purchase order for that item or sleeve is Open or In progress.
- The Dashboard and the Purchases screen show each suggestion with two buttons: Approve and Deny.
- Approve opens a new purchase order with the suggested quantity. The admin must save it.
- Deny hides the suggestion for 7 days.
- For cans, the suggested quantity is a whole number of boxes.

---

## 6. Stock rules

### 6.1 Stock classes

Each received lot line with cans has one class:

| Class | Condition | Permitted use |
|---|---|---|
| Sellable | 60 days or more remain before the best-before date. | All channels. |
| Sell first | Sellable, but the cans have been in the warehouse for 30 days or more. | All channels. Move these cans quickly. |
| Sampling only | Less than 60 days remain, or the cans came back from a customer. | Sampling orders only. |
| Expired | The best-before date is today or in the past. | None. Write off these cans. |

An admin can change the numbers 30, 60 and 4 (months, section 9) in Settings.

### 6.2 FEFO

1. When an order is confirmed, the system selects the lot lines of the correct flavour.
2. The system takes cans from the lot line with the earliest best-before date first.
3. If that lot line does not have sufficient cans, the system continues with the subsequent lot line.
4. If the total stock is not sufficient, the system refuses the order. The stock does not change.

### 6.3 Records

- Each change in can quantity is one stock movement.
- The movement kinds are: `inward`, `return_in`, `sale`, `sampling`, `replacement`, `cancelled`, `damage`, `adjust`.
- A person cannot edit or delete a stock movement.
- A damage record or a correction must have a reason.

---

## 7. Warehouses and delivery

- DUNC can have more than one warehouse, in one city or in many cities.
- Each warehouse has an address and a list of PIN code prefixes. Example: `560` includes all PIN codes from 560000 to 560999.
- The website accepts an order only if an active warehouse delivers to the PIN code of the customer.
- An admin can change the address of a warehouse at any time.
- A courier company makes the deliveries. The system does not connect to a courier company at this time. An order has a state and a tracking note.

---

## 8. D2C sales (website and WhatsApp)

- The minimum D2C order is one pack of 6 cans.
- The packs are 6 and 12 cans of one flavour. Each pack has a label and a price. The price includes GST.
- An admin can add a different pack size in D2C listing, Product pages.
- There are no subscriptions. Each order is one delivery.
- The database can hold packs with more than one flavour. The website does not sell these packs at this time.
- A pack is "sold out" when the sellable stock of its flavour is less than the pack size.
- A customer can enter one coupon code. A coupon has a code, a percentage, a start date and an end date. It can also have a maximum number of uses.
- The coupon decreases the price of the cans. It does not decrease the delivery charge.
- The customer pays through Razorpay. The system counts each Razorpay payment only one time.
- After payment is verified, the system records the payment, confirms the order (FEFO) and makes the tax invoice.
- D2C customers cannot return cans. If a D2C order is cancelled before dispatch, the cans go back into stock.
- Customers can write reviews. A review shows on the website only after an admin approves it.

---

## 9. B2B sales

1. An admin makes a customer record with the business name, GSTIN, billing address and delivery addresses.
2. The admin can make a quotation.
3. The admin makes an order with channel `b2b`. The admin enters the price for each can on each line. This price does not include GST.
4. The admin confirms the order. The system takes the cans by FEFO.
5. The admin makes the tax invoice and sends it to the customer.
6. When the customer pays, the admin records the payment (bank, UPI or cash).

### Recall rule

- When cans at a B2B customer are 4 months old (from the manufacturing date), the system makes an alert.
- DUNC then speaks to the customer and takes back the cans that are not sold.
- An admin records these cans as a return. The return makes a new lot with kind `return`.
- Returned cans are sampling stock. DUNC must not sell them again.
- DUNC sends new cans to the customer with an order of channel `replacement`. The value of this order is zero.

---

## 10. Sampling

- A sampling order has the channel `sampling` and a value of zero.
- A sampling order can use all stock that is not expired. This includes returned cans and cans with less than 60 days remaining.
- Sampling stock must go out quickly. Examples of use: run clubs and influencers.

---

## 11. Invoices, payments and accounts

### 11.1 Tax invoice

- DUNC makes the tax invoice in this application.
- The invoice number has the format `DW/26-27/000001`. `26-27` is the financial year. The number starts again at 1 each April.
- The law (GST Rule 46) permits a maximum of 16 characters. Thus the number cannot contain the customer name or the time.
- The file name contains the customer name, date and time, for example `DUNC_<Customer>_<date>_<time>_DW-26-27-000001.pdf`.
- A quotation uses the series `DQ/26-27/000001`.
- The invoice shows: the DUNC logo, the seller data (legal name, address, GSTIN, FSSAI number), the invoice number and date, the place of supply, the "bill to" and "ship to" addresses, and the bank data.
- Each line shows: the item, batch ID, best-before date, HSN code, quantity, rate, MRP, tax and amount.
- The HSN code is `22060000`. The GST rate is 18%. The MRP is ₹150 for each can. Each product holds these values.
- If the "ship to" state is Karnataka, the invoice shows CGST and SGST. For all other states, the invoice shows IGST.
- The system keeps a copy of all invoice data at the time of issue. The text of an issued invoice does not change.
- An order can have only one active tax invoice.

### 11.2 Payments

- A payment has a method: `razorpay`, `bank`, `upi` or `cash`.
- For Razorpay, the system also records the fee and the tax on the fee.
- A person cannot edit or delete a payment record.

### 11.3 Exports for the accountant

The accountant uses Tally. All exports are CSV files for a range of dates:

- sales register (one row for each invoice line, with HSN code and tax),
- one ledger for each B2B customer,
- one combined ledger for all D2C sales,
- payments, with Razorpay fees,
- stock movements,
- expenses.

### Rules the Sales screens apply

1. An admin saves a manual order. Its status is Pending. No stock moves.
2. The admin confirms the order. The system removes the cans by FEFO.
3. The admin marks the order Dispatched, and then Delivered.
- An admin can cancel a Pending or Confirmed order. The cans of a Confirmed order go back to stock.
- A sampling order and a replacement order have zero value. They need no payment.
- A B2B price is for one can and does not include GST.
- A payment cannot be more than the amount due.
- A quotation is possible only while the order is Pending.
- A tax invoice is possible only after confirmation, because it shows the batch and the best-before date.
- An order can have only one tax invoice that is not cancelled.
- The system does not use a cancelled document number again.
- The company name, address, state and GSTIN must be in Settings before a document is issued.
- The batch page shows each lot of the batch and each order that received its cans. Use it for a recall.

### Rules for exports and the daily job

- Each export is a CSV file for a range of dates in India time. The two end dates are included.
- The sales register has one row for each line of each tax invoice. It includes cancelled invoices with the status Cancelled.
- The B2B ledger shows each invoice as a debit and each payment as a credit.
- The D2C file adds website and WhatsApp orders for each day, place of supply and GST rate.
- The system puts an apostrophe before text that starts with `=`, `+`, `-` or `@`. This prevents a spreadsheet formula.
- The daily job runs at 08:00 India time. It needs the secret `CRON_SECRET`.
- The daily job sends one email with the new alerts when `BREVO_API_KEY` and `ALERT_FROM_EMAIL` are set.
- The button Check now in Notifications does the same checks and sends the same email.
- The button Send test email in Settings sends a test message to the alert addresses.
- Without the daily job, alerts appear only when an admin uses Check now.

---

## 12. Alerts

The system does these checks one time each day. An admin can also start the checks manually.

| Alert | Condition |
|---|---|
| Expired stock | A lot line with cans is past its best-before date. |
| Push to sampling | A lot line is sampling stock and has cans. |
| Stock age | A lot line has been in the warehouse for 30 days or more. |
| B2B recall | Cans delivered to a B2B customer are 4 months old. |
| Low sleeves | Sleeve stock is at or below its alert level. |
| Low stock | The sellable stock of a flavour is at or below the low stock level (48 cans). |

- Alerts show on the Overview page and in Notifications.
- The system will also send alerts by email (Brevo) when DUNC connects the email service.
- The system does not make the same alert two times.

---

## 13. Users and access

### 13.1 Modules of the portal

The sidebar shows the modules in this sequence:

| Module | Contents |
|---|---|
| Dashboard | Figures for a period, stock, expiry, pending tasks, recent activity, quick actions. |
| Items | The items that DUNC stocks and sells. |
| Purchases | Four screens, in this order: Vendors, Purchase orders (all orders, cans and sleeves), Sleeves, Cans. The Sleeves and Cans screens show the work in order: add or order, follow the order, see the stock. |
| Batches | Batch ID and description. Trace of a batch. |
| Inventory | Usable stock, the pipeline board and B2B returns. |
| Sales | Orders (D2C and B2B), invoices, customers, exports. |
| Distribution | Warehouses and dispatches. An admin arranges each delivery by hand (for example with Porter). A link to a courier tool is planned and is not made. |
| Online Store | Website listings (packs), reviews, coupons. |
| Expenses | Money out and money in, categories. |
| Docs | All documents: uploaded files, issued invoices, expense receipts. |
| Settings | Company data, users and access, the profile of the user. |

### 13.2 Roles

- A person has one role: customer, admin or superadmin.
- Only an admin or a superadmin can open the admin portal.
- A superadmin can view and edit all modules.
- Only a superadmin can open Users and access, change a role and change access.
- The superadmin role is permanent. No person can change it, remove it or give it to a different person. The database refuses the change.
- A new person signs in one time with Google. The person then shows in Users and access as a customer.
- To change a role, the superadmin opens the row of the person and selects Edit. The row also shows the name, email, phone, date added and last login.

### 13.3 Access for each module

- An admin has two switches for each module: view and edit.
- View lets the admin open the screens of the module.
- Edit lets the admin change data in the module. Edit always includes view.
- A new admin has no access. The superadmin must give access.
- When a person is changed from admin to customer, the system deletes the access of that person.
- A superadmin cannot change their own access.

Some modules use data from other modules. When the superadmin gives a module, the system also gives view access to the modules that it needs. A message tells the superadmin.

| Module | Needs view access to |
|---|---|
| Dashboard | Sales, Purchases, Inventory, Expenses, Batches |
| Inventory | Items, Batches, Distribution |
| Batches | Items |
| Sales | Items, Inventory |
| Purchases | Items, Inventory, Batches, Distribution |
| Online Store | Items, Inventory |
| Items, Expenses, Distribution, Docs, Settings | Nothing |

- When the superadmin removes a module, the system also removes the modules that need it.
- The server applies these rules again when it saves. The source is `src/lib/admin/access.ts`.

### 13.4 How the system applies access

- The server reads the role and the switches from the database on each request.
- Each page checks view access. Each change checks edit access.
- A change in access applies on the next click of the user. The user does not need to sign in again.
- A user without access sees the No access screen. The screen tells the user to sign out and sign in again.
- The database checks that the caller is an admin. The database does not check the module. The server does this check.
- The profile screen is open to each admin. A user can change only their own name, phone, bio and photo.
- The system records the date and time of each sign-in to the portal.

### 13.5 Other rules

- The website (public) can read only: published items, active packs, approved reviews, delivery PIN prefixes and the available quantity for each flavour.
- Only database functions change stock quantities. The functions are: `receive_lot`, `receive_return`, `adjust_stock`, `confirm_order`, `cancel_order`, `complete_sleeve_order`.
- The proxy asks Supabase on each request if the session is live.
- Each page then checks the signature of the session token on the server and reads the role from the database.
- Do not read the session from the cookie without a signature check.

### 13.6 Documents

- An admin with edit access to Docs can upload a file. The maximum size is 10 MB.
- The permitted types are PDF, image (WebP, PNG, JPG), CSV, Word (.docx) and Excel (.xlsx).
- The files are in a private store. The server gives a link that is valid for 1 minute.
- The Docs table shows issued invoices only to a user with view access to Sales.
- The Docs table shows expense receipts only to a user with view access to Expenses.
- An admin deletes an invoice or a receipt in its own module, not in Docs.

### 13.7 Dashboard figures

- A period is the last 7, 30, 90 or 365 days in India time. Today is included.
- Each figure shows the change from the period of the same length before it.
- Total sales is the total of confirmed orders from the website, WhatsApp and B2B. GST is included.
- Purchases is the value of the purchase orders made in the period. GST is not included.
- Expenses is the money out recorded in Expenses. The location, channel and item filters do not change it.
- Gross profit is sales before GST minus the cost of the cans sold.
- The cost of one can is the average price on the purchase orders of that item.
- If an item sold has no price on a purchase order, the dashboard shows no gross profit.
- Reserved stock is the cans in confirmed orders that are not dispatched.

### 13.8 Forms

These rules apply to each form in the portal.

- A long form shows its fields in numbered steps. A short form shows its fields in groups, each below a sub-heading.
- The person sees all the steps at the top of the form. The person can select a step to go to it, forward or back.
- The values stay in the form when the person changes step.
- An asterisk (*) after a label shows a mandatory field. An asterisk after a step name shows that the step has an empty mandatory field.
- The Save button is locked until each mandatory field has a value. A line below the button names the fields that are empty.
- In a new record, the Save button is on the last step. In a record that exists, the Save button is on each step.
- If the save fails, the form keeps all the values. The form opens the first step that has an error and shows the error below the field.
- The server does all the checks again when it gets the form. The lock in the browser is a help, not a control.

### 13.9 Profile photo

- The default photo is the photo of the Google account of the person.
- The person can upload a different photo. The person moves and enlarges the photo in a square window, and the portal keeps a square of 512 by 512 pixels.
- The portal shows the photo in a circle.
- "Use my Google photo" removes the uploaded photo.
- Other people in the portal see the same photo: the uploaded photo, or the Google photo, or the first letter of the name. The Users and access screen shows it.
- The database copies the address of the Google photo from the sign-in data at each sign-in. A user cannot write this value.

---

## 14. Status of the application

| Part | Status on 2026-12-13 |
|---|---|
| Database tables and functions (sections 3 to 12) | Made. Functions not fully tested with real data. |
| Sleeves, batches, warehouses, settings screens | Made. |
| Purchase orders for cans, stock list, pipeline board, notifications screens | Made. Tested in the browser before the change to modules. The sleeve removal on completion is not tested. |
| Modules, access for each module, sleeve purchase orders, reorder suggestions, Docs, new Dashboard, profile | Made on 2026-12-13. Not tested: migration `0007_modules.sql` must run first. |
| Packs and coupons screens | Made. |
| Website checkout with packs and coupons | Made. Packs, coupons and PIN codes are tested. Payment is not tested: the Razorpay keys are not set. |
| Orders, customers, payments, B2B returns, batch trace | Made. Tested in the browser. |
| Quotation and tax invoice PDF | Made. A tax invoice with IGST is issued and checked. CGST + SGST and the quotation are checked with sample data only. |
| Tax invoice for a paid website order | An admin issues it from the order. The automatic issue is not made. |
| CSV exports | Made. Tested in the browser with test rows. |
| Daily job and alert email | Made. It refuses a call without the secret. Not tested with the secret or with Brevo. |

---

## 15. Writing rules for this document

- Write a maximum of 20 words in an instruction and 25 words in a description.
- Give one instruction in each sentence. Use the active voice.
- Use the terms in section 2. Do not use synonyms.
- Use a numbered list for a sequence. Use a table for conditions.
- Do not write names of real customers, bank account numbers or passwords.

---

## 16. Change record

| Date | Change |
|---|---|
| 2026-12-09 | First issue. |
| 2026-12-09 | D2C: removed subscriptions. Packs are 6 and 12 cans only. |
| 2026-12-09 | Exports and the daily job: added the rules below section 11. |
| 2026-12-09 | Sales: added the order sequence, payment rules and document rules that the screens apply. |
| 2026-12-13 | Portal changed to 11 modules. Products are now items. A lot is now a purchase order for cans. Added sleeve purchase orders, reorder suggestions, access for each module, Docs and the dashboard figures. |
| 2026-12-13 | Forms: added steps, groups, the mandatory-field mark, the Save lock and the rule that a failed save keeps the values. Profile photo: Google photo is the default, with upload and square crop. |
| 2026-12-13 | Profile photo: the database keeps the Google photo of each user (migration 0008), and the Users and access screen shows the photo of each person. |
| 2026-12-13 | Purchases: added the Cans screen. The menu order is Vendors, Purchase orders, Sleeves, Cans. The Sleeves screen shows its parts as numbered steps. |
| 2026-12-13 | Returns: the person adds one line for each flavour that came back, instead of a fixed row for each flavour. Purchase orders: one Add button, a search box and a fold of filters. |
| 2026-12-13 | Users: the role is changed with Edit in the row of the person. The form that changed a role by email is removed. Can orders and sales orders: the person adds one line for each flavour. |
| 2026-12-14 | Admin portal: a switch changes between light mode and dark mode. The switch is at the top of the navigation, at the top of Settings and at the top of My profile. The choice is kept on the device for one year. If no choice is made, the portal uses the mode of the device. |
| 2026-12-22 | Admin portal: each screen has a guide. The guide shows the first time a person opens the screen. The person can select Next, Previous or Skip. The ? button at the bottom right shows the guide again. The Dashboard shows a set-up list of six steps until all steps are done. An empty list shows numbered steps. The file `supabase/clear_data.sql` deletes all data but users, access and settings; a person runs it by hand. |
