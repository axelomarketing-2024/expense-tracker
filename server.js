require('dotenv').config();
const express = require('express');
const Database = require('better-sqlite3');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Database setup ────────────────────────────────────────────────────────────
const db = new Database('expenses.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS transactions (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    amount    REAL    NOT NULL,
    type      TEXT    NOT NULL CHECK(type IN ('expense','income')),
    category  TEXT    NOT NULL,
    note      TEXT,
    raw       TEXT,
    created_at DATETIME DEFAULT (datetime('now','localtime'))
  )
`);

// ── Claude message parser ─────────────────────────────────────────────────────
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function parseMessage(text) {
  const msg = await anthropic.messages.create({
    model: 'claude-opus-4-5',
    max_tokens: 300,
    messages: [{
      role: 'user',
      content: `Parse this expense/income message into JSON. 
Message: "${text}"

Rules:
- type: "expense" or "income"
- amount: number (no currency symbols)
- category: one of [food, transport, shopping, bills, health, entertainment, income, other]
- note: short description (max 4 words)
- If the message mentions salary/pay/freelance/income/received → type is "income", category is "income"
- If unclear, assume expense

Respond ONLY with valid JSON, nothing else. Example:
{"amount":180,"type":"expense","category":"food","note":"Lunch"}`
    }]
  });

  const raw = msg.content[0].text.trim();
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('Could not parse AI response: ' + raw);
  }
}

// ── Telegram webhook ──────────────────────────────────────────────────────────
app.post('/webhook', async (req, res) => {
  res.sendStatus(200); // Always ack Telegram immediately

  const update = req.body;
  if (!update.message?.text) return;

  const chatId = update.message.chat.id;
  const text   = update.message.text.trim();

  // Skip commands
  if (text.startsWith('/start') || text.startsWith('/help')) {
    await sendTelegram(chatId,
      '👋 Hi! Send me expenses like:\n\n' +
      '  Lunch 180 food\n  Grab 250 transport\n  Salary 25000\n\n' +
      '📊 View your dashboard: ' + process.env.APP_URL + '/dashboard'
    );
    return;
  }

  try {
    const parsed = await parseMessage(text);
    const { amount, type, category, note } = parsed;

    db.prepare(
      'INSERT INTO transactions (amount, type, category, note, raw) VALUES (?,?,?,?,?)'
    ).run(amount, type, category, note, text);

    const sign   = type === 'income' ? '+' : '-';
    const emoji  = categoryEmoji(category);
    await sendTelegram(chatId,
      `${emoji} Saved!\n${sign}₱${amount.toLocaleString()} · ${category} · ${note}`
    );
  } catch (err) {
    console.error('Parse error:', err.message);
    await sendTelegram(chatId,
      "❓ Couldn't understand that. Try:\n  Coffee 95 food\n  Grab 200 transport\n  Salary 25000"
    );
  }
});

async function sendTelegram(chatId, text) {
  const token = process.env.TELEGRAM_TOKEN;
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  });
}

function categoryEmoji(cat) {
  const map = { food:'🍜', transport:'🚗', shopping:'🛍️', bills:'💡',
                health:'💊', entertainment:'🎮', income:'💰', other:'📌' };
  return map[cat] || '📌';
}

// ── Dashboard API ─────────────────────────────────────────────────────────────
app.get('/api/summary', (req, res) => {
  const totals = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type='income'  THEN amount ELSE 0 END),0) AS total_income,
      COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) AS total_expense
    FROM transactions
  `).get();

  const byCategory = db.prepare(`
    SELECT category, type, SUM(amount) AS total, COUNT(*) AS count
    FROM transactions
    GROUP BY category, type
    ORDER BY total DESC
  `).all();

  const recent = db.prepare(`
    SELECT * FROM transactions ORDER BY created_at DESC LIMIT 30
  `).all();

  const daily = db.prepare(`
    SELECT DATE(created_at) AS day,
      SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) AS expenses,
      SUM(CASE WHEN type='income'  THEN amount ELSE 0 END) AS income
    FROM transactions
    GROUP BY day ORDER BY day DESC LIMIT 14
  `).all();

  res.json({ ...totals, byCategory, recent, daily });
});

app.delete('/api/transaction/:id', (req, res) => {
  db.prepare('DELETE FROM transactions WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
