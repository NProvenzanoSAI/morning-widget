// Morning Brief widget for Scriptable (https://scriptable.app)
// Shows today's calendar, emails that need a reply and Slack messages waiting on you.
// Data comes from brief.json in your private GitHub repo, rebuilt every weekday at 6:00 AM ET.
//
// One-time setup: run this script once inside Scriptable. It asks for your GitHub token
// and saves it in the iPhone Keychain (never in this file).

// ---- Settings -------------------------------------------------------------
const GITHUB_OWNER = "NProvenzanoSAI";
const GITHUB_REPO = "morning-widget";
const FILE_PATH = "brief.json";
const KEYCHAIN_KEY = "morning_widget_github_token";
// ---------------------------------------------------------------------------

const COLORS = {
  bg: Color.dynamic(new Color("#FFFFFF"), new Color("#1C1C1E")),
  text: Color.dynamic(new Color("#1C1C1E"), new Color("#F2F2F7")),
  muted: Color.dynamic(new Color("#6E6E73"), new Color("#98989D")),
  cal: new Color("#2F6FED"),
  mail: new Color("#D93025"),
  slack: new Color("#7A3E9D"),
  warn: new Color("#B26A00"),
};

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "morning-brief-cache.json");

async function getToken() {
  if (Keychain.contains(KEYCHAIN_KEY)) return Keychain.get(KEYCHAIN_KEY);
  if (config.runsInWidget) return null;
  const a = new Alert();
  a.title = "GitHub token";
  a.message = "Paste a fine-grained token with read-only Contents access to " + GITHUB_REPO + ".";
  a.addSecureTextField("github_pat_...");
  a.addAction("Save");
  a.addCancelAction("Cancel");
  if ((await a.present()) === -1) return null;
  const t = a.textFieldValue(0).replace(/\s+/g, "");
  if (t) Keychain.set(KEYCHAIN_KEY, t);
  return t || null;
}

async function loadBrief() {
  const token = await getToken();
  if (token) {
    try {
      const req = new Request(
        `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${FILE_PATH}`
      );
      req.headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github.raw+json",
        "X-GitHub-Api-Version": "2022-11-28",
      };
      req.timeoutInterval = 15;
      const text = await req.loadString();
      const status = req.response && req.response.statusCode;
      if (status === 200) {
        const data = JSON.parse(text);
        fm.writeString(cachePath, text);
        return { data, stale: false };
      }
      if (status === 401 || status === 404) {
        // Run from the app: offer to replace a bad token, then try again.
        if (!config.runsInWidget) {
          const a = new Alert();
          a.title = `GitHub said ${status}`;
          a.message = status === 401
            ? "The saved token was rejected (mistyped, expired or deleted). Paste a new one?"
            : "The token works but can't see the repo. Give it Contents: Read-only on " + GITHUB_REPO + ". Paste a new one?";
          a.addAction("Replace token");
          a.addCancelAction("Cancel");
          if ((await a.present()) === 0) {
            Keychain.remove(KEYCHAIN_KEY);
            return loadBrief();
          }
        }
        if (fm.fileExists(cachePath)) {
          return { data: JSON.parse(fm.readString(cachePath)), stale: true, error: "Token can't read the repo" };
        }
        return { data: null, error: "Token can't read the repo (" + status + ")" };
      }
    } catch (e) {
      // fall through to cache
    }
  }
  if (fm.fileExists(cachePath)) {
    return { data: JSON.parse(fm.readString(cachePath)), stale: true };
  }
  return { data: null, error: token ? "Couldn't load brief" : "Run in Scriptable to add token" };
}

