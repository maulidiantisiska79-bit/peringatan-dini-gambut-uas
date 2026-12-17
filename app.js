const VARIABLES = ["Water Table", "Soil Moisture", "Rainfall", "Temperature"];
const HORIZON = 4;
const LOOKBACK_N = 14;

const RISK_RULES = [
  {
    level: "Ekstrem",
    action: "Terbitkan status siaga darurat, kerahkan tim siaga penuh, dan koordinasikan operasi penanggulangan bersama BPBD."
  },
  {
    level: "Tinggi",
    action: "Tingkatkan frekuensi patroli darat/udara, periksa sekat kanal, dan siagakan pompa serta peralatan pemadaman."
  },
  {
    level: "Sedang",
    action: "Lakukan pemantauan harian intensif, pantau curah hujan lokal, dan pastikan kesiapan posko serta sekat air."
  },
  {
    level: "Rendah",
    action: "Jalankan pemantauan sensor rutin dan pemeliharaan berkala infrastruktur tata air lahan gambut."
  }
];

let rawRows = [];
let imputedByVar = {};
let evalResults = [];
let mainChart = null;

function parseDecimalComma(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  if (trimmed === "" || trimmed.toLowerCase() === "na" || trimmed.toLowerCase() === "nan") {
    return null;
  }
  const num = Number(trimmed.replace(",", "."));
  return Number.isFinite(num) ? num : null;
}

function splitCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = splitCSVLine(lines[0]).map((h) => h.replace(/^"|"$/g, "").trim());
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const parts = splitCSVLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => {
      const rawVal = (parts[idx] ?? "").replace(/^"|"$/g, "").trim();
      if (h === "day-") {
        row.day = Number(rawVal) || i;
      } else {
        row[h] = parseDecimalComma(rawVal);
      }
    });
    rows.push(row);
  }
  return rows;
}

// W2 Metode 1: Interpolasi Linier
function imputeLinear(arr) {
  const out = [...arr];
  const n = out.length;
  const validIndices = [];
  for (let i = 0; i < n; i++) {
    if (out[i] !== null && Number.isFinite(out[i])) validIndices.push(i);
  }
  if (validIndices.length === 0) return out.map(() => 0);

  for (let i = 0; i < n; i++) {
    if (out[i] !== null && Number.isFinite(out[i])) continue;

    let leftIdx = -1;
    let rightIdx = -1;
    for (const idx of validIndices) {
      if (idx < i) leftIdx = idx;
      if (idx > i && rightIdx === -1) {
        rightIdx = idx;
        break;
      }
    }

    if (leftIdx !== -1 && rightIdx !== -1) {
      const ratio = (i - leftIdx) / (rightIdx - leftIdx);
      out[i] = out[leftIdx] + ratio * (out[rightIdx] - out[leftIdx]);
    } else if (leftIdx !== -1) {
      out[i] = out[leftIdx];
    } else {
      out[i] = out[rightIdx];
    }
  }
  return out;
}

// W2 Metode 2: Rata-rata Bergerak (Moving Average window sekitar titik)
function imputeMovingAverage(arr, windowRadius = 3) {
  const out = [...arr];
  const fallback = imputeLinear(arr);
  const n = out.length;

  for (let i = 0; i < n; i++) {
    if (out[i] !== null && Number.isFinite(out[i])) continue;
    const neighbors = [];
    for (let k = i - windowRadius; k <= i + windowRadius; k++) {
      if (k >= 0 && k < n && k !== i && out[k] !== null && Number.isFinite(out[k])) {
        neighbors.push(out[k]);
      }
    }
    if (neighbors.length > 0) {
      const sum = neighbors.reduce((acc, v) => acc + v, 0);
      out[i] = sum / neighbors.length;
    } else {
      out[i] = fallback[i];
    }
  }
  return out;
}

function runImputationMethod(arr, method) {
  if (method === "moving") return imputeMovingAverage(arr, 3);
  return imputeLinear(arr);
}

// W3: Pilih ~10% indeks acak yang sama untuk perbandingan adil antar metode
function createHiddenSet(arr) {
  const validPositions = [];
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] !== null && Number.isFinite(arr[i])) validPositions.push(i);
  }
  const hideCount = Math.max(1, Math.round(validPositions.length * 0.1));
  const shuffled = [...validPositions].sort(() => Math.random() - 0.5);
  return new Set(shuffled.slice(0, hideCount));
}

function evaluateWithHiddenSet(arr, hiddenSet, method) {
  const masked = arr.map((val, idx) => (hiddenSet.has(idx) ? null : val));
  const predictedFull = runImputationMethod(masked, method);

  let sumSqErr = 0;
  let sumAbsPctErr = 0;
  let mapeCount = 0;

  hiddenSet.forEach((idx) => {
    const actual = arr[idx];
    const pred = predictedFull[idx];
    const err = actual - pred;
    sumSqErr += err * err;
    if (Math.abs(actual) > 1e-9) {
      sumAbsPctErr += Math.abs(err / actual) * 100;
      mapeCount++;
    }
  });

  const rmse = Math.sqrt(sumSqErr / hiddenSet.size);
  const mape = mapeCount > 0 ? sumAbsPctErr / mapeCount : null;

  return { n: hiddenSet.size, rmse, mape };
}

