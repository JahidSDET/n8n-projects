# AI Invoice Automation (Gmail + ChatGPT + Telegram)

**What it does:** checks Gmail every minute for invoices and receipts, reads each attached PDF, or the email text when there is no PDF, with ChatGPT, saves the details to an n8n Data Table without duplicates, and sends a Telegram message for each new one. At 9 PM it sends a daily report to Telegram.

## Workflows

| File | n8n workflow id | n8n project / folder | Triggers |
|---|---|---|---|
| `workflows/ai-invoice-automation.json` | `31hvMcepiLetGLaq` | Personal project | Gmail Trigger (every minute), Schedule Trigger (9 PM), Error Trigger |

## Flow

**Invoice branch**

1. **Gmail Trigger** searches the inbox for invoice and receipt words.
2. **Filter Invoices and Receipts** keeps emails with those words in the subject or preview, or with an attachment.
3. **Download Attachments** and **Split PDF Attachments** make one item per PDF, so one email can hold several invoices. Other file types are ignored. An email without a PDF that mentions an invoice or receipt becomes one item with its text.
4. **Skip PDFs Already Processed** and **Skip Emails Already Processed** avoid paying for the same file or email twice.
5. **ChatGPT Extract Invoice** (`gpt-6-luna`) reads the PDF, and **ChatGPT Read Email Text** reads the text of an email without a PDF. Both must answer in a fixed JSON format.
6. **Validate Extracted Data** checks dates, amount and currency. Missing or unclear fields stay empty and are listed in `reviewNotes`. An email without a PDF is only stored if it shows an amount.
7. **Skip Duplicate Invoices** and **Save Invoice** store each invoice once.
8. **Telegram New Invoice** sends the details.

**Daily report branch**

1. **Daily at 9 PM** starts it, in the workflow timezone (`America/Detroit`).
2. **Get Today's Invoices** reads everything stored since 9 PM the day before, so invoices that arrive after 9 PM appear in the next report.
3. **Calculate Daily Totals** adds up each currency separately in code.
4. **ChatGPT Write Summary** writes two or three sentences. It is told not to write amounts. If ChatGPT fails, the report is sent without the summary.
5. **Telegram Daily Report** sends it. If nothing arrived, **Telegram No Invoices** sends "No new invoices were received today."

**Errors and logging**

- **Telegram Problem Alert** reports a PDF or email that could not be read, or a run that stopped. Run failures only trigger it when the workflow is active, not in manual tests.
- **Write Log** writes one row per outcome: `invoice_saved`, `duplicate_skipped`, `not_an_invoice`, `email_without_pdf`, `extraction_failed`, `workflow_error`, `daily_report_sent`.

## Credentials needed (names only, never values)

- `Gmail account` (Gmail OAuth2)
- `OpenAI account` (OpenAI API)
- `Telegram account` (Telegram API)

## Set up

On the original n8n instance the workflow and both tables already exist, so start at step 4.

1. In n8n, create two Data Tables with exactly these names and columns.

   **Invoices**

   | Column | Type | Column | Type |
   |---|---|---|---|
   | `invoiceId` | string | `processedAt` | date |
   | `gmailMessageId` | string | `documentType` | string |
   | `vendorName` | string | `attachmentName` | string |
   | `invoiceNumber` | string | `attachmentKey` | string |
   | `invoiceDate` | string | `needsReview` | boolean |
   | `dueDate` | string | `reviewNotes` | string |
   | `totalAmount` | number | `currency` | string |
   | `emailReceivedAt` | date | | |

   **Invoice Log**: `loggedAt` (date), then `level`, `event`, `gmailMessageId`, `attachmentName`, `invoiceId` and `details` (all string).

2. Create a new workflow, open the menu at the top right, choose **Import from File**, and pick `ai-invoice-automation.json`.
3. Select your credential in the two Gmail nodes, three ChatGPT nodes and four Telegram nodes. Replace `YOUR_TELEGRAM_CHAT_ID` in the four Telegram nodes.
4. Check that the Gmail credential is connected. If it shows an error, open it and sign in again.
5. Check the timezone under the workflow's **Settings**.

## How to test

1. Email yourself `samples/sample-invoice.pdf` with the subject "Invoice SO-1042".
2. In n8n, right-click **Gmail Trigger** and execute the workflow from it. Expect a Telegram message for Sample Office Supplies LLC, 1,234.50 USD, and one row in **Invoices**.
3. Send the same file again and run it again. Expect no message and a `duplicate_skipped` row in **Invoice Log**.
4. Send `samples/sample-receipt-missing-details.pdf` with the subject "Receipt". Expect a message that says which fields to check.
5. Execute the workflow from **Daily at 9 PM**. Expect the daily report.
6. Delete the sample rows from both tables.

## Activate

Click **Publish** (or switch the workflow to **Active** on older versions). Gmail is then checked every minute and the report goes out at 9 PM.

## Notes

- **Duplicates:** the invoice ID is made from the vendor name and invoice number. A corrected invoice that reuses its number counts as a duplicate and is skipped. Without an invoice number, the ID comes from the email and file, so the same invoice forwarded twice is stored twice.
- **Payment status is not tracked.** The due date is only what the PDF or email says.
- **Inbox only:** emails that a Gmail filter archives straight away are not seen. Change the search in **Gmail Trigger** to include them.
- **Code nodes:** n8n's Summarize node can add up amounts, but it cannot also build the message or avoid decimal rounding, so one Code node does both.
- **Privacy:** PDFs from matching emails are sent to OpenAI. If a matching email has no PDF, its subject and text are sent instead. The calls use `store: false`.
