/** Guided tours: the short, step-by-step notes shown the first time a person
    opens a screen. One tour for each screen.

    A step points at a part of the screen with `target`:
      "text:Add a vendor"  the heading, button or link that starts with this text
      "css:main table"     a CSS selector
    A step with no target, or with a target that is not on the screen, shows in
    the middle of the screen. */
export type TourStep = {
  target?: string;
  title: string;
  body: string;
  onlyIfShown?: boolean;
};
export type Tour = { key: string; match: RegExp; steps: TourStep[] };

const HEAD = "css:main h1";
const ACTIONS = "css:[data-tour='actions']";

export const TOURS: Tour[] = [
  {
    key: "dashboard",
    match: /^\/$/,
    steps: [
      {
        title: "Welcome to DUNC Admin",
        body: "Each screen has a short guide like this one. Use Next and Previous to move. Use Skip to close it. The ? button at the bottom right opens the guide again.",
      },
      {
        target: "text:Set up DUNC",
        onlyIfShown: true,
        title: "Start with the set-up list",
        body: "Do these steps in order. Each step is ticked when it is done. The list goes away when all steps are done.",
      },
      {
        target: "css:main form",
        title: "Choose what the numbers show",
        body: "Change the date range, location, channel or item, then select Apply. All numbers below follow these choices.",
      },
      {
        target: "text:Inventory",
        title: "Cans in stock today",
        body: "See the cans you hold, the flavours that are low and the flavours that are out of stock.",
      },
      {
        target: "text:Pending tasks",
        title: "Work that waits for you",
        body: "Open orders, reviews to approve and purchase orders to complete show here. Select a line to go to it.",
      },
    ],
  },
  {
    key: "items",
    match: /^\/items$/,
    steps: [
      {
        target: HEAD,
        title: "Items are your flavours",
        body: "Each item is one flavour of DUNC. The shop shows what you add here.",
      },
      {
        target: ACTIONS,
        title: "Step 1: add an item",
        body: "Select New item. Give the name, the item ID, the price and a photo.",
      },
      {
        title: "Step 2: publish it",
        body: "An item shows on the shop only after you publish it. A draft item is seen only in this portal.",
      },
      {
        title: "Step 3: link a sleeve",
        body: "Open the item and choose its sleeve. Then a can order takes the correct sleeve from stock.",
      },
    ],
  },
  {
    key: "item-form",
    match: /^\/items\/(new|[0-9a-f-]{36})$/,
    steps: [
      {
        target: "css:.steps",
        title: "Four steps, in any order",
        body: "Select a step number to go to it. What you typed stays when you change steps.",
      },
      {
        title: "Fields with a red star are mandatory",
        body: "Save is locked until each mandatory field has a value. The line below the buttons tells you which fields are empty.",
      },
      {
        title: "Publish when you are ready",
        body: "Keep the item as a draft while you work. Set it to published to show it on the shop.",
      },
    ],
  },
  {
    key: "vendors",
    match: /^\/purchases\/vendors$/,
    steps: [
      {
        target: HEAD,
        title: "Vendors are the companies you buy from",
        body: "Add them first. You choose a vendor on each purchase order.",
      },
      {
        target: "text:Add a vendor",
        title: "Step 1: add the manufacturer",
        body: "Type the name and set the type to Manufacturer. Only the name is mandatory.",
      },
      {
        target: "text:Add a vendor",
        title: "Step 2: add the sleeve printer",
        body: "Add a second vendor and set the type to Sleeve printer. It is then offered on sleeve orders.",
      },
      {
        target: "text:All vendors",
        title: "Step 3: change a vendor later",
        body: "Select a row in this list to open it. Change the details, then save.",
      },
    ],
  },
  {
    key: "purchase-orders",
    match: /^\/purchases$/,
    steps: [
      {
        target: HEAD,
        title: "All purchase orders in one list",
        body: "Orders for cans and orders for sleeves show here together.",
      },
      {
        target: ACTIONS,
        title: "Step 1: raise an order",
        body: "Select Add, then choose Cans or Sleeves.",
      },
      {
        target:
          "css:main input[type='search'], main input[placeholder^='Search']",
        title: "Step 2: find an order",
        body: "Type an order number, a flavour, a sleeve or a vendor. Select Filters to show only one status or one type.",
      },
      {
        title: "Step 3: mark the order done",
        body: "Open an order when the goods arrive and mark it done. Only a completed order adds to stock.",
      },
    ],
  },
  {
    key: "sleeves",
    match: /^\/purchases\/sleeves$/,
    steps: [
      {
        target: HEAD,
        title: "A sleeve is the printed wrap on a can",
        body: "This screen has four numbered parts. Do them from top to bottom.",
      },
      {
        target: "text:Add a sleeve",
        title: "Step 1: add a sleeve",
        body: "Give it a code, for example SLV-MM-001. Then link it on the item of that flavour.",
      },
      {
        target: "text:Order sleeves",
        title: "Step 2: order sleeves",
        body: "Choose the sleeve, the quantity and the printer. The order starts as Open.",
      },
      {
        target: "text:Purchase orders",
        title: "Step 3: mark the order done",
        body: "When the sleeves arrive, mark the order done. The sleeves then go into stock.",
      },
      {
        target: "text:Sleeve stock",
        title: "Step 4: see the stock",
        body: "Each can that arrives takes one sleeve. A low number here means you must order more.",
      },
    ],
  },
  {
    key: "cans",
    match: /^\/purchases\/orders$/,
    steps: [
      {
        target: HEAD,
        title: "Cans from the manufacturer",
        body: "This screen has three numbered parts. Do them from top to bottom.",
      },
      {
        target: "text:Order cans",
        title: "Step 1: order cans",
        body: "Raise a purchase order. You order in boxes, and a box is 24 cans of one flavour.",
      },
      {
        target: "text:Purchase orders",
        title: "Step 2: mark the order done",
        body: "Open the order when the cans arrive. Enter the batch ID and the manufacturing date printed on the cans.",
      },
      {
        target: "text:Can stock",
        title: "Step 3: see the stock",
        body: "Cans show here after the order is completed.",
      },
    ],
  },
  {
    key: "can-order-new",
    match: /^\/purchases\/orders\/new$/,
    steps: [
      {
        target: "css:.steps",
        title: "Three steps",
        body: "Order, Cans and Note. Select a step number to go to it.",
      },
      {
        title: "Step 1: where and when",
        body: "Choose the warehouse where the cans arrive, the manufacturer and the order date.",
      },
      {
        title: "Step 2: add a line for each flavour",
        body: "Choose the flavour, the boxes and the price for one can. Select Add a flavour for the next one.",
      },
      {
        title: "Step 3: save",
        body: "The order starts as Open. It does not change stock until you mark it done.",
      },
    ],
  },
  {
    key: "can-order",
    match: /^\/purchases\/orders\/[0-9a-f-]{36}$/,
    steps: [
      {
        target: HEAD,
        title: "One purchase order",
        body: "The status at the top tells you where the order is: Open, In progress or Completed.",
      },
      {
        target: "text:Mark done",
        title: "When the cans arrive",
        body: "Enter the batch ID, the manufacturing date and the cans you counted for each flavour. Then mark the order done.",
      },
      {
        title: "What happens then",
        body: "The cans go into stock. One sleeve for each can is taken from sleeve stock.",
      },
    ],
  },
  {
    key: "batches",
    match: /^\/batches$/,
    steps: [
      {
        target: HEAD,
        title: "A batch is the ID printed on the cans",
        body: "The manufacturer gives each production run a batch ID.",
      },
      {
        target: "text:Add a batch",
        title: "Step 1: add the batch ID",
        body: "Type the ID exactly as it is printed on the can. You choose it when you mark a can order done.",
      },
      {
        title: "Step 2: trace a batch",
        body: "Select a batch to see which orders it came in on and which customers received it.",
      },
    ],
  },
  {
    key: "stock",
    match: /^\/inventory$/,
    steps: [
      {
        target: HEAD,
        title: "The cans you hold today",
        body: "You do not type stock here. It changes when a purchase order is completed and when an order is confirmed.",
      },
      {
        title: "Step 1: read the totals",
        body: "See the cans for each flavour and for each warehouse.",
      },
      {
        title: "Step 2: read the lines",
        body: "Each line is one flavour from one batch. The line with the earliest best-before date is sold first.",
      },
      {
        title: "Step 3: watch the labels",
        body: "A line marked sampling only is too near its best-before date to be sold.",
      },
    ],
  },
  {
    key: "pipeline",
    match: /^\/inventory\/pipeline$/,
    steps: [
      {
        target: HEAD,
        title: "Where each can is now",
        body: "The columns go from ordered, to in stock, to delivered.",
      },
      {
        title: "Read it from left to right",
        body: "The number at the top of a column is the total cans in that stage.",
      },
      {
        title: "To move a can",
        body: "You do not move cards here. Complete the purchase order or dispatch the sales order, and the card moves.",
      },
    ],
  },
  {
    key: "returns",
    match: /^\/inventory\/returns$/,
    steps: [
      {
        target: HEAD,
        title: "Cans that a B2B customer sends back",
        body: "Use this form when unsold cans come back to the warehouse.",
      },
      {
        title: "Step 1: who and where",
        body: "Choose the customer, the warehouse and the date the cans arrived.",
      },
      {
        title: "Step 2: add a line for each flavour",
        body: "Give the cans, the batch and the manufacturing date printed on them.",
      },
      {
        title: "Step 3: save",
        body: "Returned cans are for sampling only. They are not sold again.",
      },
    ],
  },
  {
    key: "orders",
    match: /^\/sales$/,
    steps: [
      {
        target: HEAD,
        title: "All sales orders",
        body: "Website orders show here when the customer pays. You enter all other orders.",
      },
      {
        target: ACTIONS,
        title: "Step 1: add an order",
        body: "Select New order for a WhatsApp, B2B, sampling or replacement order.",
      },
      {
        title: "Step 2: confirm it",
        body: "Open the order and confirm it. The cans then leave stock, earliest best-before date first.",
      },
      {
        title: "Step 3: invoice, dispatch, deliver",
        body: "On the order page, issue the tax invoice, then mark the order dispatched and delivered.",
      },
    ],
  },
  {
    key: "order-new",
    match: /^\/sales\/orders\/new$/,
    steps: [
      {
        target: "css:.steps",
        title: "Four steps",
        body: "Order, Items, Delivery and note, Ship to. Select a step number to go to it.",
      },
      {
        title: "Step 1: choose the customer",
        body: "The customer must be in the list. Add new customers under Sales, Customers.",
      },
      {
        title: "Step 2: add a line for each flavour",
        body: "Give the cans and the price for one can, before GST. The hint shows how many cans you can sell.",
      },
      {
        title: "Step 3: save",
        body: "The order is saved as pending. Nothing leaves stock until you confirm it.",
      },
    ],
  },
  {
    key: "order",
    match: /^\/sales\/orders\/[0-9a-f-]{36}$/,
    steps: [
      {
        target: HEAD,
        title: "One sales order",
        body: "The box named Next tells you the one action to do now.",
      },
      {
        target: "text:Next",
        title: "Do the next action",
        body: "Confirm, then dispatch, then mark delivered. Each action changes the status.",
      },
      {
        target: "text:Documents",
        title: "Invoice and payment",
        body: "Issue the tax invoice here and record the payment when it arrives.",
      },
    ],
  },
  {
    key: "invoices",
    match: /^\/sales\/invoices$/,
    steps: [
      {
        target: HEAD,
        title: "All invoices and quotations",
        body: "You do not make an invoice here. You issue it from the order.",
      },
      {
        title: "Step 1: open the order",
        body: "Go to Sales, Orders and open a confirmed order.",
      },
      {
        title: "Step 2: issue the tax invoice",
        body: "The invoice gets the next number and shows in this list.",
      },
      {
        title: "Step 3: download the PDF",
        body: "Select the invoice to open or download it.",
      },
    ],
  },
  {
    key: "customers",
    match: /^\/sales\/customers$/,
    steps: [
      {
        target: HEAD,
        title: "The people and companies you bill",
        body: "Website buyers are added automatically. You add B2B and sampling customers.",
      },
      {
        target: "text:Add a customer",
        title: "Step 1: add a customer",
        body: "Only the name is mandatory. Add the GSTIN and the billing address for a B2B customer, because they print on the invoice.",
      },
      {
        target: "text:All customers",
        title: "Step 2: change a customer later",
        body: "Select a row to open it. Change the details, then save.",
      },
    ],
  },
  {
    key: "exports",
    match: /^\/sales\/exports$/,
    steps: [
      {
        target: HEAD,
        title: "Files for your accountant",
        body: "Each file is a CSV. It opens in Excel and imports into Tally.",
      },
      {
        title: "Step 1: choose the dates",
        body: "Set the first day and the last day of the period.",
      },
      {
        title: "Step 2: download",
        body: "Select the file you need. The totals agree with the invoices in this portal.",
      },
    ],
  },
  {
    key: "warehouses",
    match: /^\/distribution$/,
    steps: [
      {
        target: HEAD,
        title: "Where cans arrive and ship from",
        body: "You need one warehouse before you can raise a purchase order.",
      },
      {
        target: "text:Add a warehouse",
        title: "Step 1: add a warehouse",
        body: "Give the name, the city and the state. They are mandatory.",
      },
      {
        title: "Step 2: add the PIN codes",
        body: "Type the first digits of the PIN codes this warehouse delivers to. The shop accepts an order only for these PIN codes.",
      },
    ],
  },
  {
    key: "dispatches",
    match: /^\/distribution\/dispatches$/,
    steps: [
      {
        target: HEAD,
        title: "Orders by where the cans are",
        body: "Waiting in the warehouse, on the way, or delivered.",
      },
      {
        title: "Step 1: find the order",
        body: "A confirmed order shows here until it is delivered.",
      },
      {
        title: "Step 2: change the status",
        body: "Select the order. On its page, mark it dispatched, then delivered.",
      },
    ],
  },
  {
    key: "listings",
    match: /^\/store$/,
    steps: [
      {
        target: HEAD,
        title: "What the shop sells",
        body: "Each flavour has packs, for example a pack of 6 or a pack of 12.",
      },
      {
        title: "Step 1: add a pack",
        body: "Below a flavour, select Add a pack. Give the label, the cans and the price with GST.",
      },
      {
        title: "Step 2: check stock",
        body: "A pack shows as sold out when the flavour has fewer cans than the pack holds.",
      },
    ],
  },
  {
    key: "coupons",
    match: /^\/store\/coupons$/,
    steps: [
      {
        target: HEAD,
        title: "Discount codes for the shop",
        body: "The customer types the code at checkout.",
      },
      {
        target: "text:Add a coupon",
        title: "Step 1: add a coupon",
        body: "Give the code, the percentage and the two dates between which it works.",
      },
      {
        title: "Step 2: stop a coupon",
        body: "Open the coupon in the list and set it to not active.",
      },
    ],
  },
  {
    key: "reviews",
    match: /^\/store\/reviews$/,
    steps: [
      {
        target: HEAD,
        title: "Reviews from customers",
        body: "A review shows on the shop only after you approve it.",
      },
      {
        title: "Step 1: read the pending reviews",
        body: "New reviews wait in the Pending list.",
      },
      {
        title: "Step 2: approve or reject",
        body: "Approve a review to show it on the shop. Reject it to hide it.",
      },
    ],
  },
  {
    key: "expenses",
    match: /^\/expenses$/,
    steps: [
      {
        target: HEAD,
        title: "Money out and money in",
        body: "Record each payment and each receipt, with its bill.",
      },
      {
        target: ACTIONS,
        title: "Step 1: add a transaction",
        body: "Select New transaction. Give the name, the amount and the date.",
      },
      {
        title: "Step 2: attach the bill",
        body: "Add a photo or a PDF of the bill. You can find it later under Docs.",
      },
      {
        title: "Step 3: filter the list",
        body: "Use the filters to see one category, one vendor or one period.",
      },
    ],
  },
  {
    key: "expense-form",
    match: /^\/expenses\/(new|[0-9a-f-]{36})$/,
    steps: [
      {
        title: "Step 1: what and how much",
        body: "Name, amount and date are mandatory. They have a red star.",
      },
      {
        title: "Step 2: category and vendor",
        body: "Choose a category so that the totals on the Expenses screen are correct.",
      },
      {
        title: "Step 3: attach the bill and save",
        body: "If the save fails, what you typed stays. Correct the field in red and save again.",
      },
    ],
  },
  {
    key: "expense-categories",
    match: /^\/expenses\/categories$/,
    steps: [
      {
        target: "text:Add a category",
        title: "Step 1: add a category",
        body: "For example Rent, Freight or Marketing. You choose a category on each transaction.",
      },
      {
        title: "Step 2: change a category later",
        body: "Select a category in the list to rename it.",
      },
    ],
  },
  {
    key: "docs",
    match: /^\/docs$/,
    steps: [
      {
        target: HEAD,
        title: "All documents in one place",
        body: "Files you upload, invoices you issue and bills attached to expenses.",
      },
      {
        target: "text:Upload a document",
        title: "Step 1: upload",
        body: "Select Upload a document. Choose the file and give it a name.",
      },
      {
        title: "Step 2: find a document",
        body: "Use the search and the filters above the list. Open or download a document from its row.",
      },
    ],
  },
  {
    key: "notifications",
    match: /^\/notifications$/,
    steps: [
      {
        target: HEAD,
        title: "Alerts from the daily check",
        body: "Low stock, low sleeves, stock near its best-before date and B2B stock to recall.",
      },
      {
        title: "Step 1: read the alert",
        body: "Each alert tells you what is wrong and has a link to the screen where you correct it.",
      },
      {
        title: "Step 2: mark it as read",
        body: "Select the tick on an alert when you have done the work.",
      },
    ],
  },
  {
    key: "settings",
    match: /^\/settings$/,
    steps: [
      {
        target: "text:Appearance",
        title: "Light mode or dark mode",
        body: "This switch changes the colours of the portal on this device.",
      },
      {
        target: "text:Company",
        title: "Step 1: company details",
        body: "The legal name, GSTIN, address and bank account print on each invoice. Fill them before you issue the first invoice.",
      },
      {
        target: "text:Stock rules",
        title: "Step 2: stock rules",
        body: "These numbers decide when the portal gives an alert, for example when a flavour is low.",
      },
      {
        target: "text:Alert emails",
        title: "Step 3: alert emails",
        body: "Type the email addresses that get the daily alerts.",
      },
    ],
  },
  {
    key: "users",
    match: /^\/settings\/users$/,
    steps: [
      {
        target: HEAD,
        title: "Who can use the portal",
        body: "A new person signs in one time with Google. The person then shows here as a customer.",
      },
      {
        target: "text:All users",
        title: "Step 1: open the row",
        body: "Select the row of the person to see the name, email, date added and last login.",
      },
      {
        title: "Step 2: make the person an admin",
        body: "In the row, select Edit, choose Admin, then select Change role.",
      },
      {
        title: "Step 3: set the access",
        body: "Tick View or Edit for each module the person needs. The superadmin role cannot be changed.",
      },
    ],
  },
  {
    key: "profile",
    match: /^\/settings\/profile$/,
    steps: [
      {
        target: "css:main form",
        title: "Your photo and name",
        body: "Other people in the portal see these. The photo of your Google account is used until you upload a different one.",
      },
      {
        target: "text:Your access",
        title: "What you can do",
        body: "This list shows the modules you can view and the modules you can edit.",
      },
    ],
  },
];

/** The tour for an address inside the portal, e.g. "/purchases/vendors". */
export function tourFor(path: string): Tour | undefined {
  const clean = path.replace(/\/+$/, "") || "/";
  return TOURS.find((t) => t.match.test(clean));
}
