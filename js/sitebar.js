/* =====================================================================
   texasringer.live: the slim menu across the top of every page.
   Each page says which section it is with <html data-site="...">:
   home · live · series · fantasy · ringer · nextgen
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
@media(max-width:700px){.sitebar .lg{display:none}.sitebar .sm{display:inline}.sitebar a{padding:10px 6px;font-size:13.5px}.sitebar a.home{font-family:Pridi,Georgia,serif;font-size:14px;letter-spacing:.02em;margin-right:0;color:${here == "home" ? "#fff" : "#bdbdc2"};border-bottom-color:${here == "home" ? "#e70000" : "transparent"}}}`;

const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
const bar = document.createElement("div"); /* a div, so the pages' own nav styles don't apply */
bar.className = "sitebar"; bar.setAttribute("role", "navigation"); bar.setAttribute("aria-label", "texasringer.live");
bar.innerHTML = `<div class="sbw"><a class="home" href="${ROOT}" aria-label="texasringer.live home"><span class="lg">TEXAS RINGER<span>.LIVE</span></span><span class="sm">Home</span></a>${LINKS.filter(l => l[0] != "home")
  .map(([k, label, path, short]) => `<a href="${ROOT}${path}" class="${k == here ? "on" : ""}"${k == here ? ' aria-current="page"' : ""}><span class="lg">${label}</span><span class="sm">${short || label}</span></a>`).join("")}</div>`;
document.body.prepend(bar);
/* Commissioner link: shown only on a device where the commissioner is signed in (the fantasy app
   remembers that). It's only a shortcut; the Commissioner screen itself still checks the sign-in. */
function commish() {
  let on = false; try { on = localStorage.getItem("rfCommish") == "1"; } catch {}
  let a = bar.querySelector("a.cm");
  if (on && !a) {
    a = document.createElement("a"); a.className = "cm"; a.href = ROOT + "fantasy/#commish";
    a.innerHTML = '<span class="lg">⚙️ Commissioner</span><span class="sm">⚙️</span>'; a.title = "Commissioner";
    if (here == "fantasy" && location.hash == "#commish") a.classList.add("on");
    bar.querySelector(".sbw").appendChild(a);
  } else if (!on && a) a.remove();
}
commish();
addEventListener("rfcommish", commish); addEventListener("storage", commish);
addEventListener("hashchange", () => { const a = bar.querySelector("a.cm"); if (a) a.classList.toggle("on", here == "fantasy" && location.hash == "#commish"); });
/* The full-screen big boards hide it (they add the class "bb" to <body>) */
const hide = () => { bar.hidden = document.body.classList.contains("bb"); };
new MutationObserver(hide).observe(document.body, { attributes: true, attributeFilter: ["class"] }); hide();
