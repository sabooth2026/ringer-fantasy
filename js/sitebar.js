/* =====================================================================
   texasringer.live: the slim menu across the top of every page.
   Each page says which section it is with <html data-site="...">:
   home · live · series · fantasy · ringer · nextgen · me
   The public pages also get a "Now booking: host a stop" strip on top.
   ===================================================================== */
const ROOT = new URL("../", import.meta.url).href;
const here = document.documentElement.dataset.site || "";
const LINKS = [
  ["home", "Home", ""],
  ["live", "Live", "live/"],
  ["series", "Ringer Series", "series/", "Series"],
  ["fantasy", "Fantasy", "fantasy/"],
  ["ringer", "Texas Ringer", "ringer/", "Ringer"],
  ["nextgen", "Next Gen", "nextgen/"],
  ["me", "👤 My Performance", "me/", "👤 Me"],
  ["contact", "Contact", "contact/"],
];

const css = `
.sitebar{background:#000;border-bottom:1px solid #262628;font-family:Pridi,Georgia,serif}
.sitebar .sbw{max-width:1240px;margin:0 auto;padding:0 max(5vw,16px);display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none}
.sitebar .sbw::-webkit-scrollbar{display:none}
.sitebar a{flex:none;color:#bdbdc2;text-decoration:none;font-size:14px;letter-spacing:.02em;padding:10px 11px;min-height:42px;display:flex;align-items:center;border-bottom:2px solid transparent}
.sitebar a:hover{color:#fff}
.sitebar a.on{color:#fff;border-bottom-color:#e70000}
.sitebar a.home{font-family:Forum,Georgia,serif;font-size:17px;color:#fff;letter-spacing:.06em;margin-right:6px;padding-left:0}
.sitebar a.home .lg span{color:#e70000}
.sitebar a.cm{margin-left:auto;color:#ffc72c}.sitebar a.cm.on{color:#ffc72c}
.sitebar .sm{display:none}
.hostbar{display:flex;align-items:center;justify-content:center;gap:10px 14px;flex-wrap:wrap;position:relative;text-decoration:none;color:#fff;font-family:Pridi,Georgia,serif;
  background:linear-gradient(90deg,#8a0000,#e70000 50%,#8a0000);background-size:200% 100%;animation:hbslide 6s ease-in-out infinite alternate;padding:9px 44px;font-size:15px;line-height:1.3;text-align:center}
.hostbar b{font-weight:700;letter-spacing:.02em}.hostbar .go{background:#fff;color:#b00000;font-weight:700;border-radius:99px;padding:4px 14px;white-space:nowrap;font-size:14px}
.hostbar:hover .go{background:#ffc72c;color:#000}
.hostbar .x{position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:0;color:#fff;opacity:.75;font-size:20px;line-height:1;cursor:pointer;padding:8px}
.hostbar .x:hover{opacity:1}
@keyframes hbslide{from{background-position:0 0}to{background-position:100% 0}}
@media(prefers-reduced-motion:reduce){.hostbar{animation:none}}
@media(max-width:700px){.hostbar{font-size:14px;padding:8px 40px 8px 12px}.hostbar .lg2{display:none}}
@media(max-width:700px){.sitebar .lg{display:none}.sitebar .sm{display:inline}.sitebar a{padding:10px 6px;font-size:13.5px}.sitebar a.home{font-family:Pridi,Georgia,serif;font-size:14px;letter-spacing:.02em;margin-right:0;color:${here == "home" ? "#fff" : "#bdbdc2"};border-bottom-color:${here == "home" ? "#e70000" : "transparent"}}}`;

const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
const bar = document.createElement("div"); /* a div, so the pages' own nav styles don't apply */
bar.className = "sitebar"; bar.setAttribute("role", "navigation"); bar.setAttribute("aria-label", "texasringer.live");
bar.innerHTML = `<div class="sbw"><a class="home" href="${ROOT}" aria-label="texasringer.live home"><span class="lg">TEXAS RINGER<span>.LIVE</span></span><span class="sm">Home</span></a>${LINKS.filter(l => l[0] != "home")
  .map(([k, label, path, short]) => `<a href="${ROOT}${path}" class="${k == here ? "on" : ""}"${k == here ? ' aria-current="page"' : ""}><span class="lg">${label}</span><span class="sm">${short || label}</span></a>`).join("")}</div>`;
document.body.prepend(bar);
/* "Want to host a stop?" strip above the menu on the public pages. × hides it for 3 days on this device. */
const HB_KEY = "rfHostBarHidden", PUBLIC = ["home", "live", "series", "fantasy", "ringer", "nextgen", "archers"];
let hostbar = null;
if (PUBLIC.includes(here)) {
  let hidden = false; try { hidden = Date.now() < +(localStorage.getItem(HB_KEY) || 0); } catch {}
  if (!hidden) {
    hostbar = document.createElement("a"); hostbar.className = "hostbar"; hostbar.href = ROOT + "series/#host";
    hostbar.innerHTML = `<span>🏹 <b>Now booking 2027 Ringer Series stops.</b> <span class="lg2">Want to host one at your club or shop?</span></span><span class="go">Host a stop →</span><button class="x" type="button" aria-label="Hide this">×</button>`;
    hostbar.querySelector(".x").addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); try { localStorage.setItem(HB_KEY, String(Date.now() + 3 * 864e5)); } catch {} hostbar.remove(); hostbar = null; });
    document.body.prepend(hostbar);
  }
}
/* Commissioner link: shown only on a device where the commissioner is signed in (the fantasy app
   remembers that). It's only a shortcut; the Commissioner page itself still checks the sign-in. */
function commish() {
  let on = here == "commish"; try { on = on || localStorage.getItem("rfCommish") == "1"; } catch {}
  let a = bar.querySelector("a.cm");
  if (on && !a) {
    a = document.createElement("a"); a.className = "cm"; a.href = ROOT + "commish/";
    a.innerHTML = '<span class="lg">⚙️ Commissioner</span><span class="sm">⚙️</span>'; a.title = "Commissioner";
    if (here == "commish") { a.classList.add("on"); a.setAttribute("aria-current", "page"); }
    bar.querySelector(".sbw").appendChild(a);
  } else if (!on && a) a.remove();
}
commish();
addEventListener("rfcommish", commish); addEventListener("storage", commish);
/* The full-screen big boards hide it (they add the class "bb" to <body>) */
const hide = () => { const bb = document.body.classList.contains("bb"); bar.hidden = bb; if (hostbar) hostbar.hidden = bb || (here == "series" && location.hash == "#host"); };
addEventListener("hashchange", hide);
new MutationObserver(hide).observe(document.body, { attributes: true, attributeFilter: ["class"] }); hide();
