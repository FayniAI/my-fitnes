const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const axios = require('axios');

const app = express();
const PORT = 3000;
const TELEGRAM_BOT_TOKEN = ''; // Если есть токен, вставь сюда

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Хранилище данных
const usersData = {};
const usersBackup = {}; 

const financialTips = [
    "Правило 50/30/20: 50% нужды, 30% желания, 20% сбережения.",
    "Подожди 24 часа перед импульсивной покупкой.",
    "Инвестируй в свои знания.",
    "Откладывай 10% дохода сразу."
];

// Получить транзакции
app.get('/api/transactions', (req, res) => {
    const userId = req.headers['x-user-id'];
    if (!userId) return res.status(400).json({ error: "No User ID" });
    
    if (!usersData[userId]) usersData[userId] = [];
    res.json(usersData[userId]);
});

// Добавить транзакцию (ВАЖНО: тут добавляется DATE)
app.post('/api/transactions', async (req, res) => {
    const userId = req.headers['x-user-id'];
    const { title, amount, category, type } = req.body;

    if (!userId) return res.status(400).json({ error: "No User ID" });
    if (!usersData[userId]) usersData[userId] = [];

    const newTx = {
        id: Date.now(),
        title,
        amount: parseFloat(amount),
        category,
        type,
        date: new Date().toISOString() // <--- ВОТ ЭТО САМОЕ ВАЖНОЕ
    };

    usersData[userId].push(newTx);

    // Уведомление в ТГ
    if (TELEGRAM_BOT_TOKEN) {
        const message = `💸 <b>Новая запись:</b>\n${type === 'income' ? '📈' : '📉'} ${title}: <b>${amount}₽</b>\nКатегория: ${category}`;
        try {
            await axios.post(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
                chat_id: userId,
                text: message,
                parse_mode: 'HTML'
            });
        } catch (error) { console.error("Ошибка ТГ", error.message); }
    }

    res.json(newTx);
});

// Сброс
app.post('/api/reset', (req, res) => {
    const userId = req.headers['x-user-id'];
    if (!userId) return;
    if (usersData[userId] && usersData[userId].length > 0) {
        usersBackup[userId] = [...usersData[userId]];
        usersData[userId] = [];
    }
    res.json({ success: true });
});

// Восстановление
app.post('/api/restore', (req, res) => {
    const userId = req.headers['x-user-id'];
    if (!userId) return;
    if (usersBackup[userId]) {
        usersData[userId] = [...usersBackup[userId]];
        usersBackup[userId] = null;
    }
    res.json({ success: true });
});

app.get('/api/advice', (req, res) => {
    const tip = financialTips[Math.floor(Math.random() * financialTips.length)];
    res.json({ tip });
});

app.listen(PORT, () => {
    console.log(`Сервер работает: http://localhost:${PORT}`);
});