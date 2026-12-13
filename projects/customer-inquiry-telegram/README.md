# Customer Inquiry Management (AI + Telegram)

**What it does:** a customer fills in a web form (Name, Contact, Message). n8n checks that the inquiry is usable. Valid inquiries are classified by AI (category, priority, summary, suggested reply) and sent to Rahim Bhai on Telegram, starting with `URGENT` when the priority is high. Invalid inquiries send a separate Telegram alert that says what was wrong.

## Workflows

| File | n8n workflow id | n8n project / folder | Trigger |
|---|---|---|---|
| `workflows/customer-inquiry-management.json` | `I86vAIVzlqIom5CF` | Personal project | n8n Form Trigger (`/customer-inquiry`) |

## Flow

1. **Customer Inquiry Form** (n8n Form Trigger). Fields Name, Contact, Message. None are required, so empty forms still submit.
2. **Is Inquiry Valid?** (IF). Valid when Name is not empty AND Message has at least 10 characters (spaces at the ends are ignored).
   - true output goes to step 3
   - false output goes to step 6
3. **AI Classify Inquiry** (Basic LLM Chain) with the **OpenAI Chat Model** sub-node (`gpt-6-luna`).
4. **Parse AI JSON** (Code). Turns the AI text into `category`, `priority`, `summary`, `suggested_reply`.
5. **Notify Rahim Bhai** (Telegram). Starts with `URGENT` when priority is high.
6. **Invalid Inquiry Alert** (Telegram). Lists the name, contact, message and the reason it failed.

### Why these choices

- **Basic LLM Chain, not AI Agent.** The AI does one fixed job and needs no tools, so a chain is simpler, cheaper and more predictable.
- **Code node instead of the Structured Output Parser.** n8n's parser makes the model wrap its answer in an extra `output` key, which is not the exact JSON structure required, and the first test failed with "Model output wrapper is an empty object". The Code node reads the exact JSON, strips Markdown fences if the model ever adds them, and forces `category`/`priority` to the allowed values (fallback `other` / `medium`).
- **One expression for URGENT, not a second IF.** One Telegram node with a conditional first line is easier to maintain than two near-identical Telegram nodes.
- **Validation handles empty and missing values.** `String($json.Name ?? '').trim()` turns `undefined`, `null`, `""` and `"   "` into an empty string before checking.

## Credentials needed (names only, never values)

- `OpenAI account` (OpenAI API). Already exists in the instance.
- `Telegram - Inquiry Bot` (Telegram API). **You create this.**

### Telegram bot setup

1. In Telegram, open **@BotFather**, send `/newbot`, choose a name and a username ending in `bot`. BotFather replies with a **bot token**. Keep it private.
2. In n8n, open **Notify Rahim Bhai**. Under **Credential to connect with**, choose **Create new credential**, name it `Telegram - Inquiry Bot`, paste the token into **Access Token** and save.
3. Open **Invalid Inquiry Alert** and pick the same credential.
4. Rahim Bhai opens your bot in Telegram and presses **Start**. A bot cannot message someone who has never started it.
5. To get his chat ID, he opens **@userinfobot** and sends any message. It replies with an `Id` number such as `123456789`. For a group chat, add the bot to the group; group IDs start with `-`.
6. Paste that number into **Chat ID** on both Telegram nodes (the exported JSON has `YOUR_TELEGRAM_CHAT_ID`).

## AI prompt

The system message in **AI Classify Inquiry** has the four parts Role, Context, Task and Output. The user message is:

```
Customer inquiry to classify:

Customer name: {{ String($json.Name ?? '').trim() }}
Customer contact: {{ String($json.Contact ?? '').trim() || 'Not provided' }}
Customer message:
{{ String($json.Message ?? '').trim().replace(/[{}]/g, '') }}
```

Curly braces are removed from the customer's message because LangChain prompt templates treat `{` and `}` as variables, which would break the run.

Expected AI output:

```json
{
  "category": "order | product | complaint | refund | other",
  "priority": "high | medium | low",
  "summary": "Inquiry summary",
  "suggested_reply": "Customer reply"
}
```

## How to test

Open the **Customer Inquiry Form** node, click **Execute step**, and submit the test form. Repeat for each case.

| # | Name | Contact | Message | Expected |
|---|---|---|---|---|
| 1 | Karim | 01711000000 | I ordered a blue backpack (order #4512) last Monday. When will it arrive? | Valid. order / medium. No URGENT. |
| 2 | Nadia Rahman | nadia@example.com | This is unacceptable! I was charged twice for order #7781 and the phone I received is broken. Fix this today or I will file a complaint and leave a 1-star review. | Valid. complaint / high. Message starts with `URGENT`. |
| 3 | Tanvir | tanvir@example.com | What material is your leather wallet made of? Just curious. | Valid. product / low. |
| 4 | Rubel | 01933000000 | Ami ekta shirt return korte chai, taka ferot dorkar. Size thik hoy nai. | Valid. refund / medium. Reply in Banglish. |
| 5 | (empty) | nameless@example.com | Do you have the black sneakers in size 42? | Invalid: Name is empty. |
| 6 | Rafi | (empty) | (empty) | Invalid: Message is empty. |
| 7 | Sumi | 01822000000 | Hi there | Invalid: Message is shorter than 10 characters (8). |
| 8 | (empty) | (empty) | (empty) | Invalid: Name is empty; Message is empty. Form still submits. |

Results from the test run on 2026-12-13 (execution 20, Telegram nodes pinned because the credential was not set yet): all 9 inputs routed correctly, and cases 1 to 4 got exactly the categories and priorities above.

## Going live

When the tests pass, click **Publish** (top right) and share the form's **Production URL** (`.../form/customer-inquiry`). The Test URL only works while you click Execute.

## Notes

- `gpt-5-mini` was shut down by OpenAI on 2026-12-11, so this uses `gpt-6-luna`, OpenAI's listed replacement for small models.
- Optional improvement: save every submission to an n8n Data Table so nothing is lost if Telegram fails.
