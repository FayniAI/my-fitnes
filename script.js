/* =========================================
   === SCRIPT.JS (FIXED HISTORY & GAME 1) ===
   ========================================= */

let chartInstance = null;
let allTransactions = [];        
let filteredTransactions = [];   
let currentType = 'expense';     
let currentDate = new Date();    

const tg = window.Telegram.WebApp;
tg.expand(); 
const USER_ID = tg.initDataUnsafe?.user?.id ? String(tg.initDataUnsafe.user.id) : "test_user_1";
const USERNAME = tg.initDataUnsafe?.user?.first_name || "Трейдер";

const categoriesMap = {
    expense: ['Еда', 'Транспорт', 'Развлечения', 'Покупки', 'Здоровье', 'Дом'],
    income: ['Зарплата', 'Фриланс', 'Подарок', 'Кэшбек', 'Инвестиции']
};

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('username').innerText = USERNAME;
    updateDateDisplay();      
    fetchData();              
    fetchAdvice();            
    updateCategorySelect();   
    loadHighScores();         
});

/* --- ДАТА И ФИЛЬТРЫ --- */
function updateDateDisplay() {
    const options = { month: 'long', year: 'numeric' };
    let dateStr = currentDate.toLocaleDateString('ru-RU', options);
    dateStr = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
    document.getElementById('current-period').innerText = dateStr;
    filterData(); 
}

function changeMonth(direction) {
    currentDate.setMonth(currentDate.getMonth() + direction);
    updateDateDisplay();
}

function filterData() {
    const targetMonth = currentDate.getMonth();
    const targetYear = currentDate.getFullYear();
    filteredTransactions = allTransactions.filter(tx => {
        const txDate = tx.date ? new Date(tx.date) : new Date();
        return txDate.getMonth() === targetMonth && txDate.getFullYear() === targetYear;
    });
    updateUI(filteredTransactions);
}

/* --- API --- */
async function fetchData() {
    try {
        const res = await fetch(`/api/transactions?nocache=${Date.now()}`, { headers: { 'x-user-id': USER_ID } });
        if (!res.ok) throw new Error("Net Error");
        allTransactions = await res.json();
        if (!Array.isArray(allTransactions)) allTransactions = [];
        filterData(); 
    } catch (e) { allTransactions = []; filterData(); }
}

async function fetchAdvice() {
    try {
        const res = await fetch('/api/advice');
        const data = await res.json();
        document.getElementById('advice-text').innerText = data.tip;
    } catch(e) {}
}

/* --- UI --- */
function updateUI(data) {
    const total = data.reduce((acc, tx) => tx.type === 'income' ? acc + tx.amount : acc - tx.amount, 0);
    document.getElementById('total-balance').innerText = `${total.toLocaleString()} ₽`;
    updateTransactionList(data);
    updateStats(data);
    renderChart(data);
}

function updateTransactionList(transactions) {
    const list = document.getElementById('transaction-list');
    list.innerHTML = '';
    const sorted = [...transactions].sort((a, b) => (b.date ? new Date(b.date) : new Date()) - (a.date ? new Date(a.date) : new Date()));
    sorted.slice(0, 5).forEach(tx => list.appendChild(createTxElement(tx)));
    if (transactions.length === 0) list.innerHTML = '<p style="text-align:center; color:#8E8E93; margin-top:20px;">Пусто</p>';
}

function createTxElement(tx) {
    const li = document.createElement('li');
    li.className = 'transaction-item';
    const isExpense = tx.type === 'expense';
    const d = tx.date ? new Date(tx.date) : new Date();
    const dateStr = `${String(d.getDate()).padStart(2,'0')}.${String(d.getMonth()+1).padStart(2,'0')}`;

    li.innerHTML = `
        <div class="tx-left">
            <div class="tx-icon"><i class="fa-solid ${getIconByCategory(tx.category)}"></i></div>
            <div class="tx-info"><h4>${tx.title}</h4><p>${dateStr} • ${tx.category}</p></div>
        </div>
        <div class="amount ${isExpense ? 'expense' : 'income'}">
            ${isExpense ? '-' : '+'} ${tx.amount} ₽
        </div>`;
    return li;
}