// W4: Proyeksi h=4 langkah ke depan memakai regresi linier N titik terakhir
function forecastLinearRegression(series, h = HORIZON, nLast = LOOKBACK_N) {
  const slice = series.slice(-nLast);
  const n = slice.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += slice[i];
    sumXY += i * slice[i];
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const forecasts = [];
  for (let step = 1; step <= h; step++) {
    const xFuture = n - 1 + step;
    forecasts.push(intercept + slope * xFuture);
  }
  return forecasts;
}

// W5: Klasifikasi 4 kelas risiko berbasis ambang muka air tanah -0,4 m + SM & Rf
function classifyRisk(wt, sm = 50, rf = 0) {
  if (wt <= -0.8 || (wt <= -0.65 && sm < 30 && rf === 0)) {
    return "Ekstrem";
  }
  if (wt <= -0.6 || (wt <= -0.4 && sm < 35)) {
    return "Tinggi";
  }
  if (wt <= -0.4) {
    return "Sedang";
  }
  return "Rendah";
}

function getActionByLevel(level) {
  const found = RISK_RULES.find((r) => r.level === level);
  return found ? found.action : RISK_RULES[3].action;
}

function levelRank(level) {
  const order = { Rendah: 1, Sedang: 2, Tinggi: 3, Ekstrem: 4 };
  return order[level] || 1;
}

function renderRulesTable() {
  const tbody = document.getElementById("rules-table-body");
  const rowsData = [
    {
      level: "Rendah",
      rule: "Water Table > -0,4 m (dan tidak memenuhi kriteria risiko lebih tinggi)",
      action: getActionByLevel("Rendah")
    },
    {
      level: "Sedang",
      rule: "-0,6 m < Water Table ≤ -0,4 m",
      action: getActionByLevel("Sedang")
    },
    {
      level: "Tinggi",
      rule: "-0,8 m < Water Table ≤ -0,6 m, ATAU (-0,6 m < Water Table ≤ -0,4 m dan Soil Moisture < 35)",
      action: getActionByLevel("Tinggi")
    },
    {
      level: "Ekstrem",
      rule: "Water Table ≤ -0,8 m, ATAU (Water Table ≤ -0,65 m, Soil Moisture < 30, dan Rainfall = 0)",
      action: getActionByLevel("Ekstrem")
    }
  ];

  tbody.innerHTML = rowsData
    .map(
      (r) => `
      <tr>
        <td><span class="badge level-${r.level}">${r.level}</span></td>
        <td>${r.rule}</td>
        <td>${r.action}</td>
      </tr>
    `
    )
    .join("");
}

function renderDataTable() {
  const tbody = document.getElementById("data-table-body");
  tbody.innerHTML = rawRows
    .map((r) => {
      const cells = VARIABLES.map((v) => {
        const val = r[v];
        if (val === null) return `<td class="missing-cell">Kosong</td>`;
        return `<td>${val.toFixed(4)}</td>`;
      }).join("");
      return `<tr><td>Hari ${r.day}</td>${cells}</tr>`;
    })
    .join("");
}

