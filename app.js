const STORAGE_KEY = "piano-log-records-v1";
const form = document.querySelector("#practiceForm");
const dateInput = document.querySelector("#dateInput");
const pieceInput = document.querySelector("#pieceInput");
const minutesInput = document.querySelector("#minutesInput");
const tempoInput = document.querySelector("#tempoInput");
const noteInput = document.querySelector("#noteInput");
const nextInput = document.querySelector("#nextInput");
const todayButton = document.querySelector("#todayButton");
const sessionList = document.querySelector("#sessionList");
const sessionTemplate = document.querySelector("#sessionTemplate");
const weekMinutes = document.querySelector("#weekMinutes");
const streakDays = document.querySelector("#streakDays");
const totalSessions = document.querySelector("#totalSessions");
const weekChart = document.querySelector("#weekChart");
const weekRange = document.querySelector("#weekRange");
const pieceList = document.querySelector("#pieceList");
const sortSelect = document.querySelector("#sortSelect");
const searchInput = document.querySelector("#searchInput");
const exportButton = document.querySelector("#exportButton");
const importInput = document.querySelector("#importInput");

let records = loadRecords();

const dateFormatter = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
  weekday: "short",
});

const shortFormatter = new Intl.DateTimeFormat("ko-KR", {
  month: "numeric",
  day: "numeric",
});