function updateStats(transactions) {
    const expenses = transactions.filter(t => t.type === 'expense');
    if (expenses.length === 0) {
        document.getElementById('max-expense').innerText = "-";
        document.getElementById('min-expense').innerText = "-";
        return;
    }
    const catTotals = {};
    expenses.forEach(tx => catTotals[tx.category] = (catTotals[tx.category] || 0) + tx.amount);
    const maxCat = Object.keys(catTotals).reduce((a, b) => catTotals[a] > catTotals[b] ? a : b);
    const minCat = Object.keys(catTotals).reduce((a, b) => catTotals[a] < catTotals[b] ? a : b);
    document.getElementById('max-expense').innerText = `${maxCat} (${catTotals[maxCat]})`;
    document.getElementById('min-expense').innerText = `${minCat} (${catTotals[minCat]})`;
}

function renderChart(transactions) {
    const ctx = document.getElementById('expensesChart').getContext('2d');
    const expenses = transactions.filter(t => t.type === 'expense');
    const categories = {};
    expenses.forEach(tx => categories[tx.category] = (categories[tx.category] || 0) + tx.amount);
    const data = Object.keys(categories).length ? Object.values(categories) : [1];
    const colors = Object.keys(categories).length ? ['#D4F63F', '#FFFFFF', '#8E8E93', '#3A3A3C', '#FF453A', '#4CD964'] : ['#2C2C2E'];
    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: { labels: Object.keys(categories), datasets: [{ data: data, backgroundColor: colors, borderWidth: 0, cutout: '75%' }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
}

/* --- ACTIONS --- */
async function addTransaction() {
    const title = document.getElementById('input-title').value;
    const amount = document.getElementById('input-amount').value;
    const category = document.getElementById('input-category').value;
    if(!title || !amount) return;
    const btn = document.querySelector('.btn-primary');
    const oldText = btn.innerText; btn.innerText = '⏳';
    try {
        await fetch('/api/transactions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user-id': USER_ID },
            body: JSON.stringify({ title, amount, category, type: currentType })
        });
        toggleAddModal(); document.getElementById('input-title').value = ''; document.getElementById('input-amount').value = '';
        await fetchData();
    } catch(e) { alert('Ошибка'); } finally { btn.innerText = oldText; }
}

let toastTimeout;
async function resetData() {
    if(!confirm('Удалить всё?')) return;
    try {
        await fetch('/api/reset', { method: 'POST', headers: { 'x-user-id': USER_ID } });
        allTransactions = []; filterData();
        const toast = document.getElementById('restoreToast');
        toast.classList.add('show');
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => { toast.classList.remove('show'); }, 5000);
    } catch(e) { alert('Ошибка сброса'); }
}

async function restoreData() {
    try {
        await fetch('/api/restore', { method: 'POST', headers: { 'x-user-id': USER_ID } });
        await fetchData();
        document.getElementById('restoreToast').classList.remove('show');
    } catch(e) { alert('Ошибка восстановления'); }
}

/* --- HELPERS --- */
function setTransactionType(type) {
    currentType = type;
    document.getElementById('btn-expense').className = type === 'expense' ? 'toggle-btn active' : 'toggle-btn';
    document.getElementById('btn-income').className = type === 'income' ? 'toggle-btn active' : 'toggle-btn';
    updateCategorySelect();
}
function updateCategorySelect() {
    const select = document.getElementById('input-category');
    select.innerHTML = '';
    categoriesMap[currentType].forEach(cat => {
        const option = document.createElement('option'); option.value = cat; option.innerText = cat; select.appendChild(option);
    });
}
function toggleAddModal() {
    const modal = document.getElementById('addModal');
    if (modal.style.display !== 'flex') { setTransactionType('expense'); modal.style.display = 'flex'; } else { modal.style.display = 'none'; }
}
function openHistoryModal() {
    const modal = document.getElementById('historyModal');
    const list = document.getElementById('full-transaction-list');
    list.innerHTML = '';
    const sorted = [...allTransactions].sort((a, b) => (b.date ? new Date(b.date) : new Date()) - (a.date ? new Date(a.date) : new Date()));
    sorted.forEach(tx => list.appendChild(createTxElement(tx)));
    modal.style.display = 'flex';
}
function closeHistoryModal() { document.getElementById('historyModal').style.display = 'none'; }
function getIconByCategory(cat) {
    const map = {'Еда': 'fa-burger', 'Транспорт': 'fa-taxi', 'Развлечения': 'fa-film', 'Покупки': 'fa-bag-shopping', 'Здоровье': 'fa-heart-pulse', 'Дом': 'fa-house', 'Зарплата': 'fa-briefcase', 'Фриланс': 'fa-laptop-code', 'Подарок': 'fa-gift', 'Кэшбек': 'fa-rotate-left', 'Инвестиции': 'fa-chart-line'};
    return map[cat] || 'fa-circle-question';
}