function computeAndRenderEvaluation() {
  evalResults = [];
  const tbody = document.getElementById("eval-table-body");
  let html = "";

  VARIABLES.forEach((v) => {
    const rawArr = rawRows.map((r) => r[v]);
    const hiddenSet = createHiddenSet(rawArr);
    const linRes = evaluateWithHiddenSet(rawArr, hiddenSet, "linear");
    const movRes = evaluateWithHiddenSet(rawArr, hiddenSet, "moving");

    const bestMethod = linRes.rmse <= movRes.rmse ? "linear" : "moving";
    evalResults.push({ variable: v, bestMethod, linRes, movRes });

    const fmtMape = (m) => (m === null ? "-" : m.toFixed(2) + "%");
    html += `
      <tr>
        <td>${v}</td>
        <td>Interpolasi Linier</td>
        <td>${linRes.n}</td>
        <td>${linRes.rmse.toFixed(4)}</td>
        <td>${fmtMape(linRes.mape)}</td>
        <td>${bestMethod === "linear" ? "<strong>Terbaik (RMSE terendah)</strong>" : "Pembanding"}</td>
      </tr>
      <tr>
        <td>${v}</td>
        <td>Rata-rata Bergerak (k=3)</td>
        <td>${movRes.n}</td>
        <td>${movRes.rmse.toFixed(4)}</td>
        <td>${fmtMape(movRes.mape)}</td>
        <td>${bestMethod === "moving" ? "<strong>Terbaik (RMSE terendah)</strong>" : "Pembanding"}</td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

function renderForecastAndBanner() {
  const wtSeries = imputedByVar["Water Table"].linear;
  const smSeries = imputedByVar["Soil Moisture"].linear;
  const rfSeries = imputedByVar["Rainfall"].linear;

  const lastSm = smSeries[smSeries.length - 1];
  const lastRf = rfSeries[rfSeries.length - 1];
  const lastDay = rawRows[rawRows.length - 1].day;

  const wtForecasts = forecastLinearRegression(wtSeries, HORIZON, LOOKBACK_N);
  const timelineEl = document.getElementById("forecast-timeline");
  document.getElementById("proj-method-label").textContent = `Metode: Regresi Linier (N = ${LOOKBACK_N} titik terakhir)`;
  document.getElementById("proj-rationale").textContent =
    `Alasan pemilihan: Regresi linier dari ${LOOKBACK_N} pengamatan terakhir mudah dibaca pengelola/BPBD untuk melihat kecenderungan naik-turun muka air tanah dalam jangka sangat pendek (4 hari) secara transparan.`;

  let highestLevel = "Rendah";
  const cardsHtml = wtForecasts
    .map((wtVal, idx) => {
      const step = idx + 1;
      const dayNum = lastDay + step;
      const level = classifyRisk(wtVal, lastSm, lastRf);
      if (levelRank(level) > levelRank(highestLevel)) {
        highestLevel = level;
      }
      return `
        <div class="step-card">
          <div class="step-header">
            <span class="step-day">h+${step} (Hari ke-${dayNum})</span>
            <span class="badge level-${level}">${level}</span>
          </div>
          <div class="step-wt">${wtVal.toFixed(3)} m</div>
          <div class="step-meta">Ambang kritis: -0,400 m</div>
          <p class="step-action"><strong>Tindakan:</strong> ${getActionByLevel(level)}</p>
        </div>
      `;
    })
    .join("");

  timelineEl.innerHTML = cardsHtml;

  const bannerEl = document.getElementById("alert-banner");
  const badgeEl = document.getElementById("alert-badge");
  const titleEl = document.getElementById("alert-title");
  const recEl = document.getElementById("alert-recommendation");

  bannerEl.className = `alert-banner level-${highestLevel}`;
  badgeEl.className = `badge level-${highestLevel}`;
  badgeEl.textContent = `RISIKO TERTINGGI: ${highestLevel.toUpperCase()}`;
  titleEl.textContent = `Status Peringatan 4 Langkah ke Depan: Level ${highestLevel}`;
  recEl.textContent = `Rekomendasi Utama: ${getActionByLevel(highestLevel)}`;
}

function renderMainChart() {
  const variable = document.getElementById("var-select").value;
  const method = document.getElementById("imp-select").value;
  const labels = rawRows.map((r) => `Hari ${r.day}`);
  const original = rawRows.map((r) => r[variable]);
  const imputed = imputedByVar[variable][method];

  const missingCount = original.filter((v) => v === null).length;
  document.getElementById("missing-summary").textContent =
    `Jumlah titik data hilang asli pada ${variable}: ${missingCount} dari ${original.length} hari.`;

  const missingMarkers = original.map((val, idx) => (val === null ? imputed[idx] : null));

  const ctx = document.getElementById("mainChart").getContext("2d");
  if (mainChart) mainChart.destroy();

  mainChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Data Asli",
          data: original,
          borderColor: "#14532d",
          backgroundColor: "#14532d",
          borderWidth: 2,
          pointRadius: 2,
          spanGaps: false
        },
        {
          label: method === "linear" ? "Hasil Imputasi (Linier)" : "Hasil Imputasi (Rata-rata Bergerak)",
          data: imputed,
          borderColor: "#2563eb",
          borderDash: [5, 5],
          borderWidth: 1.8,
          pointRadius: 0,
          spanGaps: true
        },
        {
          label: "Titik Data Hilang (Terimputasi)",
          data: missingMarkers,
          borderColor: "#dc2626",
          backgroundColor: "#dc2626",
          pointRadius: 6,
          pointHoverRadius: 8,
          showLine: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "top" }
      },
      scales: {
        x: { ticks: { maxTicksLimit: 12 } }
      }
    }
  });
}

async function init() {
  try {
    const response = await fetch("sabangau_sample.csv");
    if (!response.ok) {
      throw new Error(`Gagal memuat sabangau_sample.csv (HTTP ${response.status})`);
    }
    const csvText = await response.text();
    rawRows = parseCSV(csvText);

    VARIABLES.forEach((v) => {
      const arr = rawRows.map((r) => r[v]);
      imputedByVar[v] = {
        linear: imputeLinear(arr),
        moving: imputeMovingAverage(arr, 3)
      };
    });

    renderRulesTable();
    renderDataTable();
    computeAndRenderEvaluation();
    renderForecastAndBanner();
    renderMainChart();

    document.getElementById("var-select").addEventListener("change", renderMainChart);
    document.getElementById("imp-select").addEventListener("change", renderMainChart);
    document.getElementById("re-eval-btn").addEventListener("click", computeAndRenderEvaluation);
  } catch (err) {
    console.error(err);
    document.getElementById("alert-badge").textContent = "ERROR";
    document.getElementById("alert-title").textContent = "Gagal memuat dataset";
    document.getElementById("alert-recommendation").textContent =
      "Pastikan file sabangau_sample.csv berada satu folder dengan index.html dan dijalankan lewat Live Server atau Vercel.";
  }
}

init();