function isoToday() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function toDate(isoDate) {
  return new Date(`${isoDate}T12:00:00`);
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function toIso(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function selectedFocus() {
  return Array.from(document.querySelectorAll("#focusChips input:checked")).map((input) => input.value);
}

function clearFocus() {
  document.querySelectorAll("#focusChips input").forEach((input) => {
    input.checked = false;
  });
}

function sortByNewest(a, b) {
  return `${b.date}-${b.createdAt}`.localeCompare(`${a.date}-${a.createdAt}`);
}

function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes}분`;
  const hours = Math.floor(minutes / 60);
  const left = minutes % 60;
  return left ? `${hours}시간 ${left}분` : `${hours}시간`;
}

function normalizeText(value) {
  return value.trim().replace(/\s+/g, " ");
}

function render() {
  const sorted = [...records].sort(sortByNewest);
  renderStats(sorted);
  renderWeek();
  renderPieces();
  renderSessions(sorted);
}

function renderStats(sorted) {
  const weekDays = recentDays(7).map((day) => day.iso);
  const weekTotal = records
    .filter((record) => weekDays.includes(record.date))
    .reduce((sum, record) => sum + record.minutes, 0);

  weekMinutes.textContent = formatMinutes(weekTotal);
  totalSessions.textContent = `${records.length}회`;
  streakDays.textContent = `${calculateStreak(sorted)}일`;
}

function recentDays(count) {
  const today = toDate(isoToday());
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(today, index - count + 1);
    return {
      date,
      iso: toIso(date),
      label: index === count - 1 ? "오늘" : new Intl.DateTimeFormat("ko-KR", { weekday: "short" }).format(date),
    };
  });
}

function renderWeek() {
  const days = recentDays(7);
  const minutesByDay = new Map(days.map((day) => [day.iso, 0]));

  records.forEach((record) => {
    if (minutesByDay.has(record.date)) {
      minutesByDay.set(record.date, minutesByDay.get(record.date) + record.minutes);
    }
  });

  const maxMinutes = Math.max(30, ...minutesByDay.values());
  weekChart.replaceChildren();
  weekRange.textContent = `${shortFormatter.format(days[0].date)} - ${shortFormatter.format(days.at(-1).date)}`;

  days.forEach((day) => {
    const minutes = minutesByDay.get(day.iso);
    const item = document.createElement("div");
    item.className = "bar-day";
    item.innerHTML = `
      <div class="bar-track" title="${day.iso} ${minutes}분">
        <div class="bar-fill" style="height: ${Math.max(3, (minutes / maxMinutes) * 100)}%"></div>
      </div>
      <span class="bar-value">${minutes ? `${minutes}분` : "-"}</span>
      <span class="bar-label">${day.label}</span>
    `;
    weekChart.append(item);
  });
}

function calculateStreak(sorted) {
  if (!sorted.length) return 0;

  const practicedDays = new Set(sorted.map((record) => record.date));
  let cursor = toDate(isoToday());
  let streak = 0;

  while (practicedDays.has(toIso(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

function renderPieces() {
  const grouped = new Map();

  records.forEach((record) => {
    const key = record.piece.toLocaleLowerCase("ko-KR");
    const current = grouped.get(key) || {
      name: record.piece,
      minutes: 0,
      sessions: 0,
      lastDate: record.date,
      lastNext: "",
    };
    current.minutes += record.minutes;
    current.sessions += 1;
    if (record.date >= current.lastDate) {
      current.lastDate = record.date;
      current.lastNext = record.next || "";
    }
    grouped.set(key, current);
  });

  const pieces = Array.from(grouped.values());
  const maxMinutes = Math.max(1, ...pieces.map((piece) => piece.minutes));

  pieces.sort((a, b) => {
    if (sortSelect.value === "minutes") return b.minutes - a.minutes;
    if (sortSelect.value === "name") return a.name.localeCompare(b.name, "ko-KR");
    return b.lastDate.localeCompare(a.lastDate);
  });

  pieceList.replaceChildren();

  if (!pieces.length) {
    pieceList.append(emptyState("아직 곡별 기록이 없습니다."));
    return;
  }

  pieces.forEach((piece) => {
    const card = document.createElement("article");
    card.className = "piece-card";
    card.innerHTML = `
      <div class="piece-top">
        <div>
          <h3 class="piece-name">${escapeHtml(piece.name)}</h3>
          <p class="piece-meta">${piece.sessions}회 · ${formatMinutes(piece.minutes)} · 최근 ${dateFormatter.format(toDate(piece.lastDate))}</p>
        </div>
      </div>
      <div class="piece-progress" aria-hidden="true"><span style="width:${Math.max(7, (piece.minutes / maxMinutes) * 100)}%"></span></div>
      ${piece.lastNext ? `<p class="session-next">${escapeHtml(piece.lastNext)}</p>` : ""}
    `;
    pieceList.append(card);
  });
}

function renderSessions(sorted) {
  const query = searchInput.value.trim().toLocaleLowerCase("ko-KR");
  const filtered = sorted.filter((record) => {
    const body = [record.piece, record.note, record.next, ...(record.focus || [])].join(" ").toLocaleLowerCase("ko-KR");
    return body.includes(query);
  });

  sessionList.replaceChildren();

  if (!filtered.length) {
    sessionList.append(emptyState(query ? "검색 결과가 없습니다." : "첫 연습을 저장해보세요."));
    return;
  }

  filtered.forEach((record) => {
    const node = sessionTemplate.content.firstElementChild.cloneNode(true);
    node.querySelector(".session-date").textContent = dateFormatter.format(toDate(record.date));
    node.querySelector("h3").textContent = record.piece;
    node.querySelector(".session-meta").append(...sessionTags(record));

    const note = node.querySelector(".session-note");
    note.textContent = record.note || "";
    note.hidden = !record.note;

    const next = node.querySelector(".session-next");
    next.textContent = record.next ? `다음: ${record.next}` : "";
    next.hidden = !record.next;

    node.querySelector("button").addEventListener("click", () => {
      records = records.filter((item) => item.id !== record.id);
      saveRecords();
      render();
    });

    sessionList.append(node);
  });
}

function sessionTags(record) {
  const tags = [
    tag(formatMinutes(record.minutes), "time"),
    record.tempo ? tag(`${record.tempo} BPM`, "tempo") : null,
    ...(record.focus || []).map((focus) => tag(focus)),
  ].filter(Boolean);
  return tags;
}

function tag(text, variant = "") {
  const span = document.createElement("span");
  span.className = `tag ${variant}`.trim();
  span.textContent = text;
  return span;
}

function emptyState(text) {
  const div = document.createElement("div");
  div.className = "empty-state";
  div.textContent = text;
  return div;
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const piece = normalizeText(pieceInput.value);

  if (!piece) {
    pieceInput.value = "";
    pieceInput.focus();
    return;
  }

  const record = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    date: dateInput.value,
    piece,
    minutes: Number(minutesInput.value),
    tempo: tempoInput.value ? Number(tempoInput.value) : null,
    focus: selectedFocus(),
    note: noteInput.value.trim(),
    next: normalizeText(nextInput.value),
  };

  records = [record, ...records];
  saveRecords();
  form.reset();
  clearFocus();
  dateInput.value = isoToday();
  minutesInput.value = 30;
  pieceInput.focus();
  render();
});

todayButton.addEventListener("click", () => {
  dateInput.value = isoToday();
});

sortSelect.addEventListener("change", renderPieces);
searchInput.addEventListener("input", () => renderSessions([...records].sort(sortByNewest)));

exportButton.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `piano-log-${isoToday()}.json`;
  link.click();
  URL.revokeObjectURL(url);
});

importInput.addEventListener("change", async () => {
  const file = importInput.files?.[0];
  if (!file) return;

  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported)) throw new Error("Invalid file");
    records = imported
      .filter((item) => item.date && item.piece && Number.isFinite(Number(item.minutes)))
      .map((item) => ({
        id: item.id || crypto.randomUUID(),
        createdAt: item.createdAt || new Date().toISOString(),
        date: item.date,
        piece: String(item.piece),
        minutes: Number(item.minutes),
        tempo: item.tempo ? Number(item.tempo) : null,
        focus: Array.isArray(item.focus) ? item.focus.map(String) : [],
        note: item.note ? String(item.note) : "",
        next: item.next ? String(item.next) : "",
      }));
    saveRecords();
    render();
  } catch {
    alert("가져올 수 없는 파일입니다.");
  } finally {
    importInput.value = "";
  }
});

dateInput.value = isoToday();
render();