/* ================= ИГРЫ (ИСПРАВЛЕНА ИГРА 1) ================= */
let canvas, ctx, gameLoopId, activeGame=0, score=0, gameRunning=false, gameSpeed=1;
let player={}, objects=[], tower=[], towerBlock={}, towerDirection=1;
const FA_ICONS = { wallet: '\uf555', money: '\uf0d6', skull: '\uf714', block: '\uf1b2', rocket: '\uf135', bar: '\uf080' };

function loadHighScores(){ document.getElementById('score-1').innerText=localStorage.getItem('hs_game1')||0; document.getElementById('score-2').innerText=localStorage.getItem('hs_game2')||0; document.getElementById('score-3').innerText=localStorage.getItem('hs_game3')||0; }
function saveHighScore(id,sc){ const k=`hs_game${id}`; if(sc>parseInt(localStorage.getItem(k)||0)){ localStorage.setItem(k,sc); loadHighScores(); }}
function openGameMenu(){ document.getElementById('gameMenuModal').style.display='flex'; }
function closeGameMenu(){ document.getElementById('gameMenuModal').style.display='none'; }
function startGame(id){ closeGameMenu(); document.getElementById('gamePlayModal').style.display='block'; document.getElementById('gameOverScreen').style.display='none'; canvas=document.getElementById('gameCanvas'); ctx=canvas.getContext('2d'); canvas.width=window.innerWidth>480?480:window.innerWidth; canvas.height=window.innerHeight; activeGame=id; score=0; gameRunning=true; gameSpeed=1; document.getElementById('game-score').innerText='0'; if(id===1)initCatchProfit(); if(id===2)initMoneyTower(); if(id===3)initMarketSurfer(); loop(); }
function stopGame(){ gameRunning=false; cancelAnimationFrame(gameLoopId); document.getElementById('gamePlayModal').style.display='none'; activeGame=0; }
function restartGame(){ startGame(activeGame); }
function gameOver(){ gameRunning=false; saveHighScore(activeGame, score); document.getElementById('final-score').innerText=score; document.getElementById('gameOverScreen').style.display='flex'; }
function drawIcon(code,x,y,s,cl){ ctx.fillStyle=cl; ctx.font=`900 ${s}px "Font Awesome 6 Free"`; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(code,x,y); }
function loop(){ if(!gameRunning)return; ctx.clearRect(0,0,canvas.width,canvas.height); if(activeGame===1)updateCatchProfit(); if(activeGame===2)updateMoneyTower(); if(activeGame===3)updateMarketSurfer(); gameLoopId=requestAnimationFrame(loop); }

// === ИСПРАВЛЕННАЯ ИГРА 1: CATCH PROFIT ===
function initCatchProfit() { 
    player = { x: canvas.width/2, y: canvas.height-100, size: 50 }; 
    objects = []; 
    // Исправленное управление
    const move = (clientX) => {
        const rect = canvas.getBoundingClientRect();
        const x = clientX - rect.left;
        player.x = Math.max(30, Math.min(canvas.width - 30, x));
    };
    canvas.ontouchmove = (e) => { e.preventDefault(); move(e.touches[0].clientX); };
    canvas.onmousemove = (e) => move(e.clientX);
}

