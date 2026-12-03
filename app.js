const requiredKeysInput = document.getElementById("required-keys");
const optStrictJson = document.getElementById("opt-strict-json");
const optCheckTypes = document.getElementById("opt-check-types");
const baselineInput = document.getElementById("baseline-input");
const candidateInput = document.getElementById("candidate-input");
const scoreValue = document.getElementById("score-value");
const statusPill = document.getElementById("status-pill");
const checksList = document.getElementById("checks-list");
const btnJsonDrift = document.getElementById("btn-json-drift");
const btnCleanPass = document.getElementById("btn-clean-pass");
const btnClear = document.getElementById("btn-clear");

const BASELINE_DEMO = `{
  "product": "ReplyTide Pro",
  "price": 49,
  "currency": "USD",
  "confidence": 0.94
}`;

const DRIFT_DEMO = `Here is the extracted JSON:
\`\`\`json
{
  "product": "ReplyTide Pro",
  "price": "$49",
  "currency": "USD"
}
\`\`\``;

const CLEAN_DEMO = `{
  "product": "ReplyTide Pro",
  "price": 49,
  "currency": "USD",
  "confidence": 0.92
}`;

function tryParseJson(raw) {
  const trimmed = raw.trim();
  const hasFences = /```/.test(trimmed);
  try {
    return { ok: true, data: JSON.parse(trimmed), hasFences, extracted: false };
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return { ok: true, data: JSON.parse(match[0]), hasFences, extracted: true };
      } catch {
        return { ok: false, data: null, hasFences, extracted: false };
      }
    }
    return { ok: false, data: null, hasFences, extracted: false };
  }
}

function wordCount(str) {
  return (str.trim().match(/\S+/g) || []).length;
}

function evaluate() {
  const baseRaw = baselineInput.value;
  const candRaw = candidateInput.value;
  const checks = [];
  let score = 100;

  if (!baseRaw.trim() || !candRaw.trim()) {
    checks.push({
      level: "warn",
      title: "Waiting for both outputs",
      detail: "Paste a baseline output and a new checkpoint output to compare.",
    });
    return { score: 0, checks };
  }

  const baseParsed = tryParseJson(baseRaw);
  const candParsed = tryParseJson(candRaw);

  // 1. Strict JSON & markdown wrapper check
  if (candParsed.hasFences && optStrictJson.checked) {
    checks.push({
      level: "fail",
      title: "Markdown code fences / wrapper text detected",
      detail: "Candidate wrapped JSON in ``` fences or conversational text, which breaks strict JSON.parse().",
    });
    score -= 30;
  } else if (!candParsed.ok) {
    checks.push({
      level: "fail",
      title: "Candidate is not valid JSON",
      detail: "JSON.parse() failed on the new checkpoint output.",
    });
    score -= 40;
  } else {
    checks.push({
      level: "pass",
      title: "Clean JSON syntax",
      detail: "Candidate parses cleanly without markdown wrappers.",
    });
  }

  // 2. Required keys check
  const reqKeys = requiredKeysInput.value
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  if (candParsed.ok && reqKeys.length > 0) {
    const missing = reqKeys.filter((k) => !(k in candParsed.data));
    if (missing.length > 0) {
      checks.push({
        level: "fail",
        title: `Missing required keys: ${missing.join(", ")}`,
        detail: "Downstream code reading these fields will receive undefined.",
      });
      score -= 30;
    } else {
      checks.push({
        level: "pass",
        title: `All ${reqKeys.length} required keys present`,
        detail: reqKeys.join(", "),
      });
    }
  }

  // 3. Value type drift check
  if (optCheckTypes.checked && baseParsed.ok && candParsed.ok) {
    const typeDiffs = [];
    for (const key of Object.keys(baseParsed.data)) {
      if (key in candParsed.data) {
        const t1 = typeof baseParsed.data[key];
        const t2 = typeof candParsed.data[key];
        if (t1 !== t2) {
          typeDiffs.push(`${key}: ${t1} → ${t2}`);
        }
      }
    }
    if (typeDiffs.length > 0) {
      checks.push({
        level: "fail",
        title: `Type drift detected (${typeDiffs.join(", ")})`,
        detail: "Numeric/boolean fields turned into strings or vice versa.",
      });
      score -= 25;
    } else {
      checks.push({
        level: "pass",
        title: "Value types match baseline",
        detail: "No number/string/boolean schema drift.",
      });
    }
  }

  // 4. Length / verbosity drift
  const w1 = wordCount(baseRaw);
  const w2 = wordCount(candRaw);
  const pctDiff = w1 > 0 ? Math.round(((w2 - w1) / w1) * 100) : 0;
  if (Math.abs(pctDiff) > 40) {
    checks.push({
      level: "warn",
      title: `Verbosity drift (${pctDiff > 0 ? "+" : ""}${pctDiff}% words)`,
      detail: `Baseline had ${w1} words; candidate has ${w2} words.`,
    });
    score -= 10;
  } else {
    checks.push({
      level: "pass",
      title: `Length within normal range (${w1} → ${w2} words)`,
      detail: "No major verbosity spike or truncation.",
    });
  }

  score = Math.max(0, Math.min(100, score));
  return { score, checks };
}

function render() {
  const { score, checks } = evaluate();
  scoreValue.textContent = String(score);
  statusPill.className = "status-pill";
  if (score >= 85) {
    statusPill.textContent = "NO DRIFT";
    statusPill.classList.add("status-pass");
  } else if (score >= 60) {
    statusPill.textContent = "MINOR DRIFT";
    statusPill.classList.add("status-warn");
  } else {
    statusPill.textContent = "DRIFT DETECTED";
    statusPill.classList.add("status-fail");
  }

  checksList.innerHTML = "";
  for (const item of checks) {
    const li = document.createElement("li");
    li.className = "check-item";
    li.innerHTML = `
      <span class="check-dot dot-${item.level}"></span>
      <div>
        <div class="check-title"></div>
        <div class="check-detail"></div>
      </div>
    `;
    li.querySelector(".check-title").textContent = item.title;
    li.querySelector(".check-detail").textContent = item.detail;
    checksList.appendChild(li);
  }
}

[requiredKeysInput, optStrictJson, optCheckTypes, baselineInput, candidateInput].forEach((el) => {
  el.addEventListener("input", render);
  el.addEventListener("change", render);
});

btnJsonDrift.addEventListener("click", () => {
  requiredKeysInput.value = "product, price, currency, confidence";
  baselineInput.value = BASELINE_DEMO;
  candidateInput.value = DRIFT_DEMO;
  render();
});

btnCleanPass.addEventListener("click", () => {
  requiredKeysInput.value = "product, price, currency, confidence";
  baselineInput.value = BASELINE_DEMO;
  candidateInput.value = CLEAN_DEMO;
  render();
});

btnClear.addEventListener("click", () => {
  baselineInput.value = "";
  candidateInput.value = "";
  render();
});

baselineInput.value = BASELINE_DEMO;
candidateInput.value = DRIFT_DEMO;
render();
