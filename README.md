# Gastos — Telegram Expense Tracker

Send a message to your Telegram bot → Claude parses it → saved to DB → view on dashboard.

---

## What you need (all free)

| Thing | Where to get |
|---|---|
| Telegram bot token | @BotFather on Telegram |
| Anthropic API key | console.anthropic.com |
| Railway account | railway.app |
| GitHub account | github.com |

---

## Manual steps (one-time, ~15 minutes)

### Step 1 — Create your Telegram bot
1. Open Telegram, search for **@BotFather**
2. Send `/newbot`
3. Give it a name (e.g. "My Expenses") and a username (e.g. `myexpenses_bot`)
4. Copy the token it gives you — looks like `7123456789:AAF...`

### Step 2 — Get your Anthropic API key
1. Go to https://console.anthropic.com
2. Click **API Keys** → **Create Key**
3. Copy the key

### Step 3 — Deploy to Railway
1. Push this folder to a new GitHub repo
2. Go to https://railway.app → **New Project** → **Deploy from GitHub repo**
3. Select your repo
4. In Railway, go to **Variables** and add:
   ```
   TELEGRAM_TOKEN=your_token_here
   ANTHROPIC_API_KEY=your_key_here
   APP_URL=https://your-app.up.railway.app   ← Railway gives you this URL
   ```
5. Railway will auto-deploy. Wait for the green checkmark.

### Step 4 — Register the Telegram webhook
Run this once from your local machine (with the .env filled in):
```bash
cp .env.example .env
# fill in your values in .env
node setup-webhook.js
```
You should see: `✅ Webhook registered`

### Step 5 — Test it
1. Open Telegram, find your bot, send `/start`
2. Send: `Lunch 180 food`
3. Bot should reply: `🍜 Saved! -₱180 · food · Lunch`
4. Open your dashboard: `https://your-app.up.railway.app/dashboard.html`

---

## How to send expenses

| Message | What it does |
|---|---|
| `Lunch 180 food` | ₱180 expense, food category |
| `Grab 250 transport` | ₱250 expense, transport |
| `Coffee 95` | ₱95 expense, category auto-detected |
| `Bills 3500` | ₱3500 expense, bills |
| `Salary 25000` | ₱25,000 income |
| `Freelance 8000 income` | ₱8,000 income |

Claude figures out the category even if you don't specify.

---

## Dashboard

Open `https://your-app.up.railway.app/dashboard.html` in your browser.
Bookmark it. It shows:
- Total income / total spent / net balance
- Spending by category
- 14-day bar chart
- Full transaction list (with delete button)
- Auto-refreshes every 60 seconds

---

## Local development (optional)

```bash
npm install
cp .env.example .env   # fill in your keys
npm run dev            # starts on http://localhost:3000
```

For local testing, use [ngrok](https://ngrok.com) to expose your localhost and register that as the webhook.
