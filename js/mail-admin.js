/* =====================================================================
   Commissioner page → Ringer Series → Stops → ✉️ Sending emails.
   Paste the Google Apps Script web app URL (apps-script/ringer-email.gs),
   save it, and send a test email.
   ===================================================================== */
import { okMailUrl, sendMail } from "./mail.js";

export function createMailAdmin(dep) {
  /* dep: { get: () => ({ fs, db, mode }), esc, toast, rerender, seriesId, root } */
  let url = "", loaded = false, edit = false, busy = false, msg = "", ok = "", denied = false;
  const get = () => url;
  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    subs.push(fs.onSnapshot(fs.doc(db, "series", dep.seriesId, "settings", "mail"), s => { const u = s.exists() ? s.data().url : ""; url = okMailUrl(u) ? u : ""; loaded = true; dep.rerender(); },
      e => { loaded = true; if (e && e.code == "permission-denied") denied = true; dep.rerender(); }));
  }
  function view() {
    const { mode } = dep.get(); if (mode != "fb") return "";
    const esc = dep.esc;
    const head = `<h3>✉️ Sending emails</h3><p class="meta">Emails go out from your Gmail through a small Google script: target orders to the target company, signing links and signed copies to hosts, and alerts to you when someone asks to host or a host signs.</p>`;
    if (denied) return `<section class="cmcard">${head}<p class="bad">The database won't open this setting yet. Publish the series settings rules in the Firebase console, then refresh.</p></section>`;
    if (!loaded) return `<section class="cmcard">${head}<p class="meta">Loading…</p></section>`;
    const steps = `<ol style="margin:10px 0 0;padding-left:22px;line-height:1.7">
        <li><button class="btn ghost sm" data-a="mlcopy">📋 Copy the script</button> (or <a href="${esc(dep.root)}apps-script/ringer-email.gs" target="_blank" rel="noopener">open it</a>).</li>
        <li>Go to <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a> (signed in as the Gmail you want emails to come from) → a new project opens. Delete what's there and paste.</li>
        <li>In the menu next to <b>▶ Run</b>, pick <b>authorize</b> and click <b>Run</b>. Click <b>Review permissions</b>, choose your account, then <b>Advanced → Go to project (unsafe) → Allow</b>. (Google warns because it's your own unpublished script.) This gives it permission to send email.</li>
        <li>Click <b>Deploy → New deployment</b>, click the gear ⚙️ and pick <b>Web app</b>. Set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>. Click <b>Deploy</b>.</li>
        <li>Copy the <b>Web app URL</b> (it ends in <code>/exec</code>) and paste it below.</li></ol>`;
    if (url && !edit) return `<section class="cmcard">${head}<p>✅ <b>Emails are on.</b> <span class="meta">Alerts and copies go to the address in the script.</span></p>
      ${ok ? `<p class="ok">${esc(ok)}</p>` : ""}${msg ? `<p class="bad">${esc(msg)}</p>` : ""}
      <div class="row"><button class="btn" data-a="mltest"${busy ? " disabled" : ""}>${busy ? "Sending…" : "Send a test email"}</button><button class="btn ghost" data-a="mledit">Change the script URL</button></div></section>`;
    return `<section class="cmcard">${head}${url ? "" : `<p class="bad">Not set up yet. Until it is, buttons open your own email app instead.</p>`}
      <h4 class="cmh4">Set it up (about 10 minutes, one time)</h4>${steps}
      <form class="cmf" id="mlf" onsubmit="return false" style="margin-top:12px"><label>Web app URL<input name="url" value="${esc(url)}" placeholder="https://script.google.com/macros/s/…/exec" spellcheck="false"></label>
        ${msg ? `<p class="bad">${esc(msg)}</p>` : ""}
        <div class="row"><button class="btn" data-a="mlsave"${busy ? " disabled" : ""}>${busy ? "Checking…" : "Save and send a test email"}</button>${url ? `<button class="btn ghost" data-a="mlcancel">Cancel</button>` : ""}</div></form></section>`;
  }
  async function act(a) {
    const { fs, db } = dep.get();
    if (a == "mledit") { edit = true; msg = ok = ""; dep.rerender(true); return true; }
    if (a == "mlcancel") { edit = false; msg = ""; dep.rerender(true); return true; }
    if (a == "mlcopy") {
      try { const t = await fetch(dep.root + "apps-script/ringer-email.gs", { cache: "no-store" }).then(r => { if (!r.ok) throw 0; return r.text(); }); await navigator.clipboard.writeText(t); dep.toast("Script copied. Paste it into the new Apps Script project."); }
      catch { dep.toast("Couldn't copy. Use “open it” and copy the page instead."); }
      return true;
    }
    if (a == "mltest") {
      busy = true; msg = ok = ""; dep.rerender(true);
      const r = await sendMail(url, "test", {}); busy = false;
      if (r.ok) ok = "Test email sent. Check the inbox for the address in the script (scott@texasringer.com)."; else msg = r.error || "The test email didn't send.";
      dep.rerender(true); return true;
    }
    if (a == "mlsave") {
      const u = String(document.getElementById("mlf").elements.url.value || "").trim();
      if (!okMailUrl(u)) { msg = "That doesn't look like an Apps Script web app URL. It should start with https://script.google.com/ and end with /exec."; dep.rerender(true); return true; }
      busy = true; msg = ok = ""; dep.rerender(true);
      const r = await sendMail(u, "test", {});
      if (!r.ok) { busy = false; msg = /permission/i.test(r.error || "") ? "The script doesn't have permission to send email yet. In Apps Script, pick “authorize” next to ▶ Run and click Run, allow it, then Deploy → Manage deployments → ✏️ → Version: New version → Deploy. Then try again." : (r.error || "The script didn't answer.") + " Check that it's deployed as a Web app with access set to Anyone."; dep.rerender(true); return true; }
      try { await fs.setDoc(fs.doc(db, "series", dep.seriesId, "settings", "mail"), { url: u, at: Date.now() }); url = u; edit = false; ok = "Saved. A test email is on its way to the address in the script (scott@texasringer.com)."; }
      catch (e) { msg = e && e.code == "permission-denied" ? "The database refused. Publish the series settings rules in the Firebase console." : "Couldn't save."; }
      busy = false; dep.rerender(true); return true;
    }
    return false;
  }
  return { watch, view, act, get };
}