function updateCatchProfit() { 
    // Рисуем кошелек (иконка)
    drawIcon(FA_ICONS.wallet, player.x, player.y, player.size, '#D4F63F'); 
    
    // Спавн
    if(Math.random() < 0.02 * gameSpeed) {
        objects.push({
            x: Math.random() * (canvas.width - 60) + 30,
            y: -50,
            type: Math.random() > 0.3 ? 'good' : 'bad',
            speed: 3 + Math.random() * 2
        });
    } 
    
    for(let i=0; i<objects.length; i++){ 
        let o = objects[i]; 
        o.y += o.speed; 
        
        if(o.type === 'good') drawIcon(FA_ICONS.money, o.x, o.y, 30, '#FFF'); 
        else drawIcon(FA_ICONS.skull, o.x, o.y, 30, '#FF453A'); 
        
        // Столкновение
        if(Math.hypot(player.x - o.x, player.y - o.y) < 45) { 
            if(o.type === 'good'){ 
                score += 10; 
                document.getElementById('game-score').innerText = score; 
                objects.splice(i,1); i--; 
                if(score % 50 === 0) gameSpeed += 0.2; 
            } else {
                gameOver(); 
            }
        } 
        
        if(o.y > canvas.height){ objects.splice(i,1); i--; }
    }
}

// Game 2 (Без изменений)
function initMoneyTower(){ tower=[{x:canvas.width/2-60, y:canvas.height-40, w:120, h:25}]; spawnTowerBlock(); canvas.onpointerdown=(e)=>{if(gameRunning && activeGame===2){e.preventDefault(); placeTowerBlock();}}; }
function spawnTowerBlock(){ const p=tower[tower.length-1]; towerBlock={x:0,y:p.y-25,w:p.w,h:25,speed:4+(tower.length*0.2)}; }
function placeTowerBlock(){ const p=tower[tower.length-1], diff=towerBlock.x-p.x; if(Math.abs(diff)>=p.w)return gameOver(); tower.push({x:diff>0?towerBlock.x:p.x, y:towerBlock.y, w:p.w-Math.abs(diff), h:25}); score++; document.getElementById('game-score').innerText=score; if(tower.length>8)tower.forEach(b=>b.y+=25); spawnTowerBlock(); }
function updateMoneyTower(){ towerBlock.x+=towerBlock.speed*towerDirection; if(towerBlock.x+towerBlock.w>canvas.width||towerBlock.x<0)towerDirection*=-1; ctx.shadowBlur=10; ctx.shadowColor="rgba(255,255,255,0.2)"; ctx.fillStyle='#3A3A3C'; tower.forEach(b=>ctx.fillRect(b.x,b.y,b.w,b.h-2)); ctx.shadowColor="#D4F63F"; ctx.fillStyle='#D4F63F'; ctx.fillRect(towerBlock.x,towerBlock.y,towerBlock.w,towerBlock.h-2); ctx.shadowBlur=0; }

// Game 3 (Без изменений)
function initMarketSurfer(){ player={y:canvas.height/2,dy:0,size:30}; objects=[]; gameSpeed=3; canvas.onpointerdown=(e)=>{if(gameRunning && activeGame===3){e.preventDefault(); player.dy=-7;}}; }
function updateMarketSurfer(){ player.dy+=0.4; player.y+=player.dy; if(objects.length===0||objects[objects.length-1].x<canvas.width-220)objects.push({x:canvas.width,gapY:Math.random()*(canvas.height-280)+50,gapH:180,w:50}); drawIcon(FA_ICONS.rocket,80,player.y,player.size,'#D4F63F'); if(player.y>canvas.height||player.y<0)gameOver(); ctx.fillStyle='#FF453A'; for(let i=0;i<objects.length;i++){ let o=objects[i]; o.x-=gameSpeed; ctx.fillRect(o.x,0,o.w,o.gapY); ctx.fillRect(o.x,o.gapY+o.gapH,o.w,canvas.height); if(80+15>o.x&&80-15<o.x+o.w){ if(player.y-15<o.gapY||player.y+15>o.gapY+o.gapH)gameOver(); } if(o.x+o.w<80&&!o.passed){ score++; document.getElementById('game-score').innerText=score; o.passed=true; gameSpeed+=0.05; } if(o.x<-100){ objects.splice(i,1); i--; }}}