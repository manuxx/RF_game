const express = require('express');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;
const questions = JSON.parse(fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8'));

const GAME_URL = 'https://rfgame.onrender.com/';
//const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(GAME_URL)}`;
const qrUrl = "/qr-code.png"

const phaseNames = {
	'answering' : 'odpowiedzi',
	'betting' : 'obstawianie',
	'results' : 'wyniki',
	'finished' : 'zakończona'
};

// Stan pojedynczej gry w pamięci
const game = {
  phase: 'answering', // 'answering' | 'betting' | 'results' | 'finished'
  round: 0,
  players: {}, // { [nick]: { score: 0, answer: null, bet: null } }
  sortedSlots: [], // [{ id, value, odds, players: [] }]
  winningSlotId: null,
  lastRoundChanges: {} // { [nick]: { delta, reason } }
};


function getCurrentQuestion() {
  return questions[game.round] || null;
}

function normalizeBet(betLabel){
		if (betLabel.slice(0,4) === "val_")
			return betLabel.slice(4);
		if (betLabel === "too_high")
			return "Wszyscy za wysoko";
		return betLabel;
}


const maps = {
    1: [2],
    2: [3, 3],
	3: [3, 2, 3],
    4: [4, 3, 3, 4],
    5: [4, 3, 2, 3, 4],
    6: [5, 4, 3, 3, 4, 5],
    7: [5, 4, 3, 2, 3, 4, 5],
    8: [6, 5, 4, 3, 3, 4, 5, 6],
    9: [6, 5, 4, 3, 2, 3, 4, 5, 6],
    10: [7, 6, 5, 4, 3, 3, 4, 5, 6, 7],
    11: [7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7],
    12: [8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8],
    13: [8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8],
    14: [9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9],
    15: [9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9],
    16: [10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10],
    17: [10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    18: [11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    19: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    20: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    21: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    22: [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    23: [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    24: [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    25: [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    26: [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    27: [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    28: [16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    29: [16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    30: [17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  };
function getOddsMap(count) {
  // Prosty rozkład kursów Wits & Wagers dla posortowanych odpowiedzi
  if (maps[count]) return maps[count];
  // poprawic
  console.error('poprawic wyscie poza zakres');
  return Array.from({ length: count }, (_, i) => {
    const mid = Math.floor(count / 2);
    return Math.min(6, 2 + Math.abs(i - mid));
  });
}

function buildSortedSlots() {
  const byValue = new Map();
  for (const [nick, p] of Object.entries(game.players)) {
    if (p.answer !== null && !Number.isNaN(Number(p.answer))) {
      const val = Number(p.answer);
      if (!byValue.has(val)) byValue.set(val, []);
      byValue.get(val).push(nick);
    }
  }
  const sortedValues = Array.from(byValue.keys()).sort((a, b) => b - a);
  const oddsArr = getOddsMap(sortedValues.length);

  const slots = sortedValues.map((val, idx) => ({
    id: `val_${val}`,
    label: String(val),
    value: val,
    odds: oddsArr[idx] || 2,
    players: byValue.get(val)
  }));

  // Pole "Wszyscy za wysoko"
  slots.push({
    id: 'too_high',
    label: 'Wszyscy za wysoko',
    value: -Infinity,
    odds: Math.max(6, oddsArr[0] + 1),
    players: []
  });

  return slots;
}

function resolveRound() {
  const q = getCurrentQuestion();
  if (!q) return;

  const target = Number(q.answer);
  const validSlots = game.sortedSlots.filter(s => s.id !== 'too_high' && s.value <= target);

  if (validSlots.length === 0) {
    game.winningSlotId = 'too_high';
  } else {
    // Najbliższa nieprzekraczająca (ostatnia z posortowanych <= target)
    game.winningSlotId = validSlots[0].id;
  }

  const winningSlot = game.sortedSlots.find(s => s.id === game.winningSlotId);
  game.lastRoundChanges = {};

  for (const [nick, p] of Object.entries(game.players)) {
    let delta = 0;
    const notes = [];

    // Bonus za trafną/najbliższą odpowiedź (opcjonalnie 3 pkt)
    if (winningSlot && winningSlot.id !== 'too_high' && winningSlot.players.includes(nick)) {
      delta += 3;
      notes.push('+3 za najlepszą odpowiedź');
    }

    // Rozliczenie zakładu
    if (p.bet && p.bet.slotId) {
      const stake = Math.max(0, Number(p.bet.extraChips || 0));
      const baseChip = 1; // 1 darmowy żeton na rundę
      if (p.bet.slotId === game.winningSlotId) {
        const win = (baseChip + stake) * winningSlot.odds;
        delta += win;
        notes.push(`+${win} za zakład (${winningSlot.odds}:1)`);
      } else {
        if (stake > 0) {
          delta -= stake;
          notes.push(`-${stake} utracone dodatkowe żetony`);
        } else {
          notes.push('0 za zakład');
        }
      }
    } else {
      notes.push('brak zakładu');
    }

    p.score += delta;
    game.lastRoundChanges[nick] = { delta, reason: notes.join(', ') };
  }
}

function renderPage(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 960px; margin: 24px auto; padding: 0 16px; background: #0f172a; color: #f8fafc; }
	.host-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
	.qr-box { background: #ffffff; color: #0f172a; padding: 8px; border-radius: 10px; text-align: center; flex-shrink: 0; width: 132px; }
	.qr-box img { display: block; width: 116px; height: 116px; margin: 0 auto; }
	.qr-caption { font-size: 11px; line-height: 1.25; margin-top: 6px; word-break: break-all; font-weight: 600; }    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
    .two-col .card { margin-bottom: 0; }
    @media (max-width: 760px) { .two-col { grid-template-columns: 1fr; } }
    h1, h2, h3 { margin-top: 0; }
    button, input, select { font-size: 16px; padding: 10px 14px; border-radius: 8px; border: 1px solid #475569; }
    input, select { background: #0f172a; color: #f8fafc; }
    button { background: #3b82f6; color: white; border: none; cursor: pointer; font-weight: 600; }
    button:hover { background: #2563eb; }
    button.secondary { background: #475569; }
    button.danger { background: #dc2626; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border-bottom: 1px solid #334155; padding: 10px; text-align: left; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 13px; background: #334155; }
    .win { background: #14532d !important; }
    .row-actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .muted { color: #94a3b8; }
    .big { font-size: 24px; font-weight: 700; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

// ==================== WIDOK GRACZA (/) ====================
app.get('/', (req, res) => {
  const nick = req.cookies.ww_nick;
  if (!nick || !game.players[nick]) {
    return res.send(renderPage('Wits & Wagers - Dołącz', `
      <div class="card">
        <h1>🎲 Wits & Wagers</h1>
        <p class="muted">Podaj swój nick, aby dołączyć do gry (zapisywany w cookie).</p>
        <form method="POST" action="/join">
          <input type="text" name="nick" placeholder="Twój nick" required maxlength="24" />
          <button type="submit">Wejdź do gry</button>
        </form>
      </div>
    `));
  }

  const player = game.players[nick];
  const q = getCurrentQuestion();

  if (game.phase === 'finished' || !q) {
    return res.send(renderPage('Koniec gry', `
      <div class="card">
        <h1>🏁 Koniec gry!</h1>
        <p class="big">Twój wynik (${nick}): ${player.score} pkt</p>
        <a href="/"><button type="button" class="secondary">Odśwież</button></a>
      </div>
    `));
  }

  let content = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span class="badge">Gracz: ${nick} | Wynik: <b>${player.score} pkt</b></span>
        <span class="badge">Pytanie ${game.round + 1} / ${questions.length}</span>
      </div>
      <h2 style="margin-top:16px;">${q.question}</h2>
      ${q.unit ? `<p class="muted">Jednostka: ${q.unit}</p>` : ''}
    </div>
  `;

  if (game.phase === 'answering') {
    if (player.answer === null) {
      content += `
        <div class="card">
          <h3>Twoja odpowiedź liczbowa</h3>
          <form method="POST" action="/answer">
            <input type="number" step="any" name="answer" placeholder="Wpisz liczbę" required />
            <button type="submit">Wyślij odpowiedź</button>
          </form>
        </div>
      `;
    } else {
      content += `
        <div class="card">
          <h3>✅ Odpowiedź wysłana: ${player.answer}</h3>
          <p class="muted">Czekamy na pozostałych graczy i przejście hosta do fazy obstawiania.</p>
          <a href="/"><button class="secondary type="button">Odśwież stronę</button></a>
        </div>
      `;
    }
  } else if (game.phase === 'betting') {
	    const options = game.sortedSlots.map(s => `
			<label style="display:block; padding:10px; border:1px solid #334155; border-radius:8px; margin-bottom:8px; cursor:pointer;">
			  <input type="radio" name="slotId" value="${s.id}" required />
			  <b>${s.label}</b> — kurs <span class="badge">${s.odds}:1</span>
			  ${s.players.length ? `<span class="muted">(odp: ${s.players.join(', ')})</span>` : ''}
			</label>
	    `).join('');
		if (!player.bet) {
		  content += `
			<div class="card">
			  <h3>💰 Faza obstawiania</h3>
			  <p class="muted">Masz 1 darmowy żeton na tę rundę. Możesz dołożyć dodatkowe żetony ze swojego wyniku (obecnie: ${player.score} pkt).</p>
			  <form method="POST" action="/bet">
				${options}
				<div style="margin-top:12px;">
				  <label>Dodatkowe żetony (0–${Math.max(0, player.score)}): </label>
				  <input type="number" name="extraChips" min="0" max="${Math.max(0, player.score)}" value="0" required />
				</div>
				<button type="submit" style="margin-top:12px;">Postaw zakład</button>
			  </form>
			</div>
		  `;
		} else {
		  const chosen = game.sortedSlots.find(s => s.id === player.bet.slotId);
		  content += `
			<div class="card">
			  <h3>✅ Zakład przyjęty</h3>
			  <p>Postawiłeś na: <b>${chosen ? chosen.label : player.bet.slotId}</b> (+${player.bet.extraChips} dod. żetonów).</p>
			  <p class="muted">Czekamy, aż host zakończy obstawianie.</p>
			  <form method="POST" action="/bet">
				${options}
				<div style="margin-top:12px;">
				  <label>Dodatkowe żetony (0–${Math.max(0, player.score)}): </label>
				  <input type="number" name="extraChips" min="0" max="${Math.max(0, player.score)}" value="0" required />
				</div>
				<a href="/"><button class="secondary" type="button">Odśwież stronę</button></a>
				<button type="submit" style="margin-top:12px;">Zmień zakład</button>
			  </form>
			</div>
		  `;
		}
  } else if (game.phase === 'results') {
    const change = game.lastRoundChanges[nick] || { delta: 0, reason: '' };
    const sign = change.delta > 0 ? '+' : '';
    content += `
      <div class="card">
        <h3>📊 Wyniki rundy</h3>
        <p>Poprawna odpowiedź: <b>${q.answer} ${q.unit || ''}</b></p>
        <p class="big">Zmiana w tej rundzie: ${sign}${change.delta} pkt</p>
        <p class="muted">${change.reason}</p>
        <p>Twój łączny wynik: <b>${player.score} pkt</b></p>
        <a href="/"><button class="secondary" type="button">Odśwież (czekaj na kolejne pytanie)</button></a>
      </div>
    `;
  }

  res.send(renderPage('Wits & Wagers - Gracz', content));
});

app.post('/join', (req, res) => {
      const nick = (req.body.nick || '').trim();
	  if (!nick) return res.redirect('/');
	  if (!game.players[nick]) {
		if(Object.keys(game.players).length >= Object.keys(maps).length) {
			console.error('zwrot dla zbyt duzej liczby uczestnikow');
			return res.status(403).send(renderPage('Limit graczy', `
			  <div class="card">
				<h1>🚫 Pokój pełny</h1>
				<p class="muted">W grze jest już maksymalnie ${Object.keys(maps).length} graczy.</p>
				<a href="/"><button type="button" class="secondary">Wróć</button></a>
			  </div>
			`));
    	}
	
		game.players[nick] = { score: 10, answer: null, bet: null };
	  }
	  res.cookie('ww_nick', nick, { maxAge: 24 * 60 * 60 * 1000 });
	  res.redirect('/');
});

app.post('/answer', (req, res) => {
  const nick = req.cookies.ww_nick;
  if (nick && game.players[nick] && game.phase === 'answering') {
    const val = Number(req.body.answer);
    if (!Number.isNaN(val)) {
      game.players[nick].answer = val;
    }
  }
  res.redirect('/');
});

app.post('/bet', (req, res) => {
  const nick = req.cookies.ww_nick;
  if (nick && game.players[nick] && game.phase === 'betting') {
    const p = game.players[nick];
    const slotId = req.body.slotId;
    const isValidSlot = game.sortedSlots.some(s => s.id === slotId);

    if (!isValidSlot) {
      game.errorByNick = game.errorByNick || {};
      game.errorByNick[nick] = 'Wybrana odpowiedź nie znajduje się wśród zgłoszonych w tej rundzie.';
      return res.status(400).redirect('/');
    }

    const extraChips = Math.min(Math.max(0, Number(req.body.extraChips || 0)), Math.max(0, p.score));
    p.bet = { slotId, extraChips };
  }
  res.redirect('/');
});

function prepareRows(phase, playersList, game) {
	return playersList.map(([nick, p]) => {
    const change = game.phase === 'results' && game.lastRoundChanges[nick]
      ? `(${game.lastRoundChanges[nick].delta >= 0 ? '+' : ''}${game.lastRoundChanges[nick].delta})`
      : '';
    return `
      <tr>
        <td><b>${nick}</b></td>
        <td>${p.score} pkt ${change}</td>
        <td>${p.answer === null ? '⏳ brak' : `✅ `}${p.answer !== null && phase==="answering" ? 'jest' : ""}${p.answer !== null && phase!=="answering" ? p.answer : ""}</td>
        <td>${p.bet ? `💰 (1+${p.bet.extraChips}) na ${normalizeBet(p.bet.slotId)}` : '—'}</td>
      </tr>
    `;
  }).join('');
}


// ==================== WIDOK HOSTA (/host) ====================
app.get('/host', (req, res) => {
  const q = getCurrentQuestion();
  const playersList = Object.entries(game.players).sort((a, b) => b[1].score - a[1].score);
  const playerRows = prepareRows(game.phase, playersList, game);

  let boardHtml = '';
  if (game.phase === 'betting') {
	const answerRows = game.sortedSlots.map(s => `
      <tr>
        <td><b>${s.label}</b></td>
        <td>${s.odds}:1</td>
        <td>${s.players.join(', ') || '—'}</td>
      </tr>
    `).join('');

    const slotLabelById = new Map(game.sortedSlots.map(s => [s.id, s.label]));
    const betRows = playersList.map(([nick, p]) => {
      if (!p.bet) {
        return `<tr><td><b>${nick}</b></td><td class="muted">⏳ brak zakładu</td></tr>`;
      }
      const label = slotLabelById.get(p.bet.slotId) || p.bet.slotId;
	  return `<tr><td><b>${nick}</b></td><td>💰 <b>(1+${p.bet.extraChips}) na ${label}</b></td></tr>`;
    }).join('');

    boardHtml = `
      <div class="two-col">
        <div class="card">
          <h3>Odpowiedzi (posortowane)</h3>
          <table>
            <thead><tr><th>Pole</th><th>Kurs</th><th>Autorzy</th></tr></thead>
            <tbody>${answerRows}</tbody>
          </table>
        </div>
        <div class="card">
          <h3>Zakłady graczy</h3>
          <table>
            <thead><tr><th>Gracz</th><th>Zakład</th></tr></thead>
            <tbody>${betRows || '<tr><td colspan="2" class="muted">Brak graczy</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `;
  } else if (game.phase === 'results') {
    const rows = game.sortedSlots.map(s => `
      <tr class="${s.id === game.winningSlotId ? 'win' : ''}">
        <td><b>${s.label}</b> ${s.id === game.winningSlotId ? '🏆' : ''}</td>
        <td>${s.odds}:1</td>
        <td>${s.players.join(', ') || '—'}</td>
      </tr>
    `).join('');
    boardHtml = `
      <div class="card">
        <h3>Posortowana plansza obstawiania</h3>
        <table>
          <thead><tr><th>Pole</th><th>Kurs</th><th>Gracze</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  let controls = '';
  if (game.phase === 'answering') {
    controls = `<form method="POST" action="/host/end-answering"><button type="submit">Zakończ odpowiedzi (pokaż planszę obstawiania)</button></form>`;
  } else if (game.phase === 'betting') {
    controls = `<form method="POST" action="/host/end-betting"><button type="submit">Zakończ obstawianie (pokaż wyniki)</button></form>`;
  } else if (game.phase === 'results') {
    controls = `<form method="POST" action="/host/next-question"><button type="submit">Następne pytanie</button></form>`;
  } else {
    controls = `<p class="big">Gra zakończona!</p>`;
  }

  let body = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h1>🎛️ Panel Hosta</h1>
        <span class="badge">Faza: <b>${phaseNames[game.phase]}</b> | Pytanie ${Math.min(game.round + 1, questions.length)}/${questions.length}</span>
		  <a class="qr-box" href="${GAME_URL}" target="_blank" rel="noopener noreferrer" title="Otwórz link dla graczy">
			  <img src="${qrUrl}" alt="QR kod - link do gry ${GAME_URL}" />
		  </a>
      </div>
      ${q ? `<h2>${q.question}</h2><p class="muted">Poprawna odpowiedź: ${game.phase === 'results' ? `<b>${q.answer} ${q.unit || ''}</b>` : 'ukryta do wyników'}</p>` : '<h2>Koniec pytań</h2>'}
      <div class="row-actions" style="margin-top:16px;">
        <a href="/host"><button type="button" class="secondary">Odśwież ekran</button></a>
        ${controls}
        <form method="POST" action="/host/reset" onsubmit="return confirm('Zresetować całą grę?');"><button type="submit" class="danger">Reset gry</button></form>
      </div>
	  
    </div>

    ${boardHtml}
	`;
	if (game.phase !== 'betting') {
	
		body = body.concat(`
		<div class="card">
		  <h3>Gracze (${playersList.length})</h3>
		  <table>
			<thead><tr><th>Nick</th><th>Wynik</th><th>Odpowiedź</th><th>Zakład</th></tr></thead>
			<tbody>${playerRows || '<tr><td colspan="4" class="muted">Brak graczy</td></tr>'}</tbody>
		  </table>
		</div>
	  `);
	}
  res.send(renderPage('Wits & Wagers - Host', body));
});

app.post('/host/end-answering', (req, res) => {
  if (game.phase === 'answering') {
    game.sortedSlots = buildSortedSlots();
    game.phase = 'betting';
  }
  res.redirect('/host');
});

app.post('/host/end-betting', (req, res) => {
  if (game.phase === 'betting') {
    resolveRound();
    game.phase = 'results';
  }
  res.redirect('/host');
});

app.post('/host/next-question', (req, res) => {
  if (game.phase === 'results') {
    game.round += 1;
    game.sortedSlots = [];
    game.winningSlotId = null;
    game.lastRoundChanges = {};
    for (const p of Object.values(game.players)) {
      p.answer = null;
      p.bet = null;
    }
    game.phase = game.round < questions.length ? 'answering' : 'finished';
  }
  res.redirect('/host');
});

app.post('/host/reset', (req, res) => {
  game.phase = 'answering';
  game.round = 0;
  game.players = {};
  game.sortedSlots = [];
  game.winningSlotId = null;
  game.lastRoundChanges = {};
  res.redirect('/host');
});

app.listen(PORT, () => {
  console.log(`Wits & Wagers działa na http://localhost:${PORT}`);
  console.log(`Gracze: http://localhost:${PORT}/`);
  console.log(`Host:   http://localhost:${PORT}/host`);
});