// Today's date in New York, as YYYY-MM-DD
function etDateKey(d) {
  const p = new Date(d.toLocaleString("en-US", { timeZone: "America/New_York" }));
  return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, "0")}-${String(p.getDate()).padStart(2, "0")}`;
}

// Next 6:05 AM New York time (gives the 6:00 job a few minutes of slack)
function next605ET() {
  const now = new Date();
  const nyNow = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const offsetMs = now.getTime() - nyNow.getTime();
  const target = new Date(nyNow);
  target.setHours(6, 5, 0, 0);
  if (target <= nyNow) target.setDate(target.getDate() + 1);
  return new Date(target.getTime() + offsetMs);
}

function addHeader(w, data, stale) {
  const row = w.addStack();
  row.centerAlignContent();
  const t = row.addText("☀️ " + (data ? data.date_label : "Morning Brief"));
  t.font = Font.boldSystemFont(15);
  t.textColor = COLORS.text;
  row.addSpacer();
  if (stale) {
    const s = row.addText("not updated");
    s.font = Font.mediumSystemFont(10);
    s.textColor = COLORS.warn;
  }
}

function addSectionTitle(w, symbol, label, count, color) {
  const row = w.addStack();
  row.centerAlignContent();
  const img = row.addImage(SFSymbol.named(symbol).image);
  img.imageSize = new Size(12, 12);
  img.tintColor = color;
  row.addSpacer(4);
  const t = row.addText(`${label} · ${count}`);
  t.font = Font.semiboldSystemFont(12);
  t.textColor = color;
}

function addLine(w, left, right, size) {
  const row = w.addStack();
  row.spacing = 6;
  if (left) {
    const l = row.addText(left);
    l.font = Font.mediumMonospacedSystemFont(size - 1);
    l.textColor = COLORS.muted;
    l.lineLimit = 1;
  }
  const r = row.addText(right);
  r.font = Font.systemFont(size);
  r.textColor = COLORS.text;
  r.lineLimit = 1;
}

function shortTime(s) {
  return (s || "").replace(":00", "").replace(" AM", "a").replace(" PM", "p");
}

function upcoming(cal) {
  // Keep the whole day in the morning; it's a once-a-day snapshot.
  return cal || [];
}

function buildWidget(result) {
  const { data, stale, error } = result;
  const family = config.widgetFamily || "large";
  const w = new ListWidget();
  w.backgroundColor = COLORS.bg;
  w.setPadding(12, 14, 12, 14);

  if (family === "accessoryRectangular") {
    w.backgroundColor = undefined;
    const t = w.addText(data ? data.date_label : "Morning Brief");
    t.font = Font.boldSystemFont(12);
    const cal = data ? data.calendar || [] : [];
    const first = cal[0];
    const l1 = w.addText(first ? `${shortTime(first.start)} ${first.title}` : "No meetings");
    l1.font = Font.systemFont(11);
    l1.lineLimit = 1;
    const l2 = w.addText(data ? `✉️ ${(data.emails || []).length}  💬 ${(data.slack || []).length}` : error || "");
    l2.font = Font.systemFont(11);
    return w;
  }

  addHeader(w, data, stale);
  if (!data) {
    w.addSpacer(8);
    const e = w.addText(error || "No data yet");
    e.font = Font.systemFont(13);
    e.textColor = COLORS.warn;
    return w;
  }

  const cal = upcoming(data.calendar);
  const emails = data.emails || [];
  const slack = data.slack || [];

  if (family === "small") {
    w.addSpacer(6);
    addLine(w, null, `📅 ${cal.length} events`, 13);
    if (cal[0]) addLine(w, shortTime(cal[0].start), cal[0].title, 12);
    w.addSpacer(4);
    addLine(w, null, `✉️ ${emails.length} to answer`, 13);
    addLine(w, null, `💬 ${slack.length} in Slack`, 13);
    w.addSpacer();
    return w;
  }

  const big = family === "large" || family === "extraLarge";
  const limits = big ? { cal: 6, mail: 4, slack: 4 } : { cal: 3, mail: 1, slack: 1 };
  const size = big ? 13 : 12;

  w.addSpacer(big ? 8 : 4);
  addSectionTitle(w, "calendar", "Today", cal.length, COLORS.cal);
  w.addSpacer(2);
  if (!cal.length) addLine(w, null, "No meetings 🎉", size);
  cal.slice(0, limits.cal).forEach((e) => addLine(w, shortTime(e.start).padEnd(6), e.title, size));
  if (cal.length > limits.cal) addLine(w, null, `+${cal.length - limits.cal} more`, size - 2);

  w.addSpacer(big ? 8 : 4);
  addSectionTitle(w, "envelope.fill", "Email", emails.length, COLORS.mail);
  w.addSpacer(2);
  if (!emails.length) addLine(w, null, "Nothing waiting", size);
  emails.slice(0, limits.mail).forEach((m) => {
    addLine(w, null, `${m.from}: ${m.why || m.subject}`, size);
  });

  w.addSpacer(big ? 8 : 4);
  addSectionTitle(w, "bubble.left.and.bubble.right.fill", "Slack", slack.length, COLORS.slack);
  w.addSpacer(2);
  if (!slack.length) addLine(w, null, "All caught up", size);
  slack.slice(0, limits.slack).forEach((s) => {
    addLine(w, null, `${s.from}${s.where ? " (" + s.where + ")" : ""}: ${s.text}`, size);
  });

  w.addSpacer();
  return w;
}

const result = await loadBrief();
const widget = buildWidget(result);

// Refresh just after 6:00 AM ET once today's brief is in; otherwise try again in 30 minutes.
const fresh = result.data && !result.stale && etDateKey(new Date(result.data.generated_at)) === etDateKey(new Date());
widget.refreshAfterDate = fresh ? next605ET() : new Date(Date.now() + 30 * 60 * 1000);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentLarge();
}
Script.complete();
