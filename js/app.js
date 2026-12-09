import {EVENTS,DIVISIONS,matchDivision,eventForSeason,divisionCSS} from "./events.js";
import {EOS_API,EOS_KEY,eosRows,findTournamentId,fetchEvent as eosFetchEvent} from "./scoring/eos.js";
import {createSeriesAdmin} from "./series-admin.js";
import {currentLeague,CURRENT_LEAGUE} from "./leagues.js";
import {fetchRoster,mergeRoster} from "./roster.js";
import {fetchEvent as eos2FetchEvent,fetchArchiveEvent} from "./scoring/eos2.js";
import {createLeagueAdmin} from "./league-admin.js";
import {createCommishAdmin} from "./commish-admin.js";
import {archiveList,loadEvent} from "./archive-data.js";
import {mapGroup as eos2MapGroup} from "./scoring/eos2.js";
/* ===== Texas Ringer site app (shared by texasringer.live/ and /live/) =====
   ROOT points at the site's top folder, so images load from any page. */
const ROOT=new URL("../",import.meta.url).href;
const SITE=document.documentElement.dataset.site||"fantasy";
const LG=currentLeague(); /* the fantasy league these pages show (js/leagues.js) */
const LID=LG.id||CURRENT_LEAGUE,LEGACY=LG.data=="legacy";
/* Where this league's data lives. The 2026 league keeps its original places; every new league gets its own space under leagues/<id>/ */
const LD=name=>LEGACY?fs.doc(db,"league",name):fs.doc(db,"leagues",LID,"league",name);          // league documents (state, live, info...)
const LC=col=>LEGACY?fs.collection(db,col):fs.collection(db,"leagues",LID,col);                // teams, posts, reacts, contacts
const LDOC=(col,id)=>LEGACY?fs.doc(db,col,id):fs.doc(db,"leagues",LID,col,id);
const CHECKIN=()=>LEGACY?fs.doc(db,"checkin","2026"):fs.doc(db,"leagues",LID,"private","checkin"); // commissioner only
/* Settings live in config.js (edit that file, not this one), so updating index.html never touches them. */
const CFG=(window.RINGER_CONFIG&&typeof window.RINGER_CONFIG=="object")?window.RINGER_CONFIG:{};
const firebaseConfig=CFG.firebaseConfig||{apiKey:"PASTE_YOUR_API_KEY"};
const COMMISSIONER_EMAILS=Array.isArray(CFG.commissionerEmails)?CFG.commissionerEmails:[];
/* The owner: the only one who can add or remove commissioners. config.js ownerEmail, or the first commissioner email. */
const OWNER_EMAIL=String(CFG.ownerEmail||COMMISSIONER_EMAILS[0]||"").trim().toLowerCase();
const SDK="https://www.gstatic.com/firebasejs/10.12.2/";
/* Divisions, payouts and scoring settings live in js/events.js */
const EV=LG.eventDef||EVENTS[LG.event]||EVENTS["ringer-2026"]; /* leagues made on the Commissioner screen carry their own event */
const HOME=String(EV.season||"2026"); /* the season this league plays (test mode can switch to 2025) */
const EOS_ROSTER=LG.roster&&LG.roster.source=="eos"; /* archer list from Eyes on Score registrations */
let ROSTER=[],rosterAt=0;
const DIV=Object.fromEntries(EV.divisions.map(c=>[c,DIVISIONS[c].name]));
const ORDER=[...EV.divisions];
try{const st=document.createElement("style");st.textContent=divisionCSS();document.head.appendChild(st)}catch{}
const TIMES={F2:"Fri 2:00 PM",F6:"Fri 6:00 PM",S8:"Sat 8:00 AM",S12:"Sat 12:00 PM",S4:"Sat 4:00 PM"};
const TIMES25={F6P:"Fri 6:00 PM",S9A:"Sat 9:00 AM",S1P:"Sat 1:00 PM",S5P:"Sat 5:00 PM"};
const TORD={F2:0,F6:1,F6P:1,S8:2,S9A:2,S12:3,S1P:3,S4:4,S5P:4};
const RAW={
BB:`Matt Hudson,6C,S8|Spanky Brooks,2A,S12|Carter Pearson,4A,S12|John Winker,4C,S4|Hector Leon,4C,S12|Justin Sperlazza,4A,S4|Earle Bateman,4B,S8|Nathan Schoeneberg,6C,S12|Jeremiah Jones,6B,S8|Nathan Shaw,6D,S8|Scooter Farber,1D,S4|William Luo,6B,S12|Landry Blakey,4B,S12|Dan Weiss,1B,S12|Jessie Rhodes,2D,S12|Chris Barden,7C,S12|Riley Childress,2A,S8|Amy Booth,3C,S8|SK Jentsch,1A,S8|Tom Calpouzos,2A,F2|Lesley Winker,7B,S4|Chris Monaco,8B,S12|David Day,6A,S4|Norelis Medina,4D,S12|Kevin Jensen,4D,S4|Cheyenne McBride,1B,F2|Corbett Post,5D,S4|Richard Hall,1B,S8|Mollie McDonald,3D,S8|Julie Jones,1A,F2`,
TR:`Julie Jones,1A,F2|Suzi Swanson,5A,S12|Sherry Kessler,5C,S12|Jon Starks,1A,S4|Belinda Hale,8A,S12|Andy Love,8C,S12|Jessica Gilliland,2C,S8|John Sligh,8D,S12|Richard Bolton,3B,F6|Philip Barnes,6D,S12|Paul Batchelder,4B,F6|Gene Cross,2C,S12|Bill Decker,2A,S4|Justin Rokohl,2B,S4|Michael Davenport,3A,S4|Paul Lemoine,2C,S4|Dana Lampman,5A,F6|Michael Veitch,3B,F2|Jerry Lambert,3A,F2|Jordan Sullivan,3D,S12|Marcel Laurens,3C,S4|Sean Towey,7D,S4|Ray Arquette,4B,S4|Brian King,4A,F6|Roger Armendariz,2B,F2|Taylor Duhon,6A,F6|Tyler McDaniel,5B,F6`,
FC:`Jewel Blakey,7B,S12|Cole Ware,7A,S4|Jacob Goff,1B,S4|Stephen Bonds,3A,S12|Aiden Maloy,3B,S4|Curtis Belew,1C,S4|Steve Holbert,1C,S12|Levi Harkey,1A,F6|Ryan Booth,5B,S4|Ray Veuleman,3B,S12|Kevin Fontenot,7D,S12|Mike Wynn,8B,S4|Naila Juarez,8A,S4|Will Wallace,2B,S8|Connor Goehring,5C,S8|Mason Travelstead,2D,S4|Aaron Dominey,2B,S12|Khadijah El-Abid,4B,F2|Hasan El-Abid,4A,F2|Zachary Sleigh,8C,S4|Sawyer Sullivan,5B,F2|Greg Chenoweth,6A,F2|Adam Shackelford,3A,F6|Carson Krahe,7C,S8|Josiah Herrington,5A,F2|Alex Blizzard,7D,S4|John Blizzard,3D,S4|Jeremy Woodruff,7C,S4|Randall Chesnutt,5B,F2`,
BH:`Chase Manor,1A,S12|Jason Gilliland,4C,S8|Terra Timmerman,5A,S8|Joshua Poindexter,7B,S8|Scotty Segura,7A,S8|Donnye Mitchell,1C,F6|Christine Mitchell,2A,F6|Marcey House,5B,S8|Joel Bonner,2D,S8|Craig Cato,7B,F2|Sarah Phillips,1D,S12|Tyler Toomer,6B,F2|Griffin Witty,2B,F6|Matt Bowen,8D,S4|Julian Castruita,6B,F6|Stephen Ogden,7A,F2`,
RC:`Vivian Wong,6A,S12|Ellie Booth,7A,S12|Angela Ma,5B,S12|Venugopal Kunnavakkam,4A,S8|Alex Gilliam,5A,S4|Jack Krengel,6B,S4|Pierce McAdam,6C,S4|Chap Post,5C,S4|Sam Dornan,6D,S4|Caelan Shanklin,8A,F2|Andres Molina Maturino,1C,S8|Madelyn Yi,5D,S4|Catalina Gnoriega,1D,S8`};
const RAW25={"BB": "Jeremiah Jones,8B,S1P|Robby Weissinger,7B,S5P|Zack Bisinger,7A,S5P|Matthew Yacca,9B,S1P|John Winker,3A,S5P|Spanky Brooks,8A,S9A|Nicholas Way,2A,S1P|Lee Wilkins,5D,S1P|Justin Sperlazza,3B,S5P|Damond Vigil,5A,S5P|Earle Bateman,4C,S5P|Nathan Schoeneberg,3C,S9A|Venugopal Kunnavakkam,5A,S1P|Rick Stonebraker,9C,S9A|Marcus Cooley,2C,S9A|Chris Barden,2B,S9A|Johana Czako,4C,F6P|Richard Hall,2D,S9A|Cheyenne McBride,7C,S9A|David Day,9A,S5P|Darren Morse,8C,S1P|Charli Long,7A,S1P|Justin Isbell,8D,S1P|Sabrina Harrigan,4A,F6P|Joe Cashuric,8D,S9A|Adrian Lama,8A,S5P|Sarah Kate (sk) Jentsch,3B,S9A|Carter Pearson,5B,S5P|Kayla Kalnasy,8B,S9A|Bryan Copeland,6A,S9A|Sanjeh Lok,1C,S9A|Scooter Farber,1C,S5P|Jay Bennett,1D,F6P|Shamus McCann,1B,S5P|Kurt Jentsch,7B,F6P|Tom Calpouzos,3D,S9A|Eeshwar Kollu,1D,S9A|Mollie McDonald,1B,S9A|Amy Booth,5D,S9A|Landry Blakey,3B,F6P|Archana Kongara,2A,S5P", "TR": "Gene Cross,1B,S1P|Jon Starks,4D,S1P|Michael Davenport,8A,F6P|John Sligh,2D,S1P|Clifton Montgomery,1A,S5P|Andy Love,9A,S1P|Matthew Epp,3D,F6P|Julie Jones,8A,S1P|Stacey Carmichael,3C,F6P|Paul Helms,3A,S9A|Richard Bolton,2B,F6P|Zihao Liu,3D,S5P|Belinda Hale,2C,S1P|Mike Ellis,8D,S5P|Marcus Williamson,1A,S1P|Dave Riggle,5A,S9A|Sherry Kessler,4C,S1P|Paul Batchelder Jr.,9B,F6P|Troy Lensing,3C,S1P|Jessica Gilliland,2B,S5P|Kyle Black,4D,F6P|Paul Moreau,1D,S1P|Bill Lawless,2D,F6P|Matthew Fleetwood,5B,S1P|Billy Koch,3D,S1P|Jeremy Velez,7A,F6P|Kelley Garrett,4B,S1P|Maddison Sossamon,2A,S9A|Philip Barnes,9A,F6P|Brian Knoop,2B,S1P|Alan Retamozo,9D,F6P|Jessica Corbett,9D,S9A|Henry Infante,9A,S9A|Robert Schneider,1D,S5P", "FC": "Sawyer Sullivan,3A,S1P|Ryan Thomas,8B,F6P|Julia Cook,7D,S1P|Connor Goehring,5C,S1P|Annabelle Moore,7D,F6P|Ryan Booth,4A,S9A|Rendyn Brooks,6C,S9A|Bryce Talley,8C,S9A|Carson Krahe,8B,S5P|Timothy Wallace,2A,F6P|Josh Carter,1C,F6P|Adam Shackelford,7D,S9A|Bryan Padgett,1B,F6P|Jewel Blakey,6C,S1P|Curtis Belew,9B,S5P|Kirk Menard,9C,S5P|Jacob Goff,4B,S5P|Steve Holbert,1A,S9A|Kenneth Lassiter,7B,S9A|Jason Whiddon,6A,S1P|Aaron Thompson,6A,F6P|Justice Sears,6B,S9A", "BH": "Griffin Witty,6B,F6P|Craig Cato,6D,S1P|Aaron Roberts,6D,F6P|James Brown,6D,S9A|Chase Manor,1C,S1P|Dennis Chen,9C,S1P|Lilly Dillon,3A,F6P|Craig Jameson,2C,F6P|Jason Gilliland,7C,S5P|Marcey House,3B,S1P|Terra Timmerman,4A,S1P|Lizzie Camp,7C,F6P|Kendall Garner,1A,F6P", "RC": "Ethan Chan,4D,S9A|Trenton Cowles,5D,S5P|Jack Krengel,6D,S5P|Alex Gilliam,4B,S9A|Pierce McAdam,3C,S5P|Abby Kippes,7C,S1P|Caelan Shanklin,6B,S1P|Sam Dornan,4B,F6P|Madeleine Dodson,9D,S1P|Micah Xie,2C,S5P|Catalina GNoriega,5C,S5P|Ellie Booth,6C,S5P|Taylor Vader,6A,S5P|Sarah Hwang,5B,S9A|Zachary Maracine,8C,S5P|Angela Ma,7A,S9A|Tri Ngo,4C,S9A"};
const TEST25={"scores":{"xBB0":325,"xBB1":323,"xBB2":323,"xBB3":316,"xBB4":316,"xBB5":314,"xBB6":310,"xBB7":309,"xBB8":305,"xBB9":292,"xBB10":292,"xBB11":290,"xBB12":290,"xBB13":289,"xBB14":288,"xBB15":288,"xBB16":287,"xBB17":285,"xBB18":285,"xBB19":280,"xBB20":276,"xBB21":276,"xBB22":272,"xBB23":271,"xBB24":270,"xBB25":264,"xBB26":264,"xBB27":257,"xBB28":256,"xBB29":253,"xBB30":252,"xBB31":248,"xBB32":242,"xBB33":237,"xBB34":237,"xBB35":235,"xBB36":232,"xBB37":230,"xBB38":228,"xBB39":206,"xBB40":203,"xTR0":295,"xTR1":294,"xTR2":292,"xTR3":292,"xTR4":288,"xTR5":287,"xTR6":286,"xTR7":284,"xTR8":272,"xTR9":272,"xTR10":264,"xTR11":264,"xTR12":260,"xTR13":258,"xTR14":258,"xTR15":254,"xTR16":251,"xTR17":251,"xTR18":250,"xTR19":246,"xTR20":238,"xTR21":236,"xTR22":229,"xTR23":229,"xTR24":225,"xTR25":223,"xTR26":220,"xTR27":194,"xTR28":186,"xTR29":179,"xTR30":179,"xTR31":168,"xTR32":158,"xTR33":123,"xFC0":415,"xFC1":413,"xFC2":412,"xFC3":407,"xFC4":407,"xFC5":405,"xFC6":401,"xFC7":401,"xFC8":397,"xFC9":397,"xFC10":395,"xFC11":391,"xFC12":389,"xFC13":387,"xFC14":371,"xFC15":369,"xFC16":357,"xFC17":346,"xFC18":343,"xFC19":338,"xFC20":310,"xFC21":296,"xBH0":395,"xBH1":381,"xBH2":374,"xBH3":369,"xBH4":366,"xBH5":363,"xBH6":360,"xBH7":357,"xBH8":351,"xBH9":344,"xBH10":322,"xBH11":321,"xBH12":268,"xRC0":374,"xRC1":373,"xRC2":370,"xRC3":369,"xRC4":352,"xRC5":349,"xRC6":343,"xRC7":331,"xRC8":324,"xRC9":321,"xRC10":313,"xRC11":307,"xRC12":303,"xRC13":294,"xRC14":287,"xRC15":273,"xRC16":272},"xs":{"xBB0":12,"xBB1":12,"xBB2":7,"xBB3":12,"xBB4":11,"xBB5":10,"xBB6":8,"xBB7":7,"xBB8":5,"xBB9":7,"xBB10":6,"xBB11":8,"xBB12":6,"xBB13":6,"xBB14":7,"xBB15":3,"xBB16":2,"xBB17":5,"xBB18":5,"xBB19":6,"xBB20":5,"xBB21":5,"xBB22":1,"xBB23":3,"xBB24":3,"xBB25":4,"xBB26":2,"xBB27":3,"xBB28":2,"xBB29":2,"xBB30":2,"xBB31":3,"xBB32":1,"xBB33":2,"xBB34":2,"xBB35":2,"xBB36":0,"xBB37":2,"xBB38":1,"xBB39":2,"xBB40":0,"xTR0":10,"xTR1":4,"xTR2":8,"xTR3":3,"xTR4":7,"xTR5":8,"xTR6":3,"xTR7":4,"xTR8":6,"xTR9":4,"xTR10":4,"xTR11":3,"xTR12":3,"xTR13":2,"xTR14":0,"xTR15":4,"xTR16":1,"xTR17":0,"xTR18":1,"xTR19":0,"xTR20":3,"xTR21":5,"xTR22":2,"xTR23":0,"xTR24":3,"xTR25":2,"xTR26":2,"xTR27":1,"xTR28":0,"xTR29":3,"xTR30":0,"xTR31":0,"xTR32":1,"xTR33":1,"xFC0":55,"xFC1":55,"xFC2":53,"xFC3":49,"xFC4":49,"xFC5":49,"xFC6":46,"xFC7":45,"xFC8":43,"xFC9":42,"xFC10":44,"xFC11":39,"xFC12":36,"xFC13":35,"xFC14":27,"xFC15":25,"xFC16":22,"xFC17":13,"xFC18":18,"xFC19":19,"xFC20":16,"xFC21":8,"xBH0":42,"xBH1":34,"xBH2":24,"xBH3":27,"xBH4":22,"xBH5":22,"xBH6":24,"xBH7":25,"xBH8":20,"xBH9":18,"xBH10":8,"xBH11":7,"xBH12":3,"xRC0":31,"xRC1":27,"xRC2":31,"xRC3":29,"xRC4":21,"xRC5":20,"xRC6":18,"xRC7":20,"xRC8":9,"xRC9":12,"xRC10":12,"xRC11":14,"xRC12":9,"xRC13":9,"xRC14":7,"xRC15":10,"xRC16":4},"seeds":{"BB":["xBB0","xBB1","xBB2","xBB3","xBB4","xBB5","xBB6","xBB7","xBB8","xBB9","xBB10","xBB11","xBB12","xBB13","xBB14","xBB15"],"TR":["xTR0","xTR1","xTR2","xTR3","xTR4","xTR5","xTR6","xTR7","xTR8","xTR9","xTR10","xTR11","xTR12","xTR13","xTR14","xTR15"],"FC":["xFC0","xFC1","xFC2","xFC3","xFC4","xFC5","xFC6","xFC7","xFC8","xFC9","xFC10","xFC11","xFC12","xFC13","xFC14","xFC15"],"BH":["xBH0","xBH1","xBH2","xBH3","xBH4","xBH5","xBH6","xBH7","xBH8","xBH9","xBH10","xBH11","xBH12",null,null,null],"RC":["xRC0","xRC1","xRC2","xRC3","xRC4","xRC5","xRC6","xRC7","xRC8","xRC9","xRC10","xRC11","xRC12","xRC13","xRC14","xRC15"]},"elim":{"BB":{"r0":"xBB0","r1":"xBB8","r2":"xBB11","r3":"xBB3","r4":"xBB2","r5":"xBB5","r6":"xBB6","r7":"xBB14","q0":"xBB0","q1":"xBB11","q2":"xBB2","q3":"xBB14","s0":"xBB0","s1":"xBB2","f":"xBB0","b":"xBB11"},"TR":{"r0":"xTR0","r1":"xTR7","r2":"xTR4","r3":"xTR3","r4":"xTR13","r5":"xTR10","r6":"xTR6","r7":"xTR1","q0":"xTR7","q1":"xTR3","q2":"xTR13","q3":"xTR1","s0":"xTR7","s1":"xTR1","f":"xTR7","b":"xTR3"},"FC":{"r0":"xFC0","r1":"xFC8","r2":"xFC4","r3":"xFC12","r4":"xFC2","r5":"xFC5","r6":"xFC9","r7":"xFC1","q0":"xFC0","q1":"xFC4","q2":"xFC2","q3":"xFC1","s0":"xFC4","s1":"xFC1","f":"xFC1","b":"xFC2"},"BH":{"r1":"xBH8","r2":"xBH4","r3":"xBH3","r5":"xBH5","r6":"xBH6","q0":"xBH0","q1":"xBH4","q2":"xBH2","q3":"xBH6","s0":"xBH0","s1":"xBH6","f":"xBH0","b":"xBH4"},"RC":{"r0":"xRC0","r1":"xRC7","r2":"xRC4","r3":"xRC3","r4":"xRC2","r5":"xRC10","r6":"xRC6","r7":"xRC1","q0":"xRC0","q1":"xRC3","q2":"xRC10","q3":"xRC1","s0":"xRC3","s1":"xRC1","f":"xRC1","b":"xRC0"}}};
// Archer pools: the real 2026 field, and the 2025 field + results for testing
const SEASONS={"2026":{label:"2026 Texas Ringer · Dec 4–6, finals Sunday",raw:RAW,times:{...TIMES},pre:""},"2025":{label:"TEST MODE: 2025 Texas Ringer field and results",raw:RAW25,times:TIMES25,pre:"x"}};
if(EOS_ROSTER)SEASONS[HOME]={label:EV.name+(EV.dates&&EV.dates.start?" · "+new Date(EV.dates.start+"T12:00").toLocaleDateString("en-US",{month:"short",day:"numeric"}):""),raw:null,times:{},pre:"R"};
let A=[],BY={},season="";
/* Name case: First letter capital, rest lower, for first and last names (handles hyphens and Mc/Mac names already typed that way).
   Names typed all lower or ALL CAPS are fixed. Two-letter initials like "SK" are kept. */
const ncW=w=>{if(!w)return w;if(w.length<=2&&w==w.toUpperCase()&&/[A-Z]/.test(w)&&w.length==2)return w;
  if(w==w.toLowerCase()||w==w.toUpperCase()){const l=w.toLowerCase();if(/^mc[a-z]{2,}/.test(l))return "Mc"+l[2].toUpperCase()+l.slice(3);return l[0].toUpperCase()+l.slice(1)}
  return w[0].toUpperCase()+w.slice(1)};
const nc=n=>String(n||"").trim().replace(/\s+/g," ").split(" ").map(x=>x.split(/([-'’])/).map(ncW).join("")).join(" ");
const WITHDRAWN=new Set(["sean towey","corbett post","mason travelstead","sawyer sullivan"]);
/* Archers who changed division: their old entry stays (so ids stay stable) but is marked out, and they are added again at the end of the new division. name -> [old division, new division] */
const MOVED={"julie jones":["TR","BB"]}; /* 2026 archers no longer registered; kept so ids stay stable */
/* Archers added by the commissioner after the code was published. Stored in league/extra; ids are "E"+position and never reused. */
let EXTRA=[],extrasLoaded=false;
function buildPool(sn){season=SEASONS[sn]?sn:HOME;const S=SEASONS[season];A=[];BY={};
  if(!S.raw){for(const r of ROSTER){if(!ORDER.includes(r.d))continue;const a={id:r.id,n:nc(r.n),d:r.d,b:r.b||"TBA",tc:r.t||"",t:r.t||"",out:!!r.out};A.push(a);BY[a.id]=a}try{applyBales()}catch{}return}
  for(const d of ORDER){S.raw[d].split("|").forEach((l,i)=>{const [n,b,t]=l.split(",");const mv=sn=="2026"&&MOVED[n.toLowerCase()]&&MOVED[n.toLowerCase()][0]==d?MOVED[n.toLowerCase()][1]:"";const a={id:S.pre+d+i,n:nc(n),d,b,tc:t,t:S.times[t]||"",out:sn=="2026"&&(WITHDRAWN.has(n.toLowerCase())||!!mv),moved:mv};A.push(a);BY[a.id]=a});
    if(season==HOME)EXTRA.forEach((e,k)=>{if(e.d!=d)return;const a={id:"E"+k,n:nc(e.n),d,b:e.b||"",tc:e.t||"",t:S.times[e.t]||"",out:!!e.out||WITHDRAWN.has(String(e.n).toLowerCase()),added:1};A.push(a);BY[a.id]=a})}try{applyBales()}catch{}}
const cleanExtra=d=>{const L=Array.isArray(d?.list)?d.list:[];return L.slice(0,200).map(e=>({n:String(e?.n||"").trim().slice(0,60),d:ORDER.includes(e?.d)?e.d:"BB",b:String(e?.b||"").slice(0,4).toUpperCase(),t:TIMES[e?.t]?e.t:"",out:!!e?.out})).filter(e=>e.n.length>1)};
function applyExtra(list){EXTRA=list;const sn=season;buildPool(sn);poolChanged();render(true)}
/* ---- Projections from past Texas Ringer results (adult divisions, 2024-2025) ---- */
const HIST=`2025#TR#34#Gene Cross|1|31|QF;Jon Starks|2|55|S;Michael Davenport|3|19|R16;John Sligh|4|48|B;Clifton Montgomery|5|27|QF;Andy Love|6|16|R16;Matthew Epp|7|25|QF;Julie Jones|8|69|G;Stacey Carmichael|9|13|R16;Paul Helms|10|12|R16;Richard Bolton|11|21|QF;Zihao Liu|12|10|R16;Belinda Hale|13|9|R16;Mike Ellis|14|28|4;Marcus Williamson|15|7|R16;Dave Riggle|16|6|R16;Sherry Kessler|17|0|-;Paul Batchelder Jr.|18|0|-;Troy Lensing|19|0|-;Jessica Gilliland|20|0|-;Kyle Black|21|0|-;Paul Moreau|22|0|-;Bill Lawless|23|0|-;Matthew Fleetwood|24|0|-;Billy Koch|25|0|-;Jeremy Velez|26|0|-;Kelley Garrett|27|0|-;Maddison Sossamon|28|0|-;Philip Barnes|29|0|-;Brian Knoop|30|0|-;Alan Retamozo|31|0|-;Jessica Corbett|32|0|-;Henry Infante|33|0|-;Robert Schneider|34|0|-
2025#FC#22#Sawyer Sullivan|1|41|4;Ryan Thomas|2|75|G;Julia Cook|3|49|B;Connor Goehring|4|18|R16;Annabelle Moore|4|53|S;Ryan Booth|6|26|QF;Rendyn Brooks|7|15|R16;Bryce Talley|8|14|R16;Carson Krahe|9|23|QF;Timothy Wallace|10|22|QF;Josh Carter|11|11|R16;Adam Shackelford|12|10|R16;Bryan Padgett|13|19|QF;Jewel Blakey|14|8|R16;Curtis Belew|15|7|R16;Kirk Menard|16|6|R16;Jacob Goff|17|0|-;Steve Holbert|18|0|-;Kenneth Lassiter|19|0|-;Jason Whiddon|20|0|-;Aaron Thompson|21|0|-;Justice Sears|22|0|-
2025#BH#13#Griffin Witty|1|76|G;Craig Cato|2|30|QF;Aaron Roberts|3|39|4;James Brown|4|28|QF;Chase Manor|5|47|B;Dennis Chen|6|26|QF;Lilly Dillon|7|50|S;Craig Jameson|8|14|R16;Jason Gilliland|9|23|QF;Marcey House|10|12|R16;Terra Timmerman|11|11|R16;Lizzie Camp|12|10|R16;Kendall Garner|13|9|R16
2025#BB#41#Jeremiah Jones|1|76|G;Robby Weissinger|2|20|R16;Zack Bisinger|3|54|S;Matthew Yacca|4|28|QF;John Winker|5|17|R16;Spanky Brooks|6|26|QF;Nicholas Way|7|25|QF;Lee Wilkins|8|14|R16;Justin Sperlazza|9|23|QF;Damond Vigil|10|12|R16;Earle Bateman|11|11|R16;Nathan Schoeneberg|12|40|B;Venugopal Kunnavakkam|13|9|R16;Rick Stonebraker|14|8|R16;Marcus Cooley|15|27|4;Chris Barden|16|6|R16;Johana Czako|17|0|-;Richard Hall|18|0|-;Cheyenne McBride|19|0|-;David Day|20|0|-;Darren Morse|21|0|-;Charli Long|22|0|-;Justin Isbell|23|0|-;Sabrina Harrigan|24|0|-;Joe Cashuric|25|0|-;Adrian Lama|26|0|-;Sarah Kate (sk) Jentsch|27|0|-;Carter Pearson|28|0|-;Kayla Kalnasy|29|0|-;Bryan Copeland|30|0|-;Sanjeh Lok|31|0|-;Scooter Farber|32|0|-;Jay Bennett|33|0|-;Shamus McCann|34|0|-;Kurt Jentsch|35|0|-;Tom Calpouzos|36|0|-;Eeshwar Kollu|37|0|-;Mollie McDonald|38|0|-;Amy Booth|39|0|-;Landry Blakey|40|0|-;Archana Kongara|41|0|-
2025#RC#17#Ethan Chan|1|51|B;Trenton Cowles|2|75|G;Jack Krengel|3|29|QF;Alex Gilliam|4|53|S;Pierce McAdam|5|27|QF;Abby Kippes|6|16|R16;Caelan Shanklin|7|25|QF;Sam Dornan|8|24|QF;Madeleine Dodson|9|13|R16;Micah Xie|10|12|R16;Catalina GNoriega|11|31|4;Ellie Booth|12|10|R16;Taylor Vader|13|9|R16;Sarah Hwang|14|8|R16;Zachary Maracine|15|7|R16;Angela Ma|16|6|R16;Tri Ngo|17|0|-
2024#FC#16#Ryan Booth|1|56|S;Colton Converse|2|30|QF;Ellensohn Chris|3|49|B;Brannan Woelfel|4|28|QF;Ray Veuleman|5|37|4;Bryan Padgett|6|26|QF;Carson Krahe|7|70|G;Aaron Ochoa|8|14|R16;Josh Carter|9|23|QF;Colby Scott|10|12|R16;Steve Holbert|11|11|R16;Kat Stiegel|12|10|R16;Chaney Elliott|13|9|R16;Randall Chesnutt|14|8|R16;Jason Whiddon|15|7|R16;Billy Barber|16|6|R16
2024#BB#26#Cheyenne McBride|1|21|R16;John Winker|2|30|QF;Nicholas Way|3|74|G;Spanky Brooks|4|53|S;Justin Sperlazza|5|27|QF;Marcel Laurens|6|16|R16;Lee Wilkins|7|45|B;Johana Czako|8|34|4;Rick Stonebraker|9|13|R16;Jason Rojas|10|12|R16;Sanjeh Lok|11|21|QF;Darren Morse|12|10|R16;Richard Hall|13|9|R16;David Day|14|8|R16;Sarah Kate [SK] Jentsch|14|8|R16;Tom Ramsbacher|16|16|QF;Dave Nesbitt|17|0|-;Sherrill Andrea|18|0|-;Sabrina Harrigan|19|0|-;Kayla Kalnasy|20|0|-;Adrian Lama|21|0|-;Billy Koch|22|0|-;Jay Bennett|23|0|-;Jamie Parker|24|0|-;Mollie McDonald|25|0|-;Apurv Singh Gautam|26|0|-
2024#RC#6#Caelan Shanklin|1|76|G;Venugopal Kunnavakkam|2|55|S;Matthew Requa|3|49|B;Whitney Vandiver|4|28|QF;Tri Ngo|5|37|4;Haydee Diaz|6|26|QF
2024#TR#29#Clifton Montgomery|1|76|G;Robert Garcia|2|40|4;Stacey Carmichael|3|54|S;Matthew Epp|4|48|B;Robby Rodriguez Jr.|5|27|QF;Suzi Swanson|6|16|R16;Troy Lensing|7|25|QF;Matthew Fleetwood|8|14|R16;Keith Bain|9|23|QF;Jeffrey Stewart|10|12|R16;Sherry Kessler|11|21|QF;Paul Moreau|12|10|R16;Jessica Garcia|13|9|R16;Kelley Garrett|14|8|R16;Kristie Bocanegra|15|7|R16;Cynthia Dinwiddie|16|6|R16;George Wilhite|17|0|-;Anna Gonzales|18|0|-;Maddison Sossamon|19|0|-;Jonathan Laas|20|0|-;Rebecca Wilhite|21|0|-;Jessica Corbett|22|0|-;Beverly Wygal|23|0|-;Dieter Galvan|24|0|-;Alan Retamozo|25|0|-;Terry Wygal|26|0|-;David Paul|27|0|-;William Flores|28|0|-;Robert Schneider|29|0|-`;
const HY={};HIST.split("\n").forEach(line=>{const [y,d,f,ent]=line.split("#");(HY[d]??={})[+y]={field:+f,e:ent.split(";").map(x=>{const [n,r,p,fin]=x.split("|");return{n,r:+r,p:+p,fin}})}});
const FINW={G:"Gold",S:"Silver",B:"Bronze","4":"4th",QF:"Quarterfinal",R16:"Round of 16","-":"missed top 16"};
let PROJ={},PROJQ={},PHIST={};
const firstOk=(a,b)=>a.startsWith(b)||b.startsWith(a)||((a.length<=2||b.length<=2)&&a[0]==b[0]);
function histMatch(name,ents){const t=normN(name);let h=ents.filter(e=>normN(e.n)==t);if(h.length==1)return h[0];
  const w=t.split(" ");h=ents.filter(e=>{const v=normN(e.n).split(" ");return v[v.length-1]==w[w.length-1]&&firstOk(v[0],w[0])});return h.length==1?h[0]:null}
const YOUTH=`2024|Ringer|17U|FC|17|Levi Harkey|2|398;2024|Ringer|17U|FC|17|Cole Ware|3|395;2024|Ringer|17U|FC|17|Connor Goehring|5|383;2024|Ringer|17U|FC|17|Adam Shackelford|10|364;2024|Ringer|17U|FC|17|Jewel Blakey|13|351;2024|Ringer|13U|FC|3|Jacob Goff|3|320;2024|Ringer|13U|BB|3|Landry Blakey|3|68;2024|Ringer|13U|RC|9|Ellie Booth|2|302;2024|Ringer|17U|BH|3|Chase Manor|1|338;2024|Ringer|17U|BH|3|Joel Bonner|3|309;2025|Next Gen|17U|FC|19|Cole Ware|1|404;2025|Next Gen|17U|FC|19|Connor Goehring|2|404;2025|Next Gen|17U|FC|19|Adam Shackelford|6|397;2025|Next Gen|17U|FC|19|Jewel Blakey|12|378;2025|Next Gen|17U|FC|19|Jacob Goff|16|350;2025|Next Gen|13U|FC|6|Khadijah El-Abid|3|338;2025|Next Gen|17U|RC|12|Caelan Shanklin|3|355;2025|Next Gen|17U|RC|12|Madelyn Yi|5|347;2025|Next Gen|17U|RC|12|Ellie Booth|9|281;2025|Next Gen|13U|RC|5|Vivian Wong|3|278;2025|Next Gen|17U|BH|5|Hasan El-Abid|1|363;2025|Next Gen|17U|BH|5|Joel Bonner|4|303;2025|Next Gen|13U|BB|10|Landry Blakey|6|184;2025|Next Gen|17U|BB|9|Nathan Schoeneberg|1|295;2026|Next Gen|17U|FC|24|Cole Ware|1|414;2026|Next Gen|17U|FC|24|Connor Goehring|4|391;2026|Next Gen|17U|FC|24|Khadijah El-Abid|6|390;2026|Next Gen|17U|FC|24|Jacob Goff|8|383;2026|Next Gen|17U|FC|24|Aiden Maloy|13|366;2026|Next Gen|17U|FC|24|Jewel Blakey|16|364;2026|Next Gen|17U|BH|13|Hasan El-Abid|1|395;2026|Next Gen|17U|BH|13|Joel Bonner|2|383;2026|Next Gen|17U|BB|10|Nathan Schoeneberg|1|284;2026|Next Gen|17U|BB|10|Carter Pearson|7|230;2026|Next Gen|17U|BB|10|Riley Childress|9|201;2026|Next Gen|13U|BB|7|Landry Blakey|5|162;2026|Next Gen|17U|RC|10|Vivian Wong|1|371;2026|Next Gen|17U|RC|10|Madelyn Yi|2|351;2026|Next Gen|17U|RC|10|Ellie Booth|3|338`;
const ADULTSC={"TR":[123,158,168,179,179,186,194,220,223,225,229,229,236,238,246,250,251,251,254,258,258,260,264,264,272,272,284,286,287,288,292,292,294,295],"FC":[296,310,338,343,346,357,369,371,387,389,391,395,397,397,401,401,405,407,407,412,413,415],"BH":[268,321,322,344,351,357,360,363,366,369,374,381,395],"BB":[203,206,228,230,232,235,237,237,242,248,252,253,256,257,264,264,270,271,272,276,276,280,285,285,287,288,288,289,290,290,292,292,305,309,310,314,316,316,323,323,325],"RC":[272,273,287,294,303,307,313,321,324,331,343,349,352,369,370,373,374]};
const YL=YOUTH.split(";").map(l=>{const [y,ev,age,bow,field,n,r,sc]=l.split("|");return{y:+y,ev,age,bow,field:+field,n,r:+r,s:+sc}});
const YLAB={"17U":"Next Gen","13U":"Junior"};
const adultPct=(bow,sc)=>{const a=ADULTSC[bow]||[];if(!a.length)return .5;const below=a.filter(v=>v<sc).length,eq=a.filter(v=>v==sc).length;return Math.min(1,(below+eq/2)/a.length)};
function buildProj(){PROJ={};PROJQ={};PHIST={};const yr=season=="2025"?2025:(+season||2026),PRIOR=0.55,SIG=0.45,N=2000;
  let st=0x9e3779b9;const rnd=()=>{st|=0;st=st+0x6D2B79F5|0;let t=Math.imul(st^st>>>15,1|st);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const gauss=()=>{let u=0,v=0;while(!u)u=rnd();while(!v)v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
  const S={};
  for(const a of A){let num=PRIOR,den=1;const h=[];
    for(const d in HY)for(const y in HY[d]){if(+y>=yr)continue;const Y=HY[d][y],e=histMatch(a.n,Y.e);if(!e)continue;
      const pct=Y.field>1?1-(e.r-1)/(Y.field-1):1,w=(+y==yr-1?2:1)*(d==a.d?1:.5);num+=w*pct;den+=w;h.push({y:+y,d,r:e.r,field:Y.field,p:e.p,fin:e.fin})}
    // Next Gen (17U) and Junior (13U) results: score compared with the adult field in that bow style
    for(const y of YL){if(y.y>yr||y.y<yr-2)continue;if(normN(a.n)!==normN(y.n))continue;
      const w=(y.y==yr?1.5:y.y==yr-1?1:.5)*(y.bow==a.d?1:.5)*(y.age=="13U"?.6:.85);num+=w*adultPct(y.bow,y.s);den+=w;
      h.push({y:y.y,d:y.bow,youth:YLAB[y.age],ev:y.ev,r:y.r,field:y.field,s:y.s})}
    S[a.id]=num/den;PHIST[a.id]=h.sort((x,z)=>z.y-x.y||(x.youth?1:0)-(z.youth?1:0))}
  for(const d of ORDER){const ids=A.filter(a=>a.d==d).map(a=>a.id),tot={},tq={};ids.forEach(i=>{tot[i]=0;tq[i]=0});
    const win=(x,y)=>x&&!y?x:y&&!x?y:!x?null:(S[x]+SIG*gauss()>S[y]+SIG*gauss()?x:y);
    for(let it=0;it<N;it++){const perf={};ids.forEach(i=>perf[i]=S[i]+SIG*gauss());const ord=[...ids].sort((x,y)=>perf[y]-perf[x]);
      ord.forEach((i,k)=>{const v=qualPts(k+1)+(k<CUT?SC.cut:0);tot[i]+=v;tq[i]+=v});
      const sd=ord.slice(0,16);while(sd.length<16)sd.push(null);
      const w1=PAIRS.map(([x,y])=>{const w=win(sd[x-1],sd[y-1]);if(w)tot[w]+=SC.win.r;return w});
      const w2=[0,1,2,3].map(k=>{const w=win(w1[2*k],w1[2*k+1]);if(w)tot[w]+=SC.win.q;return w});
      const l3=[];const w3=[0,1].map(k=>{const x=w2[2*k],y=w2[2*k+1],w=win(x,y);if(w)tot[w]+=SC.win.s;l3.push(x&&y?(w==x?y:x):null);return w});
      let w=win(w3[0],w3[1]);if(w)tot[w]+=SC.win.f;w=win(l3[0],l3[1]);if(w)tot[w]+=SC.win.b}
    ids.forEach(i=>{PROJ[i]=tot[i]/N;PROJQ[i]=tq[i]/N})}}
/* ---- Projections for leagues made on the Commissioner screen: built from every archived Texas Ringer
   and Next Gen (Eyes on Score archive), so they cover youth divisions and update themselves each year.
   The 2026 league keeps the 2024-2025 results typed in above. ---- */
let histFromArchive=false;
async function loadArchiveHistory(){if(LEGACY||histFromArchive)return;
  try{const L=await archiveList();const all=(await Promise.all(L.map(m=>loadEvent(m.id).then(ev=>({m,ev})).catch(()=>null)))).filter(Boolean);
    const H={},codes=Object.keys(DIVISIONS);
    for(const {m,ev} of all){const y=+String((ev.event.days&&ev.event.days[0]&&ev.event.days[0].date)||m.date).slice(0,4);if(!y)continue;const elim=!!ev.event.hasEliminations;
      for(const g of ev.groups||[]){const d=eos2MapGroup(g.className,g.bow||g.key,codes);if(!d)continue;
        const E=(g.entries||[]).filter(e=>e.name&&e.total>0);if(!E.length||(H[d]&&H[d][y]))continue;
        (H[d]??={})[y]={field:E.length,e:E.map(e=>{const r=+e.place||0,f=elim?(+e.finalPlace||0):0,rr=String((e.elimination&&e.elimination.roundReached)||"");
          const fin=f==1?"G":f==2?"S":f==3?"B":f==4?"4":/QF/i.test(rr)?"QF":/R16|16/i.test(rr)?"R16":r>=1&&r<=CUT&&elim?"R16":"-";
          const wins=fin=="G"?SC.win.r+SC.win.q+SC.win.s+SC.win.f:fin=="S"?SC.win.r+SC.win.q+SC.win.s:fin=="B"?SC.win.r+SC.win.q+SC.win.b:fin=="4"?SC.win.r+SC.win.q:fin=="QF"?SC.win.r:0;
          return{n:fixName(e.name),r,p:qualPts(r)+(r>=1&&r<=CUT?SC.cut:0)+wins,fin}})}}}
    if(!Object.keys(H).length)return;
    for(const k of Object.keys(HY))delete HY[k];Object.assign(HY,H);YL.length=0;histFromArchive=true;buildProj();render(true)}
  catch(e){console.warn("archive history",e)}}
const fixName=n=>String(n||"").trim().replace(/\s+/g," ").split(" ").map(w=>w==w.toUpperCase()||w==w.toLowerCase()?w.toLowerCase().replace(/(^|[-'’])([a-z])/g,(m,a,b)=>a+b.toUpperCase()):w).join(" ");
if(!LEGACY)setTimeout(loadArchiveHistory,600); /* new leagues: projections from the archive */
const projR=id=>PROJ[id]!=null?Math.round(PROJ[id]):null;
function histText(id,short){const h=PHIST[id]||[];if(!h.length)return short?"No past Ringer or Next Gen results":"No past Texas Ringer or Next Gen results on file.";
  return h.map(x=>x.youth?`${x.y} ${x.youth}${x.d!=BY[id].d?" ("+(DIV[x.d]||DIVISIONS[x.d]?.name||x.d)+")":""}: #${x.r} of ${x.field}${short?"":" · score "+x.s}`:`${x.y}${x.d!=BY[id].d?" ("+(DIV[x.d]||DIVISIONS[x.d]?.name||x.d)+")":""}: #${x.r}${x.fin!="-"?" · "+FINW[x.fin]:""}${short?"":" · "+x.p+" pts"}`).join(short?" · ":"; ")}
function projRanks(list){const ps=list.map(t=>[t.id,teamProj(t)]);const R={};ps.forEach(([id,p])=>{R[id]=1+ps.filter(([,q])=>q>p+1e-9).length});return R}
const ordn=n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th");
const teamProj=t=>t.picks.reduce((s,id)=>s+(id&&PROJ[id]!=null?PROJ[id]*(t.cap==id?CAPX:1):0),0);
buildPool(HOME);
const SLOTS=[...LG.team];
/* A slot is a division ("BB"), a bow style that takes either youth age class ("BOW:FC"), or "FLEX" */
const slotOk=(slot,d)=>slot=="FLEX"||slot==d||(String(slot).startsWith("BOW:")&&!!DIVISIONS[d]&&DIVISIONS[d].bow==slot.slice(4));
const slotName=slot=>slot=="FLEX"?"Flex":String(slot).startsWith("BOW:")?(DIVISIONS[slot.slice(4)]?.short||slot.slice(4)):slot=="TR"?"Trad":slot;
const slotLong=slot=>slot=="FLEX"?"Flex, any division":String(slot).startsWith("BOW:")?`${DIVISIONS[slot.slice(4)]?.name||slot.slice(4)}, any age class`:DIV[slot];
/* ---- Auto-picks: at the lock, a withdrawn (or moved) archer still on a team is replaced by a random archer from the same
   division (any division for a Flex spot) who isn't already on that team. Same pick on every screen (seeded by team id + spot).
   A withdrawn captain hands the captaincy to the replacement. Saved teams are never changed; the site just counts the replacement. */
const apHash=str=>{let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
/* Auto-pick pool frozen at the field on Fri Dec 4, 10:50 PM, so later adds or withdrawals don't reshuffle other teams. If a chosen archer withdraws later, the next archer in line is used. */
const AP_POOL=new Set(["aaron dominey|FC", "adam shackelford|FC", "aiden maloy|FC", "alex blizzard|FC", "alex gilliam|RC", "amy booth|BB", "andres molina maturino|RC", "andy love|TR", "angela ma|RC", "belinda hale|TR", "bill decker|TR", "brian king|TR", "caelan shanklin|RC", "carson krahe|FC", "carter pearson|BB", "catalina gnoriega|RC", "chap post|RC", "chase manor|BH", "cheyenne mcbride|BB", "chris barden|BB", "chris monaco|BB", "christine mitchell|BH", "cole ware|FC", "connor goehring|FC", "craig cato|BH", "curtis belew|FC", "dan weiss|BB", "dana lampman|TR", "david day|BB", "donnye mitchell|BH", "earle bateman|BB", "ellie booth|RC", "gene cross|TR", "greg chenoweth|FC", "griffin witty|BH", "hasan el-abid|FC", "hector leon|BB", "jack krengel|RC", "jacob goff|FC", "jason gilliland|BH", "jennifer childress|BB", "jeremiah jones|BB", "jeremy woodruff|FC", "jerry lambert|TR", "jessica gilliland|TR", "jessie rhodes|BB", "jewel blakey|FC", "joel bonner|BH", "john blizzard|FC", "john sligh|TR", "john winker|BB", "jon starks|TR", "jordan sullivan|TR", "joshua poindexter|BH", "josiah herrington|FC", "julian castruita|BH", "julie jones|BB", "justin rokohl|TR", "justin sperlazza|BB", "kevin fontenot|FC", "kevin jensen|BB", "khadijah el-abid|FC", "landry blakey|BB", "lesley winker|BB", "levi harkey|FC", "madelyn yi|RC", "marcel laurens|TR", "marcey house|BH", "matt bowen|BH", "matt hudson|BB", "michael davenport|TR", "michael veitch|TR", "mike wynn|FC", "mollie mcdonald|BB", "naila juarez|FC", "nathan schoeneberg|BB", "nathan shaw|BB", "norelis medina|BB", "paul batchelder|TR", "paul lemoine|TR", "philip barnes|TR", "pierce mcadam|RC", "randall chesnutt|FC", "ray arquette|TR", "ray veuleman|FC", "richard bolton|TR", "richard hall|BB", "riley childress|BB", "roger armendariz|TR", "ryan booth|FC", "sam dornan|RC", "sarah phillips|BH", "scooter farber|BB", "scotty segura|BH", "sherry kessler|TR", "sk jentsch|BB", "spanky brooks|BB", "stephen bonds|FC", "stephen ogden|BH", "steve holbert|FC", "suzi swanson|TR", "taylor duhon|TR", "terra timmerman|BH", "tom calpouzos|BB", "tyler mcdaniel|TR", "tyler toomer|BH", "venugopal kunnavakkam|RC", "vivian wong|RC", "will wallace|FC", "william luo|BB", "zachary sleigh|FC"]);const apIn=a=>AP_POOL.has(String(a.n).toLowerCase()+"|"+a.d);
function autoPicksFor(t,picks,cap){picks=picks||t.picks;cap=cap===undefined?t.cap:cap;const out={picks:[...picks],cap,auto:{}};
  if(!locked()||season!=HOME)return out;const used=new Set(picks.filter(id=>id&&BY[id]&&!BY[id].out));
  picks.forEach((id,i)=>{if(!id||!BY[id]||!BY[id].out)return;const c=A.filter(a=>apIn(a)&&!used.has(a.id)&&slotOk(SLOTS[i],a.d)).sort((x,y)=>x.id<y.id?-1:1);if(!c.length)return;
    let k=apHash(String(t.id||"me")+"|"+i+"|"+id)%c.length,n=0;while(c[k].out&&n<c.length){k=(k+1)%c.length;n++}if(c[k].out)return;const r=c[k];used.add(r.id);out.picks[i]=r.id;out.auto[i]=id;if(cap==id)out.cap=r.id});return out}
function applyAuto(){const L=locked()&&season==HOME;const one=(t,id)=>{if(!t||!t.picks)return;if(!L){if(t._op){t.picks=t._op;t.cap=t._oc;delete t._op;delete t._oc;delete t._auto}return}if(!t._op){t._op=[...t.picks];t._oc=t.cap}const r=autoPicksFor({id:id??t.id},t._op,t._oc);t.picks=r.picks;t.cap=r.cap;t._auto=r.auto};
  teams.forEach(t=>one(t));one(me,myId||"me")}
/* ---- League settings: lock time, team, captain and scoring live in js/leagues.js ---- */
const LOCK=new Date(LG.lockAt);
const CUT=LG.scoring.cut;            // top 16 per division move on to eliminations
const SC={cut:LG.scoring.cutBonus,win:{...LG.scoring.win}}; // bonus for the top 16; points per match won
const QCUT=LG.scoring.qualDepth;     // qualification rank points go down to 32nd place
const CAPX=LG.captain;               // captain multiplier
// Qualification rank points: 1st = 32, 2nd = 31 ... 32nd = 1, below 32nd = 0
const qualPts=r=>r>=1&&r<=QCUT?QCUT+1-r:0;
const RLAB={r:"Round of 16",q:"Quarterfinal",s:"Semifinal",f:"Gold match",b:"Bronze match"};
const PAIRS=[[1,16],[8,9],[5,12],[4,13],[3,14],[6,11],[7,10],[2,15]];
const MIDS=["r0","r1","r2","r3","r4","r5","r6","r7","q0","q1","q2","q3","s0","s1","f","b"];
const MAXP=qualPts(1)+SC.cut+SC.win.r+SC.win.q+SC.win.s+SC.win.f;
const LS=LEGACY?"ringerFantasy.v1":"ringerFantasy.v1:"+LID; /* each league saves its own practice team on this device */
const $=s=>document.querySelector(s);
const view=$("#view");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>(Math.round(n*10)/10).toString();

let mode="loading",db=null,fs=null,fa=null,auth=null,authUser=null,myId=null,isAdmin=false,isOwner=false,canWrite=true,loadedMine=false,slow=false,authMode="in";
let me={name:"",picks:Array(7).fill(null),cap:null};
let teams=[],teamsRaw=[],league={scores:{},xs:{},qr:{},seeds:{},elim:{},lock:"auto",season:HOME,link:"",bbTalk:true},DET={},lastRep="",linkDraft=null,testArm=false,autoT=null,pulling=false;
let afilter="ALL",q="",sort="name",pendingSlot=null,cdiv="BB",rdiv="BB",resetArm=false,clearArm=false,pend=false,saveT=null;

const cleanTeam=(d,id)=>{const p=Array.isArray(d?.picks)?d.picks.slice(0,7):[];while(p.length<7)p.push(null);
  const picks=p.map(x=>typeof x=="string"&&BY[x]?x:null);return{id,owner:typeof d?.owner=="string"?d.owner.slice(0,60):"",name:typeof d?.name=="string"?d.name.slice(0,40):"",picks,cap:picks.includes(d?.cap)?d.cap:null,at:typeof d?.at=="number"?d.at:null}};
const atv=t=>t&&typeof t.at=="number"?t.at:Infinity;
const cleanLeague=d=>{const sn=SEASONS[d?.season]?d.season:HOME;if(sn!==season){buildPool(sn);poolChanged()}const num=src=>{const o={};if(src&&typeof src=="object")for(const k in src){const v=Number(src[k]);if(BY[k]&&Number.isFinite(v))o[k]=v}return o};
  const seeds={},elim={};
  for(const dv of ORDER){const sd=d?.seeds?.[dv];if(Array.isArray(sd))seeds[dv]=Array.from({length:16},(_,i)=>typeof sd[i]=="string"&&BY[sd[i]]&&BY[sd[i]].d==dv?sd[i]:null);
    const e=d?.elim?.[dv];if(e&&typeof e=="object"){const o={};for(const k of MIDS)if(typeof e[k]=="string"&&BY[e[k]])o[k]=e[k];elim[dv]=o}}
  const link=typeof d?.link=="string"&&/^https:\/\//.test(d.link)?d.link.slice(0,500):"";
  return{season:sn,link,scores:num(d?.scores),xs:num(d?.xs),qr:num(d?.qr),seeds,elim,lock:["auto","locked","open"].includes(d?.lock)?d.lock:"auto",bbTalk:d?.bbTalk!==false,baleScores:d?.baleScores!==false}};

function locked(){return league.lock=="locked"||(league.lock!="open"&&Date.now()>=LOCK.getTime())}
function qual(d){const xs=A.filter(a=>a.d==d&&league.scores[a.id]!=null).map(a=>({id:a.id,s:league.scores[a.id],x:league.xs[a.id]||0,r:league.qr[a.id]}));
  /* Rank by score, then 7s. The Eyes on Score rank only breaks exact ties (it can report #1 for everyone mid-event). */
  const tb=(o,r)=>o.s==r.s&&o.x==r.x&&o.r>0&&r.r>0&&o.r<r.r;
  xs.sort((a,b)=>b.s-a.s||b.x-a.x||(a.r||999)-(b.r||999)||BY[a.id].n.localeCompare(BY[b.id].n));
  xs.forEach(r=>{r.rank=1+xs.filter(o=>o.s>r.s||(o.s==r.s&&o.x>r.x)||tb(o,r)).length});return xs}
function bracket(d){const S=league.seeds[d];if(!S)return null;const E=league.elim[d]||{},M={};
  const mk=(id,rd,a,b,dA,dB)=>{const m={id,rd,a:a||null,b:b||null,dead:false,bye:false,w:null};
    if(!a&&!b&&dA&&dB)m.dead=true;else if(a&&!b&&dB){m.w=a;m.bye=true}else if(b&&!a&&dA){m.w=b;m.bye=true}
    else if(a&&b&&(E[id]==a||E[id]==b))m.w=E[id];M[id]=m;return m};
  PAIRS.forEach(([x,y],k)=>{const a=S[x-1],b=S[y-1];mk("r"+k,"r",a,b,!a,!b)});
  for(let k=0;k<4;k++){const x=M["r"+2*k],y=M["r"+(2*k+1)];mk("q"+k,"q",x.w,y.w,x.dead,y.dead)}
  for(let k=0;k<2;k++){const x=M["q"+2*k],y=M["q"+(2*k+1)];mk("s"+k,"s",x.w,y.w,x.dead,y.dead)}
  mk("f","f",M.s0.w,M.s1.w,M.s0.dead,M.s1.dead);
  const lo=m=>m.w&&!m.bye?(m.w==m.a?m.b:m.a):null;
  mk("b","b",lo(M.s0),lo(M.s1),M.s0.dead||M.s0.bye,M.s1.dead||M.s1.bye);return M}
function pts(){const R={};
  for(const d of ORDER){const S=league.seeds[d];
    qual(d).forEach(r=>{R[r.id]={rank:r.rank,q:qualPts(r.rank),cut:(S?S.includes(r.id):r.rank<=CUT)?SC.cut:0,e:0}});
    const M=bracket(d);if(M)for(const id of MIDS){const m=M[id];if(m.w&&!m.dead){(R[m.w]??={rank:null,q:0,cut:SC.cut,e:0}).e+=SC.win[m.rd]}}}
  const P={};for(const k in R){R[k].tot=R[k].q+R[k].cut+R[k].e;P[k]=R[k].tot}DET=R;return P}
const seedOf=id=>{const S=league.seeds[BY[id].d];return S?S.indexOf(id)+1:0};
function status(id){const r=DET[id];if(!r)return null;const d=BY[id].d,M=bracket(d);
  if(!M)return`Qualified #${r.rank}${r.rank<=CUT?"":" · below the cut"}`;
  const sd=seedOf(id);if(!sd)return`Qualified #${r.rank} · missed the cut`;
  const pre="Seed "+sd+" · ",has=m=>m.a==id||m.b==id;
  if(M.f.w&&has(M.f))return pre+(M.f.w==id?"Gold":"Silver");
  if(M.b.w&&has(M.b))return pre+(M.b.w==id?"Bronze":"4th place");
  for(const k of MIDS){const m=M[k];if(k!="b"&&has(m)&&m.w&&m.w!=id)return pre+(m.rd=="s"?"in the bronze match":"out in the "+RLAB[m.rd].toLowerCase())}
  for(const k of MIDS){const m=M[k];if(has(m)&&!m.w)return pre+"alive: "+RLAB[m.rd].toLowerCase()}
  return pre.slice(0,-3)}
/* Points math shown under each archer: e.g. (30 3rd + 5 top 16) x captain multiplier, e.g. x 1.5 = 52.5 */
function winsOf(id){const a=BY[id];if(!a)return 0;const M=bracket(a.d);if(!M)return 0;let n=0;for(const k of MIDS){const m=M[k];if(m.w==id&&!m.dead)n++}return n}
function ptsEq(id,cap){const D=DET[id],a=BY[id];if(!a)return"";const m=cap?CAPX:1;
  if(!D){const q=qNow(id),lf=liveFP()[id];if(q.of&&q.shot&&q.shot<q.of&&lf)return`<small class="peq lv">≈ ${fmt(lf.pts)}${cap?` × ${CAPX} <i>captain</i> = ${fmt(lf.pts*CAPX)}`:""} <i>if qualification ended now</i></small>`;return""}
  const w=winsOf(id),parts=[];
  if(D.rank)parts.push(`${D.q} <i>${ordn(D.rank)}</i>`);
  parts.push(D.cut?`${D.cut} <i>top ${CUT}</i>`:`0 <i>missed top ${CUT}</i>`);
  if(D.e)parts.push(`${D.e} <i>${w} win${w==1?"":"s"}</i>`);
  const sum=parts.join(" + "),many=parts.length>1;
  const eq=cap?`${many?"(":""}${sum}${many?")":""} × ${CAPX} <i>captain</i> = ${fmt(D.tot*CAPX)}`:`${sum} = ${fmt(D.tot)}`;
  const prov=!league.seeds[a.d]?` <i class="peqp">· until qualification ends</i>`:"";
  return`<small class="peq">${eq}${prov}</small>`}
const brk=id=>{const r=DET[id];return r?`Qual ${r.q+r.cut} + Elims ${r.e}`:""};
function teamTotal(t,P){let s=0;t.picks.forEach(id=>{if(id&&P[id]!=null)s+=P[id]*(t.cap==id?CAPX:1)});return s}
const anyScores=()=>Object.keys(league.scores).length>0;
const esc2=esc;

function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove("show"),2600)}

function lockText(){if(locked())return"Lineups locked";const ms=LOCK-Date.now();const d=Math.floor(ms/864e5),h=Math.floor(ms%864e5/36e5),m=Math.floor(ms%36e5/6e4);
  return"Lineups lock in "+(d?d+"d "+h+"h":h?h+"h "+m+"m":m+"m")}
function liveHeader(){$("#sub").textContent=SEASONS[season].label;const r=route();
  $("#nav").innerHTML=[["results","Live Scores"],["scoreboard","📺 Live Scoring TV"],["bales","🎯 Bale Assignments"]].map(([h,l])=>`<a href="#${h}" class="${r==h?"on":""}">${l}</a>`).join("")+`<a href="${ROOT}live/" class="ext">All live events</a>`}
function header(){if(SITE=="live")return liveHeader();$("#sub").textContent=SEASONS[season].label+" · "+A.filter(x=>!x.out).length+" archers across "+ORDER.length+(ORDER.every(d=>DIVISIONS[d]&&DIVISIONS[d].age=="adult")?" adult":"")+" divisions";$("#sub").classList.toggle("testm",season=="2025");const p=$("#lockpill");p.textContent=lockText();p.classList.toggle("lk",locked());
  const r=route();const G=isGuest();const tabs=G?[["results","Live Scores"],["live","Fantasy Live"],["schedule","Event Info"],["archers","Archers"],["awards","Prizes"],["rules","Rules"]]:[["team","My Team"],["live","Fantasy Live"],["results","Live Scores"],["schedule","Event Info"],["archers","Archers"],["standings","Standings"],["awards","Prizes"],["rules","Rules"]];
  const ac=$("#acct");ac.innerHTML=authUser?`Signed in as ${esc(ownerName())}${authUser.email?` <small class="acem">(${esc(authUser.email)})</small>`:""} · ${(authUser.providerData||[]).some(p=>p.providerId=="google.com")?`<button class="lnk" data-act="switchacct">Switch Google account</button> · `:""}<button class="lnk" data-act="signout">Sign out</button>`:(mode=="shared"?`<a class="lnk${G?" gjoin":""}" href="#team" data-act="wantsignin">${G&&!locked()?"Join the league":"Sign in"}</a>`:"");
  /* Phones show the main tabs plus a More button for the rest */
  const MAIN=G?["results","live","archers","awards"]:["team","live","standings","archers"];
  $("#nav").classList.toggle("open",navMore);
  $("#nav").innerHTML=tabs.map(([h,l])=>`<a href="#${h}" class="${r==h?"on":""}${h=="live"&&liveNow()?" lvon":""}${!MAIN.includes(h)&&r!=h?" sec2":""}">${h=="live"&&liveNow()?'<span class="lvdot" aria-hidden="true"></span>':""}${l}${h=="standings"&&wallNew()?`<span class="ndot" aria-label="${wallNew()} new trash talk posts"></span>`:""}</a>`).join("")+`<button class="navmore" data-act="navmore" aria-expanded="${navMore}">${navMore?"Less ▴":"More ▾"}</button>`}
const ROUTES=["team","live","archers","results","schedule","bales","standings","awards","rules","commish","checkin","bigboard","scoreboard"];
let guestPref=false,showSignin=false,navMore=false;try{guestPref=localStorage.getItem("rfGuest")=="1"}catch{}
const isGuest=()=>mode=="shared"&&!authUser&&(locked()||guestPref);
let follow=null;try{follow=localStorage.getItem("rfFollow")}catch{}
const followT=()=>follow&&teams.find(t=>t.id==follow&&t.picks.some(Boolean));
function devApply(){if(devTest&&!devApplied){devApplied=true;const d=devLoad();league=cleanLeague(d.league||{season:"2025",lock:"locked"});live=d.live?cleanLive(d.live):null;devTeamsApply();buildProj()}}let devApplied=false;
/* texasringer.live/live/ shows only the live scoring screens */
const LIVE_ROUTES=["results","scoreboard","bales"];
/* Everything a commissioner does is on the Commissioner page: old #commish / #checkin links go there */
function route(){const h=location.hash.slice(1);if((h=="commish"||h=="checkin")&&SITE!="live"){location.replace(ROOT+"commish/"+(LEGACY?"#legacy":"#e:"+encodeURIComponent(LID)+"/"+(h=="checkin"?"checkin":"fantasy")));return"results"}if(SITE=="live")return LIVE_ROUTES.includes(h)?h:"results";if(/^tm\//.test(h))return"tm";if(isGuest()&&h=="standings")return"live";return ROUTES.includes(h)?h:(isGuest()?"results":"team")}

function render(force){devApply();try{applyAuto()}catch(e){console.warn("auto",e)}if(!schedSkip){try{schedRead()}catch{}try{infoRead()}catch{}}schedSkip=false;if(devTest&&season=="2025"&&!teams.some(t=>String(t.id).startsWith("dev")))devTeamsApply();const ae=document.activeElement;
  if(!force&&ae&&ae.matches("input:not([type=checkbox]),select,textarea")&&view.contains(ae)){pend=true;return}
  pend=false;const r=route();if(r=="standings")markWallSeen();eosResume();header();
  document.body.classList.toggle("bb",r=="bigboard"||r=="scoreboard"||r=="bales");if(r=="bales"){view.innerHTML=baleBoardView();drawQR();tickSpeed();return}if(r=="scoreboard"){view.innerHTML=scoreBoardView();drawQR();sbFit();pcFit();tickSpeed();bbNextAlert();return}if(r=="bigboard"){view.innerHTML=bigBoardView();drawQR();bbFitFeed();sbFitBr();pcFit();tickSpeed();bbDemoCheck();bbNextAlert();return}
  view.innerHTML=(devTest?`<div class="devbar"><span>🧪 Test mode on this device only. Players see the real site.</span><button class="btn sm" data-act="devoff">Turn off</button></div>`:"")+notes()+(r=="team"?teamView():r=="live"?liveView():r=="archers"?archersView():r=="standings"?`<div class="stwrap"><div class="stcol">${standingsView()}</div>${wallView()}</div>`:r=="awards"?awardsView():r=="results"?resultsView():r=="rules"?rulesView():r=="schedule"?scheduleView():r=="tm"?teamPageView():commishView());
}

function notes(){let s="";
  {const out=!locked()&&me&&me.picks?me.picks.filter(id=>id&&BY[id]&&BY[id].out):[];if(out.length&&route()!="team")s+=`<p class="note warn wdnote"><b>${out.map(id=>esc(BY[id].n)).join(" and ")} ${out.length>1?"are":"is"} no longer shooting.</b> Pick a replacement on <a href="#team">My Team</a> before lineups lock ${esc(lockShort())}${me.cap&&out.includes(me.cap)?", and choose a new captain":""}. If you don't, the site gives you a random archer from the same division at the lock.</p>`}
  if(season=="2025"&&!devTest)s+=`<p class="note warn"><b>Test mode.</b> The site is showing last year's (2025) field and results for testing. ${isAdmin||mode=="local"?"Switch back to the 2026 field on the Commissioner tab when you're done.":"Your real 2026 team is safe and comes back when testing ends. Changes made during testing aren't saved."}</p>`;
  if(mode=="loading")s+=`<p class="note">${slow?"Can't reach the league data yet. Check your connection, or the Firebase setup steps.":"Loading the league…"}</p>`;
  if(mode=="local")s+=`<p class="note warn">Setup isn't finished, so this is practice mode: picks are saved in this browser only. Fill in config.js with your Firebase settings to turn on the shared league.</p>`;
  return s}
function ownerName(){return authUser?(authUser.displayName||(authUser.email||"Player").split("@")[0]).slice(0,60):""}
function lockShort(){return LOCK.toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit",timeZone:"America/Chicago"}).replace(",","")}
function welcomeView(){const lk=locked();return`<div class="card welc"><h2>Welcome to the <span>${esc(season)} Texas Ringer</span></h2><p class="meta">${lk?"Lineups are locked, but anyone can follow along live.":"Play the fantasy league, or just follow the tournament live. You can switch any time."}</p>
  <button class="btn wbig" data-act="wantsignin">${lk?"I have a team · Sign in":"Build a team"}</button><p class="meta sm wsub">${lk?"Sign in with the account you used to make your team.":"Pick 7 archers · free · lineups lock "+esc(lockShort())}</p>
  <button class="btn ghost wbig" data-act="goguest">Watch as a guest</button><p class="meta sm wsub">Live scores, brackets and the fantasy league. No account needed.</p></div>`}
function guestView(){return`<div class="gchoice"><div class="card gopt"><h2>Just watching?</h2><p class="meta">Lineups are locked for the 2026 Ringer, but anyone can follow along. See every match, upset and record live, and follow any team in the league.</p><a class="btn" href="#live" style="text-decoration:none;display:inline-block">Continue as guest</a></div>${signInView()}</div>`}
function signInView(back){const lk=locked();const up=authMode=="up"&&!lk;return`<div class="card signin"><h2>${lk?"I have a team":"Join the league"}</h2><p class="meta">${lk?"Sign in with the account you used to make your team.":"Sign in to build your team. Anyone can browse the archers and standings."}</p>${lk?"":`<p class="meta privn">${PRIV_NOTE}</p>`}
  <button class="btn gbtn" data-act="google">Continue with Google</button><div class="or">or use email</div>
  <form id="ef">${up?`<label>Your name<input type="text" id="en" maxlength="40" autocomplete="name" required></label>`:""}
  <label>Email<input type="email" id="ee" autocomplete="email" required></label>
  <label>Password<input type="password" id="ep" minlength="6" autocomplete="${up?"new-password":"current-password"}" required></label>
  <button class="btn" type="submit">${up?"Create account":"Sign in"}</button></form>
  <p class="row" style="margin:12px 0 0">${lk?"":`<button class="lnk" data-act="authmode">${up?"Have an account? Sign in":"New here? Create an account"}</button>`}${up?"":`<button class="lnk" data-act="reset">Forgot password?</button>`}</p>
  ${back?`<p class="meta sm" style="margin:10px 0 0"><button class="lnk" data-act="goguest">← Just watching? Continue as a guest</button></p>`:""}<p class="err" id="aerr" role="alert"></p></div>`}
const AERR={"auth/invalid-credential":"That email and password don't match.","auth/wrong-password":"That email and password don't match.","auth/user-not-found":"No account with that email yet. Create one instead.","auth/email-already-in-use":"That email already has an account. Sign in instead.","auth/weak-password":"Use at least 6 characters for the password.","auth/invalid-email":"That email doesn't look right.","auth/unauthorized-domain":"This web address isn't on Firebase's authorized domains list yet (setup step 4).","auth/operation-not-allowed":"That sign-in method isn't turned on in Firebase yet (setup step 4).","auth/too-many-requests":"Too many tries. Wait a minute and try again."};
function aerr(e){if(e&&(e.code=="auth/popup-closed-by-user"||e.code=="auth/cancelled-popup-request"))return;const el=$("#aerr");if(el)el.textContent=AERR[e&&e.code]||"Something went wrong: "+(e&&e.code||e)}
// Tournament tracker: each archer's path Qualified -> Top 16 -> R16 -> QF -> SF -> Medal
const STEPS=["Qual","Top 16","R16","QF","SF","Medal"];
function path(id){const r0=pathSteps(id);const st=r0.st;const medal=["gold","silver","bronze"].includes(st[5].c);
  const out=!medal&&st[5].c!="now"&&st.some(x=>x.c=="out"||x.c=="projout");
  return{st,started:r0.started,medal:medal?st[5].c:null,out,alive:r0.started&&!out&&!medal}}
function pathSteps(id){const st=STEPS.map(t=>({c:"todo",t}));const r=DET[id];const d=BY[id].d;let alive=true;
  if(!r)return{st,alive,started:false};
  st[0]={c:"done",t:"#"+r.rank};
  const S=league.seeds[d],M=bracket(d);
  if(!S){st[1]=r.rank<=CUT?{c:"proj",t:"Top 16"}:{c:"projout",t:"Top 16"};return{st,alive:r.rank<=CUT,started:true}}
  if(!S.includes(id)){st[1]={c:"out",t:"Top 16"};return{st,alive:false,started:true}}
  st[1]={c:"done",t:"Seed "+(S.indexOf(id)+1)};
  const has=m=>m&&(m.a==id||m.b==id);
  const step=(i,m)=>{if(!has(m))return false;if(!m.w){st[i]={c:"now",t:STEPS[i]};return false}
    if(m.w==id){st[i]={c:"done",t:m.bye?"Bye":STEPS[i]};return true}st[i]={c:"out",t:STEPS[i]};return false};
  const r16=MIDS.slice(0,8).map(k=>M[k]).find(has);if(!step(2,r16)){alive=st[2].c!="out";return{st,alive,started:true}}
  const qf=MIDS.slice(8,12).map(k=>M[k]).find(has);if(!step(3,qf)){alive=st[3].c!="out";return{st,alive,started:true}}
  const sf=[M.s0,M.s1].find(has);
  if(!step(4,sf)){if(st[4].c=="out"){// lost semifinal: still shooting for bronze
      if(!M.b.w&&has(M.b))st[5]={c:"now",t:"Bronze?"};else if(M.b.w==id)st[5]={c:"bronze",t:"Bronze"};else if(has(M.b)){st[5]={c:"out",t:"4th"};alive=false}
      return{st,alive:alive&&st[5].c!="out",started:true}}return{st,alive,started:true}}
  if(!M.f.w)st[5]={c:"now",t:"Gold?"};else st[5]=M.f.w==id?{c:"gold",t:"Gold"}:{c:"silver",t:"Silver"};
  return{st,alive:!M.f.w,started:true}}
function tracker(P){const ids=me.picks.filter(Boolean),sc=anyScores();
  const paths=ids.map(id=>[id,path(id)]);const alive=paths.filter(([,p])=>p.alive).length;
  const medals=paths.filter(([,p])=>p.medal).length,done=sc&&paths.length&&paths.every(([,p])=>!p.alive&&p.started);
  const list=teams.filter(t=>t.picks.some(Boolean)).map(t=>({id:t.id,tot:teamTotal(t,P)})).sort((a,b)=>b.tot-a.tot);
  const myTot=teamTotal(me,P);const rank=1+list.filter(t=>t.tot>myTot+1e-9).length;
  const ord=n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th");
  const myProj=teamProj(me),diff=myTot-myProj;
  const sum=`<div class="sum"><div><b>${sc?fmt(myTot):"0"}</b><span>points</span>${sc?`<small class="pj ${diff>=0?"up":"down"}">${(diff>=0?"+":"")+fmt(Math.round(diff))} vs projected</small>`:""}</div>
    <div class="pjbox"><b>${Math.round(myProj)}</b><span>projected</span></div>
    ${(()=>{const PR=projRanks(teams.filter(t=>t.picks.some(Boolean)).map(t=>t.id==myId||t.id=="me"?{...t,...me}:t));const pr=PR[myId||"me"];return`<div><b>${sc&&list.length>1?ord(rank):pr&&list.length>1?ord(pr):"–"}</b><span>${list.length>1?(sc?"of ":"projected, of ")+list.length+" teams":"league rank"}</span>${sc&&pr&&list.length>1?`<small class="pj">projected ${ordn(pr)}</small>`:""}</div>`})()}
    ${done?`<div><b>${medals}</b><span>medal${medals==1?"":"s"} won</span></div>`:`<div><b>${ids.length?(sc?alive:ids.length)+"/"+ids.length:"0"}</b><span>${sc?"still shooting":"archers picked"}</span></div>`}</div>`;
  const rows=SLOTS.map((s,i)=>{const id=me.picks[i];if(!id)return`<li class="tr emp"><span class="num">${i+1}</span><span class="meta">Empty ${s=="FLEX"?"Flex":DIV[s]} slot</span></li>`;
    const pth=paths.find(x=>x[0]==id)[1],c=me.cap==id,p=P[id];
    return`<li class="tr${pth.out?" gone":""}"><span class="num${c?" cp":""}">${i+1}</span><div class="nm avw">${av(BY[id].n,"md")}<div><b>${esc(BY[id].n)}</b><small>${DIV[BY[id].d]}${c?" · Captain "+CAPX+"×":""}</small></div></div>
      <div class="tpw"><b class="tp">${p==null?"–":fmt(c?p*CAPX:p)}</b><small class="pj">proj ${fmt(Math.round((PROJ[id]||0)*(c?CAPX:1)))}${c?` (${Math.round(PROJ[id]||0)} × ${CAPX})`:""}</small></div><div class="steps">${pth.st.map(x=>`<span class="stp ${x.c}">${esc(x.t)}</span>`).join("")}</div></li>`}).join("");
  return`<div class="trk card"><h3>${esc(me.name||"Tournament tracker")}</h3><p class="meta trk-sub">Tournament tracker</p>${sum}<ol class="trl">${rows}</ol>
    <p class="leg"><span class="stp done">Done</span><span class="stp now">Shooting now</span><span class="stp proj">On track</span><span class="stp out">Out</span>${sc?"":" Fills in as scores are posted."}</p></div>`}
const named=()=>me.name.trim().length>=2;
function nameView(){return`<div class="card namebox"><h2>First, name your team</h2><p class="meta">Every team needs a name to enter the league. It's what everyone sees in the standings.</p><p class="meta privn">${mode=="shared"?PRIV_NOTE:""}</p>
  <form id="nf"><label for="nf-name" class="tn">Team name</label><div class="row" style="margin:6px 0 0"><input type="text" id="nf-name" maxlength="40" minlength="2" required placeholder="e.g. Bale 4 Bandits" autocomplete="off"><button class="btn" type="submit">Save and pick archers</button></div></form>
  <p class="err" id="nf-err" role="alert"></p></div>`}
function teamView(){if(mode=="shared"&&!authUser)return (isGuest()||showSignin)?signInView(true):welcomeView();if(!named()&&!locked()&&mode!="loading")return nameView();const P=pts(),L=locked(),dis=L||!canWrite||mode=="loading";
  const needCap=!L&&!me.cap&&me.picks.some(Boolean);
  const rows=SLOTS.map((s,i)=>{const id=me.picks[i],a=id&&BY[id],bw=String(s).startsWith("BOW:"),lab=s=="FLEX"?"Flex":bw?slotLong(s):DIV[s];
    if(!a)return`<li class="slot empty"><span class="num">${i+1}</span><div class="who"><small>${lab}</small><button class="pickbtn" data-act="pick" data-i="${i}" ${dis?"disabled":""}>+ Pick ${s=="FLEX"?"an archer from any division":bw?"a "+(DIVISIONS[s.slice(4)]?.name||"")+" archer, either age class":"a "+DIV[s]+" archer"}</button></div></li>`;
    const p=P[id],c=me.cap==id,st=status(id);
    const ap=me._auto&&me._auto[i]&&BY[me._auto[i]];return`<li class="slot${c?" cap":""}"><span class="num">${i+1}</span><div class="who"><small>${lab}${s=="FLEX"||bw?" · "+DIV[a.d]:""}${c?" · Captain":""}</small><b>${esc(a.n)}</b>${ap?`<span class="apick">Auto-pick for ${esc(ap.n)} (withdrew)</span>`:""}${a.out?`<span class="capwarn">${a.moved?"Moved to "+DIV[a.moved]+". Tap":"Withdrawn from the Ringer. Tap"} × and pick someone else${L?"":" before lineups lock"}.</span>`:`<span class="meta">${st?esc(st):"Bale "+a.b+" · "+a.t}</span>${ptsEq(id,c)}`}</div><div class="pts">${p==null?"–":fmt(c?p*CAPX:p)}<small class="pj">proj ${fmt(Math.round((PROJ[id]||0)*(c?CAPX:1)))}${c?` (${Math.round(PROJ[id]||0)} × ${CAPX})`:""}</small></div>
      <div class="acts"><button class="ic${c?" on":""}${needCap?" glow":""}" data-act="cap" data-i="${i}" title="Captain scores ${CAPX}×" aria-label="Make ${esc(a.n)} captain" ${dis?"disabled":""}>C</button><button class="ic" data-act="rm" data-i="${i}" aria-label="Remove ${esc(a.n)}" ${dis?"disabled":""}>×</button></div></li>`}).join("");
  const filled=me.picks.filter(Boolean).length;
  const tw=wallView(true);
  return`${L?tw:""}<div class="grid"><div>${tracker(P)}</div>
  <div class="card"><label class="tn">Team name <span class="req">(required)</span><input type="text" id="tname" required minlength="2" maxlength="40" placeholder="e.g. Bale 4 Bandits" value="${esc(me.name)}" ${dis?"disabled":""}></label>
  ${needCap?`<div class="capcall"><b>Pick your captain.</b> Tap <span class="cmini">C</span> next to the archer you think will score the most. Your captain's points count ${CAPX}×.</div>`:""}
  <ol class="roster">${rows}</ol>
  <div class="total"><span>${filled}/7 archers${filled&&!me.cap?" · <b class=\"capwarn\">no captain yet</b>":""}</span><span class="tots"><b>${anyScores()?fmt(teamTotal(me,P)):"0"} pts</b><small class="pj">Projected total: ${Math.round(teamProj(me))}</small></span></div>
  <div class="row" style="margin:12px 0 0"><button class="btn sharebtn" data-act="sharecard" ${me.picks.some(Boolean)?"":"disabled"}>Share my team</button></div>
  <div class="status" id="status">${L?"Lineups are locked. Good luck out there.":""}</div></div></div>${L?"":tw}`}

function ownMap(){const o={};teams.forEach(t=>t.picks.forEach(id=>{if(id)o[id]=(o[id]||0)+1}));return o}
const RINGER25={t:"2025 Texas Ringer results",u:"https://texasringer.eyesonscore.com/events/2025/"};
const SCOUT={
"Matt Hudson":{f:["Won the Barebow class at the 2023 Lancaster Archery Classic","Took a big win at the 2025 USA Archery Target Nationals","Oklahoma archer who shoots for Hoyt and co-hosts the 3 Under Podcast"],s:[{t:"Oklahoma Archery podcast (Sept 2025)",u:"https://blubrry.com/1989138/148275759/oklahoma-archery-visits-with-matt-hudson"},{t:"The Push podcast",u:"https://thepushpodcast.libsyn.com/episode-275-defending-lancaster-champion-matt-hudson"}]},
"John Winker":{f:["Owns First Flight Archery in Raleigh, North Carolina","Elite Barebow competitor who has talked about his mental game and coming back from a serious injury","His wife, Lesley Winker, is also in this year's Barebow field"],s:[{t:"The Push podcast (Apr 2025)",u:"https://metacast.app/podcast/the-push---a-traditional-archery-podcast/PzAgI6JQ/episode-333---john-winker/Ro25SzyA"}]},
"Jeremiah Jones":{f:["Defending Texas Ringer Barebow champion: top qualifier and gold medal in 2025","Shot barebow for Team USA at the 2024 World Archery 3D Championships in Slovenia"],s:[RINGER25,{t:"USA Archery: 2024 World 3D team",u:"https://www.usarchery.org/news/usa-archers-aiming-to-be-kings-and-queens-of-the-castle-at-world-3d-championships"}]},
"Michael Davenport":{f:["Won USA Archery longbow national titles at both Field and 3D Nationals in 2026","Shot longbow for Team USA at the 2024 World Archery 3D Championships in Slovenia","Featured on The Push podcast in May 2026 as a longbow big-buck hunter","Qualified 3rd in Traditional at the 2025 Ringer"],s:[{t:"USA Archery: 3D Nationals",u:"https://www.usarchery.org/news/with-3d-complete-a-handful-of-archers-depart-yankton-with-not-one-but-two-national-titles"},{t:"USA Archery: 2024 World 3D team",u:"https://www.usarchery.org/news/usa-archers-aiming-to-be-kings-and-queens-of-the-castle-at-world-3d-championships"},{t:"The Push podcast (May 2026)",u:"https://directory.libsyn.com/episode/index/show/thepushpodcast/id/41175125"}]},
"Julie Jones":{f:["Defending Texas Ringer Traditional champion: won gold in 2025 from the 8th seed","Won team bronze for the USA at the 2024 World Archery 3D Championships in Slovenia, shooting traditional","Made Team USA again for the 2026 World 3D Championships, alongside her husband Daniel in the traditional division"],s:[{t:"USA Archery: 2024 World 3D bronze",u:"https://usarchery.org/news/team-triumphs-for-the-usa-at-the-world-archery-3d-championships"},{t:"USA Archery: 2026 World 3D team",u:"https://www.usarchery.org/news/youth-experience-medalists-returning-archers-and-debutants-make-up-the-usa-s-team-for-world-3d"},RINGER25]},
"Jon Starks":{f:["Silver medal in Traditional at the 2025 Ringer after qualifying 2nd"],s:[RINGER25]},
"Sawyer Sullivan":{f:["World-class compound shooter: won three golds for Team USA at the 2024 World Cup in Yecheon, Korea","Has been ranked as high as 5th in the world in men's compound","Top qualifier in Freestyle Compound at the 2025 Ringer"],s:[{t:"USA Archery: World Cup triple gold",u:"https://www.usarchery.org/news/compound-class-shines-through-at-world-cup-stage-2-with-triple-gold-for-the-usa-and-sawyer-sullivan"},{t:"World Archery profile",u:"https://worldarchery.sport/athlete/30898"}]},
"Ryan Booth":{f:["Represented Team USA in compound men at the 2025 World University Games in Essen, Germany, competing for Texas A&M","Top qualifier and silver medalist in Freestyle Compound at the 2024 Ringer","Back in the quarterfinals in 2025 after qualifying 6th"],s:[{t:"USA Archery: World University Games team",u:"https://www.usarchery.org/news/usa-s-collegiate-archery-talent-tackling-the-best-of-the-rest-at-the-world-university-games"},{t:"2024 Texas Ringer results",u:"https://texasringer.eyesonscore.com/events/2024/"},RINGER25]},
"Carson Krahe":{f:["Won Freestyle Compound gold at the 2024 Ringer from the 7th seed, then reached the quarterfinals in 2025","Won team bronze for the USA at the 2023 World Archery Youth Championships and at a 2024 World Cup stage","Has been ranked in the world top 70 in women's compound"],s:[{t:"World Archery profile",u:"https://worldarchery.sport/athlete/39662"},RINGER25]},
"Griffin Witty":{f:["Defending Texas Ringer Bowhunter champion: top qualifier and gold medal in 2025","Ranked the No. 2 fixed-pins archer in the US under-18 division for the 2024 outdoor season","Named to the 2026 U.S. Archery Team in fixed pins men","Trains with Aslan Archery Academy in Colorado"],s:[{t:"USA Archery: 2026 U.S. Archery Team",u:"https://www.usarchery.org/news/usa-archery-s-high-performance-programs-providing-next-generation-of-talent-as-2026-usat-confirms"},{t:"Chickasaw Nation feature (Dec 2024)",u:"https://chickasaw.net/News/Press-Releases/Release/Griffin-ranks-second-as-USA-archer-63541.aspx"},RINGER25]},
"Craig Cato":{f:["Qualified 2nd in Bowhunter at the 2025 Ringer and reached the quarterfinals"],s:[RINGER25]},
"Alex Gilliam":{f:["Silver medal in Recurve at the 2025 Ringer","Two-time collegiate All-American for Texas A&M (2021 and 2022)","USA Archery profiled his Olympic dream in 2023. He took up archery as a kid partly because asthma made other sports hard."],s:[{t:"USA Archery profile (Dec 2023)",u:"https://www.usarchery.org/news/archery-is-the-perfect-match-for-alex-gilliam-who-says-the-olympic-dream-has-never-felt-more-real"}]},
"Pierce McAdam":{f:["Has represented the USA at the World Archery Youth Championships","Reached the quarterfinals as the 5th seed at the 2025 Ringer"],s:[{t:"World Archery profile",u:"https://worldarchery.sport/athlete/45605"},RINGER25]},
"Jack Krengel":{f:["World champion: won recurve U21 men's team gold for the USA at the 2025 World Archery Youth Championships, the first in 32 years","Named to the 2026 U.S. Archery Team in senior recurve men","Qualified 3rd in Recurve at the 2025 Ringer and reached the quarterfinals"],s:[{t:"USA Archery: World Youth team gold",u:"https://www.usarchery.org/news/triple-triumph-for-o-donohue-at-world-youth-championships-while-recurve-u21-men-match-class-of-93"},{t:"USA Archery: 2026 U.S. Archery Team",u:"https://www.usarchery.org/news/usa-archery-s-high-performance-programs-providing-next-generation-of-talent-as-2026-usat-confirms"},RINGER25]}
};
const SCOUTN=Object.fromEntries(Object.entries(SCOUT).map(([k,v])=>[normN(k),v]));
const scoutOf=a=>SCOUTN[normN(a.n)];
let scOpen=null,scOnly=false;const scShow=new Set();
function scoutView(){const xs=A.filter(a=>scoutOf(a)&&(afilter=="ALL"||a.d==afilter)).sort((a,b)=>ORDER.indexOf(a.d)-ORDER.indexOf(b.d)||(PROJ[b.id]||0)-(PROJ[a.id]||0));
  if(!xs.length)return"";const open=scOpen??(afilter!="ALL"),L=locked();
  return`<details class="scout" id="scd"${open?" open":""}><summary><span class="sch">Scouting report</span><span class="meta">${xs.length} archer${xs.length==1?"":"s"} to know${afilter=="ALL"?"":" in "+DIV[afilter]} · ${open?"Hide":"Show"}</span></summary>
  <p class="meta">Researched from public news, interviews and past Ringer results. Tap a source to read more.</p>
  <div class="scg">${xs.map(a=>{const c=scoutOf(a),on=me.picks.includes(a.id);return`<article class="scc"><div class="scn"><b>${esc(a.n)}</b><span class="tag t-${a.d}">${DIV[a.d]}</span></div>
    <ul>${c.f.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>
    <div class="scs">${c.s.map(x=>`<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)} ↗</a>`).join("")}</div>
    <div class="scf"><span class="meta">Projected<b>${projR(a.id)}</b></span><button class="add${on?" have":""}" data-act="add" data-id="${a.id}" ${on||L||!canWrite||mode=="loading"||(mode=="shared"&&!authUser)?"disabled":""}>${on?"On team":"Add"}</button></div></article>`}).join("")}</div></details>`}
function scoutPanel(a){const c=scoutOf(a);const card=pcFull(a);if(!c)return`<div class="scx">${card}</div>`;return`<div class="scx">${card}${card?`<h4 class="scxh">Scouting notes</h4>`:""}<ul>${c.f.map(x=>`<li>${esc(x)}</li>`).join("")}</ul><div class="scs">${c.s.map(x=>`<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)} ↗</a>`).join("")}</div><p class="meta sm">Researched from public news, interviews and past Ringer results. Projected ${projR(a.id)} pts.</p></div>`}
function cardPanel(a){const ac=cardOf(a.n),pc=pcardOf(a.n),both=ac&&pc,t=both?(acTab[a.id]||"ac"):ac?"ac":"pc",src=t=="ac"?ac:pc;
  return`<div class="acx">${both?`<div class="actabs"><button class="${t=="ac"?"on":""}" data-act="actab" data-id="${a.id}" data-t="ac">Archemon card</button><button class="${t=="pc"?"on":""}" data-act="actab" data-id="${a.id}" data-t="pc">Player card</button></div>`:""}<img src="${src}" alt="${t=="ac"?"Archemon":"Player"} card for ${esc(a.n)}" data-act="acbig" data-src="${src}" loading="lazy"><p class="meta sm">${t=="ac"?"2026 Texas Ringer ARCHÉMON Limited Edition":"2026 Texas Ringer player card"} · tap to enlarge</p></div>`}
function alist(){const P=pts(),o=ownMap(),L=locked(),showOwn=(L||mode=="local")&&teams.length,ql=q.trim().toLowerCase();
  let xs=A.filter(a=>(afilter=="ALL"||a.d==afilter||(String(afilter).startsWith("BOW:")&&slotOk(afilter,a.d)))&&(!ql||a.n.toLowerCase().includes(ql))&&(!scOnly||scoutOf(a))&&(!acOnly||anyCard(a.n)));
  xs.sort(sort=="pts"?(a,b)=>(P[b.id]??-1)-(P[a.id]??-1):sort=="proj"?(a,b)=>(PROJ[b.id]||0)-(PROJ[a.id]||0):sort=="time"?(a,b)=>(TORD[a.tc]??9)-(TORD[b.tc]??9)||String(a.b).localeCompare(String(b.b),undefined,{numeric:true})||a.n.localeCompare(b.n):(a,b)=>a.n.localeCompare(b.n));
  if(!xs.length)return`<li class="empty-st">${scOnly&&!ql?"No scouting reports in this division yet.":`No archers match “${esc(q)}”.`}</li>`;
  let lastT=null;const cntT={};if(sort=="time")xs.forEach(a=>{const k=a.t||"Time TBD";cntT[k]=(cntT[k]||0)+(a.out?0:1)});
  return xs.map(a=>{const on=me.picks.includes(a.id),p=P[a.id];const tk=a.t||"Time TBD";const hdr=sort=="time"&&tk!==lastT?(lastT=tk,`<li class="tgrp"><b>${esc(tk)}</b><span>${cntT[tk]} archer${cntT[tk]==1?"":"s"}</span></li>`):"";
    const st=(p!=null?`<b>${fmt(p)} pts</b>${esc(status(a.id))}<div>proj ${projR(a.id)}</div>`:`<b>${projR(a.id)}</b>projected`)+(showOwn?`<div>${Math.round(100*(o[a.id]||0)/teams.length)}% rostered</div>`:"");
    return hdr+`<li class="ar">${av(a.n,"md ara")}<div class="who"><b>${esc(a.n)}</b>${a.out?`<span class="wdpill">${a.moved?"Moved to "+DIV[a.moved]:"Withdrawn"}</span>`:""}<span class="meta"><span class="tag t-${a.d}">${DIV[a.d]}</span>Bale ${a.b} · ${a.t||"flight TBD"}</span><span class="hist">${esc(histText(a.id,true))}</span><button class="scbtn${scShow.has(a.id)?" on":""}" data-act="scrow" data-id="${a.id}" aria-expanded="${scShow.has(a.id)}">Player card <i>${scShow.has(a.id)?"▴":"▾"}</i></button>${anyCard(a.n)?`<button class="scbtn acbtn${cardOf(a.n)?"":" pcb"}${acShow.has(a.id)?" on":""}" data-act="acrow" data-id="${a.id}" aria-expanded="${acShow.has(a.id)}">${cardOf(a.n)?"Archemon card":"Player card"} <i>${acShow.has(a.id)?"▴":"▾"}</i></button>`:""}</div><div class="stat">${st}</div>
    ${a.out?`<button class="add" disabled>${a.moved?"Moved":"Withdrawn"}</button>`:`<button class="add${on?" have":""}" data-act="add" data-id="${a.id}" ${on||L||!canWrite||mode=="loading"||(mode=="shared"&&!authUser)?"disabled":""}>${on?"On team":"Add"}</button>`}${anyCard(a.n)&&acShow.has(a.id)?cardPanel(a):""}${scShow.has(a.id)?scoutPanel(a):""}</li>`}).join("")}
function archersView(){const cnt=d=>A.filter(a=>a.d==d).length;
  const ban=pendingSlot!=null?`<p class="note">Choosing for slot ${pendingSlot+1} (${slotLong(SLOTS[pendingSlot])}). <a href="#team" data-act="cancelpick">Back to my team</a></p>`:"";
  return`<h2>The field</h2>${ban}${(mode!="shared"||authUser)&&!named()&&!locked()?`<p class="note"><a href="#team">Name your team</a> first, then add archers.</p>`:""}${mode=="shared"&&!authUser?`<p class="note"><a href="#team">Sign in</a> to add archers to a team.</p>`:""}<div class="tools"><input type="search" id="q" placeholder="Search archers" value="${esc(q)}" aria-label="Search archers">
  <select id="sort" aria-label="Sort"><option value="name"${sort=="name"?" selected":""}>Sort: name</option><option value="time"${sort=="time"?" selected":""}>Sort: shooting time</option><option value="proj"${sort=="proj"?" selected":""}>Sort: projected points</option><option value="pts"${sort=="pts"?" selected":""}>Sort: fantasy points</option></select></div>
  <div class="chips">${[["ALL","All ("+A.length+")"],...ORDER.map(d=>[d,DIV[d]+" ("+cnt(d)+")"])].map(([d,l])=>`<button class="chip${afilter==d?" on":""}" data-act="filter" data-d="${d}">${l}</button>`).join("")}<button class="chip scchip${scOnly?" on":""}" data-act="sconly" aria-pressed="${scOnly}">★ Scouting reports (${A.filter(a=>scoutOf(a)&&(afilter=="ALL"||a.d==afilter)).length})</button><button class="chip acchip${acOnly?" on":""}" data-act="aconly" aria-pressed="${acOnly}">Cards (${A.filter(a=>anyCard(a.n)&&(afilter=="ALL"||a.d==afilter)).length})</button></div>
  <ul class="list" id="alist">${alist()}</ul>`}


/* ===== Team page: any team, after lineups lock (your own team any time) ===== */
const tmHref=id=>"#tm/"+encodeURIComponent(id);
const canSeeTeam=t=>t&&(locked()||mode=="local"||t.id==myId||t.id=="me");
const tmLink=(t,inner)=>canSeeTeam(t)&&t.picks.some(Boolean)?`<a class="tmlk" href="${tmHref(t.id)}">${inner}</a>`:inner;
function teamPageView(){const id=decodeURIComponent(location.hash.slice(4));const t=teams.find(x=>x.id==id)||(id=="me"&&me.picks.some(Boolean)?{...me,id:"me",owner:"You"}:null);
  const back=`<a class="tmback" href="${isGuest()?"#live":"#standings"}">← ${isGuest()?"Fantasy Live":"Standings"}</a>`;
  if(!t)return`${back}<div class="empty-st">That team isn't in the league.</div>`;
  if(!canSeeTeam(t))return`${back}<h2>${esc(t.name||"Unnamed team")}</h2><div class="empty-st">Rosters stay hidden until lineups lock ${esc(lockShort())}. Check back then.</div>`;
  const P=pts(),sc=anyScores(),LF=liveFP();
  const list=teams.filter(x=>x.picks.some(Boolean)).map(x=>({id:x.id,v:sc?teamTotal(x,P):teamProj(x)}));const R={};list.forEach(x=>R[x.id]=1+list.filter(o=>o.v>x.v+1e-9).length);
  const tot=teamTotal(t,P),pj=teamProj(t),lv=lfpTeam(t),rk=R[t.id];
  const past=bbHist.length?bbHist[0].r[t.id]:null,mv=past&&rk&&sc?past-rk:0;
  const mine=t.id==myId||t.id=="me";
  const rows=t.picks.map((pid,i)=>{if(!pid||!BY[pid])return`<div class="tmr empty"><span class="tmslot">${slotName(SLOTS[i])}</span><span class="meta">Empty spot</span></div>`;
    const a=BY[pid],c=t.cap==pid,m=c?CAPX:1,l=archerLine(pid),q=qNow(pid),mid=q.of&&q.shot&&q.shot<q.of,lf=LF[pid],D=DET[pid];
    const big=P[pid]!=null?fmt(P[pid]*m):mid&&lf?"≈ "+fmt(lf.pts*m):"–";
    const sub=P[pid]!=null?(mid?"banked":"pts"):mid&&lf?"live":"proj "+Math.round((PROJ[pid]||0)*m);
    const brk=D?[D.rank?`Qual #${D.rank} +${D.q}`:"",D.cut?`Top 16 +${D.cut}`:"",D.e?`Wins +${D.e}`:"",c&&D.tot?`Captain ×${CAPX}`:""].filter(Boolean).join(" · "):"";
    return`<div class="tmr${c?" cap":""}${l.out?" out":""}"><span class="tmslot">${slotName(SLOTS[i])}</span>${av(a.n,"tmav")}
      <div class="tmn"><b class="qnm" data-act="pcbig" data-n="${esc(a.n)}" role="button" tabindex="0">${esc(a.n)}</b>${c?' <span class="lvcap">C '+CAPX+'×</span>':""} <span class="tag t-${a.d}">${DSHORT[a.d]}</span>
        ${t._auto&&t._auto[i]&&BY[t._auto[i]]?`<small class="apick">Auto-pick for ${esc(BY[t._auto[i]].n)} (withdrew)</small>`:""}<small class="${l.gold?"gd":l.lv?"lv":""}">${l.lv?"● ":""}${l.t}</small>${ptsEq(pid,c)}</div>
      <div class="tmp"><b class="${P[pid]==null&&mid&&lf?"lfp":""}">${big}</b><small>${sub}</small></div></div>`}).join("");
  const ranks=bbHist.map(h=>h.r[t.id]).filter(Boolean);
  return`<div class="tmwrap">${back}
  <div class="tmhd"><div><h2>${esc(t.name||"Unnamed team")}</h2><p class="meta">${mode=="local"?"You":esc(t.owner||"A manager")+(mine?" (you)":"")}${t.cap&&BY[t.cap]?` · Captain ${esc(BY[t.cap].n)}`:""}</p>
    ${isGuest()?`<button class="flw${follow==t.id?" on":""}" data-act="follow" data-id="${t.id}">${follow==t.id?"✓ Following":"Follow"}</button>`:""}</div>
    <div class="tmstats"><div><span>Rank</span><b>${rk?"#"+rk:"–"}</b><small>of ${list.length}${mv>0?` · <i class="up">▲${mv}</i>`:mv<0?` · <i class="dn">▼${-mv}</i>`:""}</small></div>
      <div><span>${sc?"Points":"Projected"}</span><b>${sc?fmt(tot):Math.round(pj)}</b>${sc&&t.cap&&P[t.cap]?`<small class="tmcb">incl. captain bonus +${fmt(P[t.cap]*.5)}</small>`:""}<small>${lv>0?`<i class="bblv">▲ +${fmt(lv)} live</i>`:sc?"proj "+Math.round(pj):"before scores"}</small></div></div></div>
  <section class="tmlist">${rows}</section>
  <p class="meta sm">Points count when an archer finishes all 60 qualification arrows, then add up through the bracket. "≈" is what an archer would earn if qualification ended now; it isn't banked yet. Tap an archer for their player card.${ranks.length>1?` Rank over the last hour: ${ranks.slice(-6).map(r=>"#"+r).join(" → ")}.`:""}</p></div>`}

/* ===== Check-in (commissioner only). Private: stored in checkin/2026, which only the commissioner can read or write.
   in:  {nameKey: time checked in}   owe: {nameKey: amount owed in dollars}   paid: {nameKey: time marked paid} */
let ciDraft=null,ciEdit=null,ciAmt=null;
function ciFind(name){const n=normN(name);if(!n)return null;const P=A.filter(a=>!a.out);let h=P.filter(a=>normN(a.n)==n);if(h.length==1)return h[0];
  const w=n.split(" "),f=w[0],l=w[w.length-1];h=P.filter(a=>{const v=normN(a.n).split(" ");return v[v.length-1]==l&&(w.length==1||firstOk(v[0],f))});return h.length==1?h[0]:null}
let CI={in:{},owe:{},paid:{},card:{}},ciSub=false,ciErr="",ciF="all",ciQ="",ciSort="flight",ciUndo=null,ciPaste=false,ciMsg="";
const ciLocalKey="rfCheckin";
const ciClean=d=>{const o={in:{},owe:{},paid:{},card:{}};["in","paid","card"].forEach(k=>{const m=d&&d[k];if(m&&typeof m=="object")Object.entries(m).forEach(([n,v])=>{if(+v>0)o[k][String(n).slice(0,80)]=+v})});
  const w=d&&d.owe;if(w&&typeof w=="object")Object.entries(w).forEach(([n,v])=>{const a=Math.round(+v*100)/100;if(a>0)o.owe[String(n).slice(0,80)]=a});return o};
const ciOn=()=>route()=="commish"&&cmTab=="checkin"; /* check-in lives on the Commissioner screen */
function ciStart(){if(ciSub)return;ciSub=true;
  if(mode=="local"||devTest){try{CI=ciClean(JSON.parse(localStorage.getItem(ciLocalKey)||"{}"))}catch{}return}
  if(!db||!isAdmin){ciSub=false;return}
  fs.onSnapshot(CHECKIN(),d=>{CI=ciClean(d.exists()?d.data():{});ciErr="";if(ciOn())render(true)},e=>{ciErr=e&&e.code=="permission-denied"?"perm":"net";ciSub=false;if(ciOn())render(true)})}
async function ciSave(field,key,val){const prev=JSON.parse(JSON.stringify(CI));if(val==null)delete CI[field][key];else CI[field][key]=val;render(true);
  if(mode=="local"||devTest){try{localStorage.setItem(ciLocalKey,JSON.stringify(CI))}catch{}return true}
  try{await fs.setDoc(CHECKIN(),{[field]:{[key]:val==null?fs.deleteField():val},at:Date.now()},{merge:true});return true}
  catch(e){CI=prev;render(true);toast(e&&e.code=="permission-denied"?"Check-in isn't set up yet. See the note at the top of the Check-in page.":"Couldn't save. Check your connection and try again.");return false}}
async function ciSaveOwe(map){if(mode=="local"||devTest){CI.owe=map;try{localStorage.setItem(ciLocalKey,JSON.stringify(CI))}catch{}render(true);return true}
  const ref=CHECKIN();try{try{await fs.updateDoc(ref,{owe:map,at:Date.now()})}catch(e){if(e&&e.code=="not-found")await fs.setDoc(ref,{owe:map,at:Date.now()},{merge:true});else throw e}return true}catch(e){toast(e&&e.code=="permission-denied"?"Check-in isn't set up yet. See the note at the top of the Check-in page.":"Couldn't save the money list.");return false}}
const ciMoney=v=>"$"+(Math.round(v*100)%100?(+v).toFixed(2):Math.round(v));
const ciOwes=a=>{const k=nameKey(a.n);return CI.owe[k]&&!CI.paid[k]?CI.owe[k]:0};
function checkinView(){if(mode=="shared"&&!isAdmin)return`<div class="empty-st">Only the commissioner can use check-in.</div>`;ciStart();
  const P=A.filter(a=>!a.out);const here=P.filter(a=>CI.in[nameKey(a.n)]),owe=P.filter(a=>ciOwes(a)),oweHere=owe.filter(a=>CI.in[nameKey(a.n)]),oweTot=owe.reduce((t,a)=>t+ciOwes(a),0);
  const qq=ciQ.trim().toLowerCase();
  let L=P.filter(a=>(!qq||a.n.toLowerCase().includes(qq)||String(a.b).toLowerCase()==qq)&&(ciF=="all"||(ciF=="here"&&CI.in[nameKey(a.n)])||(ciF=="not"&&!CI.in[nameKey(a.n)])||(ciF=="owe"&&ciOwes(a))||(ciF=="card"&&cardOf(a.n)&&!CI.card[nameKey(a.n)])));
  const tSort=(x,y)=>(TORD[x.tc]??9)-(TORD[y.tc]??9)||baleSort(x,y);
  L.sort(ciSort=="name"?(x,y)=>x.n.split(" ").slice(-1)[0].localeCompare(y.n.split(" ").slice(-1)[0])||x.n.localeCompare(y.n):tSort);
  const row=a=>{const k=nameKey(a.n),at=CI.in[k],ow=ciOwes(a),pd=CI.paid[k]&&CI.owe[k];
    return`<li class="cir${at?" in":""}${ow?" owe":""}"><button class="cimain" data-act="ciin" data-k="${esc(k)}">${av(a.n,"md")}<span class="cin"><b>${esc(a.n)}</b><span class="meta"><span class="tag t-${a.d}">${DSHORT[a.d]}</span> Bale ${esc(a.b)} · ${esc(a.t||"TBD")}</span></span>
      <span class="cist">${at?`<i class="ciok">✓</i><small>${new Date(at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</small>`:`<i class="cino">Tap to check in</i>`}</span></button>
      ${cardOf(a.n)?`<div class="cicard">${CI.card[k]?`<span class="cigive done">🃏 Archemon card given <small>${new Date(CI.card[k]).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</small></span><button class="lnk" data-act="cicardx" data-k="${esc(k)}">Undo</button>`:`<span class="cigive">🃏 Has an Archemon card</span><button class="btn sm cigb" data-act="cicard" data-k="${esc(k)}">Gave card</button>`}</div>`:""}<div class="cimoney">${ciEdit==k?`<span class="ciedit">$<input id="ciamt" type="number" inputmode="decimal" min="0" step="1" value="${ciAmt!=null?esc(ciAmt):CI.owe[k]||""}" placeholder="0"><button class="btn sm" data-act="cieditok">Save</button><button class="lnk" data-act="cieditx">Cancel</button></span><span class="meta sm">Save 0 to remove</span>`:ow?`<span class="ciowe">Owes ${ciMoney(ow)}</span><button class="btn sm" data-act="cipaid" data-k="${esc(k)}">Mark paid</button><button class="lnk" data-act="ciedit" data-k="${esc(k)}">Edit</button>`:pd?`<span class="cipd">Paid ${ciMoney(CI.owe[k])}</span><button class="lnk" data-act="ciunpaid" data-k="${esc(k)}">Undo</button>`:`<button class="lnk ciadd" data-act="ciedit" data-k="${esc(k)}">+ $</button>`}</div></li>`};
  let body="";if(ciSort=="flight"&&!qq){let last=null;L.forEach(a=>{if(a.tc!==last){last=a.tc;const g=L.filter(x=>x.tc==a.tc);body+=`<li class="cihd">${esc(a.t||"Shooting time TBD")} <span>${g.filter(x=>CI.in[nameKey(x.n)]).length} of ${g.length} here</span></li>`}body+=row(a)})}else body=L.map(row).join("");
  const setup=ciErr=="perm"?`<div class="note warn"><b>One-time setup needed.</b> Check-in is private, so Firebase needs a rule that lets only you read it. In the Firebase console, open Firestore → Rules, add this block next to the other <code>match</code> blocks, and click Publish:<pre class="cipre">match /checkin/{docId} {
  allow read, write: if isCommish();
}</pre>Then reload this page.</div>`:ciErr=="net"?`<p class="note warn">Can't reach the check-in list right now. Check your connection.</p>`:"";
  const pasteBox=ciPaste?`<div class="cipaste"><p class="meta">One archer per line: name, then the amount they owe. Example: <code>John Winker 60</code> or <code>John Winker, $60</code>. This replaces the whole list, so keep everyone who still owes in it. You can also tap <b>+ $</b> next to any archer below.</p><textarea id="cioweta" rows="8" placeholder="John Winker, 60&#10;Amy Booth, 25">${ciDraft!=null?esc(ciDraft):esc(Object.entries(CI.owe).map(([k,v])=>{const a=A.find(x=>nameKey(x.n)==k);return(a?a.n:k)+", "+v}).join("\n"))}</textarea><div class="row" style="gap:8px;margin-top:8px"><button class="btn" data-act="cioweSave">Save money list</button><button class="btn ghost" data-act="ciowe">Cancel</button></div>${ciMsg?`<p class="meta">${ciMsg}</p>`:""}</div>`:"";
  return`<div class="ciwrap">${setup}<div class="cihead"><h2>Check-in</h2><span class="meta">Private: only you can see this page. Updates on every commissioner device.</span></div>
  <div class="cistats"><div><b>${here.length}</b><span>of ${P.length} here</span></div><div><b>${P.length-here.length}</b><span>not here yet</span></div><div class="${owe.length?"bad":""}"><b>${owe.length}</b><span>owe money${oweTot?` · ${ciMoney(oweTot)}`:""}</span></div><div><b>${oweHere.length}</b><span>here and still owe</span></div><div class="crd"><b>${P.filter(a=>cardOf(a.n)&&CI.card[nameKey(a.n)]).length} / ${P.filter(a=>cardOf(a.n)).length}</b><span>Archemon cards given</span></div></div>
  <div class="cibar"><input id="ciq" type="search" placeholder="Search name or bale" value="${esc(ciQ)}" autocomplete="off">
    <div class="scv">${[["all","All"],["not","Not here"],["here","Here"],["owe","Owe money"],["card","Cards to give"]].map(([k,l])=>`<button class="${ciF==k?"on":""}" data-act="cif" data-v="${k}">${l}</button>`).join("")}</div>
    <div class="scv">${[["flight","By shooting time"],["name","A–Z"]].map(([k,l])=>`<button class="${ciSort==k?"on":""}" data-act="cisort" data-v="${k}">${l}</button>`).join("")}</div>
    <button class="btn ghost sm" data-act="ciowe">${ciPaste?"Close money list":"Enter who owes money"}</button></div>
  ${pasteBox}${ciUndo?`<p class="ciundo">${esc(ciUndo.n)} checked out. <button class="lnk" data-act="ciundo">Undo</button></p>`:""}
  <ul class="cilist">${body||`<li class="empty-st">No archers match.</li>`}</ul>
  <p class="meta sm">Tap a name to check them in. Tap again to undo. Withdrawn archers aren't listed.</p></div>`}
/* Actual vs projected so far: archers with points are compared with their qualification projection,
   or the full projection once their division's bracket is finished. */
function divDone(d){const M=bracket(d);return!!(M&&M.f.w&&(M.b.w||M.b.dead))}
function projSoFar(id){const a=BY[id];if(!a)return 0;return(divDone(a.d)?PROJ[id]:PROJQ[id])||0}
function vsProj(t,P){let act=0,exp=0,n=0;t.picks.forEach(id=>{if(!id||P[id]==null)return;const m=t.cap==id?CAPX:1;act+=P[id]*m;exp+=projSoFar(id)*m;n++});return{d:act-exp,n}}
const vsPill=(d,sm)=>{const r=Math.round(d);return`<span class="vsp ${r>0?"up":r<0?"dn":"ev"}${sm?" sm":""}">${r>0?"▲ +"+r:r<0?"▼ "+r:"even"}${sm?"":" vs proj"}</span>`};
function rosterTbl(t,P){const rows=t.picks.filter(Boolean).map(id=>{const a=BY[id],c=t.cap==id,m=c?CAPX:1,has=P[id]!=null,act=has?P[id]*m:null,pj=has?projSoFar(id)*m:(PROJ[id]||0)*m,d=has?act-pj:null,r=d==null?null:Math.round(d);
    return`<tr class="${has?"":"ns"}"><td><b>${esc(a.n)}</b>${c?' <span class="lvcap">C '+CAPX+'×</span>':""}<small>${DIV[a.d]}${has?"":" · not shot yet"}</small></td><td class="ra">${has?fmt(act):"–"}</td><td class="rp">${Math.round(pj)}</td><td class="rd">${r==null?"":`<span class="vsp sm ${r>0?"up":r<0?"dn":"ev"}">${r>0?"+"+r:r<0?r:"0"}</span>`}</td></tr>`}).join("");
  const sc=t.picks.filter(id=>id&&P[id]!=null),A1=sc.reduce((s,id)=>s+P[id]*(t.cap==id?CAPX:1),0),E1=sc.reduce((s,id)=>s+projSoFar(id)*(t.cap==id?CAPX:1),0),dd=Math.round(A1-E1);
  return`<table class="rost"><thead><tr><th>Archer</th><th class="ra">Actual</th><th class="rp">Proj</th><th class="rd">+/−</th></tr></thead><tbody>${rows}</tbody>${sc.length?`<tfoot><tr><td>Archers who have shot (${sc.length})</td><td class="ra">${fmt(A1)}</td><td class="rp">${Math.round(E1)}</td><td class="rd"><span class="vsp sm ${dd>0?"up":dd<0?"dn":"ev"}">${dd>0?"+"+dd:dd<0?dd:"0"}</span></td></tr></tfoot>`:""}</table><p class="rostn">Proj is what we projected for that archer's qualification (the full weekend once their bracket is done). Archers who haven't shot show their weekend projection and don't count in +/−.</p>`}
function standingsView(){const P=pts(),sc=anyScores(),show=locked()||mode=="local";
  const list=teams.filter(t=>t.picks.some(Boolean)||t.name).map(t=>({...t,tot:teamTotal(t,P)})).sort((a,b)=>sc?(b.tot-a.tot||(a.name||"").localeCompare(b.name||"")):(teamProj(b)-teamProj(a)));
  if(!list.length)return`<h2>Standings</h2><div class="empty-st">No teams yet. Build yours on My Team and share the page with your archery friends.</div>`;
  const PR=projRanks(list),AR={};list.forEach(t=>{AR[t.id]=1+list.filter(o=>o.tot>t.tot+1e-9).length});
  return`<h2>${sc?"Standings":"Projected standings"}</h2>${sc?"":`<p class="note">Ranked by projected points until the commissioner posts scores. ${show?"":"Rosters stay hidden until lineups lock."}</p>`}
  <ul class="list">${list.map((t,i)=>`<li class="st"><span class="rk">${sc?AR[t.id]:PR[t.id]}${sc?`<small class="pjr">proj #${PR[t.id]}</small>`:""}</span><div><b>${tmLink(t,esc(t.name||"Unnamed team"))}</b>${!locked()&&!t.cap?` <span class="nocap">No captain yet</span>`:""}<div class="meta">${mode=="local"?"You":esc(t.owner||"A manager")+(t.id==myId?" (you)":"")}</div>${(t.id==myId||t.id=="me")&&t.picks.some(Boolean)?`<button class="btn sharebtn sm" data-act="sharecard">Share my team</button>`:""}${isGuest()&&t.picks.some(Boolean)?`<button class="flw${follow==t.id?" on":""}" data-act="follow" data-id="${t.id}">${follow==t.id?"✓ Following":"Follow"}</button>`:""}</div><span class="tot">${sc?fmt(t.tot):Math.round(teamProj(t))}${sc?(()=>{const v=vsProj(t,P);return v.n?vsPill(v.d):""})():""}<small class="pj">${sc?"weekend proj "+Math.round(teamProj(t)):"projected"}</small></span>
  ${show||t.id==myId?`<details><summary>Roster</summary>${rosterTbl(t,P)}</details>`:""}</li>`).join("")}</ul>`}
let rulesTab=null;
const WAIVER="https://www.webwaiver.com/sign/texasarchery/order-367916-1";
const waiverCard=()=>`<div class="wvc"><div><b>Shooting this weekend?</b><span>Every archer must sign the Texas Archery facility waiver before their first flight.</span></div><a class="btn wvb" href="${WAIVER}" target="_blank" rel="noopener">Sign the waiver ↗</a></div>`;
function tourneyRules(){const sec=(t,h,open)=>`<details class="trs"${open?" open":""}><summary>${t}</summary><div class="trb">${h}</div></details>`;
  return`<div class="rules"><h2>Texas Ringer rules</h2>${waiverCard()}<p class="meta">Tap a section to open it. The official rules are at <a href="https://www.texasringer.com/rules" target="_blank" rel="noopener">texasringer.com/rules</a>; if anything here differs, the official page wins.</p>
${sec("Tournament format",`<ul><li>Qualification rounds are Friday and Saturday.</li><li>Each qualification round is 12 scoring ends of 5 arrows (60 arrows), with 4 minutes per end.</li><li>Two official practice ends come before each qualification round. There is no open practice on the competition range.</li><li>The top 16 adult archers in each division move on to Sunday's eliminations: a Round of 16, then a Round of 4, then the Finals.</li><li>Everyone in the Round of 4 shoots in the Finals. Finals are Sunday afternoon, live on the platforms, with a 3rd place match and a championship match.</li></ul>`,1)}
${sec("Divisions",`<ul><li>All divisions shoot at 20 yards.</li><li>Adult divisions: Barebow, Traditional, Freestyle Compound, Bowhunter and Recurve.</li><li>Divisions are open: men and women shoot together.</li><li>If a division has only one archer, that archer moves up to the next division.</li></ul>`)}
${sec("Equipment",`<p><b>All divisions.</b> No limit on arrow diameter. Equipment isn't checked before shooting; each archer is responsible for following the rules. Judges may spot-check, and illegal equipment can mean disqualification or zeros for the ends shot with it.</p>
<p><b>Recurve.</b> Stabilizers and adjustable sights are allowed. No magnification. No mechanical release aids: the string is held with fingers, a glove or a finger tab.</p>
<p><b>Barebow (recurve).</b> No sights. Arrow rest, arrow plate and cushion plunger are allowed. No clicker, draw check or level. Riser weights are allowed. The whole unstrung bow must pass through a 12.2 cm ring. String walking is allowed. No mechanical releases: fingers, a glove or a tab. A compound is any bow with wheels.</p>
<p><b>Freestyle Compound.</b> Any sights and stabilizers, as long as the rear stabilizer doesn't touch the archer's body.</p>
<p><b>Bowhunter (freestyle compound).</b> Up to five fixed pins, no magnification. The front stabilizer can be no more than 12 inches from the riser, including quick-release connectors, weights and dampeners. Once scoring starts, no changes to the sight, peep, draw weight or related equipment.</p>
<p><b>Traditional.</b> Recurve, longbow or Asiatic bow. No metal risers, no string walking, no sights. Stabilizer up to 12 inches. Carbon, aluminum or wood arrows.</p>`)}
${sec("Shooting procedure",`<ul><li>Archers straddle the shooting line.</li><li>Each end is 5 arrows in 4 minutes. The horn is the official start and end of each end; the countdown clock is only a visual aid.</li><li>An arrow must be released before the horn ends the end.</li><li>On the 5-spot target you may put all five arrows in one spot, and all of them score.</li><li>After 6 ends of qualification, archers on the bottom target move to the top target, and archers on the top target move to the bottom.</li></ul>`)}
${sec("Scoring and ties",`<ul><li>Scoring rings are 7, 6, 5, 4, 3, 2 and 1. On the 5-spot face only 7, 6, 5 and 4 score; an arrow not touching a scoring area is a miss.</li><li><b>7:</b> the arrow is fully inside the center without touching the line. <b>6:</b> the arrow touches the blue line around the center.</li><li>A line belongs to the higher ring: touching the line is enough.</li><li><b>Shooting too many arrows:</b> the archer loses the highest-scoring arrows in that end, plus a 1-point penalty for each extra arrow.</li><li><b>Qualification ties:</b> most 7s, then most 6s. If still tied, a 1-arrow shoot-off, or a coin flip if an archer isn't available.</li><li><b>Elimination ties:</b> a 1-arrow shoot-off, closest to center. If that can't decide it, shoot again, closest to center.</li></ul>`)}
${sec("Eliminations and finals",`<ul><li><b>Round of 16 and Round of 4:</b> 3 scoring ends of 5 arrows, 4 minutes per end. Top score advances. Ties are not broken by 7s; they go to a 1-arrow shoot-off closest to center, repeated if needed.</li><li>Round of 4 winners go to the championship match; the other two shoot the 3rd place match.</li><li><b>Finals:</b> 3 scoring ends of 5 arrows, shooting alternately with 20 seconds per arrow. Top score wins, and ties go to a 1-arrow shoot-off closest to center.</li><li><b>Fewer than 4 archers:</b> with 3, seed 3 shoots seed 2 and the winner faces seed 1 for the championship. With 2, they go straight to the championship match.</li></ul>`)}
${sec("Jury of appeal",`<ul><li>A three-person jury is named before the competition to review how the rules were applied or decisions that may have been unfair.</li><li>To appeal, give the Chair of Judges or the Tournament Director $50 cash as soon as reasonably possible. The $50 comes back if the appeal succeeds. If the appeal could affect who advances, it must be filed before the next round or match begins.</li><li>The appeal must say what decision or incident it's about, who was involved, why, and which rule you believe was misapplied.</li><li>Jury members must know archery and the rules, and anyone with a conflict steps aside for an alternate. The jury may talk with the archer, judges, officials and witnesses, and decides by majority vote. Its decision is final. Awards or advancement affected by an appeal may be held until it's decided.</li><li>Judges' calls are final and can't be appealed. The jury can't make or change rules; it only checks that they were applied correctly and fairly.</li></ul>`)}
${sec("Prize money",`<ul><li>60% of each division's entry fees go to prize money, after processing fees, rounded to the nearest $5.</li><li>1–2 archers: 1st 80%, 2nd 20%.</li><li>3 archers: 1st 65%, 2nd 25%, 3rd 10%.</li><li>4 or more archers: 1st 50%, 2nd 30%, 3rd 20%.</li><li>15 or more archers: 1st 50%, 2nd 25%, 3rd 15%, 4th 10%.</li></ul>`)}</div>`}
function rulesView(){const rt=rulesTab||"t";const sw=`<div class="scv rtab"><button class="${rt=="t"?"on":""}" data-act="rtab" data-v="t">Tournament rules</button><button class="${rt=="f"?"on":""}" data-act="rtab" data-v="f">Fantasy rules</button></div>`;
  return sw+(rt=="t"?tourneyRules():fantasyRules())}
function fantasyRules(){const w=SC.win;return`<div class="rules"><h2>Fantasy rules</h2>
<h3>Build a roster of 7</h3><ul><li>One archer from each division: Barebow, Traditional, Freestyle Compound, Bowhunter and Recurve.</li><li>Two Flex spots, filled from any division.</li><li>Anyone can pick the same archer, so there's no draft order to fight over.</li><li>Name one captain. Your captain's points count ${CAPX}×.</li></ul>
<h3>Lineups lock at the first flight</h3><p>Rosters lock Friday, December 4 at 2:00 PM Central. After that, everyone's rosters and how often each archer was picked become visible.</p>
<h3>Points, part 1: qualification</h3><p>Archers are ranked within their own division, so a compound score never competes with a barebow score. Ties on score are broken by the number of 7s.</p>
  <p><b>Ties in the league.</b> If two fantasy teams finish with the same points, the team whose lineup was submitted first wins the tiebreaker. "Submitted" means the last time the team was saved before lineups lock, so changing your picks later moves you back in line.</p>
<table><tbody><tr><td>Qualification rank</td><td class="n">1st = ${qualPts(1)}, 2nd = ${qualPts(2)} … ${QCUT}nd = ${qualPts(QCUT)}</td></tr><tr><td>Below ${QCUT}nd</td><td class="n">0</td></tr><tr><td>Make the top ${CUT} (eliminations)</td><td class="n">+${SC.cut}</td></tr></tbody></table>
<h3>Points, part 2: eliminations</h3><p>The top ${CUT} in each division go into a seeded bracket (1 vs 16, 8 vs 9, and so on). Every match your archer wins earns points:</p>
<table><tbody><tr><td>Win in the Round of 16</td><td class="n">+${w.r}</td></tr><tr><td>Win a quarterfinal</td><td class="n">+${w.q}</td></tr><tr><td>Win a semifinal</td><td class="n">+${w.s}</td></tr><tr><td>Win the gold match</td><td class="n">+${w.f}</td></tr><tr><td>Win the bronze match</td><td class="n">+${w.b}</td></tr></tbody></table>
<p>A bye counts as a win. Divisions with fewer than ${CUT} archers (Bowhunter, Recurve) give byes to their top seeds.</p>
<p>Example: a top qualifier who wins gold earns ${qualPts(1)} + ${SC.cut} + ${w.r} + ${w.q} + ${w.s} + ${w.f} = <b>${MAXP}</b> points, or ${fmt(MAXP*CAPX)} as your captain.</p>
<h3>Projections</h3><p>Every archer has a projected point total, based on their finishes at the last two Texas Ringers (2024 and 2025, adult divisions), plus Next Gen (17U) and Junior (13U) results from 2024–2026 for archers who came up through the youth events. Youth scores are compared with the adult field in the same bow style and count a little less than adult results. Last year counts double, results in a different bow style count half, and archers with no past results get a middle-of-the-pack estimate. The site then plays out the tournament 2,000 times, with plenty of room for upsets, and averages the points. ${season=="2025"?"In test mode, 2025 projections use only 2024 results, so you can compare them with what really happened.":""}</p>
<p>Treat projections as a rough guide. Tested on 2025, they beat simply guessing the average, but upsets are common in archery and many archers have little or no history.</p>
<h3>Posting results</h3><p>The commissioner enters qualification scores, starts each bracket, and clicks the winner of each match. The Results tab and the standings update for everyone right away.</p></div>`}

function matchBox(m,edit){if(m.dead)return`<div class="mt dead"></div>`;
  const line=id=>{if(!id)return`<div class="p tbd">${m.bye?"Bye":"TBD"}</div>`;const cls=m.w?(m.w==id?" w":" l"):"";
    const inner=`<span class="sd">${seedOf(id)}</span><span class="nm">${esc(BY[id].n)}</span>`;
    return edit&&m.a&&m.b?`<button class="p pb${cls}" data-act="win" data-m="${m.id}" data-p="${id}" aria-pressed="${m.w==id}">${inner}</button>`:`<div class="p${cls}">${inner}</div>`};
  return`<div class="mt"><div class="ml">${RLAB[m.rd]}</div>${line(m.a)}${line(m.b)}</div>`}
/* Bracket layout: every match sits in an equal-height slot, so each later-round match lines up between the two matches that feed it. */
function brLayout(cols){const n=Math.max(1,...cols.map(c=>c.f?2:c.m.length));
  return`<div class="bl" style="--bn:${n}">${cols.map((c,ci)=>{const last=ci==cols.length-1;
    if(c.f){const [g,bz]=c.m;return`<div class="blc${c.has?" has":""}${c.cls||""}"><h4>${c.t}</h4><div class="blb fcol"><div class="blf1"></div><div class="blgold${ci?" in":""}"><div class="sblab">🥇 Gold medal match</div>${g||""}</div><div class="blf1 blbz">${bz?`<div class="sblab bzl">🥉 Bronze medal match</div>${bz}`:""}</div></div></div>`}
    const slots=c.m.map(h=>`<div class="bls${ci?" in":""}${last?"":" out"}">${h}</div>`);let body="";
    if(last||c.m.length<2)body=slots.join("");else for(let i=0;i<slots.length;i+=2)body+=`<div class="blp">${slots[i]}${slots[i+1]||""}</div>`;
    return`<div class="blc${c.has?" has":""}${c.cls||""}"><h4>${c.t}</h4><div class="blb">${body}</div></div>`}).join("")}</div>`}
function bracketHtml(d,edit){const M=bracket(d);if(!M)return"";
  const col=(t,ids)=>`<div class="bc"><h3>${t}</h3><div class="bm">${ids.map(k=>matchBox(M[k],edit)).join("")}</div></div>`;
  const mb=k=>matchBox(M[k],edit);return`<div class="scroll">${brLayout([{t:"Round of 16",m:MIDS.slice(0,8).map(mb)},{t:"Quarterfinals",m:MIDS.slice(8,12).map(mb)},{t:"Semifinals",m:["s0","s1"].map(mb)},{t:"Medal matches",f:1,m:[mb("f"),mb("b")]}])}</div>`}
function qualTable(d,edit){const Q=qual(d),P=pts();const done=new Set(Q.map(r=>r.id));
  const rows=(edit?[...Q.map(r=>BY[r.id]),...A.filter(a=>a.d==d&&!done.has(a.id))]:Q.map(r=>BY[r.id])).map((a,i)=>{const r=DET[a.id];
    const cutRow=!edit&&i==CUT?`<tr class="cutl"><td colspan="6">Cut line: top ${CUT} advance</td></tr>`:"";
    return cutRow+`<tr><td class="n">${r?r.rank:"–"}</td><td>${esc(a.n)}</td>${edit?`<td class="n"><input type="number" inputmode="numeric" min="0" step="1" data-sid="${a.id}" value="${league.scores[a.id]??""}" aria-label="Score for ${esc(a.n)}"></td><td class="n"><input class="xi" type="number" inputmode="numeric" min="0" step="1" data-xid="${a.id}" value="${league.xs[a.id]??""}" aria-label="7s for ${esc(a.n)}"></td>`:`<td class="n">${league.scores[a.id]}</td><td class="n">${league.xs[a.id]??"–"}</td><td class="n">${P[a.id]!=null?fmt(P[a.id]):""}</td><td class="n pjc">${projR(a.id)}</td>`}</tr>`}).join("");
  if(!rows)return`<div class="empty-st">No qualification scores posted yet.</div>`;
  return`<table class="qt"><thead><tr><th class="n">Rank</th><th>Archer</th><th class="n">Score</th><th class="n">7s</th>${edit?"":`<th class="n">Fantasy pts</th><th class="n pjc">Projected</th>`}</tr></thead><tbody>${rows}</tbody></table>`}
function divChips(act,cur,lvd){const L=lvd?new Set(ORDER.filter(d=>{const R=bbRounds(d);return R&&R.some(r=>r.ms.some(m=>m.lv))})):null;return`<div class="chips">${ORDER.map(d=>`<button class="chip${cur==d?" on":""}" data-act="${act}" data-d="${d}">${DIV[d]}${L&&L.has(d)?' <i class="chlv" aria-label="shooting now">●</i>':""}</button>`).join("")}</div>`}
let rview=null,rfocus=null;let rankAvg=false,rpInfo=false;try{rankAvg=localStorage.getItem("rfRankAvg")=="1"}catch{}
const PR_MIN=5;const prOk=r=>!(r.of&&r.shot<r.of)||r.shot>=PR_MIN;
/* Ringer Power Ranking: average arrow, once an archer has shot at least one end (5 arrows) or finished. Fewer than 5: listed after, by total. */
function prCmp(a,b){const oa=prOk(a),ob=prOk(b);if(oa!=ob)return ob-oa;if(oa)return (qAvg(b)||0)-(qAvg(a)||0)||(b.sc||0)-(a.sc||0);return (b.sc||0)-(a.sc||0)}
const qAvg=r=>r.shot>0?r.sc/r.shot:(r.of>0&&r.sc>0?r.sc/r.of:null);const fmtAvg=v=>v==null?"–":v.toFixed(2);let stars=[];try{stars=JSON.parse(localStorage.getItem("rfStars")||"[]").filter(x=>typeof x=="string")}catch{}
const starred=id=>stars.includes(id);
function toggleStar(id){stars=starred(id)?stars.filter(x=>x!=id):[...stars,id];try{localStorage.setItem("rfStars",JSON.stringify(stars))}catch{}}
const DETC={},DETS={},FDS={};
async function eosDetail(sid,tid){const k=sid+"|"+tid,c=DETC[k];if(c&&Date.now()-c.t<60e3)return c.v;const fd=new FormData();fd.append("shooter_id",sid);fd.append("tournament_id",tid);
  const r=await fetch(EOS_API+"shooter_details_by_score",{method:"POST",headers:{Authorization:"Bearer "+EOS_KEY},body:fd,cache:"no-store"});const j=await r.json();if(j.status_code&&j.status_code!=200)throw new Error(j.message||"error");
  const ends=[];for(const sl of [].concat(j.data&&j.data.slot_list||[])){const rs=sl&&sl.round_score_list||{};for(const rd of Object.values(rs)){if(!rd||typeof rd!="object")continue;
    Object.keys(rd).filter(k=>/^end\d+$/.test(k)).sort((a,b)=>+a.slice(3)-+b.slice(3)).forEach(k=>{const e=rd[k]||{};const ar=Object.keys(e).filter(x=>/^arrow\d+$/.test(x)).sort((a,b)=>+a.slice(5)-+b.slice(5)).map(x=>e[x]&&e[x].score!=null&&e[x].score!==""?String(e[x].score):"");
      ends.push({ar,t:e.per_end_total!=null&&ar.some(Boolean)?+e.per_end_total:null})})}}
  DETC[k]={t:Date.now(),v:ends};return ends}
function detailHtml(id,S=DETS){const st=S[id];if(!st)return"";if(st=="load")return`<div class="sdet"><p class="meta">Loading arrow-by-arrow scores…</p></div>`;if(st=="none")return`<div class="sdet"><p class="meta">Arrow-by-arrow scores aren't available for this archer yet. They show up here once Eyes on Score posts them.</p></div>`;if(st=="err")return`<div class="sdet"><p class="meta">Couldn't load the arrow-by-arrow scores. Tap the name again to retry.</p></div>`;
  if(!st.some(e=>e.ar.some(Boolean)))return`<div class="sdet"><p class="meta">No arrows scored yet.</p></div>`;let run=0;
  return`<div class="sdet"><table class="sdt"><thead><tr><th>End</th><th>Arrows</th><th class="r">End</th><th class="r">Total</th></tr></thead><tbody>${st.map((e,i)=>{if(!e.ar.some(Boolean))return`<tr class="sdn"><td>${i+1}</td><td colspan="3">–</td></tr>`;const t=e.t!=null?e.t:e.ar.reduce((a,x)=>a+(+x||0),0);run+=t;
    return`<tr><td>${i+1}</td><td>${e.ar.map(x=>`<span class="sda${x=="7"?" s7":""}">${x||"·"}</span>`).join("")}</td><td class="r">${t}</td><td class="r"><b>${run}</b></td></tr>`}).join("")}</tbody></table></div>`}
async function openDetail(id,S=DETS){if(S[id]&&S[id]!="load"&&S[id]!="err"){delete S[id];render(true);return}const a=BY[id],LD=a&&liveDiv(a.d),row=LD&&LD.q.find(r=>r[0]==id);
  if(!row||!row[7]){S[id]="none";render(true);return}S[id]="load";render(true);try{S[id]=await eosDetail(row[7],row[8])}catch{S[id]="err"}if(route()=="results")render(true)}
/* Where an archer stands in eliminations, as one short label */
function elimRounds(d){const LD=liveDiv(d);
  if(LD&&LD.rounds&&LD.rounds.length)return LD.rounds.map(rd=>{const fin=/final/i.test(rd.n)&&!/semi|quarter/i.test(rd.n);return{k:fin?"F":/semi/i.test(rd.n)?"S":/quarter/i.test(rd.n)?"Q":"R",ms:rd.m.map((m,mi)=>({a:m[0]&&m[0][0],b:m[1]&&m[1][0],w:m[0]&&m[0][4]?m[0][0]:m[1]&&m[1][4]?m[1][0]:null,bz:fin&&mi==1}))}});
  const M=bracket(d);if(!M)return null;const g=ks=>ks.map(k=>M[k]).filter(m=>m&&!m.dead).map(m=>({a:m.a,b:m.b,w:m.w,bz:m.id=="b"}));
  return[{k:"R",ms:g(MIDS.slice(0,8))},{k:"Q",ms:g(MIDS.slice(8,12))},{k:"S",ms:g(["s0","s1"])},{k:"F",ms:g(["f","b"])}]}
function elimStatus(id){const a=BY[id],R=elimRounds(a.d);if(!R)return null;const NM={R:"In Round of 16",Q:"In quarterfinals",S:"In semifinals"},NX={R:"In quarterfinals",Q:"In semifinals",S:"Gold match"};
  let last=null,lk=null;for(const rd of R)for(const m of rd.ms)if(m.a==id||m.b==id){last=m;lk=rd.k}
  if(!last)return{t:"Missed cut",out:1};
  if(lk=="F"){if(!last.w)return{t:last.bz?"Bronze match":"Gold match",lv:1};if(last.bz)return last.w==id?{t:"🥉 Bronze"}:{t:"4th place",out:1};return last.w==id?{t:"🥇 Gold"}:{t:"🥈 Silver"}}
  if(!last.w)return{t:NM[lk],lv:1};if(last.w!=id)return lk=="S"?{t:"Bronze match",lv:1}:{t:"Lost · "+({R:"R16",Q:"QF"}[lk]),out:1};return{t:NX[lk],lv:1}}
/* One-line story of an archer's current elimination match, from live scores (3 ends per match) */
function matchStory(id,LD){let hit=null;LD.rounds.forEach((rd,ri)=>rd.m.forEach((m,mi)=>{if(m.some(x=>x&&x[0]==id))hit={rd,ri,m,mi}}));if(!hit)return null;
  const {rd,m,mi}=hit,me_=m.find(x=>x&&x[0]==id),op=m.find(x=>x!==me_)||null,fin=/final/i.test(rd.n)&&!/semi|quarter/i.test(rd.n),semi=/semi/i.test(rd.n),bz=fin&&mi==1;
  const rn=fin?(bz?"bronze match":"gold match"):semi?"semifinals":/quarter/i.test(rd.n)?"quarterfinals":"Round of 16";
  const nxt=/quarter/i.test(rd.n)?"semifinals":semi?"the gold match":"quarterfinals";
  if(!op)return{t:`Bye in the ${rn} · moving to ${nxt}`};
  const ms=me_[3]??0,os=op[3]??0,won=me_[4],lost=op[4],sc=`${ms}–${os}${ms==os&&(won||lost)?" in a shoot-off":""}`;
  if(won||lost){const on=esc(op[1]);if(fin)return{t:bz?(won?`🥉 Won bronze ${sc} over ${on}`:`4th place · lost ${sc} to ${on}`):(won?`🥇 Won gold ${sc} over ${on}`:`🥈 Silver · lost ${sc} to ${on}`)};
    if(won)return{t:`Won ${sc} over ${on} · moving to ${nxt}`};return{t:semi?`Lost ${sc} to ${on} · moving to the bronze match`:`Lost ${sc} in the ${rn} to ${on}`}}
  const E=Math.max(me_[5]||0,op[5]||0),of=me_[6]||op[6]||3,df=ms-os;
  if(!E)return{t:`In the ${rn} · vs ${esc(op[1])}`};
  const lead=df>0?`Up ${df}`:df<0?`Down ${-df}`:"Tied";
  if(E>=of)return{t:`Shoot-off! ${df?lead.toLowerCase()+" ":""}vs ${esc(op[1])}`,lv:1,cl:1};
  if(E==of-1)return{t:`${lead} going into the final end · vs ${esc(op[1])}`,lv:1,cl:Math.abs(df)<=3};
  return{t:`${lead} after end ${E} · vs ${esc(op[1])}`,lv:1}}
/* Same story line when results were posted without live match scores (backup entry or test mode) */
function matchStoryB(id){const R=elimRounds(BY[id].d);if(!R)return null;let hit=null;R.forEach(rd=>rd.ms.forEach(m=>{if(m.a==id||m.b==id)hit={k:rd.k,m}}));if(!hit)return null;
  const {k,m}=hit,op=m.a==id?m.b:m.a,on=op&&BY[op]?esc(BY[op].n):"",rn={R:"Round of 16",Q:"quarterfinals",S:"semifinals"}[k],nx={R:"quarterfinals",Q:"semifinals",S:"the gold match"}[k];
  if(!op)return{t:`Bye in the ${rn||"bracket"} · moving to ${nx||"next round"}`};
  if(!m.w)return{t:k=="F"?`In the ${m.bz?"bronze":"gold"} match · vs ${on}`:`In the ${rn} · vs ${on}`};const won=m.w==id;
  if(k=="F")return{t:m.bz?(won?`🥉 Won bronze over ${on}`:`4th place · lost to ${on}`):(won?`🥇 Won gold over ${on}`:`🥈 Silver · lost to ${on}`)};
  if(won)return{t:`Won over ${on} · moving to ${nx}`};return{t:k=="S"?`Lost to ${on} · moving to the bronze match`:`Lost in the ${rn} to ${on}`}}
function archerLine(id){const a=BY[id];if(!a)return{t:""};const LD=liveDiv(a.d),h=recBest(a.d),rec=recHas(h,id)?`🏆 ${h.all.length>1&&!h.tie?"Shares":h.tie?"Tied":"Set"} the ${DIV[a.d]} National Record · `:"";let st=null;
  if(LD&&LD.rounds&&LD.rounds.length)st=matchStory(id,LD);else if(league.seeds[a.d])st=matchStoryB(id);
  if(!st&&(LD&&LD.rounds&&LD.rounds.length||league.seeds[a.d])){const e=elimStatus(id);if(e)st={t:e.t,out:e.out,lv:e.lv&&0}}
  if(!st){const q=qNow(id);if(q.shot&&q.of&&q.shot<q.of){const lf=liveFP()[id];st={t:`Shooting now · ${q.s} after ${q.shot} of ${q.of} arrows${lf?` · ≈ ${lf.pts} pts live (#${lf.rank} pace)`:""}`,lv:1}}else if(q.has)st={t:`Shot ${q.s} in qualification`};else st={t:a.t?`Bale ${a.b} · ${SEASONS[season].times[a.t]||a.t}`:"Hasn't shot yet"}}
  const lost=/^Lost|^4th|Missed cut/.test(st.t);
  return{t:rec+st.t,lv:st.lv,out:st.out||lost,gold:!!rec||/🥇|🥈|🥉/.test(st.t)}}
function myArchersView(){const mineIds=[],ids=stars.filter(id=>BY[id]);
  if(!ids.length)return`<section class="myar empty"><p class="meta">☆ Tap the star next to any archer to follow them. They'll stay here with their rank, score and arrows left. Your fantasy team's archers are on Fantasy Live.</p></section>`;
  const qrows=d=>{const LD=liveDiv(d);if(LD)return LD.q.filter(r=>r[2]>0||r[3]>0).map(r=>({id:r[0],sc:r[2],shot:r[3],of:r[4],x:r[5]}));
    return qual(d).map(r=>({id:r.id,sc:r.s,shot:0,of:0,x:league.xs[r.id]??null}))};
  const rowsHtml=ids.map(id=>{const a=BY[id],LD=liveDiv(a.d);let stats="",extra="",lv=false;
    const Q=qrows(a.d),r=Q.find(o=>o.id==id);
    const elimOn=!!((LD&&LD.rounds&&LD.rounds.length)||league.seeds[a.d]);
    if(r){const prog=!elimOn&&!!(r.of&&r.shot<r.of),useAvg=!elimOn&&(prog||rankAvg);lv=prog;
      const q=[...Q].sort(useAvg?prCmp:(x,y)=>(y.sc||0)-(x.sc||0)||(y.x||0)-(x.x||0));const k=q.indexOf(r)+1;
      const left=r.of?Math.max(0,r.of-r.shot):0,av_=qAvg(r);const tot=A.filter(o=>o.d==a.d&&!o.out).length,still=Math.max(0,tot-Q.length);
      stats=`<div class="mst"><div><small>${useAvg?"Power rank":"Rank"}</small><b>#${k}</b></div><div><small>Score</small><b>${r.sc||0}</b></div><div><small>Arrows left</small><b>${prog?left:"Done"}</b></div>${elimOn?(()=>{const e=elimStatus(id);return e?`<div class="mste${e.out?" out":e.lv?" go":""}"><small>Eliminations</small><b>${e.t}</b></div>`:""})():`${av_!=null?`<div><small>Avg</small><b>${fmtAvg(av_)}</b></div>`:""}${still>0?`<div class="mstl"><small>To shoot</small><b>${still}</b></div>`:""}`}</div>`;
      if(prog)extra=`Shooting now · ${r.shot} of ${r.of} arrows${useAvg?" · Ringer Power Ranking until done":""}`}
    let clutch=false;if(LD&&LD.rounds&&LD.rounds.length){const st=matchStory(id,LD);if(st){extra=st.t;lv=st.lv;clutch=st.cl}}else if(league.seeds[a.d]){const st=matchStoryB(id);if(st)extra=st.t}
    if(!stats&&!extra)extra=`<span class="meta">${a.t?"Bale "+a.b+" · "+(SEASONS[season].times[a.t]||a.t):"No score yet"}</span>`;
    const isS=starred(id);
    return`<li class="myr${lv?" lv":""}${clutch?" clutch":""}"><button class="star${isS?" on":" tm"}" data-act="star" data-id="${id}" aria-label="${isS?"Unfollow":"Follow"} ${esc(a.n)}">${isS?"★":"☆"}</button>${av(a.n)}<div class="myn" data-act="fdet" data-id="${id}" role="button" tabindex="0" aria-expanded="${!!FDS[id]}"><div><b>${esc(a.n)}</b><span class="tag t-${a.d}">${DSHORT[a.d]}</span>${mineIds.includes(id)?'<span class="meta sm"> · your team</span>':""}</div>${stats}${extra?`<div class="mys">${lv?'<span class="lvdot">●</span> ':""}${extra}</div>`:""}</div><span class="mygo" data-act="scfocus" data-id="${id}" title="Show in the standings" aria-label="Show ${esc(a.n)} in the qualification list">›</span></li>${FDS[id]?`<li class="myd">${detailHtml(id,FDS)}</li>`:""}`}).join("");
  return`<section class="myar"><h3>★ Following</h3><ul>${rowsHtml}</ul><p class="meta sm" style="margin:6px 0 0">Tap a name to see arrow-by-arrow scores. Tap › to find them in the full list. While an archer is still shooting, their rank is the Ringer Power Ranking. "To shoot" is how many archers in their division haven't started yet.</p></section>`}
const PHOTOS=new Set(["julian-castruita","aaron-dominey","catalina-gnoriega","hasan-el-abid","khadijah-el-abid","adam-shackelford","aiden-maloy","alex-blizzard","alex-gilliam","amy-booth","andy-love","angela-ma","belinda-hale","bill-decker","brian-king","bubba-bateman","caelan-shanklin","carson-krahe","carter-pearson","chase-manor","cheyenne-mcbride","chris-barden","chris-monaco","christine-mitchell","cole-ware","connor-goehring","craig-cato","curtis-belew","dan-weiss","dana-lampman","donnye-mitchell","earle-bateman","ellie-booth","ethan-chan","gene-cross","griffin-witty","hector-leon","jack-krengel","jacob-goff","jason-gilliland","jeremiah-jones","jerry-lambert","jessica-gilliland","jessie-rhodes","jewel-blakey","joel-bonner","john-blizzard","john-winker","jon-starks","joshua-poindexter","josiah-herrington","julie-jones","justin-rokohl","justin-sperlazza","kevin-fontenot","kevin-jensen","landry-blakey","lesley-winker","levi-harkey","madelyn-yi","marcel-laurens","marcey-house","matt-bowen","matt-hudson","michael-davenport","michael-veitch","mike-wynn","mollie-mcdonald","nathan-schoeneberg","norelis-medina","paul-batchelder","paul-lemoine","philip-barnes","pierce-mcadam","randall-chesnutt","ray-arquette","ray-veuleman","richard-bolton","richard-hall","riley-childress","rod-shackelford","roger-armendariz","ryan-booth","sarah-phillips","sawyer-sullivan","scooter-farber","scotty-segura","sherry-kessler","sk-jentsch","spanky-brooks","stephen-bonds","stephen-ogden","steve-holbert","suzi-swanson","taylor-duhon","terra-timmerman","tom-calpouzos","tyler-mcdaniel","tyler-toomer","venugopal-kunnavakkam","vivian-wong","zachary-sleigh"]);
const CARDS=new Set(["alex-gilliam", "amy-booth", "belinda-hale", "caelan-shanklin", "carter-pearson", "cheyenne-mcbride", "chris-monaco", "christine-mitchell", "cole-ware", "connor-goehring", "dana-lampman", "donnye-mitchell", "earle-bateman", "ellie-booth", "gene-cross", "griffin-witty", "hector-leon", "jack-krengel", "jacob-goff", "jason-gilliland", "jeff-dabney", "jeff-shanklin", "jeremiah-jones", "jessica-gilliland", "jessie-rhodes", "jewel-blakey", "joel-bonner", "john-winker", "jon-starks", "julie-jones", "kari-goehring", "kevin-jensen", "landry-blakey", "marcey-house", "michael-davenport", "michelle-dabney", "mike-wynn", "mollie-mcdonald", "nathan-schoeneberg", "paul-batchelder", "randall-chesnutt", "ray-arquette", "richard-bolton", "robin-rodriguez", "rod-shackelford", "ryan-booth", "sarah-phillips", "scooter-farber", "scott-booth", "sherry-kessler", "sk-jentsch", "spanky-brooks", "steve-holbert", "suzi-swanson", "terra-timmerman", "venugopal-kunnavakkam"]);const CSTAFF={"robin-rodriguez": ["Robin Rodriguez", "Director"], "kari-goehring": ["Kari Goehring", "Broadcaster"], "jeff-shanklin": ["Jeff Shanklin", "Judge"], "jeff-dabney": ["Jeff Dabney", "Judge"], "randall-chesnutt": ["Randall Chesnutt", "Compound"], "rod-shackelford": ["Rod Shackelford", "Judge"], "michelle-dabney": ["Michelle Dabney", "Archemon"], "scott-booth": ["Scott Booth", "Architect"]};const cardOf=n=>CARDS.has(slugN(n))?ROOT+"img/cards/"+slugN(n)+".jpg":null;const PCARDS=new Set(["aaron-dominey", "adam-shackelford", "aiden-maloy", "alex-gilliam", "amy-booth", "andres-molina-maturino", "andy-love", "angela-ma", "belinda-hale", "bill-decker", "brian-king", "carson-krahe", "carter-pearson", "chap-post", "chase-manor", "cheyenne-mcbride", "chris-barden", "chris-monaco", "christine-mitchell", "cole-ware", "connor-goehring", "corbett-post", "craig-cato", "curtis-belew", "dan-weiss", "david-day", "donnye-mitchell", "earle-bateman", "ellie-booth", "gene-cross", "greg-chenoweth", "griffin-witty", "hasan-el-abid", "hector-leon", "jack-krengel", "jacob-goff", "jason-gilliland", "jeremiah-jones", "jerry-lambert", "jessica-gilliland", "jessie-rhodes", "jewel-blakey", "joel-bonner", "john-sligh", "john-winker", "jon-starks", "jordan-sullivan", "joshua-poindexter", "josiah-herrington", "julian-castruita", "julie-jones", "justin-rokohl", "justin-sperlazza", "kevin-fontenot", "kevin-jensen", "khadijah-el-abid", "landry-blakey", "lesley-winker", "levi-harkey", "marcel-laurens", "marcey-house", "mason-travelstead", "matt-bowen", "matt-hudson", "michael-davenport", "michael-veitch", "mike-wynn", "naila-juarez", "nathan-schoeneberg", "nathan-shaw", "norelis-medina", "paul-batchelder", "paul-lemoine", "philip-barnes", "pierce-mcadam", "ray-arquette", "ray-veuleman", "richard-bolton", "richard-hall", "riley-childress", "roger-armendariz", "ryan-booth", "sam-dornan", "sarah-phillips", "sawyer-sullivan", "scooter-farber", "scotty-segura", "sean-towey", "sherry-kessler", "sk-jentsch", "spanky-brooks", "stephen-bonds", "steve-holbert", "suzi-swanson", "taylor-duhon", "terra-timmerman", "tom-calpouzos", "tyler-mcdaniel", "tyler-toomer", "venugopal-kunnavakkam", "vivian-wong", "will-wallace", "william-luo", "zachary-sleigh"]);const pcardOf=n=>null; /* manual player-card images retired; the generated player card (pcFull) is used instead */const anyCard=n=>cardOf(n)||pcardOf(n);const acTab={};const acShow=new Set();let acOnly=false;
const ART={"julian-castruita":ROOT+"img/art/julian-castruita.webp"}; /* full-body artwork, shown with record spotlights and alerts */
const slugN=n=>String(n||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
function av(n,cls){const s=slugN(n),cu=CARDS.has(s)?`img/cards/${s}.jpg`:"",ca=cu?` data-act="acbig" data-src="${cu}" title="See ${esc(n)}'s card"`:` data-act="pcbig" data-n="${esc(n)}" title="See ${esc(n)}'s player card"`;return PHOTOS.has(s)?`<img class="av${cls?" "+cls:""}${ca?" hc":""}" src="${ROOT}img/players/${s}.webp" alt=""${ca} loading="lazy">`:`<span class="av ini${cls?" "+cls:""}">${esc(String(n||"").split(/\s+/).map(w=>w[0]||"").slice(0,2).join("").toUpperCase())}</span>`}
/* Elimination winners only count after all 3 ends (Eyes on Score flags the leader early) or once the archer is in the next round */
const ldClean=new WeakMap();
function liveDiv(d){const D=live&&live.season==season&&live.divs&&live.divs[d]?live.divs[d]:null;if(!D||!D.rounds||!D.rounds.length)return D;
  if(ldClean.has(D))return ldClean.get(D);
  const nx=D.rounds.map((rd,ri)=>new Set(((D.rounds[ri+1]||{}).m||[]).flat().filter(Boolean).map(x=>normN(x[1]||""))));
  const C={...D,rounds:D.rounds.map((rd,ri)=>({...rd,m:(rd.m||[]).map(m=>m.map(x=>x&&x[4]&&!((x[5]||0)>=(x[6]||3)||nx[ri].has(normN(x[1]||"")))?Object.assign(x.slice(),{4:0}):x))}))};
  ldClean.set(D,C);return C}
/* Phone bracket: live strip, round tabs, full-width match cards */
let rround=null;
function phCard(m,d,tap){const mine=id=>id&&me.picks.includes(id),cap=id=>id&&me.cap==id;
  const side=x=>!x?`<div class="phr tbd"><span>${m.bye?"Bye":"TBD"}</span></div>`:`<div class="phr${m.done&&!m.bye?(x.w?" w":" l"):""}${mine(x.id)?" me":""}"><s>${esc(x.sd)}</s>${av(x.n,"phav")}<div class="phn"><b>${esc(x.n)}</b>${x.id&&BY[x.id]&&qNow(x.id).has?`<small>Qualified ${qNow(x.id).s}</small>`:""}</div><em>${x.sc!=null&&(m.done||m.lv)?x.sc:"–"}</em></div>`;
  return`<div class="phm${m.lv?" lv":""}"${tap?` data-act="lvgo" data-d="${d}" role="button" tabindex="0"`:""}>${m.lv?`<div class="phlt">● LIVE · end ${m.end} of 3${d?` <span class="tag t-${d}">${DSHORT[d]}</span>`:""}</div>`:""}${side(m.a)}${side(m.b)}</div>`}
function phLiveNow(){const on=[];ORDER.forEach(d=>{const R=bbRounds(d);if(R)R.forEach(r=>r.ms.forEach(m=>{if(m.lv)on.push([d,m])}))});if(!on.length)return"";
  return`<section class="phlv"><h3>● Live now <span>${on.length} match${on.length==1?"":"es"}</span></h3><div class="phsc">${on.map(([d,m])=>`<div class="phhc">${phCard(m,d,1)}</div>`).join("")}</div>${on.length>1?`<p class="meta sm">Swipe for more → · Tap a match to see its bracket</p>`:`<p class="meta sm">Tap the match to see its bracket</p>`}</section>`}
function phBracket(d){const R=bbRounds(d);if(!R)return"";const auto=bbCur(R);const i=rround&&rround.d==d&&R[rround.i]?rround.i:auto,r=R[i],nx=R[i+1];
  const nm=x=>x.fin?"Medals":/16|1\/8/.test(x.t)?"R16":/quarter/i.test(x.t)?"QF":/semi/i.test(x.t)?"SF":esc(x.t);
  const tabs=R.map((x,k)=>`<button class="${k==i?"on":""}" data-act="rround" data-i="${k}">${nm(x)}${x.ms.some(m=>m.lv)?' <i>●</i>':""}</button>`).join("");
  const real=r.ms.filter(m=>!m.bye&&!m.tbd),dn=real.filter(m=>m.done).length;
  const meta=r.fin?`Medal matches · ${dn} of ${real.length||2} done`:`${esc(r.t)} · ${dn} of ${real.length} done · winners move on to ${nx?(nx.fin?"the medal matches":esc(nx.t)):"the next round"}`;
  const body=r.fin?r.ms.map((m,k)=>`<p class="phfl">${k?"🥉 Bronze medal match":"🥇 Gold medal match"}</p>${phCard(m)}`).join(""):r.ms.map((m,k)=>`${k%2==0&&k?'<div class="phgap"></div>':""}${phCard(m)}`).join("");
  return`<div class="brph"><div class="phrt">${tabs}</div><p class="phmeta">${meta}</p>${body}</div>`}
/* ===== Live Scores: what's happening (archery only) ===== */
let sfMore=false;
function scoresFeed(){const items=[];const add=(key,ic,cls,html,sub,nm,pin)=>items.push({key,ic,cls,html,sub,nm,pin});
  for(const d of ORDER){const h=recBest(d);if(h)for(const ha of h.all)add("rec"+d+ha.id+h.s,"🏆","rec",`<span class="sfrt">${h.tie?"National Record tied":h.all.length>1?"New National Record · shared":"New National Record"} · ${DIV[d]}</span><b>${esc(ha.n)} shot ${h.s}</b>`,`${h.all.length>1?"Shares it with "+esc(recOthers(h,ha.id))+" · ":""}${h.tie?"Ties":"Old record:"} ${h.r.s} (${esc(h.r.n)}, ${h.r.y})`,ha.n,1);
    const w=recWatch(d);if(w)add("rw"+d+w.a.id,"🔥","",`<b>${esc(w.a.n)}</b> is on pace to break the ${DIV[d]} record`,`On pace for ${w.pace} · needs ${w.need} more with ${w.left} arrow${w.left==1?"":"s"} left`,w.a.n)}
  for(const d of ORDER){const R=bbRounds(d);if(!R)continue;R.forEach(r=>r.ms.forEach((m,mi)=>{if(!m.a||!m.b)return;const rn=r.fin?(mi?"Bronze match":"Gold match"):r.t;
      if(m.lv&&m.end>=3&&(m.a.sc??0)==(m.b.sc??0))add("so"+d+m.a.n+m.b.n,"🎯","",`<b>Shoot-off!</b> ${esc(m.a.n)} vs ${esc(m.b.n)}, tied ${m.a.sc??0}–${m.b.sc??0}`,`${DIV[d]} · ${rn}`,m.a.n);
      if(!m.done||m.bye)return;const W=m.a.w?m.a:m.b,Lo=m.a.w?m.b:m.a;const sc=W.sc!=null&&Lo.sc!=null?`, ${W.sc}–${Lo.sc}${W.sc==Lo.sc?" in a shoot-off":""}`:"";
      if(r.fin){add((mi?"bz":"gd")+d+W.n,mi?"🥉":"🥇","",`<b>${esc(W.n)}</b> wins ${DIV[d]} ${mi?"bronze":"gold"} over ${esc(Lo.n)}${sc}`,`${DIV[d]} · ${rn}`,W.n);return}
      const sw=+W.sd||99,sl=+Lo.sd||99;if(sw-sl>=4)add("up"+d+W.n+Lo.n,"⚡","",`<b>Upset!</b> #${sw} ${esc(W.n)} knocked out #${sl} ${esc(Lo.n)}${sc}`,`${DIV[d]} · ${rn}`,W.n)}))}
  const qualMode=!ORDER.some(d=>bbRounds(d));
  if(qualMode)for(const d of ORDER){const xs=A.filter(a=>a.d==d&&qNow(a.id).has).sort((a,b)=>qNow(b.id).s-qNow(a.id).s);if(xs.length<2)continue;
    add("ld"+d+xs[0].id,"👑","",`<b>${esc(xs[0].n)}</b> leads ${DIV[d]} qualification with ${qNow(xs[0].id).s}`,"Qualification",xs[0].n);
    if(xs.length>=3){const gap=qNow(xs[0].id).s-qNow(xs[2].id).s;if(gap<=3&&!xs.slice(0,3).some(a=>{const q=qNow(a.id);return q.of&&q.shot<q.of}))add("cc"+d+gap+xs[0].id+xs[2].id,"≈","",`<b>Close call</b> · ${DIV[d]}: ${gap==0?"1st through 3rd are tied":`only ${gap} point${gap==1?"":"s"} separate 1st and 3rd`}`,"Qualification")}}
  A.filter(a=>{const q=qNow(a.id);return q.has&&HILITE[a.d]&&q.s>=HILITE[a.d]&&!(RINGER_REC[a.d]&&q.s>=RINGER_REC[a.d].s)&&!(q.of&&q.shot<q.of)}).sort((a,b)=>qNow(b.id).s-qNow(a.id).s).slice(0,6)
    .forEach(a=>add("hl"+a.id+qNow(a.id).s,"★","",`<b>${esc(a.n)}</b> shoots ${qNow(a.id).s} in ${DIV[a.d]}`,"Qualification",a.n));
  const out=stampFeed(items);NEWS.forEach(n=>out.push({key:"cn"+n.id,ic:n.ic,cls:"",html:`<b>${esc(n.h)}</b>`,sub:n.sub,pin:n.pin,t:n.at,i:-1}));
  return out.sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||(b.cls=="rec"?1:0)-(a.cls=="rec"?1:0)||(b.t||0)-(a.t||0)||a.i-b.i)}
function stampFeed(items){const now=Date.now(),first=!feedInit;feedInit=true;items.forEach((it,i)=>{if(!(it.key in feedSeen))feedSeen[it.key]=first?0:now;it.t=feedSeen[it.key];it.i=i});return items}
function feedItem(it){return`<div class="sfi${it.cls?" "+it.cls:""}">${it.cls=="rec"&&it.nm?av(it.nm,"sfav"):`<span class="sfic">${it.ic}</span>`}<div>${it.html}<small>${esc(it.sub||"")}${it.t?(it.sub?" · ":"")+ago(it.t):""}</small></div></div>`}
function scoresFeedView(){const F=scoresFeed();if(!F.length)return"";const pins=F.filter(x=>x.pin),rest=F.filter(x=>!x.pin),n=sfMore?rest.length:Math.max(0,5-pins.length);
  return`<section class="sfeed"><h3>What's happening <span>newest first</span></h3>${pins.map(feedItem).join("")}${rest.slice(0,n).map(feedItem).join("")}${rest.length>n||sfMore&&rest.length>5?`<button class="sfmore" data-act="sfmore">${sfMore?"Show less":`Show more (${rest.length-n})`}</button>`:""}</section>`}
function recCards(){return`<h3 class="rch">National Records</h3><div class="rcw">${ORDER.map(d=>{const r=RINGER_REC[d];if(!r)return"";const h=recBest(d),w=recWatch(d);
    if(h)return`<div class="rcc new"><div><span class="tag t-${d}">${DSHORT[d]}</span><span class="rcnew">${h.tie?"TIED":h.all.length>1?"NEW · SHARED":"NEW"}</span></div><div class="rcs">${h.s}</div>${h.all.map(x=>`<div class="rcn">${av(x.n,"rcav")}<b>${esc(x.n)}</b><span>${esc(season)}</span></div>`).join("")}<small class="rcold">${r.s} · ${esc(r.n)} · ${r.y}</small></div>`;
    return`<div class="rcc"><div><span class="tag t-${d}">${DSHORT[d]}</span></div><div class="rcs">${r.s}</div><div class="rcn">${av(r.n,"rcav")}<b>${esc(r.n)}</b><span>${r.y}</span></div>${w?`<small class="rcwt">🔥 ${esc(w.a.n)} on pace for ${w.pace}</small>`:`<small>${r.s+1}+ breaks it</small>`}</div>`}).join("")}</div>`}
/* ===== Fantasy Live: feed about your team ===== */
function fantasyFeed(T,G){const items=[],add=(key,ic,cls,html,sub,nm)=>items.push({key,ic,cls,html,sub,nm});const P=pts(),Y=G?"Their":"Your",y=G?"them":"you";const picks=T.picks.filter(id=>id&&BY[id]);
  const pv=id=>P[id]!=null?fmt(P[id]*(T.cap==id?CAPX:1)):null;
  for(const d of ORDER){const h=recBest(d);if(h)for(const ha of h.all)if(picks.includes(ha.id))add("frec"+ha.id+h.s,"🏆","rec",`${Y} ${T.cap==ha.id?"captain":"archer"} <b>${esc(ha.n)}</b> ${h.tie?"tied":h.all.length>1?"shares":"set"} the ${DIV[d]} National Record with ${h.s}!`,"",ha.n)}
  picks.forEach(id=>{const R=bbRounds(BY[id].d);if(!R)return;R.forEach(r=>r.ms.forEach((m,mi)=>{if(!m.done||m.bye||!m.a||!m.b)return;const me_=m.a.id==id?m.a:m.b.id==id?m.b:null;if(!me_)return;const op=me_==m.a?m.b:m.a;
      const sc=me_.sc!=null&&op.sc!=null?` ${me_.sc}–${op.sc}${me_.sc==op.sc?" in a shoot-off":""}`:"";const rn=r.fin?(mi?"bronze match":"gold match"):r.t;
      if(r.fin&&me_.w)add("fmed"+id+mi,mi?"🥉":"🥇","",`<b>${esc(me_.n)}</b> won ${DIV[BY[id].d]} ${mi?"bronze":"gold"}${sc}!`,"",me_.n);
      else if(me_.w)add("fw"+id+r.t+mi,"✅","",`<b>${esc(me_.n)}</b> beat ${esc(op.n)}${sc} in the ${esc(rn)}`,"",me_.n)}))
    const e=elimStatus(id);if(e&&e.out){const p=pv(id);add("fout"+id+e.t,/Missed/.test(e.t)?"✖":"💥","",/Missed/.test(e.t)?`<b>${esc(BY[id].n)}</b> missed the cut.${p?` Scored ${y} ${p} pts.`:""}`:`Ouch: <b>${esc(BY[id].n)}</b> is out.${p?` Scored ${y} ${p} pts.`:""}`,"",BY[id].n)}});
  if(anyScores()&&bbHist.length>1){const r0=bbHist[0].r[T.id],r1=bbHist[bbHist.length-1].r[T.id];if(r0&&r1&&r0!=r1)add("frk"+r1,r1<r0?"▲":"▼","",`${G?"They":"You"} ${r1<r0?"moved up":"dropped"} to <b>${ORD(r1)}</b>`,"")}
  return stampFeed(items).sort((a,b)=>(b.t||0)-(a.t||0)||a.i-b.i)}

/* ===== Past results (Live Scores tab): read from Eyes on Score when someone opens a past event ===== */
const PAST=[{k:"ng26",n:"2026 Texas Ringer Next Gen",id:"d2hHaFVkWEFKNDdoSTRQNWVwQ0pxZz09"},{k:"r25",n:"2025 Texas Ringer",id:"V0V0bVVGaUNzUjZrajNQN0p4eUU3QT09"},
  {k:"ng25",n:"2025 Texas Ringer Next Gen",id:"SllUZ3RFTjhrL01PQm9SM2lGSURiUT09"},{k:"r24",n:"2024 Texas Ringer",id:"ZEp4ZUFsZm9ZSTBlb21YTnBNeXhlQT09"}];
const PAST_RH={2:"r24",3:"r25",4:"ng25",5:"ng26"}; /* player card event index -> past event */
let pev=null,pgrp=null,pview=null,pround=null;const PC={};
const pgBow=g=>/bowhunter/i.test(g)?"BH":/barebow/i.test(g)?"BB":/trad/i.test(g)?"TR":/recurve/i.test(g)?"RC":/compound|freestyle/i.test(g)?"FC":"";
const pgAge=g=>/13u|under\s*15|14\s*yrs/i.test(g)?"13U":/17u/i.test(g)?"17U":"";
const pgLab=g=>{const b=pgBow(g);return(b?DIV[b]:pcGroup(g))+(pgAge(g)?" "+pgAge(g):"")};
const pgOrd=g=>ORDER.indexOf(pgBow(g))*3+["","17U","13U"].indexOf(pgAge(g));
const pnm=n=>{const k=normN(n);const a=A.find(x=>normN(x.n)==k);return a?a.n:nc(n)};
const pRound=n=>/1\/8|16/.test(n)?"Round of 16":/quarter/i.test(n)?"Quarterfinals":/semi/i.test(n)?"Semifinals":/final/i.test(n)?"Medal matches":esc(n);
async function pastLoad(e){if(PC[e.id]&&PC[e.id].st!="err")return;PC[e.id]={st:"load"};
  try{const q=await eosPost(`tournament_score_list?is_private=false&id=${encodeURIComponent(e.id)}&for_fav=true`);const G=(q&&q.sortingResult)||{};
    const groups=Object.entries(G).map(([g,o])=>({g,lab:pgLab(g),bow:pgBow(g),q:eosRows(o).filter(r=>r&&r.name&&String(r.name).toUpperCase()!="BYE").map(r=>({n:pnm(r.name),rk:+r.rank_with_score||+r.rank||0,s:+r.total_score||0,x:r.dynamic_one_shooter_score!=null?+r.dynamic_one_shooter_score:null,shot:+r.total_attended_arrows_count||0,of:+r.total_arrow_count||0})),
      er:(o.elimination_round_list||[]).filter(x=>!/^qualification$/i.test(String(x.tournament_name).trim())).map(x=>({id:x.id,n:String(x.tournament_name)})),r:null}))
      .filter(x=>x.q.length).sort((a,b)=>pgOrd(a.g)-pgOrd(b.g));
    PC[e.id]={st:"ok",groups}}catch(err){PC[e.id]={st:"err"}}
  if(pev==e.k)render(true)}
async function pastRounds(e,G){if(G.r||G.rl||!G.er.length)return;G.rl=1;
  const R=await Promise.all(G.er.map(async er=>{try{const b=await eosPost(`bracket_tournament_score_list?is_private=false&id=${encodeURIComponent(er.id)}&for_fav=true&elimination_group=${encodeURIComponent(G.g)}`);
      const ents=eosRows(b&&b.sortingResult&&b.sortingResult[G.g]);if(!ents.length)return null;
      const P=x=>!x||!x.name||String(x.name).toUpperCase()=="BYE"?null:{n:pnm(x.name),sd:+x.rank||"",sc:x.total_score!=null&&x.total_score!==""?+x.total_score:null,w:x.winner==1||x.is_winner=="1"};
      const m=[];for(let i=0;i+1<ents.length;i+=2){const a=P(ents[i]),b2=P(ents[i+1]);m.push({a,b:b2,bye:!a||!b2,done:true})}return{n:er.n,m}}catch{return null}}));
  G.r=R.filter(Boolean);G.rl=0;if(pev==e.k)render(true)}
const pastPick=()=>{const e=PAST.find(x=>x.k==pev);const D=e&&PC[e.id];const G=D&&D.groups?(D.groups.find(x=>x.lab==pgrp)||D.groups[0]):null;return{e,D,G}};
function pastPod(G){if(G.r&&G.r.length){const f=G.r[G.r.length-1];if(/final/i.test(f.n)&&!/semi|quarter/i.test(f.n)&&f.m[0]){const g=f.m[0],bz=f.m[1];
      const gw=g.a&&g.a.w?g.a:g.b&&g.b.w?g.b:null,gs=gw==g.a?g.b:g.a,bw=bz?(bz.a&&bz.a.w?bz.a:bz.b&&bz.b.w?bz.b:null):null;if(gw)return[gs&&gs.n,gw.n,bw&&bw.n]}}
  if(!G.er.length){const q=[...G.q].sort((a,b)=>a.rk-b.rk);return[q[1]&&q[1].n,q[0]&&q[0].n,q[2]&&q[2].n]}return null}
function pastBody(){const {e,D,G}=pastPick();
  if(!D||D.st=="load")return`<p class="empty-st">Loading ${esc(e.n)} results from Eyes on Score…</p>`;
  if(D.st=="err")return`<p class="empty-st">Couldn't load ${esc(e.n)} from Eyes on Score. <button class="lnk" data-act="pretry">Try again</button></p>`;
  if(!G)return`<p class="empty-st">No results on file for ${esc(e.n)}.</p>`;
  const hasBr=G.er.length>0,v=pview||(hasBr?"p":"q");if((v=="b"||v=="p")&&hasBr&&!G.r)setTimeout(()=>pastRounds(e,G),0);
  const chips=`<div class="chips">${D.groups.map(x=>`<button class="chip${x==G?" on":""}" data-act="pgrp" data-g="${esc(x.lab)}">${esc(x.lab)}</button>`).join("")}</div>`;
  const views=`<div class="scv">${[["q","Qualification"],["b","Bracket"],["p","Final placings"]].map(([k,l])=>`<button class="${v==k?"on":""}" data-act="pview" data-v="${k}">${l}</button>`).join("")}</div>`;
  const nmb=n=>A.some(a=>a.n==n)?`<b class="qnm" data-act="pcbig" data-n="${esc(n)}" role="button" tabindex="0">${esc(n)}</b>`:`<b>${esc(n)}</b>`;
  const cut=G.er.some(x=>/1\/8|16/.test(x.n))?16:0;let body="";
  if(v=="q"){const rows=[...G.q].sort((a,b)=>a.rk-b.rk||b.s-a.s);
    body=`<div class="sctw"><table class="sct"><thead><tr><th>#</th><th>Archer</th><th class="r">Score</th><th class="r">7s</th></tr></thead><tbody>${rows.map((r,i)=>`<tr class="${cut&&i+1==cut?"cut16":""}"><td>${r.rk||i+1}</td><td><div class="avw">${av(r.n)}<div>${nmb(r.n)}${r.of&&r.shot&&r.shot<r.of?`<div class="meta sm">${r.shot} of ${r.of} arrows</div>`:""}</div></div></td><td class="r">${r.s||"–"}</td><td class="r">${r.x??"–"}</td></tr>`).join("")}</tbody></table></div>
      <p class="meta sm">${cut?`Dashed line: top ${cut} went to the bracket. `:""}Ties on score are broken by 7s. Tap a name with a player card to open it.</p>`}
  else if(v=="b"){if(!hasBr)body=`<p class="empty-st">${esc(G.lab)} didn't shoot a bracket at the ${esc(e.n)}. See Qualification for the final order.</p>`;
    else if(!G.r)body=`<p class="empty-st">Loading the bracket…</p>`;
    else if(!G.r.length)body=`<p class="empty-st">No bracket results on file.</p>`;
    else{const cols=G.r.map(rd=>{const fin=/final/i.test(rd.n)&&!/semi|quarter/i.test(rd.n);return{t:pRound(rd.n),f:fin?1:0,m:rd.m.map(m=>{
          const side=x=>!x?`<div class="sbye"><span>Bye</span></div>`:`<div class="${m.bye?"":x.w?"w":"l"}"><span class="sbn"><s>${x.sd||""}</s>${av(x.n,"sbav")}<u>${esc(x.n)}</u></span><b>${x.sc!=null&&!m.bye?x.sc:"–"}</b></div>`;
          return`<div class="sbm">${side(m.a)}${side(m.b)}</div>`})}});
      const i=pround!=null&&G.r[pround]?pround:G.r.length-1,r=G.r[i],fin=/final/i.test(r.n)&&!/semi|quarter/i.test(r.n);
      const ph=`<div class="brph"><div class="phrt">${G.r.map((x,k)=>`<button class="${k==i?"on":""}" data-act="pround" data-i="${k}">${/final/i.test(x.n)&&!/semi|quarter/i.test(x.n)?"Medals":/1\/8|16/.test(x.n)?"R16":/quarter/i.test(x.n)?"QF":/semi/i.test(x.n)?"SF":esc(x.n)}</button>`).join("")}</div><p class="phmeta">${pRound(r.n)}</p>${fin?r.m.map((m,k)=>`<p class="phfl">${k?"🥉 Bronze medal match":"🥇 Gold medal match"}</p>${phCard(m)}`).join(""):r.m.map((m,k)=>`${k%2==0&&k?'<div class="phgap"></div>':""}${phCard(m)}`).join("")}</div>`;
      body=`<div class="sbw brdesk">${brLayout(cols)}</div>${ph}`}}
  else{const pd=hasBr&&!G.r?null:pastPod(G);
    if(hasBr&&!G.r)body=`<p class="empty-st">Loading final placings…</p>`;
    else if(!pd||!pd[1])body=`<p class="empty-st">No final placings on file for ${esc(G.lab)}.</p>`;
    else{const card=(cls,lab,n)=>n?`<div class="pod1 ${cls}"><span>${lab}</span>${av(n,"lg")}${nmb(n)}<span class="meta sm">${esc(G.lab)}</span></div>`:"";
      body=`<div class="pod3">${card("s","2nd",pd[0])}${card("g","🥇 Champion",pd[1])}${card("bz","3rd",pd[2])}</div>${hasBr?"":`<p class="meta sm">No bracket in this division, so placings come from qualification.</p>`}`}}
  return`${chips}${views}${body}`}
function pastRow(){if(!LEGACY)return"";return`<div class="pevr"><span class="meta sm">Event</span><div class="chips pevc"><button class="chip${pev?"":" on"}" data-act="pev" data-e="">2026 Texas Ringer${liveNow()?' <i class="chlv">●</i>':""}</button>${PAST.map(e=>`<button class="chip${pev==e.k?" on":""}" data-act="pev" data-e="${e.k}">${esc(e.n.replace("2026 Texas Ringer Next Gen","2026 Next Gen").replace("2025 Texas Ringer Next Gen","2025 Next Gen"))}</button>`).join("")}</div></div>`}
function resultsView(){if(pev){const e=PAST.find(x=>x.k==pev);if(e&&!PC[e.id])setTimeout(()=>pastLoad(e),0);
  return`<div class="sch2"><h2>Results <span class="lspow">powered by <img src="${ROOT}img/sponsors/eyes-on-score.webp" alt="Eyes on Score"></span></h2></div>${pastRow()}<h3 class="pevh">${esc(e?e.n:"")}</h3>${pastBody()}`}
  const d=rdiv,P=pts(),L=locked(),M=bracket(d),LD=liveDiv(d);const N=teams.filter(t=>t.picks.some(Boolean));
  const own=id=>N.filter(t=>t.picks.includes(id)).length,showOwn=false;
  const mine=id=>id&&me.picks.includes(id),cap=id=>id&&me.cap==id;
  const hasBr=!!(M||(LD&&LD.rounds&&LD.rounds.length)),done=M&&M.f&&M.f.w&&M.b&&M.b.w;
  const v=rview||(done?"p":hasBr?"b":"q");
  const lvNow=liveNow(),upd=live&&live.season==season&&live.at?Math.max(0,Math.round((Date.now()-live.at)/60e3)):null;
  const head=`<div class="sch2"><h2>Live Scores <span class="lspow">powered by <img src="${ROOT}img/sponsors/eyes-on-score.webp" alt="Eyes on Score"></span></h2>${lvNow?`<span class="lvpill">● Live</span>`:""}${upd!=null?`<span class="meta">Updated ${upd<1?"just now":upd+" min ago"}</span>`:""}</div>`;
  const views=`<div class="scv">${[["q","Qualification"],["b","Bracket"],["p","Final placings"]].map(([k,l])=>`<button class="${v==k?"on":""}" data-act="rview" data-v="${k}">${l}</button>`).join("")}</div>`;
  const key=`<p class="sckey"><span><i></i>Your fantasy team</span></p>`;
  let body="";
  if(v=="q"){let rows;
    if(LD)rows=LD.q.map(([id,n,run,shot,of,x,rk])=>({id,n,sc:run,shot,of,x,rk}));
    else rows=qual(d).map(r=>({id:r.id,n:BY[r.id].n,sc:r.s,shot:0,of:0,x:league.xs[r.id]??null,rk:r.rank}));
    rows=rows.filter(r=>r.sc>0||(r.shot>0)).sort(rankAvg&&LD?prCmp:(a,b)=>(b.sc||0)-(a.sc||0)||(b.x||0)-(a.x||0));const AV=rankAvg&&LD;
    body=!rows.length?`<p class="empty-st">No ${DIV[d]} scores yet. Qualification scores show up here as soon as archers start shooting.</p>`:
    `${key}<div class="sctw"><table class="sct"><thead><tr><th>#</th><th>Archer</th><th class="r">Score</th><th class="r">7s</th></tr></thead><tbody>${rows.map((r,i)=>{const rk=i+1,prog=r.of&&r.shot&&r.shot<r.of;const p=r.id?P[r.id]:null;
      return`<tr id="q-${r.id}" class="${mine(r.id)?"mine":""}${rfocus&&rfocus==r.id?" focus":""}${!AV&&rk==CUT?" cut16":""}"><td>${rk}</td><td><div class="avw">${r.id?`<button class="star${starred(r.id)?" on":""}" data-act="star" data-id="${r.id}" aria-label="${starred(r.id)?"Unfollow":"Follow"} ${esc(r.n)}">${starred(r.id)?"★":"☆"}</button>`:""}${av(r.n)}<div${r.id?` class="qnm" data-act="scfocus" data-id="${r.id}" data-open="1"`:""}><b>${esc(r.n)}</b>${r.id&&recHas(recBest(BY[r.id].d),r.id)?' <span title="National Record">🏆</span>':""}${prog?`<div class="prg">● Shooting · ${r.shot} of ${r.of} arrows</div><div class="pbar"><i style="width:${Math.round(100*r.shot/r.of)}%"></i></div>`:showOwn&&r.id?`<div class="meta sm">On ${own(r.id)} team${own(r.id)==1?"":"s"}</div>`:""}</div></div></td><td class="r">${r.sc||"–"}${AV?`<div class="avgv">${prOk(r)?fmtAvg(qAvg(r))+"/arrow":"ranks after 5 arrows"}</div>`:""}</td><td class="r">${r.x??"–"}</td></tr>${r.id&&DETS[r.id]?`<tr class="sdr"><td colspan="4">${detailHtml(r.id)}</td></tr>`:""}`}).join("")}</tbody></table></div>
      <p class="meta sm">${AV?"Ringer Power Ranking ranks archers by average arrow, so archers still shooting can be compared fairly. Archers count once they've shot one end (5 arrows). Official ranks and fantasy points use total score.":`Dashed line: top ${CUT} go to the bracket. Ties on score are broken by 7s.`}</p>`}
  else if(v=="b"){
    if(LD&&LD.rounds&&LD.rounds.length){const cols=LD.rounds.map((rd,ri)=>{const fin=/final/i.test(rd.n)&&!/semi|quarter/i.test(rd.n);
        return{t:esc(rd.n.replace(/^1\/8th Round$/,"Round of 16")),f:fin?1:0,m:rd.m.map((m,mi)=>{const [a,b]=m,won=(a&&a[4])||(b&&b[4]),lvm=a&&b&&!won&&((a[5]||0)>0||(b[5]||0)>0);
          const side=x=>!x?`<div class="sbye"><span>Bye</span></div>`:`<div class="${won?(x[4]?"w":"l"):""}${mine(x[0])?" me":""}"><span class="sbn"><s>${x[2]||""}</s>${av(x[1],"sbav")}<u>${esc(x[1])}</u></span><b>${x[3]!=null&&(won||lvm)?x[3]:"–"}</b></div>`;
          return`<div class="sbm${lvm?" lv":""}">${lvm?`<div class="sblvt">● LIVE · end ${Math.max(a[5]||0,b[5]||0)}${a[6]?" of "+a[6]:""}</div>`:""}${side(a)}${side(b)}</div>`})}});
      body=`${key.replace('</p>','<span class="lvk">● Being shot now</span></p>')}<div class="sbw brdesk">${brLayout(cols)}</div>${phBracket(d)}`}
    else body=M?`<div class="brdesk">${bracketHtml(d,false)}</div>${phBracket(d)}`:`<p class="empty-st">The ${DIV[d]} bracket starts after qualification. The top ${CUT} are seeded 1 vs ${CUT}, 8 vs 9, and so on.</p>`}
  else{if(!done)body=`<p class="empty-st">Medals show up here once the ${DIV[d]} gold and bronze matches are done.</p>`;
    else{const g=M.f.w,sv=M.f.a==g?M.f.b:M.f.a,bz=M.b.w;const card=(cls,lab,id)=>`<div class="pod1 ${cls}${mine(id)?" me":""}"><span>${lab}</span>${av(BY[id].n,"lg")}<b>${esc(BY[id].n)}</b><span class="meta sm">${DIV[d]}</span></div>`;
      body=`<div class="pod3">${card("s","2nd",sv)}${card("g","🥇 Champion",g)}${card("bz","3rd",bz)}</div>`}}
  return`${head}${pastRow()}${scoresFeedView()}${recCards()}${myArchersView()}${phLiveNow()}${divChips("rdiv",d,1)}${views}${v=="q"&&LD?`<div class="rkm"><span class="meta sm">Rank by</span><button class="${rankAvg?"":"on"}" data-act="rankm" data-v="0">Total score</button><button class="${rankAvg?"on":""}" data-act="rankm" data-v="1">Ringer Power Ranking</button><button class="rpi" data-act="rpinfo" aria-label="What is the Ringer Power Ranking?" aria-expanded="${rpInfo}">ⓘ</button></div>${rpInfo?`<p class="rpt">Ranks archers by average arrow, so you can compare someone mid-round with someone who's finished. An archer needs at least 12 arrows before they're ranked this way; until then they're listed below, by total score.</p>`:""}<div style="display:none"></div><p class="meta sm">Tap a name to see arrow-by-arrow scores. Tap ☆ to follow an archer.</p>`:""}${body}`}

let addDraft={n:"",d:"BB",b:"",t:"F2"},pasteRes=null;
function nameKey(n){return String(n||"").toLowerCase().replace(/[^a-z]/g,"")}
function parsePaste(txt){const R=[];const tm={"02:00 PM":"F2","06:00 PM":"F6","08:00 AM":"S8","12:00 PM":"S12","04:00 PM":"S4"};
  for(const line of String(txt).split(/\n/)){const m=line.match(/^\s*(.+?)\s+(?:Ringer Target|Single Target|Target|Adult|Youth).*?\b(\d[A-D])\b.*?(12-0[45]-2026)\s+(\d\d:\d\d [AP]M)/i)||line.match(/^\s*(.+?)\t.*?\t.*?\t(\d[A-D])\t(\d\d-\d\d-\d{4})\s+(\d\d:\d\d [AP]M)/);
    if(!m)continue;const day=m[3].startsWith("12-04")?"F":"S";let t=tm[m[4].toUpperCase()]||"";if(t&&t[0]!=day)t="";R.push({n:m[1].replace(/\s+/g," ").trim(),b:m[2].toUpperCase(),t})}
  const have=new Set(A.map(a=>nameKey(a.n)));return R.filter(r=>!have.has(nameKey(r.n)))}
function extraView(){const tOpt=v=>Object.entries(TIMES).map(([k,l])=>`<option value="${k}"${v==k?" selected":""}>${l}</option>`).join("");const dOpt=v=>ORDER.map(d=>`<option value="${d}"${v==d?" selected":""}>${DIV[d]}</option>`).join("");
  const list=EXTRA.map((e,k)=>`<li>${esc(e.n)} · ${DIV[e.d]} · Bale ${esc(e.b||"–")} · ${TIMES[e.t]||"TBD"} · proj ${BY["E"+k]?projR("E"+k):"–"} pts ${e.out?'<span class="pill">Withdrawn</span>':""} <button class="lnk" data-act="exout" data-k="${k}">${e.out?"Undo withdraw":"Withdraw"}</button></li>`).join("");
  return`<h3 class="sec">Add a registered archer</h3><p class="meta">New sign-ups show up for every player right away, with projected points from their past Ringer results. No new index.html needed.</p>
  <div class="exf"><input id="exn" placeholder="Archer name" value="${esc(addDraft.n)}" aria-label="Archer name"><select id="exd" aria-label="Division">${dOpt(addDraft.d)}</select><input id="exb" placeholder="Bale (e.g. 3D)" value="${esc(addDraft.b)}" aria-label="Bale" style="max-width:110px"><select id="ext" aria-label="Flight">${tOpt(addDraft.t)}</select><button class="btn" data-act="exadd">Add archer</button></div>
  <details class="expaste"${pasteRes?" open":""}><summary>Check the Eyes on Score list for new sign-ups</summary><p class="meta">Open the <a href="https://eyesonscore.com/archer-list/bVptMG1EOFB4eWhPdnVmOXhTVm9DZz09" target="_blank" rel="noopener">Eyes on Score archer list</a>, select the whole table, copy it, and paste it here. The site lists anyone who isn't in the field yet.</p>
    <textarea id="expt" rows="4" placeholder="Paste the archer list here"></textarea><div class="row"><button class="btn ghost" data-act="excheck">Find new archers</button></div>
    ${pasteRes?(pasteRes.length?`<ul class="exnew">${pasteRes.map((r,i)=>`<li><b>${esc(r.n)}</b> · Bale ${esc(r.b)} · ${TIMES[r.t]||"time?"} <select data-exd="${i}" aria-label="Division for ${esc(r.n)}"><option value="">Pick division…</option>${ORDER.map(d=>`<option value="${d}">${DIV[d]}</option>`).join("")}</select> <button class="btn sm" data-act="exaddp" data-i="${i}">Add</button></li>`).join("")}</ul>`:`<p class="meta">Everyone on that list is already in the field.</p>`):""}</details>
  ${list?`<p class="meta" style="margin-top:10px"><b>Added here (${EXTRA.length}):</b></p><ul class="exlist">${list}</ul>`:""}`}
/* The Ringer Series tab on the Commissioner screen (js/series-admin.js) */
let LA_=null;const LA=()=>LA_||(LA_=createLeagueAdmin({get:()=>({fs,db,isAdmin,shared:mode=="shared"&&!devTest}),esc,toast,current:LID,rerender:f=>{if(route()=="commish"&&cmTab=="leagues")render(f)}}));
let CA_=null;const CA=()=>CA_||(CA_=createCommishAdmin({get:()=>({fs,db,shared:mode=="shared"&&!devTest}),esc,toast,owner:OWNER_EMAIL,configEmails:COMMISSIONER_EMAILS,rerender:()=>{if(route()=="commish"&&cmTab=="admins")render()}}));
let SA_=null;const SA=()=>SA_||(SA_=createSeriesAdmin({get:()=>({fs,db,isAdmin,shared:mode=="shared"&&!devTest}),esc,toast,post:p=>eosPost(p),cleanName:nc,normName:normN,rerender:()=>{if(route()=="commish"&&cmTab=="series")render()}}));
let cmTab=(()=>{try{return localStorage.getItem("rfCmTab")||"day"}catch{return"day"}})();
function commishView(){if(!LEGACY)return`<div class="empty-st"><h3 style="font-size:30px;margin-bottom:8px">Commissioner</h3>This game is set up and managed on the Commissioner page: players and teams, prizes, lineup lock and scoring.<div class="row" style="justify-content:center;margin-top:14px"><a class="btn" href="../commish/#e:${esc(LID)}/fantasy" style="display:inline-flex;align-items:center;text-decoration:none">Open the Commissioner page</a></div><p class="meta" style="margin-top:12px">Scores come straight from Eyes on Score on every phone and TV, so there's nothing to pull.</p></div>`;
  if(mode=="shared"&&!isAdmin)return authUser?`<div class="empty-st">Only the commissioner can use this screen. You're signed in as ${esc(authUser.email||ownerName())}.<div class="row" style="justify-content:center;margin-top:14px"><button class="btn" data-act="switchacct">Switch Google account</button></div></div>`:`<div class="empty-st"><h3 style="font-size:30px;margin-bottom:8px">Commissioner sign-in</h3>Sign in with the commissioner's Google account.<div class="row" style="justify-content:center;margin-top:14px"><button class="btn" data-act="google">Sign in with Google</button></div></div>`;
  const d=cdiv,xs=A.filter(a=>a.d==d),done=xs.filter(a=>league.scores[a.id]!=null).length,M=bracket(d);
  const real=teams.filter(t=>t.picks.some(Boolean)||t.name);const noCap=real.filter(t=>!t.cap),short=real.filter(t=>t.picks.filter(Boolean).length<7),noName=real.filter(t=>!(t.name||"").trim()),wd=real.filter(t=>t.picks.some(id=>id&&BY[id]&&BY[id].out));
  const tn=t=>esc(t.name||t.owner||"Unnamed team");
  const check=`<h3 class="sec">Team check</h3>${!real.length?`<p class="meta">No teams yet.</p>`:(!noCap.length&&!short.length&&!noName.length&&!wd.length)?`<p class="meta">All ${real.length} teams have a name, 7 archers and a captain.</p>`:`<ul class="chk-list">${noCap.length?`<li><b>${noCap.length} without a captain:</b> ${noCap.map(tn).join(", ")}</li>`:""}${short.length?`<li><b>${short.length} with fewer than 7 archers:</b> ${short.map(t=>tn(t)+" ("+t.picks.filter(Boolean).length+"/7)").join(", ")}</li>`:""}${wd.length?`<li><b>${wd.length} with a withdrawn archer:</b> ${wd.map(t=>tn(t)+" ("+t.picks.filter(id=>id&&BY[id]&&BY[id].out).map(id=>esc(BY[id].n)).join(", ")+")").join(", ")} <span class="meta">If they don't fix it, the site gives each one a random replacement from the same division at the lock.</span></li>`:""}${(()=>{const au=teams.filter(t=>t._auto&&Object.keys(t._auto).length);return au.length?`<li><b>${au.length} auto-picks made at the lock:</b> ${au.map(t=>tn(t)+" ("+Object.entries(t._auto).map(([i,o])=>esc(BY[o]?BY[o].n:"?")+" → "+esc(BY[t.picks[i]]?BY[t.picks[i]].n:"?")+(t.cap==t.picks[i]?" (C)":"")).join(", ")+")").join(", ")}</li>`:""})()}${noName.length?`<li><b>${noName.length} without a team name:</b> ${noName.map(t=>esc(t.owner||"a player")).join(", ")}</li>`:""}</ul><p class="meta">Send these players a reminder before lineups lock.</p>`}`;
  const emRows=real.map(t=>({team:t.name||"Unnamed team",owner:t.owner||"A player",email:emailOf(t.id)})).sort((a,b)=>a.team.localeCompare(b.team));
  const emails=`<h3 class="sec">Player emails</h3>${mode!="shared"?`<p class="meta">Emails appear here in the shared league.</p>`:!real.length?`<p class="meta">No teams yet.</p>`:`<p class="meta">Only you can see these. Players are told at sign-up. A player who joined before this feature is added the next time they open the site. Use BCC when emailing several people.</p>${emailsBlock(emRows,"Copy all emails",true)}`}`;
  const rmRows=real.slice().sort((a,b)=>(a.name||"").localeCompare(b.name||""));
  const remove=`<h3 class="sec">Remove a player</h3>${!rmRows.length?`<p class="meta">No teams yet.</p>`:`<p class="meta">Deletes the player's team from the league and standings, and their saved email. Their trash-talk posts stay; delete those on the wall if needed. Anyone removed can sign in and make a new team while lineups are open.</p>
    <details class="emd" id="rmd"${rmOpen?" open":""}><summary>${rmOpen?"Hide":"Show"} the list: ${rmRows.length} team${rmRows.length==1?"":"s"}</summary>
    <ul class="rmlist">${rmRows.map(t=>{const arm=rmArm==t.id,you=t.id==myId||t.id=="me";return`<li><div><b>${tn(t)}</b><span class="meta">${esc(t.owner||"A player")}${you?" (you)":""} · ${t.picks.filter(Boolean).length}/7 archers${emailOf(t.id)?" · "+esc(emailOf(t.id)):""}</span></div>
      <div class="row" style="margin:0">${arm?`<button class="btn ghost" data-act="rmcancel">Cancel</button>`:""}<button class="btn ${arm?"":"ghost "}rmbtn" data-act="rmteam" data-id="${esc(t.id)}">${arm?"Yes, remove":"Remove"}</button></div></li>`}).join("")}</ul></details>`}`;
  if(cmTab=="admins"&&!isOwner)cmTab="day";
  const C=cmTab,tabsDef=[["day","🔴 Event day"],["info","📅 Event info"],["players","👥 Players"],["checkin","✅ Check-in"],["results","🏹 Archers & results"],["series","🏁 Ringer Series"],["leagues","🎯 Fantasy leagues"],["tools","⚙️ Tools"]];if(isOwner)tabsDef.push(["admins","👤 Commissioners"]);
  const H=pullShared()?pullHolder():null,lastAt=H?H.at:eosLast,pullAge=lastAt?Math.floor((Date.now()-lastAt)/60e3):null,anyOn=!!eosT||(H&&pullAge<6);
  const stale=pullAge!=null&&pullAge>=6&&(eosT||H),who=H?(H.dev==devId?"this device":esc(H.name||"another device")):eosT?"this device":"";
  const status=`<div class="cmstat${devTest?" dev":stale?" bad":""}"><span>${stale?"🔴 No pull for "+pullAge+" min. Check the pulling device":anyOn?"🟢 Auto-pull on":"⚪ Auto-pull off"}${lastAt?" · last pull "+(pullAge<1?"just now":pullAge+" min ago")+(who?" by "+who:""):""}</span>${eosT&&!iHoldPull()?`<span>🟡 This device is on standby</span>`:""}<span>${real.length} team${real.length==1?"":"s"}</span><span>${locked()?"🔒 Lineups locked":"🔓 Lineups open"}</span>${devTest?"<span>🧪 Test mode on (this device)</span>":""}${noCap.length+short.length+noName.length+wd.length?`<span class="warnc" data-act="cmtab" data-t="players" role="button" tabindex="0">⚠ ${noCap.length+short.length+noName.length+wd.length} team issue${noCap.length+short.length+noName.length+wd.length==1?"":"s"}</span>`:""}</div>`;
  const nav=`<div class="cmtabs" role="tablist">${tabsDef.map(([k,l])=>`<button role="tab" aria-selected="${C==k}" class="${C==k?"on":""}" data-act="cmtab" data-t="${k}">${l}</button>`).join("")}</div>`;
  const intro=t=>`<p class="cmint">${t}</p>`;
  let body;
  if(C=="info")body=intro("Everything players see on the Event Info and Prizes tabs.")+schedEditView()+infoEditView();
  else if(C=="players")body=intro("Check teams before the lock, get emails for reminders and prizes, and remove a team if needed.")+check+`${emails}${remove}`;
  else if(C=="series")body=SA().view();
  else if(C=="leagues")body=LA().view();
  else if(C=="checkin")body=checkinView();
  else if(C=="admins"&&isOwner)body=CA().view();
  else if(C=="results")body=intro("Add late registrations, update bales and shooting times, and enter results by hand if Eyes on Score is down. Normally Auto-pull on the Event day tab handles results.")+`${EOS_ROSTER?rosterView():season==HOME?extraView()+baleUpdateView():""}`+`  <h3 class="sec">Backup: results page or copy and paste</h3><p class="meta">Only needed if the Eyes on Score connection on the Event day tab stops working.</p>
  <div class="imp"><label for="eoslink">Results page</label><div class="row" style="margin:6px 0 10px"><input id="eoslink" type="url" placeholder="https://texasringer.eyesonscore.com/events/2026/" value="${esc(linkDraft??(league.link||FEEDS[season]))}"><button class="btn ghost" data-act="savelink">Save link</button>${league.link?`<a class="btn ghost ext" href="${esc(league.link)}" target="_blank" rel="noopener">Open ↗</a>`:""}</div>
  ${isFeed(league.link)?`<p class="meta">This page can be read automatically. Pull whenever you like; it only changes what's new.</p>
    <div class="row"><button class="btn" data-act="pull" ${pulling?"disabled":""}>${pulling?"Pulling…":"Pull results now"}</button>
    <label class="chk"><input type="checkbox" id="autopull" ${autoT?"checked":""}> Auto-pull every 5 minutes while this page is open</label></div>`
  :`<p class="meta">${league.link?"This link can't be read automatically, so use copy and paste below.":"Save the texasringer.eyesonscore.com results page for this year to pull results automatically."}</p>`}
  ${lastRep?`<div class="rep">${lastRep}</div>`:""}
  <details class="paste"${isFeed(league.link)?"":" open"}><summary>Or paste a copied Eyes on Score page</summary>
  <ol class="meta steps"><li>Open the results page on a computer. For eliminations, click the round's tab (1/8th, Quarter, Semi, Finals) in each division.</li><li>Press Ctrl+A then Ctrl+C (Cmd on a Mac) to copy the whole page.</li><li>Paste it below and click Import. You can import again any time; it only adds and updates.</li></ol>
  <textarea id="eos" rows="5" placeholder="Paste the Eyes on Score page here"></textarea>
  <div class="row"><button class="btn" data-act="import">Import pasted results</button></div></details></div>
`+`<h3 class="sec">Enter results by hand</h3><p class="meta">Pick a division, then type scores or click bracket winners.</p>`+`  ${divChips("cdiv",d)}
  <h3 class="sec">1. ${DIV[d]} qualification</h3><p class="meta">${done} of ${xs.length} scores posted. Type scores by hand, or use the Eyes on Score import above. Leave blank if they didn't shoot.</p>
  ${qualTable(d,true)}
  <div class="row"><button class="btn" data-act="savescores">Save ${DIV[d]} qualification</button></div>
  <h3 class="sec">2. ${DIV[d]} eliminations</h3>
  ${M?`<p class="meta">Click the winner of each match. Click again to undo. Seeds are fixed from qualification.</p>${bracketHtml(d,true)}
    <div class="row"><button class="btn ${resetArm?"danger":"ghost"}" data-act="resetbr">${resetArm?"Click again to delete this bracket":"Reset "+DIV[d]+" bracket"}</button></div>`
  :`<p class="meta">When qualification is final, start the bracket. The top ${Math.min(CUT,xs.length)} are seeded in rank order${xs.length<CUT?", and the top seeds get byes":""}.</p>
    <div class="row"><button class="btn" data-act="seed" ${done?"":"disabled"}>Start ${DIV[d]} bracket from qualification</button></div>`}
`;
  else if(C=="tools")body=intro("Practice safely, and reset things. Rarely needed.")+`  <h3 class="sec">Test mode</h3>
  ${season=="2025"?`<p class="meta">You're testing with the 2025 field. Load the real 2025 results, or just the qualification scores and click through the brackets yourself.</p>
    <div class="row"><button class="btn" data-act="t25all">Load all 2025 results</button><button class="btn ghost" data-act="t25q">Load 2025 qualification only</button><button class="btn ${testArm?"danger":"ghost"}" data-act="t26">${devTest?"Turn off test mode (this device only)":testArm?"Click again: back to 2026 and erase test results":"Back to the 2026 field"}</button></div>${devTest?`<p class="meta">Test mode is on <b>for this device only</b>. Players still see the real 2026 site, and nothing you do here is saved to the league.</p>`:`<p class="meta">Test mode is on <b>for everyone</b>. Switch back before the event.</p>`}`
  :`<p class="meta">Try the whole site with last year's real archers and results. Teams and results made in test mode should be cleared before the real event.</p>
    <div class="row"><button class="btn" data-act="devon">Test on this device only</button></div><p class="meta"><b>Recommended.</b> Uses 2025 archers and results on this computer only. Players keep seeing the real site, and teams and scores aren't touched. Safe to use anytime.</p>
    <div class="row"><button class="btn ${testArm?"danger":"ghost"}" data-act="t25">${testArm?"Click again: switch everyone to 2025 test data":"Switch everyone to 2025 test data"}</button></div><p class="meta">Switches the whole site for all players. It clears 2026 scores (there are none until the event starts). Teams and picks aren't affected, and players can't change picks while it's on.</p>`}
`+`<h3 class="sec">Lineup lock</h3>`+`  <div class="row"><label for="lock">Lock setting</label><select id="lock"><option value="auto"${league.lock=="auto"?" selected":""}>Automatic (Fri 2:00 PM)</option><option value="locked"${league.lock=="locked"?" selected":""}>Locked now</option><option value="open"${league.lock=="open"?" selected":""}>Keep open</option></select></div>
    <h3 class="sec">Start over</h3><p class="meta">Erases every posted score and bracket. Teams are kept. You have to click twice.</p><div class="row"><button class="btn ${clearArm?"danger":"ghost"}" data-act="clear">${clearArm?"Click again to erase ALL results":"Erase all results"}</button></div>`;
  else body=intro("What you need during the tournament. Keep this open on the event laptop.")+`<h3 class="sec">Live scores from Eyes on Score</h3>
  <div class="imp eosbox"><p class="meta">Connected to the Eyes on Score scoreboard for <b>${esc((EOS_EVENT[season]||EOS_EVENT["2026"]).name)}</b>. Pulls adult qualification scores and bracket results straight from Eyes on Score.</p>
    <div class="row"><button class="btn" data-act="eospull" ${eosPulling?"disabled":""}>${eosPulling?"Pulling…":"Pull scores now"}</button>
    <label class="chk"><input type="checkbox" id="eosauto" ${eosT?"checked":""}> Auto-pull on this device</label></div>
    <p class="meta">Pulls every minute while new scores are coming in, then slows to every 2–4 minutes when nothing changes (during shooting and between flights). Phones and TVs update the moment new scores are saved.</p>
    ${eosT?`<p class="meta"><b>${iHoldPull()?"This device is pulling.":`Standby: ${esc((pullHolder()||{}).name||"another device")} is pulling. This device takes over automatically if that one stops for 5 minutes.`}</b>${iHoldPull()&&eosNext?" Next pull in about "+Math.max(1,Math.round((eosNext-Date.now())/60e3))+" min.":""}</p>`:""}
    <p class="meta"><b>Backup:</b> turn on Auto-pull on a second device signed in as commissioner (another laptop, or your phone with this page open). Only one pulls at a time; the other takes over if the first goes to sleep or loses Wi-Fi.</p>
    <div class="row"><label for="devname">This device's name</label><input id="devname" value="${esc(devName())}" maxlength="40" style="max-width:220px"><button class="btn ghost sm" data-act="devname">Save name</button></div>
    <p class="meta sm">Keep the pulling laptop plugged in with sleep turned off. While Auto-pull is on and this page is showing, the site also asks the screen to stay awake.</p>
    ${eosRep?`<div class="rep">${eosRep}</div>`:""}</div>
`+newsView()+`<h3 class="sec">TV screens</h3><p class="meta">Open this on a laptop connected to the TV at the venue and click Full screen. It updates itself every minute. Have a second TV? Put the Live Scoreboard on it: archery scores only, no fantasy. The Bale Board shows every archer by shooting time and bale, with live scores for the line being shot.</p><div class="row"><a class="btn" href="#bigboard" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none">Open the Big Board</a><a class="btn" href="#scoreboard" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none">Open the Live Scoreboard</a><a class="btn" href="#bales" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none">Open the Bale Board</a><a class="btn ghost" href="#bigboard" target="_blank" rel="noopener" data-act="bbdemo" style="display:inline-flex;align-items:center;text-decoration:none">Preview an upset alert</a><a class="btn ghost" href="#bigboard" target="_blank" rel="noopener" data-act="bbdemorec" style="display:inline-flex;align-items:center;text-decoration:none">Preview a record alert</a></div>
<label class="row" style="gap:10px;align-items:center;cursor:pointer"><input type="checkbox" id="blscores"${league.baleScores!==false?" checked":""} style="width:20px;height:20px"> Show live scores on the Bale Board <span class="meta">(for the line being shot; the next line always shows bale assignments only)</span></label>
<label class="row" style="gap:10px;align-items:center;cursor:pointer"><input type="checkbox" id="bbtalk"${league.bbTalk?" checked":""} style="width:20px;height:20px"> Show trash talk on the Big Board <span class="meta">(it stays on the website either way)</span></label>
`+`<p class="meta">Shortcuts: <a href="#" data-act="cmtab" data-t="info">Edit schedule or payouts</a> · <a href="#" data-act="cmtab" data-t="players">Team check</a> · <a href="#" data-act="cmtab" data-t="tools">Lineup lock</a></p>`;
  return`<h2>Commissioner</h2>${status}${nav}<div class="cmbody">${body}</div>`}

async function writeTeam(){if(season!=HOME&&mode=="shared"){setStatus("Test mode is on, so changes aren't saved. Your real 2026 team is safe.");return}if(!named()){setStatus("Your team needs a name (at least 2 characters) before it can be saved.");return}if(mode=="local"){saveLocal();setStatus("Saved in this browser");return}
  if(mode!="shared"||!authUser)return;if(!extrasLoaded){setStatus("Still loading the archer list. Try again in a moment.");return}
  try{await fs.setDoc(LDOC("teams",myId),{name:me.name,picks:me._op||me.picks,cap:me._op?me._oc:me.cap,owner:ownerName(),at:Date.now()});setStatus("Saved");saveContact()}
  catch(e){if(e&&e.code=="permission-denied"){setStatus(locked()?"Lineups are locked, so changes can't be saved.":"Couldn't save. Check that the security rules from firestore.rules are published (setup step 5).")}else setStatus("Couldn't save yet. Check your connection and try again.")}}
function schedSave(){setStatus("Saving…");clearTimeout(saveT);saveT=setTimeout(writeTeam,700)}
function setStatus(t){const s=$("#status");if(s)s.textContent=t}
async function writeLeague(next){if(devTest){devSave({league:next});league=cleanLeague(next);render(true);return true}if(mode=="local"){league=cleanLeague(next);saveLocal();render(true);return true}
  try{await fs.setDoc(LD("state"),next);league=cleanLeague(next);render(true);return true}catch(e){toast(e&&e.code=="permission-denied"?"Only the commissioner's email (set in firestore.rules) can post scores.":"Couldn't save. Try again.");return false}}
/* Test mode on this device only: the commissioner tries the site with 2025 data. Nothing is written to the shared league, so players see no change. */
let devTest=false,realLeague=null,realLive=null;try{devTest=localStorage.getItem("rfDevTest")=="1"}catch{}
function devLoad(){try{return JSON.parse(localStorage.getItem("rfDevTestData")||"{}")}catch{return{}}}
function devSave(p){try{localStorage.setItem("rfDevTestData",JSON.stringify({...devLoad(),...p}))}catch{}}
function devOn(){devTest=true;NEWS=devNews();SCHED=loadLocalSched();schedDraft=null;INFO=loadLocalInfo();infoDraft=null;BALES=loadLocalBales();try{localStorage.setItem("rfDevTest","1")}catch{}const T=TEST25;const st={season:"2025",link:"",scores:{...T.scores},xs:{...T.xs},qr:{},seeds:JSON.parse(JSON.stringify(T.seeds)),elim:JSON.parse(JSON.stringify(T.elim)),lock:"locked",bbTalk:league.bbTalk,baleScores:league.baleScores};
  try{localStorage.setItem("rfDevTestData",JSON.stringify({league:st}))}catch{}league=cleanLeague(st);live=null;devTeamsApply();buildProj();render(true);toast("Test mode is on for this device only, with 2025 results and sample teams loaded.")}
function devOff(){NEWS=realNews;SCHED=realSched;schedDraft=null;INFO=realInfo;infoDraft=null;BALES=realBales;devTest=false;try{localStorage.removeItem("rfDevTest");localStorage.removeItem("rfDevTestData")}catch{}league=cleanLeague(realLeague);live=cleanLive(realLive);if(typeof teamsRaw!="undefined"&&teamsRaw&&mode=="shared")teams=teamsRaw.map(t=>cleanTeam(t.data,t.id));if(authUser)adoptMine();else if(realMe)me=realMe;realMe=null;if(mode=="local"){me=cleanTeam(me,"me");me.id="me";teams=[me]}overlayMine();buildProj();render(true);toast("Test mode off. You're back on the real site.")}
let realMe=null;
function devTeamsApply(){if(!devTest||season!="2025")return;if(!realMe)realMe=me;const ds=ORDER.map(d=>A.filter(a=>a.d==d));
  const NM=["Bale Raisers","Quiver Kings","Nock Outs","Arrow Heads","Paper Punchers","Fletch Life","X Marks","Ringer Rookies","Spot On"];
  const mk=k=>{const p=ds.map(l=>l[(k*3+1)%l.length].id);p.push(ds[k%5][(k*5+3)%ds[k%5].length].id,ds[(k+2)%5][(k*7+2)%ds[(k+2)%5].length].id);return[...new Set(p)].concat(Array(7).fill(null)).slice(0,7)};
  teams=NM.map((n,k)=>{const picks=mk(k+1);return{id:"dev"+k,name:n,owner:"Sample "+(k+1),picks,cap:picks[k%7]||picks[0],at:1000+k}});
  const mp=mk(0);me={name:"My test team",picks:mp,cap:mp[0]};const mid=(typeof myId!="undefined"&&myId)||"me";teams.push({id:mid,owner:"You",name:me.name,picks:[...mp],cap:mp[0],at:999})}
/* ===== Bale assignments: kept in sync with Eyes on Score ===== */
/* BALES maps an archer's name to {b:bale, t:time code}. It overrides the built-in list, so a change on
   Eyes on Score shows everywhere (Bale Board, Archers tab, Big Board). Two ways it updates:
   1) Auto-pull copies each archer's bale ("target") from Eyes on Score once scores are posted.
   2) Before scoring starts, paste the Eyes on Score archer list on the Commissioner tab. */
let BALES={},realBales={},balesAt=0,baleRes=null;
const cleanBales=d=>{const m={};const src=d&&typeof d.map=="object"?d.map:{};Object.entries(src).slice(0,400).forEach(([k,v])=>{const b=String(v?.b||"").toUpperCase().replace(/\s+/g,"").slice(0,4),t=TIMES[v?.t]?v.t:"";if(k&&(b||t))m[String(k).slice(0,80)]={b,t}});return m};
const balesKey=()=>mode=="local"&&!devTest?"rfBales":"rfDevBales";
const loadLocalBales=()=>{try{return cleanBales({map:JSON.parse(localStorage.getItem(balesKey())||"{}")})}catch{return{}}};
function applyBales(){if(season!=HOME)return;const S=SEASONS[season];for(const a of A){const o=BALES[nameKey(a.n)];if(!o)continue;if(o.b)a.b=o.b;if(o.t&&TIMES[o.t]){a.tc=o.t;a.t=S.times[o.t]||""}}}
async function saveBales(map){map=cleanBales({map});if(mode=="local"||devTest){try{localStorage.setItem(balesKey(),JSON.stringify(map))}catch{}BALES=map;balesAt=Date.now();buildPool(season);poolChanged();return true}
  try{await fs.setDoc(LD("bales"),{map,at:Date.now()});return true}catch(e){toast(e&&e.code=="permission-denied"?"Only the commissioner can change bales.":"Couldn't save bales. Try again.");return false}}
/* Paste of the whole Eyes on Score archer list -> every archer's bale and time */
function parseBalePaste(txt){const out=[];const tm={"02:00 PM":"F2","06:00 PM":"F6","08:00 AM":"S8","12:00 PM":"S12","04:00 PM":"S4"};
  for(const line of String(txt).split(/\n/)){const m=line.match(/^\s*(.+?)\s+(?:Ringer Target|Single Target|Target|Adult|Youth).*?\b(\d{1,2}[A-D])\b.*?(12-0[45]-2026)\s+(\d\d:\d\d [AP]M)/i)||line.match(/^\s*(.+?)\t.*?\t.*?\t(\d{1,2}[A-D])\t(\d\d-\d\d-\d{4})\s+(\d\d:\d\d [AP]M)/);
    if(!m)continue;const day=m[3].startsWith("12-04")?"F":"S";let t=tm[m[4].toUpperCase()]||"";if(t&&t[0]!=day)t="";out.push({n:m[1].replace(/\s+/g," ").replace(/\s+(trad(itional)?|barebow|freestyle( compound)?|compound|bowhunter|recurve|fc|bb|bh|rc|tr)(\s+(adult|youth|open|male|female))*\s*$/i,"").trim(),b:m[2].toUpperCase(),t})}
  return out}
function baleDiff(rows){const ch=[],miss=[];for(const r of rows){const a=A.find(x=>nameKey(x.n)==nameKey(r.n));if(!a){miss.push(r);continue}
    if((r.b&&r.b!=a.b)||(r.t&&r.t!=a.tc))ch.push({a,b:r.b||a.b,t:r.t||a.tc})}return{ch,miss}}
/* From Auto-pull: Eyes on Score bale per archer */
/* Eyes on Score session text ("Texas Archery College Station, 12-04-2026 02:00 PM") -> shooting time code */
function eosTime(sess){const m=String(sess||"").match(/(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i);if(!m)return"";
  let h=+m[4]%12+(/pm/i.test(m[6])?12:0);const day=+m[2];const k=(day==4?"F":day==5?"S":"")+(h>12?h-12:h);return TIMES[k]?k:""}
async function balesFromFeed(pairs){if(season!=HOME||!pairs.length)return;const map={...BALES};let n=0;
  for(const [a,b,t] of pairs){let bb=String(b||"").toUpperCase().replace(/\s+/g,"");if(!/^\d{1,2}[A-D]$/.test(bb))bb="";const tt=TIMES[t]?t:"";if((!bb||bb==a.b)&&(!tt||tt==a.tc))continue;const k=nameKey(a.n),o=map[k]||{};map[k]={b:bb||o.b||"",t:tt||o.t||""};n++}
  if(n)await saveBales(map);return n}
function baleUpdateView(){return`<h3 class="sec">Bales and shooting times</h3><p class="meta">The Bale Board and Archers tab use these. Every Eyes on Score pull (Auto-pull or Pull now) copies bale and shooting-time changes by itself, before and during scoring. You can still paste the Eyes on Score archer list here as a backup.${balesAt?` Last bale update ${ago(balesAt)}.`:""}</p>
  <details class="expaste"${baleRes?" open":""}><summary>Update bales and times from Eyes on Score</summary><p class="meta">Open the <a href="https://eyesonscore.com/archer-list/bVptMG1EOFB4eWhPdnVmOXhTVm9DZz09" target="_blank" rel="noopener">Eyes on Score archer list</a>, select the whole table, copy it, and paste it here.</p>
    <textarea id="blpt" rows="4" placeholder="Paste the archer list here"></textarea><div class="row"><button class="btn ghost" data-act="blcheck">Check for changes</button></div>
    ${baleRes?(baleRes.ch.length?`<p class="meta"><b>${baleRes.ch.length} change${baleRes.ch.length==1?"":"s"}:</b></p><ul class="exnew">${baleRes.ch.map(c=>`<li><b>${esc(c.a.n)}</b> · ${DIV[c.a.d]} · Bale ${esc(c.a.b||"–")} → <b>${esc(c.b)}</b> · ${esc(TIMES[c.a.tc]||"–")}${c.t!=c.a.tc?` → <b>${esc(TIMES[c.t]||"–")}</b>`:""}</li>`).join("")}</ul><div class="row"><button class="btn" data-act="blsave">Save ${baleRes.ch.length} change${baleRes.ch.length==1?"":"s"}</button><button class="btn ghost" data-act="blcancel">Cancel</button></div>`:`<p class="meta">No changes. Every bale and time already matches.</p>`)+(baleRes.miss.length?`<p class="meta">${baleRes.miss.length} name${baleRes.miss.length==1?"":"s"} on the list aren't in the field yet (add them under "Add a registered archer"): ${baleRes.miss.slice(0,12).map(r=>esc(r.n)).join(", ")}${baleRes.miss.length>12?"…":""}</p>`:""):""}</details>
  <div class="row"><a class="btn ghost" href="#bales" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Open the Bale Board</a></div>`}
/* ---- Bale Board (TV): every archer by shooting time and bale ---- */
function baleSort(x,y){const p=b=>{const m=String(b||"").match(/^(\d+)([A-D])?/i);return m?[+m[1],(m[2]||"").toUpperCase()]:[999,""]};const [a1,a2]=p(x.b),[b1,b2]=p(y.b);return a1-b1||(a2<b2?-1:a2>b2?1:0)||x.n.localeCompare(y.n)}
function balePanel(f,tag){const xs=f.ids.map(id=>BY[id]).filter(a=>a&&!a.out).sort(baleSort);
  const showSc=tag=="live"&&league.baleScores!==false;const Q={},RK={};
  if(showSc){xs.forEach(a=>{const q=qNow(a.id);if(q.has||q.shot)Q[a.id]={sc:q.s,shot:q.shot,of:q.of||60}});
    ORDER.forEach(d=>{xs.filter(a=>a.d==d&&Q[a.id]).map(a=>({a,o:{sc:Q[a.id].sc,shot:Q[a.id].shot,of:Q[a.id].of}})).sort((x,y)=>prCmp(x.o,y.o)).forEach((x,i)=>RK[x.a.id]=i+1)})}
  const endOf=list=>{const s=list.map(a=>Q[a.id]).filter(Boolean);if(!s.length)return"";const sh=Math.max(...s.map(q=>q.shot)),of=Math.max(...s.map(q=>q.of));if(sh>=of)return"done";const per=5,tot=Math.round(of/per);return`end ${Math.min(tot,Math.floor(sh/per)+1)} of ${tot}`};const G={};xs.forEach(a=>{const m=String(a.b||"").match(/^(\d+)/);const k=m?m[1]:"TBD";(G[k]=G[k]||[]).push(a)});
  const keys=Object.keys(G).sort((a,b)=>(a=="TBD")-(b=="TBD")||+a-+b);
  return`<section class="blbp${tag=="live"?" live":""}"><div class="blph"><h2>${esc(f.label)}</h2><span class="bltag ${tag}">${tag=="live"?"● On the line now":tag=="next"?"Up next":tag=="later"?"Later":"Done"}</span><span class="mut">${xs.length} archers · ${keys.filter(k=>k!="TBD").length} bales</span></div>${showSc?`<p class="blleg">${Object.keys(Q).length?`Live running scores · <b>BB #1</b> = rank among their division on this line (Ringer Power Ranking) · arrows shot under each score`:`Live scores appear here once the first end is scored.`}</p>`:""}
  <div class="blg${xs.length>24?" dense":""}${keys.length>8?(showSc?" many2":" many"):""}">${keys.map(k=>`<div class="blbc"><div class="blch">${k=="TBD"?"Bale TBD":"Bale "+k}${showSc&&endOf(G[k])?`<span class="blend">${endOf(G[k])=="done"?"✓ done":"● "+endOf(G[k])}</span>`:""}</div>${G[k].map(a=>{const q=showSc&&Q[a.id];return`<div class="blr"><b>${esc((String(a.b).match(/[A-D]$/i)||[""])[0].toUpperCase())}</b>${av(a.n,"blav")}<span class="bln">${esc(a.n)}</span>${q?`<span class="blrk t-${a.d}${RK[a.id]<=3?" top":""}">${{BB:"BB",TR:"TR",FC:"FC",BH:"BH",RC:"RC"}[a.d]} #${RK[a.id]}</span><span class="blsc"><b>${q.sc}</b><small>${q.shot}/${q.of}</small></span>`:`<span class="tag t-${a.d}">${DSHORT[a.d]}</span>`}</div>`}).join("")}</div>`).join("")}</div></section>`}
/* ---- Bale Board, elimination mode: each round's matches by start time and bale (from Eyes on Score) ---- */
const ERN=n=>/1\/8|16/i.test(n)?"Round of 16":/quarter/i.test(n)?"Quarterfinals":/semi/i.test(n)?"Semifinals":/final/i.test(n)?"Gold and bronze matches":n;
function tsDate(ts){const m=String(ts||"").match(/(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i);if(!m)return null;return new Date(+m[3],+m[1]-1,+m[2],+m[4]%12+(/pm/i.test(m[6])?12:0),+m[5])}
function elimSlots(){const S={};
  for(const d of ORDER){const LD=liveDiv(d);if(!LD||!LD.rounds||!LD.rounds.length)continue;const rd=LD.rounds[LD.rounds.length-1];
    rd.m.forEach((m,mi)=>{const p=m[0]||m[1];if(!p||!p[7])return;const ts=(m[0]&&m[0][8])||(m[1]&&m[1][8])||"";const k=ts||"TBD";
      (S[k]=S[k]||{ts,dt:tsDate(ts),ms:[],rn:new Set(),dv:new Set()});S[k].ms.push({d,a:m[0],b:m[1],bz:/final/i.test(rd.n)&&!/semi|quarter/i.test(rd.n)&&mi==1});S[k].rn.add(ERN(rd.n));S[k].dv.add(d)})}
  const now=Date.now();return Object.values(S).map(s=>{const done=s.ms.every(x=>(x.a&&x.a[4])||(x.b&&x.b[4])||!x.a||!x.b),started=s.ms.some(x=>(x.a&&x.a[5])||(x.b&&x.b[5]));
    return{...s,label:s.dt?s.dt.toLocaleString([],{weekday:"short",hour:"numeric",minute:"2-digit"}):"Time TBD",state:done?"final":started||(s.dt&&s.dt<=now)?"live":"next"}}).sort((a,b)=>(a.dt?a.dt.getTime():9e15)-(b.dt?b.dt.getTime():9e15))}
function elimBalePanel(f,tag){const G={};
  f.ms.forEach(x=>{const b=(x.a&&x.a[7])||(x.b&&x.b[7])||"";const k=(b.match(/^\d+/)||["TBD"])[0];(G[k]=G[k]||[]).push(x)});
  const keys=Object.keys(G).sort((a,b)=>(a=="TBD")-(b=="TBD")||+a-+b);
  const side=(p,d,won,lost)=>p?`<div class="blr${won?" ew":lost?" el":""}"><b>${esc((String(p[7]).match(/[A-D]$/i)||[""])[0].toUpperCase())}</b>${av(p[1],"blav")}<span class="bln">${esc(p[1])}</span><span class="blrk t-${d}">${d}${p[2]?" #"+p[2]:""}</span>${p[3]!=null&&p[5]?`<span class="blsc"><b>${p[3]}</b><small>${won?"✓ won":lost?"":p[5]+"/"+(p[6]||3)+" ends"}</small></span>`:""}</div>`:`<div class="blr el"><b>–</b><span class="bln">Bye</span></div>`;
  return`<section class="blbp${tag=="live"?" live":""}"><div class="blph"><h2>${esc(f.label)}</h2><span class="bltag ${tag}">${tag=="live"?"● On the line now":tag=="next"?"Up next":tag=="later"?"Later":"Done"}</span><span class="mut">${[...f.rn].join(" · ")} · ${[...f.dv].map(d=>DIV[d]).join(", ")}</span></div>
  <div class="blg${f.ms.length>8?" dense":""}${keys.length>8?" many":""}">${keys.map(k=>`<div class="blbc"><div class="blch">${k=="TBD"?"Bale TBD":"Bale "+k}</div>${G[k].map(x=>{const wa=x.a&&x.a[4],wb=x.b&&x.b[4],dec=wa||wb;return`<div class="blm">${x.bz?'<small class="blmk">Bronze match</small>':""}${side(x.a,x.d,wa,dec&&!wa)}${side(x.b,x.d,wb,dec&&!wb)}</div>`}).join("")}</div>`).join("")}</div></section>`}
function baleBoardView(){const ES=elimSlots(),EM=ES.length>0;const {fl}=EM?{fl:ES}:flights();const now=new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
  let i=fl.findIndex(f=>f.state=="live");if(i<0)i=fl.findIndex(f=>f.state=="next");if(i<0)i=fl.length-1;
  const shown=(EM?[fl[i]]:[fl[i],fl[i+1]]).filter(Boolean);const firstLive=shown[0]&&shown[0].state=="live";const tag=(f,k)=>f.state=="live"?"live":k==0?(f.state=="final"?"done":"next"):firstLive?"next":"later";
  const chips=fl.map((f,k)=>`<i class="${shown.includes(f)?"on":""}">${f.state=="live"?'<b class="bbld">●</b> ':""}${esc(f.label)}</i>`).join("");
  return`<div class="bbw v2 blw"><div class="bbs"><i></i><i></i><i></i></div>
  <div class="bbh"><img class="bblogo" alt="" src="${esc((document.querySelector(".logo")||{}).src||"")}"><div class="bbt">Texas Ringer <span>Bales</span></div>
    ${spFor("bales")?`<span class="spby hd">Bale assignments presented by ${spLogo(spFor("bales"))}</span>`:""}<div class="bbinfo"><b>${EM?"Elimination bales":"Find your bale"}</b><span>Updated ${now} · changes on Eyes on Score show here automatically</span></div>
    <div class="bbctl"><button class="btn ghost" data-act="fullscreen">Full screen</button><a class="btn ghost" href="#schedule" style="text-decoration:none;display:inline-flex;align-items:center">Exit</a></div></div>
  <div class="blchips">${chips}</div>
  <div class="blrow"><div class="blmain${EM?" one em":shown.length==1?" one":!EM&&shown[0].state=="live"&&league.baleScores!==false?" wide":""}">${shown.length?shown.map((f,k)=>EM?elimBalePanel(f,tag(f,k)):balePanel(f,tag(f,k))).join(""):`<p class="bbmsg">No shooting times yet.</p>`}</div>
  <aside class="blwv"><div class="blwvc"><b>Sign the waiver</b><span>Every archer, before your first flight</span><div class="wvqr qrgen" data-qr="${esc(WAIVER)}"></div><small>Scan with your phone camera</small><i>Texas Archery facility waiver</i></div></aside></div>
  ${spBar()}<div class="bbtick"><span class="bbtl">Texas Ringer</span><div class="tick"><div class="tickin"><span>Find your bale and shooting time on your phone: <b>${esc(siteHost())}</b> → Archers</span><span class="dot">•</span><span>Times can change. Watch this screen or the Event Info tab.</span><span class="dot">•</span><span>Find your bale and shooting time on your phone: <b>${esc(siteHost())}</b> → Archers</span><span class="dot">•</span><span>Times can change. Watch this screen or the Event Info tab.</span><span class="dot">•</span></div></div></div></div>`}
/* ===== Fantasy prizes + tournament payouts (commissioner can edit) ===== */
/* 2026 Texas Ringer payouts (from 2026 FINAL Texas Ringer Payouts sheet). Payouts the commissioner saved before PAY_AT are replaced by these;
   anything saved in the Commissioner screen after PAY_AT wins. */
const PAY_DEFAULT=EV.pay;
const PAY_AT=Date.parse("2026-12-03T20:10:00Z");
let INFO=null,realInfo=null,infoDraft=null,evTab="sched";
/* Places paid per division: top 4, except Recurve pays top 3 */
const PAYN=d=>d=="RC"?3:4;
const PLACE=["🥇 1st","🥈 2nd","🥉 3rd","4th"];
const cleanInfo=d=>{if(!d)return null;const pz={};[1,2,3].forEach(k=>pz[k]=String(d.prizes?.[k]??"").trim().slice(0,120));const pay={};
  ORDER.forEach(dv=>{const a=Array.isArray(d.pay?.[dv])?d.pay[dv]:[];pay[dv]=[...Array(PAYN(dv)).keys()].map(i=>{const n=Math.round(+String(a[i]??"").replace(/[$,\s]/g,""));return n>0&&n<1e7?n:0})});
  const SEGOK=["","stand","line","feed","prize","scout","bracket","strip","medal","live","happen","record","bales"];const sp=Array.isArray(d.sp)?d.sp.slice(0,30).map(x=>({n:String(x?.n??"").trim().slice(0,60),k:/^[a-z0-9-]{0,40}$/.test(String(x?.k??""))?String(x.k??""):"",segs:[...new Set((Array.isArray(x?.segs)?x.segs:x?.seg?[x.seg]:[]).filter(g=>g&&SEGOK.includes(g)))]})).filter(x=>x.n):null;
  return{prizes:pz,pay,tent:d.tent!==false,note:String(d.note??"").trim().slice(0,200),...(sp?{sp}:{})}};
const infoKey=()=>mode=="local"&&!devTest?"rfInfo":"rfDevInfo";
const loadLocalInfo=()=>{try{return cleanInfo(JSON.parse(localStorage.getItem(infoKey())||"null"))}catch{return null}};
const info=()=>INFO||{prizes:{1:AWARD_PRIZES[1]||"",2:AWARD_PRIZES[2]||"",3:AWARD_PRIZES[3]||""},pay:PAY_DEFAULT,tent:true,note:""};
const prizeOf=r=>(info().prizes[r]||"").trim();
function saveInfo(d){d=cleanInfo(d);if(mode=="local"||devTest){try{localStorage.setItem(infoKey(),JSON.stringify(d))}catch{}INFO=d;return Promise.resolve(true)}
  return fs.setDoc(LD("info"),{...d,at:Date.now()}).then(()=>true).catch(e=>{toast(e&&e.code=="permission-denied"?"Only the commissioner can edit this.":"Couldn't save. Try again.");return false})}
const money=n=>n?"$"+n.toLocaleString("en-US"):"–";
function payoutsView(){const I=info();const any=ORDER.some(d=>I.pay[d]&&I.pay[d].some(Boolean));
  if(!any)return`<p class="meta">Payouts will be posted here.</p>`;
  return`<div class="payh"><h3>Tournament payouts</h3>${I.tent?'<span class="tent">TENTATIVE</span>':'<span class="tent off">OFFICIAL</span>'}</div>
  <p class="payn">Prize money for the archers, by division.${I.tent?" These amounts are tentative and can change. Official payouts will be posted here.":""}${I.note?" "+esc(I.note):""}</p>
  <div class="payg">${ORDER.filter(d=>I.pay[d]&&I.pay[d].some(Boolean)).map(d=>`<div class="payc"><span class="tag t-${d}">${DIV[d]}</span><div class="payr n${I.pay[d].length}">${I.pay[d].map((_,i)=>i).map(i=>`<div class="${i?"":"g"}"><small>${PLACE[i]}</small><b>${money(I.pay[d][i])}</b></div>`).join("")}</div></div>`).join("")}</div>
  <p class="meta sm">Payouts are for the archers in the tournament, not the fantasy league. Fantasy prizes are on the <a href="#awards">Prizes</a> tab.</p>`}
function infoEditView(){const D=infoDraft||(infoDraft=JSON.parse(JSON.stringify(info())));
  const pin=(k,v,ph)=>`<input class="ife" data-k="${k}" value="${esc(v)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">`;
  return`<h3 class="sec">Fantasy prizes</h3><p class="meta">Shown under the top 3 teams on the Prizes tab. Leave blank to hide.</p>
  <div class="ifg">${[1,2,3].map(r=>`<label>${ordn(r)}</label>${pin("pz"+r,D.prizes[r],ordn(r)+" place prize, e.g. $100 gift card")}`).join("")}</div>
  <h3 class="sec">Tournament payouts</h3><p class="meta">Shown on Event Info → Payouts. Whole dollars. Top 4 in every division, top 3 in Recurve. Leave a division blank to hide it.</p>
  <div class="ifp"><span></span>${PLACE.map(x=>`<b>${x}</b>`).join("")}${ORDER.map(d=>`<span class="tag t-${d}">${DSHORT[d]}</span>${[0,1,2,3].map(i=>i<PAYN(d)?pin(`p.${d}.${i}`,D.pay[d]&&D.pay[d][i]||"","$"):`<span class="meta sm" style="text-align:center">–</span>`).join("")}`).join("")}</div>
  <label class="cnp" style="margin:8px 0;align-items:flex-start"><input type="checkbox" class="ife" data-k="tent"${D.tent?" checked":""}><span>Mark payouts as <b>Tentative</b> (uncheck when the numbers are official)</span></label>
  <div style="margin-bottom:8px">${pin("note",D.note,"Extra payout note (optional)").replace('class="ife"','class="ife" style="width:100%;box-sizing:border-box"')}</div>
  <h3 class="sec">Sponsors</h3><p class="meta">Every sponsor shows in the sponsor bar and on the thank-you screen. Tick one or more sections to make them "presented by" that sponsor. If two sponsors tick the same section, the one higher in the list shows (the other is marked in red). A new logo file has to be added to the site's img/sponsors folder first. Until then, pick "No logo, show name".</p>
  <div class="spe">${(D.sp||SP_DEFAULT).map((x,i,L)=>{const gs=segsOf(x);return`<div class="sper"><input class="ife" data-k="sp.${i}.n" value="${esc(x.n)}" placeholder="Sponsor name" aria-label="Sponsor name"><select class="ife" data-k="sp.${i}.k" aria-label="Logo"><option value="">No logo, show name</option>${[...new Set([...SP_LOGOS,x.k].filter(Boolean))].map(k=>`<option value="${esc(k)}"${k==x.k?" selected":""}>${esc(k)}</option>`).join("")}</select><span class="sperb"><button class="btn ghost sm" data-act="spmv" data-i="${i}" data-d="-1"${i?"":" disabled"} aria-label="Move up">↑</button><button class="btn ghost sm" data-act="spmv" data-i="${i}" data-d="1"${i<L.length-1?"":" disabled"} aria-label="Move down">↓</button><button class="btn ghost sm" data-act="spdel" data-i="${i}" aria-label="Remove sponsor">✕</button></span>
    <div class="spsg"><span class="mut">Presents:</span>${SP_SEGS.filter(([v])=>v).map(([v,l])=>{const t=(D.sp||SP_DEFAULT).findIndex(y=>segsOf(y).includes(v));return`<label class="spck${gs.includes(v)?" on":""}${gs.includes(v)&&t!=i?" lose":""}" title="${gs.includes(v)&&t!=i?"Another sponsor higher in the list already presents this section":""}"><input type="checkbox" class="ife" data-k="sp.${i}.g.${v}"${gs.includes(v)?" checked":""}>${esc(l)}</label>`}).join("")}${gs.length?"":`<span class="mut">Sponsor bar only</span>`}</div></div>`}).join("")}</div>
  <div class="row" style="margin:6px 0 12px"><button class="btn ghost" data-act="spadd">+ Add sponsor</button></div>
  <div class="row"><button class="btn" data-act="ifsave">Save prizes, payouts &amp; sponsors</button><button class="btn ghost" data-act="ifreset">Undo changes</button><a class="btn ghost" href="#schedule" data-act="evpay" style="text-decoration:none;display:inline-flex;align-items:center">View payouts</a></div>`}
function infoRead(){if(!infoDraft)return;document.querySelectorAll(".ife").forEach(el=>{const k=el.dataset.k;if(k=="tent"){infoDraft.tent=el.checked;return}if(k=="note"){infoDraft.note=el.value;return}
  if(/^pz\d$/.test(k)){infoDraft.prizes[k[2]]=el.value;return}const q=k.match(/^sp\.(\d+)\.(n|k)$/),g=k.match(/^sp\.(\d+)\.g\.(\w+)$/);if(q||g){if(!infoDraft.sp)infoDraft.sp=JSON.parse(JSON.stringify(SP_DEFAULT));const r=infoDraft.sp[+(q||g)[1]]=infoDraft.sp[+(q||g)[1]]||{n:"",k:"",segs:[]};if(!Array.isArray(r.segs))r.segs=segsOf(r);delete r.seg;if(q)r[q[2]]=el.value;else{r.segs=r.segs.filter(x=>x!=g[2]);if(el.checked)r.segs.push(g[2])}return}const m=k.match(/^p\.(\w+)\.(\d)$/);if(m){(infoDraft.pay[m[1]]=infoDraft.pay[m[1]]||[0,0,0])[+m[2]]=el.value}})}
/* ===== Event schedule (commissioner can edit) ===== */
const SCHED_DEFAULT={note:"",days:[
 {h:"Friday/Saturday, Dec 4–5, 2026",sub:"Qualifications",note:"Qualification line times",items:[{t:"Fri 2:00 PM",w:"Qualification line"},{t:"Fri 6:00 PM",w:"Qualification line"},{t:"Sat 8:00 AM",w:"Qualification line"},{t:"Sat 12:00 PM",w:"Qualification line"},{t:"Sat 4:00 PM",w:"Qualification line"}]},
 {h:"Sunday, Dec 6, 2026",sub:"Eliminations",note:"Tentative top 3 finals schedule. Times and elimination rounds can still change.",items:[{t:"7:00 AM",w:"Barebow and Traditional Top 16"},{t:"9:00 AM",w:"Finals: Barebow"},{t:"9:45 AM",w:"Finals: Traditional"},{t:"10:30 AM",w:"Recurve / Bowhunter Top 16"},{t:"1:00 PM",w:"Finals: Recurve"},{t:"1:45 PM",w:"Finals: Bowhunter"},{t:"3:00 PM",w:"Freestyle Compound Top 16"},{t:"4:30 PM",w:"Finals: Freestyle Compound"}]}]};
let SCHED=null,realSched=null,schedDraft=null,schedAt=0,schedSkip=false;
const cleanSched=d=>{if(!d||!Array.isArray(d.days))return null;const S=(x,n)=>String(x??"").trim().slice(0,n);
  return{note:S(d.note,300),days:d.days.slice(0,10).map(x=>({h:S(x?.h,80),sub:S(x?.sub,60),note:S(x?.note,300),items:(Array.isArray(x?.items)?x.items:[]).slice(0,40).map(i=>({t:S(i?.t,30),w:S(i?.w,140)})).filter(i=>i.t||i.w)})).filter(x=>x.h||x.items.length)}};
const devSchedKey=()=>mode=="local"&&!devTest?"rfSched":"rfDevSched";
const loadLocalSched=()=>{try{return cleanSched(JSON.parse(localStorage.getItem(devSchedKey())||"null"))}catch{return null}};
const sched=()=>SCHED||SCHED_DEFAULT;
function saveSched(d){d=cleanSched(d);if(!d)return Promise.resolve(false);
  if(mode=="local"||devTest){try{localStorage.setItem(devSchedKey(),JSON.stringify(d))}catch{}SCHED=d;schedAt=Date.now();return Promise.resolve(true)}
  return fs.setDoc(LD("schedule"),{...d,at:Date.now()}).then(()=>true).catch(e=>{toast(e&&e.code=="permission-denied"?"Only the commissioner can edit the schedule.":"Couldn't save. Try again.");return false})}
/* Read times like "Fri 2:00 PM" or "9:45 AM" (day taken from the section heading) to tag Now / Up next */
function schedTimes(){const S=sched(),out=[];const base={fri:[2026,11,4],sat:[2026,11,5],sun:[2026,11,6]};
  S.days.forEach((d,di)=>{const dh=(d.h||"").toLowerCase();const dk=/sun/.test(dh)?"sun":/sat/.test(dh)&&!/fri/.test(dh)?"sat":"fri";
    d.items.forEach((it,ii)=>{const m=String(it.t).match(/^\s*(fri|sat|sun)?[a-z]*\.?\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m/i);if(!m)return;const k=(m[1]||dk).toLowerCase();
      const b=base[k];const h=(+m[2])%12+(/p/i.test(m[4])?12:0);out.push({di,ii,ms:new Date(b[0],b[1],b[2],h,+(m[3]||0)).getTime()})})});
  return out.sort((a,b)=>a.ms-b.ms)}
function schedNow(){const T=schedTimes(),now=Date.now();let cur=null,nx=null;for(const x of T){if(x.ms<=now)cur=x;else{nx=x;break}}if(cur&&now-cur.ms>3*3600e3)cur=null;return{cur,nx}}
function scheduleView(){const S=sched(),{cur,nx}=schedNow();const isC=mode=="local"||isAdmin;
  const on=(x,di,ii)=>x&&x.di==di&&x.ii==ii;
  const evt=`<div class="evtabs" role="tablist"><button role="tab" aria-selected="${evTab=="sched"}" class="${evTab=="sched"?"on":""}" data-act="evsched">Schedule</button><button role="tab" aria-selected="${evTab=="pay"}" class="${evTab=="pay"?"on":""}" data-act="evpay">Payouts${info().tent?" <small>(tentative)</small>":""}</button></div>`;
  if(evTab=="pay")return`<div class="schw"><div class="schh"><h2>Event Info</h2></div>${evt}${payoutsView()}</div>`;
  return`<div class="schw"><div class="schh"><h2>Event Info</h2><span class="mut sm">All times Central${schedAt?` · schedule updated ${ago(schedAt)}`:""}</span></div>${evt}${waiverCard()}
  ${S.note?`<p class="schnote">${esc(S.note)}</p>`:""}
  ${S.days.map((d,di)=>`<section class="schd"><h3>${esc(d.h)}${d.sub?` <span>${esc(d.sub)}</span>`:""}</h3>${d.note?`<p class="schdn">${esc(d.note)}</p>`:""}
    <ol class="schl">${d.items.map((it,ii)=>`<li class="${on(cur,di,ii)?"on":""}"><b>${esc(it.t)}</b><span>${esc(it.w)}</span>${on(cur,di,ii)?'<span class="schnow">● Now</span>':on(nx,di,ii)?'<span class="schnx">Up next</span>':""}</li>`).join("")}</ol></section>`).join("")}
  ${isC&&!LEGACY?`<p class="meta sm">Commissioner: edit the schedule and payouts on the <a href="${ROOT}commish/#e:${encodeURIComponent(LID)}/info">Commissioner page</a>.</p>`:""}</div>`}
function schedEditView(){const D=schedDraft||(schedDraft=JSON.parse(JSON.stringify(sched())));
  const inp=(id,v,ph,cls="")=>`<input class="sce ${cls}" data-k="${id}" value="${esc(v)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">`;
  return`<h3 class="sec">Schedule</h3><p class="meta">Shows on the Schedule tab for everyone. Edit any time, add or remove rows, then click Save. Times written like "9:45 AM" or "Fri 2:00 PM" get a "Now" / "Up next" tag automatically.${devTest?" Test mode: changes stay on this device.":""}</p>
  <div class="sced">${inp("note",D.note,"Note at the top (optional), e.g. Times can change. Check back here.","w")}
  ${D.days.map((d,di)=>`<div class="sceday"><div class="scer">${inp(`d${di}.h`,d.h,"Day, e.g. Sunday, Dec 6, 2026","w2")}${inp(`d${di}.sub`,d.sub,"Label, e.g. Eliminations","t")}<button class="btn ghost sm" data-act="scedel" data-d="${di}">Remove day</button></div>
    ${inp(`d${di}.note`,d.note,"Day note (optional)","w")}
    ${d.items.map((it,ii)=>`<div class="scer">${inp(`d${di}.i${ii}.t`,it.t,"Time","t")}${inp(`d${di}.i${ii}.w`,it.w,"What's happening","w2")}<button class="btn ghost sm" data-act="sceup" data-d="${di}" data-i="${ii}" aria-label="Move up"${ii?"":" disabled"}>↑</button><button class="btn ghost sm" data-act="scerm" data-d="${di}" data-i="${ii}" aria-label="Remove this time">✕</button></div>`).join("")}
    <div><button class="btn ghost sm" data-act="sceadd" data-d="${di}">+ Add a time</button></div></div>`).join("")}
  <div class="row"><button class="btn ghost sm" data-act="sceday">+ Add a day</button></div>
  <div class="row"><button class="btn" data-act="scesave">Save schedule</button><button class="btn ghost" data-act="scereset">Undo changes</button><a class="btn ghost" href="#schedule" style="text-decoration:none;display:inline-flex;align-items:center">View Schedule tab</a></div></div>`}
function schedRead(){if(!schedDraft)return;document.querySelectorAll(".sce").forEach(el=>{const k=el.dataset.k,v=el.value;if(k=="note"){schedDraft.note=v;return}
  const m=k.match(/^d(\d+)\.(?:i(\d+)\.)?(\w+)$/);if(!m)return;const d=schedDraft.days[+m[1]];if(!d)return;if(m[2]!=null){const it=d.items[+m[2]];if(it)it[m[3]]=v}else d[m[3]]=v})}
/* Commissioner posts in Live Scores "What's happening" */
const NEWS_IC=[["📣","Announcement"],["🏆","Record"],["🔥","Hot"],["⚡","Upset"],["🎯","Shoot-off"],["👑","Leader"],["🥇","Medal"],["⭐","Shout-out"],["⏰","Schedule"],["🌧️","Weather"]];
let NEWS=[],realNews=[];
const cleanNews=d=>{const L=Array.isArray(d?.list)?d.list:[];return L.slice(0,60).map(e=>({id:String(e?.id||"").slice(0,20),ic:NEWS_IC.some(x=>x[0]==e?.ic)?e.ic:"📣",h:String(e?.h||"").trim().slice(0,160),sub:String(e?.sub||"").trim().slice(0,120),pin:!!e?.pin,at:+e?.at||0})).filter(e=>e.id&&e.h)};
const devNews=()=>{try{return cleanNews({list:JSON.parse(localStorage.getItem(mode=="local"&&!devTest?"rfNews":"rfDevNews")||"[]")})}catch{return[]}};
function saveNews(list){list=cleanNews({list});if(mode=="local"||devTest){try{localStorage.setItem(mode=="local"&&!devTest?"rfNews":"rfDevNews",JSON.stringify(list))}catch{}NEWS=list;render(true);return Promise.resolve(true)}
  return fs.setDoc(LD("news"),{list,at:Date.now()}).then(()=>true).catch(e=>{toast(e&&e.code=="permission-denied"?"Only the commissioner can post.":"Couldn't post. Try again.");return false})}
let newsDraft={ic:"📣",h:"",sub:"",pin:false};
function newsView(){const L=[...NEWS].sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||b.at-a.at);
  return`<h3 class="sec">Post to "What's happening"</h3><p class="meta">Shows at the top of Live Scores for everyone, in the same style as the automatic updates.${devTest?" Test mode: posts stay on this device.":""}</p>
  <div class="cnf"><select id="cni" aria-label="Icon">${NEWS_IC.map(([i,l])=>`<option value="${i}"${newsDraft.ic==i?" selected":""}>${i} ${l}</option>`).join("")}</select>
  <input id="cnh" maxlength="160" placeholder="Headline, e.g. Medal matches start at 3:30 on Range 2" value="${esc(newsDraft.h)}" aria-label="Headline">
  <input id="cns" maxlength="120" placeholder="Small line under it (optional)" value="${esc(newsDraft.sub)}" aria-label="Detail line">
  <label class="cnp"><input type="checkbox" id="cnpin"${newsDraft.pin?" checked":""}> Pin to the top</label><button class="btn" data-act="cnpost">Post</button></div>
  ${L.length?`<div class="cnl">${L.map(n=>`<div class="sfi"><span class="sfic">${n.ic}</span><div><b>${esc(n.h)}</b>${n.pin?' <span class="cnpn">📌 Pinned</span>':""}<small>${esc(n.sub)}${n.sub?" · ":""}${ago(n.at)}</small></div><div class="row" style="margin:0;flex:none"><button class="btn ghost sm" data-act="cnpin" data-id="${n.id}">${n.pin?"Unpin":"Pin"}</button><button class="btn ghost sm" data-act="cndel" data-id="${n.id}">Delete</button></div></div>`).join("")}</div>`:""}`}
function saveExtra(list){if(mode=="local"||devTest){try{localStorage.setItem("rfExtra",JSON.stringify(list))}catch{}applyExtra(list);return Promise.resolve(true)}
  return fs.setDoc(LD("extra"),{list,at:Date.now()}).then(()=>true).catch(e=>{toast(e&&e.code=="permission-denied"?"Only the commissioner can add archers.":"Couldn't save. Try again.");return false})}
function saveLocal(){try{const m={name:me.name,picks:me._op||me.picks,cap:me._op?me._oc:me.cap};localStorage.setItem(LS,JSON.stringify({me:m,league}))}catch{}}

function addArcher(id){const a=BY[id];if(!a||locked())return;if(!named()){toast("Name your team first");location.hash="team";return}if(me.picks.includes(id))return toast(a.n+" is already on your team");
  const ok=i=>!me.picks[i]&&slotOk(SLOTS[i],a.d);
  let i=pendingSlot!=null&&ok(pendingSlot)?pendingSlot:SLOTS.findIndex((s,k)=>s!="FLEX"&&slotOk(s,a.d)&&!me.picks[k]);
  if(i<0)i=SLOTS.findIndex((s,k)=>s=="FLEX"&&!me.picks[k]);
  if(i<0)return toast("No open "+DIV[a.d]+" or Flex spot. Remove someone first.");
  me.picks[i]=id;const back=pendingSlot!=null;pendingSlot=null;schedSave();toast(me.picks.every(Boolean)&&!me.cap?"Team full! Now tap C to pick your captain.":"Added "+a.n+" to slot "+(i+1));
  if(back||me.picks.every(Boolean))location.hash="team";else render(true)}

document.addEventListener("click",async e=>{if(e.target.id=="modal"){e.target.hidden=true;return}const b=e.target.closest("[data-act]");if(!b)return;const act=b.dataset.act,i=+b.dataset.i;
  if(act.startsWith("sr")&&SA().act(act,b)){e.preventDefault();return}
  if(act.startsWith("lg")&&LA().act(act,b)){e.preventDefault();return}
  if(act.startsWith("cmadm")&&isOwner&&CA().act(act,b)){e.preventDefault();return}
  if(act=="navmore"){e.preventDefault();navMore=!navMore;header();return}
  if(act=="sharecard"){if(!me.picks.some(Boolean))return toast("Pick some archers first");toast("Making your team card…");showCard(await drawTeamCard(),(me.name||"my-team").replace(/[^a-z0-9]+/gi,"-").toLowerCase()+"-ringer-fantasy.png","My Ringer Fantasy team");return}
  if(act=="shareawards"){showCard(await drawAwardsCard(),"ringer-fantasy-awards.png","Ringer Fantasy Awards");return}
  if(act=="mclose"){$("#modal").hidden=true;return}
  if(act=="copyemails"){copyText(b.dataset.e||"");return}
  if(act=="mshare"){shareModal();return}
  if(act=="react"){react(b.dataset.p,b.dataset.k);return}
  if(act=="rview"){rview=b.dataset.v;render(true);return}
  if(act=="pev"){pev=b.dataset.e||null;pview=null;pround=null;pgrp=null;render(true);return}
  if(act=="pgrp"){pgrp=b.dataset.g;pround=null;render(true);return}
  if(act=="pview"){pview=b.dataset.v;render(true);return}
  if(act=="pround"){pround=+b.dataset.i;render(true);return}
  if(act=="pretry"){const e=PAST.find(x=>x.k==pev);if(e){delete PC[e.id];render(true)}return}
  if(act=="pgo"){const ov=b.closest(".acov");if(ov)ov.remove();pev=b.dataset.e;pgrp=b.dataset.g;pview="q";pround=null;if(route()!="results")location.hash="results";else render(true);window.scrollTo(0,0);return}
  if(act=="rtab"){rulesTab=b.dataset.v;render(true);return}
  if(act=="ciin"){const k=b.dataset.k;if(CI.in[k]){const a=A.find(x=>nameKey(x.n)==k);ciUndo={k,at:CI.in[k],n:a?a.n:k};ciSave("in",k,null)}else{ciUndo=null;ciSave("in",k,Date.now());const a=A.find(x=>nameKey(x.n)==k);if(a&&ciOwes(a))toast(`${a.n} still owes ${ciMoney(ciOwes(a))}.`)}return}
  if(act=="ciundo"){if(ciUndo){const u=ciUndo;ciUndo=null;ciSave("in",u.k,u.at)}return}
  if(act=="cicard"){ciSave("card",b.dataset.k,Date.now());return}
  if(act=="cicardx"){ciSave("card",b.dataset.k,null);return}
  if(act=="cipaid"){ciSave("paid",b.dataset.k,Date.now());return}
  if(act=="ciunpaid"){ciSave("paid",b.dataset.k,null);return}
  if(act=="cif"){ciF=b.dataset.v;render(true);return}
  if(act=="cisort"){ciSort=b.dataset.v;render(true);return}
  if(act=="ciowe"){ciPaste=!ciPaste;ciMsg="";ciDraft=null;render(true);return}
  if(act=="cioweSave"){const txt=$("#cioweta").value||"";const lines=txt.split(/\n/).map(x=>x.trim()).filter(Boolean);const map={},bad=[];
    for(const l of lines){const m=l.match(/^(.*?)[\s,;:\t-]*\$?\s*(\d+(?:\.\d{1,2})?)\s*$/);const a=m&&ciFind(m[1].replace(/[,;:$-]+$/,"").trim());const amt=m?Math.round(+m[2]*100)/100:0;if(!a||!(amt>0)){bad.push(l);continue}map[nameKey(a.n)]=amt}
    if(bad.length){ciDraft=txt;ciMsg=`Nothing saved yet. Couldn't read: ${bad.map(esc).join("; ")}. Check the spelling (it has to match the archer list) and put the amount at the end.`;render(true);return}
    ciSaveOwe(map).then(ok=>{if(!ok)return;CI.owe=map;ciDraft=null;ciPaste=false;toast(`Saved ${Object.keys(map).length} archer${Object.keys(map).length==1?"":"s"} who owe money.`);render(true)});return}
  if(act=="ciedit"){ciEdit=b.dataset.k;ciAmt=null;render(true);setTimeout(()=>{const el=$("#ciamt");if(el){el.focus();el.select()}},30);return}
  if(act=="cieditx"){ciEdit=null;ciAmt=null;render(true);return}
  if(act=="cieditok"){const k=ciEdit,v=Math.round(+(($("#ciamt")||{}).value||"").replace(/[$,\s]/g,"")*100)/100;ciEdit=null;ciAmt=null;if(v>0){ciSave("owe",k,v);if(CI.paid[k])ciSave("paid",k,null)}else{ciSave("owe",k,null)}return}
  if(act=="exadd"){const n=(document.getElementById("exn")||{}).value?.trim()||"",d=document.getElementById("exd").value,b=(document.getElementById("exb").value||"").trim().toUpperCase(),t=document.getElementById("ext").value;addDraft={n,d,b,t};
    if(n.length<2){toast("Type the archer's name");return}if(A.some(a=>nameKey(a.n)==nameKey(n))){toast(n+" is already in the field");return}
    if(await saveExtra([...EXTRA,{n,d,b,t,out:false}])){addDraft={n:"",d,b:"",t};toast("Added "+n+" to "+DIV[d])}return}
  if(act=="excheck"){pasteRes=parsePaste((document.getElementById("expt")||{}).value||"");render(true);return}
  if(act=="exaddp"){const r=pasteRes&&pasteRes[+b.dataset.i];const sel=document.querySelector(`[data-exd="${b.dataset.i}"]`);if(!r)return;if(!sel||!sel.value){toast("Pick a division for "+r.n);return}
    if(await saveExtra([...EXTRA,{n:r.n,d:sel.value,b:r.b,t:r.t,out:false}])){pasteRes=pasteRes.filter(x=>x!==r);toast("Added "+r.n+" to "+DIV[sel.value])}return}
  if(act=="exout"){const k=+b.dataset.k;const L=EXTRA.map((e,i)=>i==k?{...e,out:!e.out}:e);await saveExtra(L);return}
  if(act=="devoff"){devOff();return}
  if(act=="blcheck"){const v=(document.getElementById("blpt")||{}).value||"";const rows=parseBalePaste(v);if(!rows.length){toast("Couldn't read that. Copy the whole archer list table and try again.");return}baleRes=baleDiff(rows);render(true);return}
  if(act=="blcancel"){baleRes=null;render(true);return}
  if(act=="blsave"){if(!baleRes)return;const map={...BALES};baleRes.ch.forEach(c=>{map[nameKey(c.a.n)]={b:c.b,t:c.t}});const n=baleRes.ch.length;if(await saveBales(map)){baleRes=null;toast(n+" bale change"+(n==1?"":"s")+" saved")}render(true);return}
  if(act=="devname"){const v=(document.getElementById("devname").value||"").trim().slice(0,40);try{v?localStorage.setItem("rfDevName",v):localStorage.removeItem("rfDevName")}catch{}toast("Device name saved");if(eosT&&iHoldPull())pullBeat();render(true);return}
  if(act=="cmtab"){e.preventDefault();schedRead();infoRead();cmTab=b.dataset.t;try{localStorage.setItem("rfCmTab",cmTab)}catch{}schedSkip=true;render(true);scrollTo(0,0);return}
  if(act=="evsched"||act=="evpay"){evTab=act=="evpay"?"pay":"sched";if(route()!="schedule"){e.preventDefault();location.hash="#schedule"}render(true);return}
  if(act=="ifsave"){infoRead();if(await saveInfo(infoDraft)){infoDraft=null;toast("Saved")}schedSkip=true;render(true);return}
  if(act=="ifreset"){infoDraft=null;schedSkip=true;render(true);return}
  if(act=="spadd"||act=="spmv"||act=="spdel"){infoRead();const L=infoDraft.sp=infoDraft.sp||JSON.parse(JSON.stringify(SP_DEFAULT)),i=+b.dataset.i;
    if(act=="spadd")L.push({n:"",k:"",segs:[]});else if(act=="spdel")L.splice(i,1);else{const j=i+(+b.dataset.d);if(j>=0&&j<L.length)[L[i],L[j]]=[L[j],L[i]]}
    schedSkip=true;render(true);return}
  if(act&&act.startsWith("sce")){schedRead();const D=schedDraft,di=+b.dataset.d,ii=+b.dataset.i;
    if(act=="sceadd")D.days[di].items.push({t:"",w:""});
    else if(act=="scerm")D.days[di].items.splice(ii,1);
    else if(act=="sceup"&&ii>0){const x=D.days[di].items;[x[ii-1],x[ii]]=[x[ii],x[ii-1]]}
    else if(act=="scedel"){if(D.days[di].items.some(i=>i.t||i.w)&&b.dataset.sure!="1"){b.dataset.sure="1";b.textContent="Click again to remove";return}D.days.splice(di,1)}
    else if(act=="sceday")D.days.push({h:"",sub:"",note:"",items:[{t:"",w:""}]});
    else if(act=="scereset")schedDraft=null;
    else if(act=="scesave"){if(await saveSched(D)){schedDraft=null;toast("Schedule saved")}}
    schedSkip=true;render(true);return}
  if(act=="cnpost"){const g=id=>document.getElementById(id);const n={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),ic:g("cni").value,h:g("cnh").value.trim(),sub:g("cns").value.trim(),pin:g("cnpin").checked,at:Date.now()};
    if(!n.h){toast("Type a headline first.");return}newsDraft={ic:n.ic,h:n.h,sub:n.sub,pin:n.pin};if(await saveNews([n,...NEWS])){newsDraft={ic:"📣",h:"",sub:"",pin:false};toast("Posted to What's happening");render(true)}return}
  if(act=="cndel"){await saveNews(NEWS.filter(n=>n.id!=b.dataset.id));return}
  if(act=="cnpin"){await saveNews(NEWS.map(n=>n.id==b.dataset.id?{...n,pin:!n.pin}:n));return}
  if(act=="fdet"){openDetail(b.dataset.id,FDS);return}
  if(act=="sfmore"){sfMore=!sfMore;render(true);return}
  if(act=="rround"){rround={d:rdiv,i:+b.dataset.i};render(true);return}
  if(act=="lvgo"){rdiv=b.dataset.d;rview="b";rround=null;render(true);setTimeout(()=>{const el=document.querySelector(".brph");if(el)el.scrollIntoView({behavior:"smooth",block:"start"})},80);return}
  if(act=="rpinfo"){rpInfo=!rpInfo;render(true);return}
  if(act=="rankm"){rankAvg=b.dataset.v=="1";try{localStorage.setItem("rfRankAvg",rankAvg?"1":"0")}catch{}render(true);return}
  if(act=="star"){toggleStar(b.dataset.id);render(true);return}
  if(act=="scfocus"){const id=b.dataset.id,a=BY[id];if(!a)return;if(b.dataset.open){openDetail(id);return}rdiv=a.d;rview="q";rfocus=id;if(!DETS[id])openDetail(id);else render(true);setTimeout(()=>{const el=document.getElementById("q-"+id);if(el)el.scrollIntoView({behavior:"smooth",block:"center"})},150);setTimeout(()=>{rfocus=null},4000);return}
  if(act=="eospull"){doPullEOS(true);return}
  if(act=="bbdemorec"){try{localStorage.setItem("rfBBDemoRec",Date.now())}catch{}return}
  if(act=="bbdemo"){try{localStorage.setItem("rfBBDemo",Date.now())}catch{}return}
  if(act=="rmcancel"){rmArm=null;render(true);return}
  if(act=="rmteam"){const id=b.dataset.id;if(rmArm!=id){rmArm=id;render(true);return}rmArm=null;const t=teams.find(x=>x.id==id),nm=t?(t.name||t.owner||"Team"):"Team";
    if(mode=="local"){if(id=="me"){me={name:"",picks:Array(7).fill(null),cap:null,id:"me"};teams=[me];saveLocal()}else teams=teams.filter(x=>x.id!=id);render(true);toast("Removed "+nm);return}
    try{await fs.deleteDoc(LDOC("teams",id));try{await fs.deleteDoc(LDOC("contacts",id))}catch{}teams=teams.filter(x=>x.id!=id);delete contacts[id];render(true);toast("Removed "+nm)}
    catch(e){toast(e&&e.code=="permission-denied"?"Couldn't remove. Check that your email is in the Firestore rules.":"Couldn't remove. Try again.")}return}
  if(act=="delpost"){delPost(b.dataset.p);return}
  if(act=="fullscreen"){try{await document.documentElement.requestFullscreen()}catch{toast("Use your browser's full-screen option (F11)")}return}
  if(act=="google"||act=="switchacct"){const gp=new fa.GoogleAuthProvider();gp.setCustomParameters({prompt:"select_account"});try{await fa.signInWithPopup(auth,gp)}catch(x){if(act=="switchacct"&&/popup-closed|cancelled-popup/.test(x&&x.code||""))return;aerr(x)}return}
  if(act=="signout"){await fa.signOut(auth);location.hash="team";return}
  if(act=="acrow"){const id=b.dataset.id;acShow.has(id)?acShow.delete(id):acShow.add(id);const l=document.getElementById("alist");if(l)l.innerHTML=alist();return}
  if(act=="actab"){acTab[b.dataset.id]=b.dataset.t;const l=document.getElementById("alist");if(l)l.innerHTML=alist();return}
  if(act=="aconly"){acOnly=!acOnly;render(true);return}
  if(act=="pcbig"){if(document.body.classList.contains("bb"))return;const a=A.find(x=>x.n==b.dataset.n&&!x.out)||A.find(x=>x.n==b.dataset.n);if(!a)return;const o=document.createElement("div");o.className="acov pcov";o.setAttribute("role","dialog");o.innerHTML=`<div class="pcovw">${pcFull(a)}</div><span>Tap anywhere to close</span>`;o.onclick=()=>o.remove();document.body.appendChild(o);return}
  if(act=="acbig"){if(document.body.classList.contains("bb"))return;const o=document.createElement("div");o.className="acov";o.setAttribute("role","dialog");o.innerHTML=`<img src="${b.dataset.src}" alt="Archemon card"><span>Tap anywhere to close</span>`;o.onclick=()=>o.remove();document.body.appendChild(o);return}
  if(act=="goguest"){guestPref=true;showSignin=false;try{localStorage.setItem("rfGuest","1")}catch{}location.hash="results";render(true);return}
  if(act=="wantsignin"){showSignin=true;if(location.hash!="#team")location.hash="team";else render(true);return}
  if(act=="glx"){const id=b.dataset.id;glExp.has(id)?glExp.delete(id):glExp.add(id);render(true);return}
  if(act=="follow"){const id=b.dataset.id;follow=follow==id?null:id;try{follow?localStorage.setItem("rfFollow",follow):localStorage.removeItem("rfFollow")}catch{}render(true);if(follow)toast("Following "+((teams.find(t=>t.id==id)||{}).name||"this team")+". They stay at the top of Fantasy Live.");return}
  if(act=="authmode"){authMode=authMode=="in"?"up":"in";render(true);return}
  if(act=="reset"){const em=($("#ee")||{}).value;if(!em){aerr({code:"x"});$("#aerr").textContent="Type your email above first, then click Forgot password.";return}
    try{await fa.sendPasswordResetEmail(auth,em.trim());$("#aerr").textContent="Password reset email sent to "+em.trim()+"."}catch(x){aerr(x)}return}
  if(act=="pick"){if(!named()){toast("Name your team first");return}pendingSlot=i;afilter=SLOTS[i]=="FLEX"?"ALL":SLOTS[i];q="";if(location.hash=="#archers")render(true);else location.hash="archers"}
  else if(act=="cancelpick")pendingSlot=null;
  else if(act=="add"){if(BY[b.dataset.id]&&BY[b.dataset.id].out)return;addArcher(b.dataset.id)}
  else if(act=="rm"){if(me.cap==me.picks[i])me.cap=null;me.picks[i]=null;schedSave();render(true)}
  else if(act=="cap"){me.cap=me.cap==me.picks[i]?null:me.picks[i];schedSave();render(true)}
  else if(act=="filter"){afilter=b.dataset.d;scOpen=null;render(true)}
  else if(act=="sconly"){scOnly=!scOnly;render(true)}
  else if(act=="scrow"){const id=b.dataset.id;scShow.has(id)?scShow.delete(id):scShow.add(id);const l=document.getElementById("alist");if(l)l.innerHTML=alist();else render(true)}
  else if(act=="cdiv"){cdiv=b.dataset.d;clearArm=false;resetArm=false;render(true)}
  else if(act=="rdiv"){rdiv=b.dataset.d;render(true)}
  else if(act=="seed"){const top=qual(cdiv).slice(0,CUT).map(r=>r.id);while(top.length<16)top.push(null);
    if(await writeLeague({...league,seeds:{...league.seeds,[cdiv]:top},elim:{...league.elim,[cdiv]:{}}}))toast(DIV[cdiv]+" bracket started")}
  else if(act=="win"){const E={...(league.elim[cdiv]||{})};if(E[b.dataset.m]==b.dataset.p)delete E[b.dataset.m];else E[b.dataset.m]=b.dataset.p;
    await writeLeague({...league,elim:{...league.elim,[cdiv]:E}})}
  else if(act=="resetbr"){if(!resetArm){resetArm=true;render(true);return}resetArm=false;const sd={...league.seeds},el={...league.elim};delete sd[cdiv];delete el[cdiv];
    if(await writeLeague({...league,seeds:sd,elim:el}))toast(DIV[cdiv]+" bracket reset")}
  else if(act=="savescores"){const s={...league.scores},x={...league.xs};let bad=0;
    const rd=(sel,key,o)=>view.querySelectorAll(sel).forEach(inp=>{const v=inp.value.trim(),k=inp.dataset[key];if(v==="")delete o[k];else if(Number.isFinite(+v)&&+v>=0)o[k]=+v;else bad++});
    rd("[data-sid]","sid",s);rd("[data-xid]","xid",x);
    if(bad)return toast("Fix "+bad+" score"+(bad>1?"s":"")+" that aren't numbers");
    const qr={...league.qr};A.filter(a=>a.d==cdiv).forEach(a=>delete qr[a.id]);if(await writeLeague({...league,scores:s,xs:x,qr}))toast(DIV[cdiv]+" qualification saved")}
  else if(act=="rosterpull"){rosterPull();return}
  if(act=="savelink"){const v=$("#eoslink").value.trim();if(v&&!/^https:\/\//.test(v))return toast("The link should start with https://");linkDraft=null;if(await writeLeague({...league,link:v}))toast(v?"Link saved":"Link removed")}
  else if(act=="pull")doPull(true);
  else if(act=="import"){const txt=$("#eos").value;if(!txt.trim())return toast("Paste the Eyes on Score page first");const P=parseEOS(txt);const [L,rep]=applyImport(P);lastRep=rep;if(L)await writeLeague(L);render(true)}
  else if(act=="t25"||act=="t26"){if(act=="t26"&&devTest){devOff();return}if(!testArm){testArm=true;render(true);return}testArm=false;lastRep="";const sn=act=="t25"?"2025":"2026";
    if(await writeLeague({season:sn,link:league.link,scores:{},xs:{},qr:{},seeds:{},elim:{},lock:league.lock}))toast(sn=="2025"?"Switched to 2025 test data":"Back to the 2026 field")}
  else if(act=="t25all"||act=="t25q"){const T=TEST25;const next={...league,qr:{},scores:{...T.scores},xs:{...T.xs},seeds:act=="t25all"?JSON.parse(JSON.stringify(T.seeds)):{},elim:act=="t25all"?JSON.parse(JSON.stringify(T.elim)):{}};
    if(devTest){devSave({live:null});live=null}if(await writeLeague(next))toast(act=="t25all"?"Loaded all 2025 results":"Loaded 2025 qualification scores only. Brackets are cleared.")}
  else if(act=="devon"){devOn()}
  else if(act=="clear"){if(!clearArm){clearArm=true;render(true);return}clearArm=false;if(await writeLeague({season:league.season,link:league.link,scores:{},xs:{},qr:{},seeds:{},elim:{},lock:league.lock}))toast("All results erased")}});
document.addEventListener("submit",async e=>{if(e.target.id=="wf"){e.preventDefault();const ta=$("#wtext"),v=ta.value.trim().slice(0,280);if(!v)return;
    if(postBusy)return;const last=+(sessionStorage.getItem("rfLastPost")||0);if(Date.now()-last<15000)return toast("Easy there. Wait a few seconds between posts.");
    postBusy=true;const ok=await addPost(v);postBusy=false;if(ok){ta.value="";try{sessionStorage.setItem("rfLastPost",Date.now())}catch{}ta.blur();render(true)}return}
  if(e.target.id=="nf"){e.preventDefault();const v=$("#nf-name").value.trim().slice(0,40);
    if(v.length<2){$("#nf-err").textContent="Use at least 2 characters.";return}
    const taken=teams.some(t=>t.id!==myId&&t.id!=="me"&&(t.name||"").trim().toLowerCase()==v.toLowerCase());if(taken){$("#nf-err").textContent="Another team already uses that name. Try a different one.";return}
    me.name=v;overlayMine&&mode=="shared"&&overlayMine();await writeTeam();toast("Team name saved. Now pick your archers!");render(true);return}
  if(e.target.id!="ef")return;e.preventDefault();const em=$("#ee").value.trim(),pw=$("#ep").value;
  try{if(authMode=="up"){const nm=$("#en").value.trim().slice(0,40);const c=await fa.createUserWithEmailAndPassword(auth,em,pw);if(nm){await fa.updateProfile(c.user,{displayName:nm});authUser=auth.currentUser;render(true)}}
  else await fa.signInWithEmailAndPassword(auth,em,pw)}catch(x){aerr(x)}});
document.addEventListener("input",e=>{if(e.target.id=="cioweta"){ciDraft=e.target.value;return}if(e.target.id=="ciamt"){ciAmt=e.target.value;return}if(e.target.id=="ciq"){ciQ=e.target.value;const pos=e.target.selectionStart;render(true);const el=$("#ciq");if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch{}}return}if(e.target.id=="wtext"){const c=$("#wcount");if(c)c.textContent=c.textContent.replace(/\d+\/280$/,e.target.value.length+"/280");return}if(e.target.id=="eoslink"){linkDraft=e.target.value;return}if(e.target.id=="tname"){me.name=e.target.value.slice(0,40);schedSave()}
  else if(e.target.id=="q"){q=e.target.value;$("#alist").innerHTML=alist()}});
document.addEventListener("change",e=>{if(e.target.id=="eosauto"){eosAutoSet(e.target.checked);render(true);return}if(e.target.id=="autopull"){clearInterval(autoT);autoT=null;if(e.target.checked){autoT=setInterval(()=>doPull(false),5*60e3);doPull(true)}render(true);return}if(e.target.id=="sort"){sort=e.target.value;$("#alist").innerHTML=alist()}
  else if(e.target.id=="lock")writeLeague({...league,lock:e.target.value});
  else if(e.target.id=="bbtalk")writeLeague({...league,bbTalk:e.target.checked});if(e.target.id=="blscores")writeLeague({...league,baleScores:e.target.checked})});
document.addEventListener("focusout",()=>{if(pend)setTimeout(()=>{if(pend)render()},0)});
window.addEventListener("hashchange",()=>{navMore=false;if(route()!="archers")pendingSlot=null;else if(pendingSlot==null)afilter="ALL";clearArm=false;render(true);window.scrollTo(0,0)});
setInterval(header,30000);
document.addEventListener("toggle",e=>{if(e.target&&e.target.id=="scd"){scOpen=e.target.open;const m=e.target.querySelector("summary .meta");if(m)m.textContent=m.textContent.replace(/(Show|Hide)$/,scOpen?"Hide":"Show");return}if(e.target&&e.target.id=="rmd"){rmOpen=e.target.open;const sm=e.target.querySelector("summary");if(sm)sm.textContent=sm.textContent.replace(/^(Show|Hide)/,rmOpen?"Hide":"Show");return}if(e.target&&e.target.id=="emd"){emOpen=e.target.open;const sm=e.target.querySelector("summary");if(sm)sm.textContent=sm.textContent.replace(/^(Show|Hide)/,emOpen?"Hide":"Show")}},true);
document.addEventListener("keydown",e=>{if(e.key=="Escape"){const m=$("#modal");if(m&&!m.hidden)m.hidden=true}});

/* ---- Eyes on Score import: reads a copied (Ctrl+A, Ctrl+C) results page ---- */
function parseEOS(text){const toks=text.split(/[\t\r\n]+/).map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean);
  const out={qual:{},elim:{}};ORDER.forEach(d=>{out.qual[d]=[];out.elim[d]=[]});let div=null,mode=null,cur=null,ncol=4;
  const divOf=t=>{if(t.length>60)return null;const m=t.match(/^(Traditional|Trad|Freestyle Compound|Compound|Bowhunter|Barebow|Recurve)\b.*\bOpen\b/i);if(!m)return null;
    const k=m[1].toLowerCase();return k.startsWith("trad")?"TR":k.includes("compound")?"FC":k=="bowhunter"?"BH":k=="barebow"?"BB":"RC"};
  for(let i=0;i<toks.length;i++){const t=toks[i],dv=divOf(t);if(dv){div=dv;mode=null;continue}
    if(/^Arr Count$/i.test(t)){let k=i+1;while(k<toks.length&&!/^\d+$/.test(toks[k]))k++;ncol=Math.max(1,k-i-1);continue}
    if(/^Total 7/i.test(t)||/^Rnd 1$/i.test(t)){mode="q";continue}
    if(/^End 1$/i.test(t)){mode="e";cur=[];out.elim[div||"BB"].push(cur);continue}
    if(!div||!mode||!/^\d{1,3}$/.test(t))continue;
    const nm=toks[i+1]||"";if(!/[A-Za-z]{2}/.test(nm)||/^(Rank|Name|Target)$/i.test(nm))continue;
    let j=i+2;while(j<toks.length&&j<i+8&&!/^\d+\/\d+$/.test(toks[j]))j++;if(!/^\d+\/\d+$/.test(toks[j]||""))continue;
    const nums=[];let k=j+1;while(k<toks.length&&nums.length<ncol&&/^\d+$/.test(toks[k])){nums.push(+toks[k]);k++}if(!nums.length)continue;
    const name=nm.replace(/\s*\(\d{1,2}[A-H]\)\s*$/i,"");
    if(mode=="q"){if(nums.length>=3)out.qual[div].push({rank:+t,name,score:nums[nums.length-3],x:nums[nums.length-2]})}
    else cur.push({seed:+t,name,total:nums[nums.length-1]});
    i=k-1}
  return out}
function normN(n){return String(n).toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g," ").replace(/\b(jr|sr|ii|iii|iv)\b\.?/g," ").replace(/[^a-z ]/g,"").replace(/\bchestnutt\b/g,"chesnutt").replace(/\s+/g," ").trim()}
function findArcher(d,name){const pool=A.filter(a=>a.d==d),n=normN(name);let hit=pool.filter(a=>normN(a.n)==n);if(hit.length==1)return hit[0];
  const w=n.split(" "),f=w[0]||"",l=w[w.length-1]||"";hit=pool.filter(a=>{const v=normN(a.n).split(" ");return v[v.length-1]==l&&firstOk(v[0],f)});return hit.length==1?hit[0]:null}
function applyImport(P){const L={...league,scores:{...league.scores},xs:{...league.xs},seeds:{...league.seeds},elim:JSON.parse(JSON.stringify(league.elim))};
  let nq=0,nw=0;const miss=new Set(),ties=[],seeded=[],noMatch=[];
  for(const d of ORDER)for(const r of P.qual[d]){const a=findArcher(d,r.name);if(!a){miss.add(r.name+" ("+DIV[d]+")");continue}L.scores[a.id]=r.score;L.xs[a.id]=r.x;nq++}
  const saved=league;league=L;
  try{for(const d of ORDER){const tables=P.elim[d].filter(t=>t.length>=2);if(!tables.length)continue;
    const pairs=[];for(const t of tables)for(let k=0;k+1<t.length;k+=2){const a=findArcher(d,t[k].name),b=findArcher(d,t[k+1].name);
      if(!a||!b){[t[k],t[k+1]].forEach((r,z)=>{if(!(z?b:a))miss.add(r.name+" ("+DIV[d]+")")});continue}pairs.push({a:a.id,b:b.id,ta:t[k].total,tb:t[k+1].total})}
    if(!L.seeds[d]){const r16=tables.find(t=>t.length==16);let S=null;
      if(r16){S=Array(16).fill(null);for(let k=0;k<8;k++){const x=findArcher(d,r16[2*k].name),y=findArcher(d,r16[2*k+1].name);if(!x||!y){S=null;break}
        const lowFirst=r16[2*k].seed<=r16[2*k+1].seed;S[PAIRS[k][0]-1]=(lowFirst?x:y).id;S[PAIRS[k][1]-1]=(lowFirst?y:x).id}}
      if(!S){S=qual(d).slice(0,CUT).map(r=>r.id);while(S.length<16)S.push(null)}
      L.seeds[d]=S;L.elim[d]={};seeded.push(DIV[d])}
    L.elim[d]=L.elim[d]||{};const todo=new Set(pairs.keys()),tied=new Set();
    for(let pass=0;pass<12&&todo.size;pass++){const M=bracket(d);const before=todo.size;
      for(const i of [...todo]){const p=pairs[i];const m=MIDS.map(k=>M[k]).find(m=>!m.dead&&((m.a==p.a&&m.b==p.b)||(m.a==p.b&&m.b==p.a)));if(!m)continue;todo.delete(i);
        if(p.ta==p.tb){tied.add(m.id+"|"+BY[p.a].n+" vs "+BY[p.b].n+" ("+p.ta+"–"+p.tb+")");continue}
        const w=p.ta>p.tb?p.a:p.b;if(L.elim[d][m.id]!=w){L.elim[d][m.id]=w;nw++}}
      if(todo.size==before){// an archer who appears in a later match must have won their open earlier match
        const M2=bracket(d);let inf=0;
        for(const i of todo){const p=pairs[i];for(const x of [p.a,p.b]){const m=MIDS.map(k=>M2[k]).find(m=>m.a&&m.b&&!m.w&&(m.a==x||m.b==x)&&m.rd!="b");if(m&&!L.elim[d][m.id]){L.elim[d][m.id]=x;inf++;nw++}}}
        if(!inf)break}}
    const M3=bracket(d);for(const t of tied){const [mid,txt]=t.split("|");if(!M3[mid].w)ties.push(txt)}
    for(const i of todo){const p=pairs[i];noMatch.push(BY[p.a].n+" vs "+BY[p.b].n)}}}
  finally{league=saved}
  const nE=ORDER.reduce((s,d)=>s+P.elim[d].length,0);
  if(!nq&&!nE)return[null,`<b>Nothing found.</b> Make sure you copied the whole Eyes on Score results page (Ctrl+A, then Ctrl+C) and pasted it here.`];
  let h=`<b>Imported.</b> ${nq} qualification score${nq==1?"":"s"}${nE?`, ${nw} match winner${nw==1?"":"s"}`:""}.`;
  if(seeded.length)h+=`<br>Started brackets for ${esc(seeded.join(", "))}.`;
  if(ties.length)h+=`<br><b>Tied matches (decided by shoot-off), click the winner in the bracket:</b> ${esc(ties.join("; "))}.`;
  if(noMatch.length)h+=`<br>Couldn't place in the bracket (check the seeds): ${esc(noMatch.slice(0,8).join("; "))}${noMatch.length>8?"…":""}.`;
  if(miss.size)h+=`<br>Not on this site's archer list (skipped): ${esc([...miss].slice(0,12).join(", "))}${miss.size>12?` and ${miss.size-12} more`:""}.`;
  return[L,h]}

/* ---- Automatic results from texasringer.eyesonscore.com (public, readable by other sites) ---- */
const FEEDS={"2026":eventForSeason("2026").scoring.feed,"2025":eventForSeason("2025").scoring.feed};
const isFeed=u=>/^https:\/\/texasringer\.eyesonscore\.com\/events\/\d{4}\/?$/.test(u||"");
function findDivs(t){const walk=(o,d)=>{if(!o||typeof o!="object"||d>16)return null;if(!Array.isArray(o)&&Array.isArray(o.divisions))return o;for(const k in o){const f=walk(o[k],d+1);if(f)return f}return null};
  for(const line of t.split("\n")){if(!line.includes('"divisions"'))continue;const k=line.indexOf(":");try{const f=walk(JSON.parse(line.slice(k+1)),0);if(f)return f}catch{}}return null}
async function fetchFeed(url){const base=url.replace(/[?#].*$/,"").replace(/\/?$/,"/");let ev=null;
  try{const r=await fetch(base+"index.txt",{cache:"no-store"});if(r.ok)ev=findDivs(await r.text())}catch{}
  if(!ev){const r=await fetch(base,{cache:"no-store"});const h=await r.text();
    const parts=[...h.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)].map(m=>{try{return JSON.parse('"'+m[1]+'"')}catch{return""}}).join("");ev=findDivs(parts)}
  return ev}
const divName=n=>matchDivision(n,ORDER);
/* ================= Eyes on Score API (live scores) =================
   The connector in js/scoring/eos.js does the Eyes on Score work; this part schedules pulls and saves results. */
const EOS_EVENT={"2026":{id:eventForSeason("2026").scoring.tournamentId,name:eventForSeason("2026").scoring.name},"2025":{id:eventForSeason("2025").scoring.tournamentId,name:eventForSeason("2025").scoring.name}};
const eosIds={};let eosPulling=false,eosRep="",eosLast=0,eosT=null,eosQuiet=0,eosNext=0,PULL=null,wakeL=null;
/* Smart auto-pull: every 1 min while new scores are arriving, slowing to 2 then 4 min when quiet.
   Any number of devices can have Auto-pull on; only one pulls at a time. The others stand by and
   take over if the active one hasn't pulled for 5 minutes (laptop asleep, Wi-Fi down, page closed). */
const PULL_FAST=60e3,PULL_MID=2*60e3,PULL_SLOW=4*60e3,PULL_TAKEOVER=5*60e3;
const devId=(()=>{try{let v=localStorage.getItem("rfDevId");if(!v){v=Math.random().toString(36).slice(2,10);localStorage.setItem("rfDevId",v)}return v}catch{return "x"+Math.random().toString(36).slice(2,8)}})();
function devName(){try{const v=localStorage.getItem("rfDevName");if(v)return v}catch{}const u=navigator.userAgent;return /iPhone/.test(u)?"iPhone":/iPad/.test(u)?"iPad":/Android/.test(u)?"Android phone":/Mac/.test(u)?"Mac":/Windows/.test(u)?"Windows laptop":"This device"}
const pullShared=()=>mode=="shared"&&!devTest;
function pullHolder(){return PULL&&PULL.dev?PULL:null}
function iHoldPull(){const h=pullHolder();return !pullShared()||!h||h.dev==devId||Date.now()-(h.at||0)>PULL_TAKEOVER}
async function pullBeat(){if(!pullShared())return;const d={dev:devId,name:devName().slice(0,40),at:Date.now()};PULL=d;try{await fs.setDoc(LD("pull"),d)}catch(e){console.warn("pull beat",e&&e.code)}}
function eosSchedule(ms){clearTimeout(eosT);eosNext=Date.now()+ms;eosT=setTimeout(eosTick,ms)}
async function eosTick(){if(!eosAutoOn()){eosT=null;return}
  if(!iHoldPull()){const h=pullHolder();eosSchedule(Math.max(15e3,Math.min(PULL_FAST,(h.at+PULL_TAKEOVER)-Date.now()+2e3)));if(route()=="commish")render(true);return}
  const changed=await doPullEOS(false);eosQuiet=changed?0:eosQuiet+1;
  /* During eliminations ends come every few minutes: keep pulling every 45 seconds until every bracket is finished */
  let elimOn=false;try{const S=bbElimState();elimOn=S.ds.length>0&&S.ds.some(d=>!bbDone(S.RR[d]))}catch{}
  eosSchedule(elimOn?45e3:changed?PULL_FAST:eosQuiet<3?PULL_MID:PULL_SLOW)}
async function wakeOn(){try{if(navigator.wakeLock&&!wakeL&&document.visibilityState=="visible"){wakeL=await navigator.wakeLock.request("screen");wakeL.addEventListener("release",()=>{wakeL=null})}}catch{}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState=="visible"&&eosAutoOn()&&eosT){wakeOn();if(Date.now()>eosNext)eosSchedule(1e3)}});
async function eosPost(path){const r=await fetch(EOS_API+path,{method:"POST",headers:{Authorization:"Bearer "+EOS_KEY},cache:"no-store"});const j=await r.json();if(j.status_code&&j.status_code!=200)throw new Error(j.message||"Eyes on Score error");return j.data}
async function eosEventId(){const ev=EOS_EVENT[season]||EOS_EVENT["2026"];if(ev.id)return ev.id;if(eosIds[season])return eosIds[season];return eosIds[season]=await findTournamentId(ev.name,eosPost)}
/* Builds the same shape fetchFeed() returns, so applyFeed() does the rest. Emails in the API response are ignored. */
async function fetchEOS(){if(EV.scoring&&EV.scoring.provider=="eos2"&&season==HOME){
    /* Once the event is in the Eyes on Score archive, its final results (with every elimination match) come from there */
    if(EV.scoring.archiveId)return fetchArchiveEvent({archiveId:EV.scoring.archiveId,allowed:EV.divisions,cleanName:nc});
    return eos2FetchEvent({tournamentId:EV.scoring.tournamentId,allowed:EV.divisions,cleanName:nc,sessionCode:eosTime})}
  const id=await eosEventId();
  return eosFetchEvent({tournamentId:id,post:eosPost,mapDivision:divName,cleanName:nc,normName:normN,sessionCode:eosTime,pairs:PAIRS,endsPerMatch:3})}
/* Live scores for the Scores tab: one record everyone reads, written by the commissioner's pull. */
let live=null;
function buildLive(ev){const divs={};
  for(const dv of ev.divisions||[]){const d=dv.code&&ORDER.includes(dv.code)?dv.code:divName(dv.name);if(!d)continue;
    const q=(dv.qualification||[]).map(r=>{const a=findArcher(d,r.name);return[a?a.id:null,a?a.n:r.name,r.run||0,r.shot||0,r.of||0,r.x??null,r.rank||0,r.sid||"",r.tid||""]});
    const rounds=((dv.bracket&&dv.bracket.rounds)||[]).map(rd=>({n:rd.name,m:rd.matches.map(m=>[m.a,m.b].map(p=>{const bye=!p.name||String(p.name).toUpperCase()=="BYE";const a=bye?null:findArcher(d,p.name);return bye?null:[a?a.id:null,a?a.n:p.name,p.seed||0,p.sc,p.winner?1:0,p.ends||0,p.of||0,p.bale||"",p.ts||""]}))}));
    divs[d]={q,rounds}}
  return{season,divs}}
async function writeLive(L){const body=JSON.stringify(L.divs);if(live&&live.season==L.season&&JSON.stringify(live.divs)==body)return;const doc={season:L.season,at:Date.now(),divs:body};
  if(devTest){devSave({live:doc});live=cleanLive(doc);return}if(mode=="local"){live={...doc,divs:L.divs};return}try{await fs.setDoc(LD("live"),doc)}catch(e){console.warn("live",e&&e.code)}}
function cleanLive(d){if(!d||!d.divs)return null;try{return{season:String(d.season||""),at:+d.at||0,divs:typeof d.divs=="string"?JSON.parse(d.divs):d.divs}}catch{return null}}
async function doPullEOS(loud){if(eosPulling||!isAdmin)return false;eosPulling=true;let changed=false;if(route()=="commish")render(true);
  try{const ev=await fetchEOS();window.__balePairs=[];for(const dv of ev.divisions||[]){const d=dv.code&&ORDER.includes(dv.code)?dv.code:divName(dv.name);if(!d)continue;for(const q of dv.qualification||[]){if(!q.name||!(q.bale||q.tc))continue;const a=findArcher(d,q.name);if(a)window.__balePairs.push([a,q.bale,q.tc])}}const nb=await balesFromFeed(window.__balePairs);if(nb)changed=true;const [L,h]=applyFeed(ev);eosLast=Date.now();const lv=buildLive(ev);changed=!(live&&live.season==lv.season&&JSON.stringify(live.divs)==JSON.stringify(lv.divs));await writeLive(lv);
    if(!L)eosRep="<b>Connected to Eyes on Score.</b> No qualification scores have been posted for this event yet.";
    else{const same=["scores","xs","qr","seeds","elim"].every(k=>JSON.stringify(L[k])==JSON.stringify(league[k]));if(!same){changed=true;await writeLeague(L)}eosRep=h+(same?" Nothing new since the last pull.":"")}}
  catch(e){eosRep=`<b>Couldn't get scores from Eyes on Score.</b> ${esc(e&&e.message||"Check your connection and try again.")}`}
  await pullBeat();eosPulling=false;if(route()=="commish")render(true);return changed}
/* New-server leagues: every visitor's browser reads Eyes on Score directly (scores, brackets and the
   archer list), so nobody has to keep a pull running. Nothing is written; the 2026 league is unchanged. */
const SELF_FEED=!LEGACY&&!!(EV.scoring&&EV.scoring.provider=="eos2"&&(EV.scoring.tournamentId||EV.scoring.archiveId));
let feedOver=null,selfT=null,selfBusy=false,lastFresh=null;
const withFeed=L=>feedOver&&L?{...L,...feedOver}:L;
async function selfPull(){if(!SELF_FEED||devTest||season!=HOME){clearTimeout(selfT);selfT=setTimeout(selfPull,60e3);return}
  if(selfBusy)return;selfBusy=true;
  try{const ev=await fetchEOS();
    /* the archer list: saved list + whoever is on the scoreboard now (ids stay the same, so teams keep their picks) */
    if(EOS_ROSTER&&!EV.scoring.archiveId){const hideB=!(EV.showBales===true||EV.status=="live"||EV.status=="final"||Date.now()>=+new Date(LG.lockAt||0));const fresh=[];for(const dv of ev.divisions||[])for(const r of dv.qualification||[])if(r.name)fresh.push({eid:String(r.sid||r.name),n:r.name,d:dv.code,b:hideB?"TBA":String(r.bale||"").toUpperCase(),t:r.time||""});
      if(fresh.length){lastFresh=fresh;const m=mergeRoster(ROSTER,fresh);if(JSON.stringify(m.list)!=JSON.stringify(ROSTER)){ROSTER=m.list;buildPool(season||HOME);poolChanged()}}}
    const [L]=applyFeed(ev);
    if(L){feedOver={scores:L.scores,xs:L.xs,qr:L.qr,seeds:L.seeds,elim:L.elim};league={...league,...feedOver}}
    const lv=buildLive(ev);live={season:lv.season,at:Date.now(),divs:lv.divs};eosLast=Date.now();render()}
  catch(e){console.warn("Eyes on Score",e&&e.message)}
  selfBusy=false;clearTimeout(selfT);
  const lock=LG.lockAt?+new Date(LG.lockAt):0,early=lock&&Date.now()<lock-36e5;
  selfT=setTimeout(selfPull,early?5*60e3:document.visibilityState=="visible"?30e3:120e3)}
if(SELF_FEED)document.addEventListener("visibilitychange",()=>{if(document.visibilityState=="visible")selfPull()});
function eosAutoSet(on){clearTimeout(eosT);eosT=null;eosQuiet=0;try{localStorage.setItem("rfEOSAuto",on?"1":"")}catch{}if(on){wakeOn();eosSchedule(500)}else{try{wakeL&&wakeL.release()}catch{}wakeL=null}}
function eosAutoOn(){try{return localStorage.getItem("rfEOSAuto")=="1"}catch{return false}}
function applyFeed(ev){const L={...league,scores:{...league.scores},xs:{...league.xs},qr:{...league.qr},seeds:{...league.seeds},elim:JSON.parse(JSON.stringify(league.elim))};
  let nq=0,nw=0;const miss=new Set(),unplaced=[],seeded=[];const real=p=>p&&p.name&&p.name.toUpperCase()!="BYE";
  const saved=league;league=L;
  try{for(const dv of ev.divisions||[]){const d=dv.code&&ORDER.includes(dv.code)?dv.code:divName(dv.name);if(!d)continue;
    for(const q of dv.qualification||[]){if(!q.name||!(q.score>0))continue;const a=findArcher(d,q.name);if(!a){miss.add(q.name+" ("+DIV[d]+")");continue}
      L.scores[a.id]=q.score;if(q.rank>0)L.qr[a.id]=q.rank;if(q.x!=null&&!isNaN(q.x))L.xs[a.id]=q.x;nq++}
    const rounds=(dv.bracket&&dv.bracket.rounds)||[];if(!rounds.length)continue;
    const S=Array(16).fill(null);let ns=0;
    for(const m of rounds[0].matches||[])for(const p of [m.a,m.b])if(real(p)&&p.seed>=1&&p.seed<=16){const a=findArcher(d,p.name);if(a){S[p.seed-1]=a.id;ns++}else miss.add(p.name+" ("+DIV[d]+")")}
    if(!ns)continue;
    if(JSON.stringify(S)!==JSON.stringify(L.seeds[d])){L.seeds[d]=S;L.elim[d]={};seeded.push(DIV[d])}
    const E={};
    for(const rd of rounds)for(const m of rd.matches||[]){if(!real(m.a)||!real(m.b)||!(m.a.winner||m.b.winner))continue;
      const a=findArcher(d,m.a.name),b=findArcher(d,m.b.name);if(!a||!b)continue;
      L.elim[d]=E;const M=bracket(d);const bm=MIDS.map(k=>M[k]).find(x=>!x.dead&&((x.a==a.id&&x.b==b.id)||(x.a==b.id&&x.b==a.id)));
      if(!bm){unplaced.push(a.n+" vs "+b.n);continue}E[bm.id]=m.a.winner?a.id:b.id}
    const old=JSON.stringify(saved.elim[d]||{});L.elim[d]=E;
    if(old!==JSON.stringify(E))nw+=Object.keys(E).filter(k=>(saved.elim[d]||{})[k]!==E[k]).length}}
  finally{league=saved}
  if(!nq)return[null,"<b>No results posted on that page yet.</b> It says scores are coming soon, so try again once the tournament starts."];
  let h=`<b>Pulled at ${new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}.</b> ${nq} qualification scores, ${nw} new or changed match result${nw==1?"":"s"}.`;
  if(seeded.length)h+=`<br>Brackets set from the official seeds: ${esc(seeded.join(", "))}.`;
  if(unplaced.length)h+=`<br>Couldn't place: ${esc(unplaced.slice(0,6).join("; "))}.`;
  if(miss.size)h+=`<br>Not on this site's archer list (skipped): ${esc([...miss].slice(0,12).join(", "))}${miss.size>12?` and ${miss.size-12} more`:""}.`;
  return[L,h]}
async function doPull(loud){if(pulling)return;const url=league.link;if(!isFeed(url)){if(loud)toast("Save a texasringer.eyesonscore.com results page first");return}
  pulling=true;if(route()=="commish")render(true);
  try{const ev=await fetchFeed(url);if(!ev){lastRep="<b>Couldn't find results on that page.</b> It may say scores are coming soon, or the page layout changed; use copy and paste instead.";}
    else{const [L,h]=applyFeed(ev);lastRep=h;
      if(L){const same=["scores","qr","seeds","elim"].every(k=>JSON.stringify(L[k])==JSON.stringify(league[k]));if(!same)await writeLeague(L);else lastRep+=" Nothing new since the last pull."}}}
  catch(e){lastRep="<b>Couldn't reach the results page.</b> Check your connection and try again."}
  pulling=false;if(route()=="commish")render(true)}

/* ================= Share cards (team card, awards card) ================= */
const DSHORT=Object.fromEntries(Object.entries(DIVISIONS).map(([c,d])=>[c,d.short]));
const TAGC=Object.fromEntries(Object.entries(DIVISIONS).map(([c,d])=>[c,d.color]));
const siteHost=()=>(location.host&&!/^(localhost|127\.)/.test(location.host)&&location.protocol.startsWith("http"))?location.host:"texasringer.live";
const siteUrl=()=>location.protocol.startsWith("http")?location.origin+location.pathname+location.search:"https://texasringer.live/";
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function fitText(ctx,text,font,size,maxW,weight=""){let s=size;while(s>10){ctx.font=`${weight} ${s}px ${font}`;if(ctx.measureText(text).width<=maxW)break;s-=2}return s}
async function cardBase(){const c=document.createElement("canvas");c.width=1080;c.height=1350;const x=c.getContext("2d");
  try{await Promise.all([document.fonts.load('60px Forum'),document.fonts.load('30px Pridi'),document.fonts.load('600 30px Pridi')])}catch{}
  x.fillStyle="#000";x.fillRect(0,0,1080,1350);[["#0b2a6b",0],["#ffffff",360],["#e70000",720]].forEach(([c2,o])=>{x.fillStyle=c2;x.fillRect(o,0,360,14)});
  const src=(document.querySelector(".logo")||{}).src;let lw=0;
  if(src){const im=new Image();im.src=src;try{await im.decode();lw=96*im.width/im.height;x.drawImage(im,72,40,lw,96)}catch{}}
  const tx=72+(lw?lw+24:0);x.textBaseline="alphabetic";x.font="54px Forum";x.fillStyle="#fff";x.fillText("Ringer",tx,98);const w1=x.measureText("Ringer ").width;x.fillStyle="#e70000";x.fillText("Fantasy Games",tx+w1,98);
  x.font="24px Pridi";x.fillStyle="#cfcfcf";x.fillText(season=="2025"?"2025 Texas Ringer (test data)":"2026 Texas Ringer · Dec 4–6",tx,132);return[c,x]}
function cardFooter(x,head="Think you can beat us?",pre="Pick your team at "){x.font="40px Forum";x.fillStyle="#fff";x.textAlign="left";x.fillText(head,72,1266);
  x.font="24px Pridi";x.fillStyle="#cfcfcf";x.fillText(pre,72,1304);const pw=x.measureText(pre).width;x.font="600 24px Pridi";x.fillStyle="#fff";x.fillText(siteHost(),72+pw,1304);
  x.font="18px Pridi";x.fillStyle="#8a8a8a";x.textAlign="right";x.fillText("It's not a competition;",1008,1280);x.fillText("it's an Experience!",1008,1304);x.textAlign="left"}
async function drawTeamCard(){const P=pts(),sc=anyScores(),[c,x]=await cardBase();
  const t={...me,id:myId||"me"};const list=teams.filter(o=>o.picks.some(Boolean)).map(o=>o.id==t.id?t:o);
  const tot=teamTotal(t,P),pj=teamProj(t);const n=list.length;
  const ar=1+list.filter(o=>teamTotal(o,P)>tot+1e-9).length,pr=projRanks(list)[t.id]||1;
  x.font="600 24px Pridi";x.fillStyle="#e70000";x.fillText("My fantasy team",72,196);
  fitText(x,t.name||"My team","Forum",88,936);x.fillStyle="#fff";x.fillText(t.name||"My team",72,276);
  if(ownerName()){x.font="26px Pridi";x.fillStyle="#b4b4b4";x.fillText("Managed by "+ownerName(),72,316)}
  const tiles=[[sc?fmt(tot):String(Math.round(pj)),sc?"points":"projected points",false],[n>1?ordn(sc?ar:pr):"–",n>1?(sc?"of "+n+" teams":"projected, of "+n+" teams"):"league rank",false],[sc?(t.picks.filter(id=>id&&path(id).alive).length+"/"+t.picks.filter(Boolean).length):(t.picks.filter(Boolean).length+"/7"),sc?"archers still shooting":"archers picked",false]];
  tiles.forEach(([big,lab,cap],i)=>{const X=72+i*312,Y=344;rr(x,X,Y,300,128,16);x.fillStyle=cap?"rgba(231,0,0,0.14)":"#111214";x.fill();x.lineWidth=2;x.strokeStyle=cap?"#e70000":"#3b3b3e";x.stroke();
    x.textAlign="center";const s=fitText(x,big,"Forum",cap?40:60,270);x.fillStyle="#fff";x.fillText(big,X+150,Y+(cap?70:72));x.font="22px Pridi";x.fillStyle=cap?"#ffb3b3":"#b4b4b4";x.fillText(lab,X+150,Y+108);x.textAlign="left"});
  t.picks.forEach((id,i)=>{const Y=500+i*94;x.fillStyle="#2a2a2d";x.fillRect(72,Y,936,1);if(!id){x.font="24px Pridi";x.fillStyle="#8a8a8a";x.fillText("Empty slot",144,Y+56);return}
    const a=BY[id],isC=false; // captain is kept secret on shared cardsx.beginPath();x.arc(97,Y+47,25,0,7);x.fillStyle=isC?"#e70000":"#0b2a6b";x.fill();x.lineWidth=2;x.strokeStyle="#fff";x.stroke();
    x.font="600 22px Pridi";x.fillStyle="#fff";x.textAlign="center";x.fillText(String(i+1),97,Y+55);x.textAlign="left";
    fitText(x,a.n,"Pridi",30,640,"500");x.fillStyle="#fff";x.fillText(a.n,144,Y+40);
    x.font="600 18px Pridi";const tg=DSHORT[a.d],tw=x.measureText(tg).width+20;rr(x,144,Y+52,tw,28,6);x.fillStyle=TAGC[a.d];x.fill();x.fillStyle="#fff";x.fillText(tg,154,Y+72);
    const note=(sc&&status(id))||histText(id,true);x.font="20px Pridi";x.fillStyle="#b4b4b4";let nt=(isC?"Captain · ":"")+note;while(x.measureText(nt).width>660-tw&&nt.length>4)nt=nt.slice(0,-2);if(nt!==(isC?"Captain · ":"")+note)nt+="…";x.fillText(nt,144+tw+12,Y+73);
    const v=sc?(P[id]!=null?fmt(P[id]*(isC?CAPX:1)):"0"):String(Math.round((PROJ[id]||0)*(isC?CAPX:1)));x.textAlign="right";x.font="44px Forum";x.fillStyle="#fff";x.fillText(v,1008,Y+52);x.font="17px Pridi";x.fillStyle="#b4b4b4";x.fillText(sc?"pts":"proj",1008,Y+78);x.textAlign="left"});
  cardFooter(x);return c}
async function drawAwardsCard(){const A2=computeAwards(),[c,x]=await cardBase();
  x.textAlign="center";x.font="600 24px Pridi";x.fillStyle="#e70000";x.fillText(PHASE_LBL[awardsPhase()],540,206);x.font="64px Forum";x.fillStyle="#fff";x.fillText((season=="2025"?"2025":HOME)+" Ringer Fantasy Awards",540,274);x.textAlign="left";
  const med=["#ffc72c","#cfd3d8","#c98a4b"];A2.top.slice(0,4).forEach((t,i)=>{const Y=320+i*76;x.beginPath();x.arc(112,Y+30,28,0,7);x.fillStyle=med[Math.min(t.rank,3)-1];x.fill();x.font="34px Forum";x.fillStyle="#000";x.textAlign="center";x.fillText(String(t.rank),112,Y+42);x.textAlign="left";
    fitText(x,t.name,"Pridi",32,640,"600");x.fillStyle="#fff";x.fillText(t.name,160,Y+30);x.font="20px Pridi";x.fillStyle="#b4b4b4";x.fillText(t.owner,160,Y+56);x.textAlign="right";x.font="44px Forum";x.fillStyle="#fff";x.fillText(fmt(t.tot),1008,Y+44);x.textAlign="left"});
  A2.cards.forEach((w,i)=>{const X=72+(i%2)*474,Y=640+Math.floor(i/2)*290;rr(x,X,Y,462,270,16);x.fillStyle="#111214";x.fill();x.lineWidth=2;x.strokeStyle="#3b3b3e";x.stroke();
    x.font="600 24px Pridi";x.fillStyle=w.label;x.fillText(w.award,X+24,Y+44);x.font="18px Pridi";x.fillStyle="#b4b4b4";x.fillText(w.short,X+24,Y+72);
    const nm=w.winners.join(" & ")||w.big||"No winner";fitText(x,nm,"Forum",40,414);x.fillStyle="#fff";x.fillText(nm,X+24,Y+122);
    if(w.tb){x.font="18px Pridi";x.fillStyle="#ffd45a";let tl=w.tb.win?`Prize: ${w.tb.win.name} (tiebreaker, most points)`:`Tied on points: ${w.tb.tied.length} teams`;while(x.measureText(tl).width>414&&tl.length>4)tl=tl.slice(0,-2);x.fillText(tl,X+24,Y+152)}
    x.font="44px Forum";x.fillStyle=w.label;x.fillText(w.stat,X+24,Y+196);x.font="18px Pridi";x.fillStyle="#b4b4b4";let sn=w.statNote;while(x.measureText(sn).width>414&&sn.length>4)sn=sn.slice(0,-2);x.fillText(sn,X+24,Y+232)});
  cardFooter(x,"Join us next year!","Full results at ");return c}
function showCard(canvas,fname,title){canvas.toBlob(blob=>{if(!blob)return toast("Couldn't make the image");const url=URL.createObjectURL(blob);
  const m=$("#modal");m.innerHTML=`<div class="mbox" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button class="mclose" data-act="mclose" aria-label="Close">×</button><h3>${esc(title)}</h3><img src="${url}" alt="${esc(title)}"><div class="row"><button class="btn" data-act="mshare">Share</button><a class="btn ghost" href="${url}" download="${esc(fname)}">Download image</a></div><p class="meta">On a phone, Share sends it straight to Facebook, Instagram or Messages. On a computer, download it and post it.</p></div>`;
  m.hidden=false;m._blob=blob;m._fname=fname;m._title=title},"image/png")}
async function shareModal(){const m=$("#modal");if(!m._blob)return;const f=new File([m._blob],m._fname,{type:"image/png"});
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:m._title,text:"Pick your team at "+siteUrl()});return}}catch(e){if(e&&e.name=="AbortError")return}
  const a=m.querySelector("a[download]");if(a)a.click();toast("Image downloaded. Post it anywhere!")}

/* ================= Awards ================= */
function awardsReady(){const ds=ORDER.filter(d=>A.some(a=>a.d==d));return ds.length>0&&ds.every(d=>{const M=bracket(d);return M&&M.f.w&&(M.b.w||M.b.dead||!M.b.a||!M.b.b)})}
function awardsPhase(){return awardsReady()?"final":Object.keys(pts()).length?"live":"fav"}
const PHASE_LBL={fav:"Preliminary · pre-event favorites",live:"Preliminary results · not final",final:"Final results"};
function computeAwards(){const P=pts(),fav=awardsPhase()=="fav";const list=teams.filter(t=>t.picks.some(Boolean)).map(t=>({...t,tot:teamTotal(t,P),proj:teamProj(t),owner:t.owner||(mode=="local"?"You":"A manager"),name:t.name||"Unnamed team"}));
  const PR=projRanks(list);list.forEach(t=>t.pr=PR[t.id]);if(fav)list.forEach(t=>t.tot=Math.round(t.proj));
  list.forEach(t=>{const same=list.filter(o=>o!==t&&Math.abs(o.tot-t.tot)<1e-9);t.tied=same.length>0;t.rank=1+list.filter(o=>o.tot>t.tot+1e-9).length+same.filter(o=>atv(o)<atv(t)||(atv(o)==atv(t)&&String(o.id)<String(t.id))).length});
  const TBD=(o)=>({...o,tids:[],winners:[],big:"Decided by results",who:o.how,stat:"–",statNote:"No favorite until arrows fly"});
  const top=list.filter(t=>t.rank<=3).sort((a,b)=>a.rank-b.rank);const cards=[];
  const best=(arr,f,min)=>{if(!arr.length)return[];const vals=arr.map(f);const v=min?Math.min(...vals):Math.max(...vals);return arr.filter((a,i)=>Math.abs(vals[i]-v)<1e-9)};
  const CP=fav?Object.fromEntries(list.filter(t=>t.cap).map(t=>[t.cap,Math.round(PROJ[t.cap]||0)])):P;const capT=(locked()||isAdmin)?list.filter(t=>t.cap&&CP[t.cap]!=null):[],sh=best(capT,t=>CP[t.cap]*CAPX);
  cards.push({tids:sh.map(t=>t.id),key:"sharp",award:"Sharpshooter",short:"Best captain pick",desc:"Best captain pick",color:"#e70000",label:"#ff8a8a",
    winners:[...new Set(sh.map(t=>BY[t.cap].n))],big:[...new Set(sh.map(t=>BY[t.cap].n))].join(" & "),who:sh.map(t=>"Captain of "+t.name+" · "+t.owner).join("; "),
    stat:sh.length?fmt(CP[sh[0].cap]*CAPX):"–",statNote:sh.length?`${fav?"projected ":""}captain points (${fmt(CP[sh[0].cap])} × ${CAPX})`:(locked()||isAdmin?"No captains scored":"Revealed when lineups lock")});
  if(fav){cards.push(TBD({key:"sleeper",award:"Sleeper Pick",short:"Beat its projection by the most",desc:"Picked archer who beat their projection by the most",color:"#0b2a6b",label:"#9fb4ea",how:"Goes to the picked archer who beats their projection by the most"}),
    TBD({key:"crystal",award:"Crystal Ball",short:"Closest to its projection",desc:"Team closest to its projection",color:"#4d2a7a",label:"#c8a8f0",how:"Goes to the team that finishes closest to its projected total"}),
    TBD({key:"under",award:"Underdog",short:"Lowest-projected top 3 team",desc:"Lowest-projected team to finish top 3",color:"#4d6a29",label:"#a9d37a",how:"Goes to the lowest-projected team that finishes top 3"}));tieBreak(cards[0],sh,true);return{top,cards,n:list.length,list,fav}}
  const picked=[...new Set(list.flatMap(t=>t.picks.filter(Boolean)))];const sl=best(picked,id=>(P[id]||0)-(PROJ[id]||0));
  const cnt=id=>list.filter(t=>t.picks.includes(id)).length;
  cards.push({key:"sleeper",award:"Sleeper Pick",short:"Beat its projection by the most",desc:"Picked archer who beat their projection by the most",color:"#0b2a6b",label:"#9fb4ea",
    winners:sl.map(id=>BY[id].n),big:sl.map(id=>BY[id].n).join(" & "),who:sl.map(id=>DIV[BY[id].d]+" · on "+cnt(id)+" team"+(cnt(id)==1?"":"s")).join("; "),
    stat:sl.length?((P[sl[0]]||0)-(PROJ[sl[0]]||0)>=0?"+":"")+Math.round((P[sl[0]]||0)-(PROJ[sl[0]]||0)):"–",statNote:sl.length?`scored ${fmt(P[sl[0]]||0)}, projected ${Math.round(PROJ[sl[0]]||0)}`:"No picked archers"});
  const cb=best(list,t=>Math.abs(t.tot-t.proj),true);
  cards.push({tids:cb.map(t=>t.id),key:"crystal",award:"Crystal Ball",short:"Closest to its projection",desc:"Team closest to its projection",color:"#4d2a7a",label:"#c8a8f0",
    winners:cb.map(t=>t.name),big:cb.map(t=>t.name).join(" & "),who:cb.map(t=>t.owner).join("; "),
    stat:cb.length?fmt(Math.round(Math.abs(cb[0].tot-cb[0].proj)*10)/10):"–",statNote:cb.length?`points off: projected ${Math.round(cb[0].proj)}, scored ${fmt(cb[0].tot)}`:""});
  const ud=best(top,t=>t.pr);const udOk=ud.length&&ud[0].pr>3;
  cards.push({tids:udOk?ud.map(t=>t.id):[],key:"under",award:"Underdog",short:"Lowest-projected top 3 team",desc:"Lowest-projected team to finish top 3",color:"#4d6a29",label:"#a9d37a",
    winners:udOk?ud.map(t=>t.name):[],big:udOk?ud.map(t=>t.name).join(" & "):"No underdog this year",who:udOk?ud.map(t=>t.owner).join("; "):"Every top 3 team was projected top 3",
    stat:udOk?ordn(ud[0].pr)+" → "+ordn(ud[0].rank):"–",statNote:udOk?`projected ${ordn(ud[0].pr)} of ${list.length}, finished ${ordn(ud[0].rank)}`:""});
  const slT=list.filter(t=>sl.some(id=>t.picks.includes(id)));cards[1].tids=slT.map(t=>t.id);
  tieBreak(cards[0],sh);tieBreak(cards[1],slT);tieBreak(cards[2],cb);tieBreak(cards[3],udOk?ud:[]);
  return{top,cards,n:list.length,list,fav}}
function tieBreak(c,ts,fav){if(!ts||ts.length<2){c.tb=null;return}const srt=[...ts].sort((a,b)=>b.tot-a.tot);const mx=srt[0].tot;const top=srt.filter(t=>Math.abs(t.tot-mx)<1e-9);
  const tt=[...top].sort((a,b)=>atv(a)-atv(b));const byT=top.length>1;c.tb={tied:srt,win:byT?(atv(tt[0])<atv(tt[1])?tt[0]:null):top[0],fav,byT};if(c.tb.win)c.tids=[c.tb.win.id]}
const AICON={sharp:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>',sleeper:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',crystal:'<circle cx="12" cy="10" r="7"/><path d="M6 21h12M8 17.5l-1 3.5M16 17.5l1 3.5M9 8a3 3 0 0 1 3-3"/>',under:'<path d="M12 20V4"/><path d="M5 11l7-7 7 7"/>'};
function awTie(w){const tb=w.tb,pl=tb.fav?"projected points":"total points",win=tb.win;
  const lst=tb.tied.map(t=>`${esc(t.name)} ${fmt(t.tot)}`).join(", ");
  return`<div class="awtb">${win?`<div><span class="meta">${tb.fav?"Favorite":"Award winner"}</span> <b>${esc(win.name)}</b> <span class="meta">· ${esc(win.owner)}</span></div><p class="meta">${tb.tied.length} teams tied for this award. Tiebreaker: most ${pl}${tb.byT?", then earliest submitted lineup":""}. ${lst}.</p>`:`<div><span class="meta">Award winner</span> <b>Still tied</b></div><p class="meta">${tb.tied.length} teams tied for this award and are also tied on ${pl}: ${lst}.</p>`}</div>`}
/* Prizes for 1st, 2nd and 3rd. Fill these in when the prizes are set, e.g. 1:"$100 Texas Archery gift card" */
const AWARD_PRIZES={1:"",2:"",3:"",...(LG.prizes||{})}; /* prizes set on the Create League form */
function awardsView(){const ph=awardsPhase(),ready=ph=="final";
  const W=computeAwards();if(!W.n)return`<h2>Awards</h2><div class="empty-st">No teams yet.</div>`;
  const CROWN=`<svg class="awcr" aria-hidden="true" viewBox="0 0 48 40" fill="#ffc72c"><path d="M4 34 L2 8 L14 18 L24 2 L34 18 L46 8 L44 34 Z"/><rect x="4" y="35" width="40" height="5" rx="2"/></svg>`;
  const row=rank=>{const ts=W.top.filter(t=>t.rank==rank);if(!ts.length)return"";const pr=prizeOf(rank);
    return ts.map(t=>`<li class="awp r${rank}"><div class="awm">${rank==1?CROWN:""}<span>${rank}</span></div><div class="awpt"><div class="awpk">${ordn(rank)} place${rank==1?` · ${W.fav?"Favorite":ready?"League champion":"Leading"}`:""}</div><div class="awpn">${esc(t.name)}</div><div class="meta">${esc(t.owner)}</div>${t.tied?`<div class="meta sm">Tied on points · earliest submitted lineup wins the tiebreaker (any change to a team resets its time)</div>`:""}${pr?`<div class="awpz">🎁 Prize: ${esc(pr)}</div>`:""}</div><div class="awps"><b>${fmt(t.tot)}</b><small>${W.fav?"proj pts":"pts"}</small></div></li>`).join("")};
  return`${ph=="fav"?`<p class="note"><b>Preliminary results: pre-event favorites.</b> No arrows have been scored yet, so these are the favorites based on projections. Once scoring starts this switches to the live leaders, and the final results are posted after the last medal match.</p>`:ph=="live"?`<p class="note"><b>Preliminary results.</b> These are the leaders right now and will change as scores come in. Final results are posted after the last medal match.</p>`:""}
  <div class="awh"><div class="ey">${PHASE_LBL[ph]} · ${W.n} teams</div><h2>${season=="2025"?"2025":HOME} Ringer Fantasy Prizes</h2></div>
  <div class="pzband">🎁 The top 3 fantasy teams win prizes. Ties go to the team whose lineup was submitted first.</div>
  <ol class="awpl" aria-label="Top 3 teams">${row(1)}${row(2)}${row(3)}</ol>
  <h3 class="funh">Fun awards</h3><p class="funs">Bragging rights only, no prizes. Just for fun.</p>
  <section class="awgrid" aria-label="Fun awards">${W.cards.map(w=>`<article class="awc"><div class="awi" style="background:${w.color}" aria-hidden="true"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${AICON[w.key]}</svg></div>
    <div><div class="awn" style="color:${w.label}">${w.award}</div><div class="meta">${w.desc}</div><div class="aww">${esc(w.big||"No winner")}</div><div class="awwho">${esc(w.who)}</div>
    <div class="aws"><b style="color:${w.label}">${esc(w.stat)}</b><span class="meta">${esc(w.statNote)}</span></div>${w.tb?awTie(w):""}</div></article>`).join("")}</section>
  ${ready&&isAdmin&&mode=="shared"?(()=>{const byId=Object.fromEntries(W.list.map(t=>[t.id,t]));const rows=[...W.top.map(t=>({label:ordn(t.rank)+" place",team:t.name,owner:t.owner,email:emailOf(t.id)})),
      ...W.cards.flatMap(c=>(c.tids||[]).map(id=>({label:c.award,team:byId[id].name,owner:byId[id].owner,email:emailOf(id)})))];
    return`<section class="card wem"><h3>Winners' emails <span class="meta">(only you see this)</span></h3>${rows.length?emailsBlock(rows,"Copy winners' emails"):`<p class="meta">No winners yet.</p>`}<p class="meta">When teams tie for an award, only the tiebreaker winner is listed. For Sleeper Pick, that is the team that picked the archer.</p></section>`})():""}
  <div class="row" style="justify-content:center;margin-top:28px"><button class="btn" data-act="shareawards">Share the awards</button><a class="btn ghost" href="#standings" style="display:inline-flex;align-items:center;text-decoration:none">See full standings</a></div>
  <p class="meta" style="text-align:center">Ties: every tied team is shown. For fun awards the award goes to the tied team with the most total points. If teams are still tied on points, the team whose lineup was submitted first wins. Sleeper Pick only counts archers on at least one team.</p>`}

/* ================= Trash-talk wall ================= */
let posts=[],reacts=[],postBusy=false;const LSP="ringerFantasy.posts";
function timeAgo(ms){const s=Math.max(0,(Date.now()-ms)/1000);return s<45?"just now":s<3600?Math.round(s/60)+"m ago":s<86400?Math.round(s/3600)+"h ago":Math.round(s/86400)+"d ago"}
const uidMe=()=>myId||"me";
function wallView(mini){const canPost=mode=="local"||(mode=="shared"&&authUser);
  const rx=id=>{const r=reacts.filter(x=>x.post==id);return{b:r.filter(x=>x.kind=="b").length,o:r.filter(x=>x.kind=="o").length,mine:(r.find(x=>x.uid==uidMe())||{}).kind}};
  const nw=wallNew(),list=posts.slice(0,mini?3:100).map(p=>{const r=rx(p.id),own=p.uid==uidMe();
    return`<article class="post"><div class="pav" aria-hidden="true" style="background:${TAGC[ORDER[Math.abs([...p.uid].reduce((s,c)=>s+c.charCodeAt(0),0))%5]]}">${esc((p.name||"?")[0].toUpperCase())}</div><div class="pbody">
      <div class="phd"><b>${esc(p.name||"Someone")}</b><span class="meta">${esc(p.team||"No team yet")} · ${timeAgo(p.at)}</span></div><p class="ptx">${esc(p.text)}</p>
      <div class="pact"><button class="rx${r.mine=="b"?" on":""}" data-act="react" data-p="${esc(p.id)}" data-k="b" aria-pressed="${r.mine=="b"}" ${canPost?"":"disabled"}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#e70000" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="#e70000"/></svg>Bullseye ${r.b||""}</button>
      <button class="rx${r.mine=="o"?" on":""}" data-act="react" data-p="${esc(p.id)}" data-k="o" aria-pressed="${r.mine=="o"}" ${canPost?"":"disabled"}>Ouch ${r.o||""}</button>
      ${isAdmin||own?`<button class="rx del" data-act="delpost" data-p="${esc(p.id)}">Delete</button>`:""}</div></div></article>`}).join("");
  if(mini)return`<section class="wall card mini" aria-labelledby="tt-h"><div class="wh"><h2 id="tt-h">Latest trash talk${nw?` <span class="nbadge">${nw} new</span>`:""}</h2><a class="lnk" href="#standings">See all ${posts.length} →</a></div>
    ${canPost?`<form id="wf" class="wfmini"><label for="wtext" class="sr">Say something to the league</label><textarea id="wtext" rows="2" maxlength="280" placeholder="Fire back at the league…"></textarea>
      <div class="row" style="margin:6px 0 0;justify-content:space-between"><span class="meta" id="wcount">0/280</span><button class="btn" type="submit" ${postBusy?"disabled":""}>Post</button></div></form>`:""}
    <div class="posts">${list||`<p class="meta" style="padding:14px 0">No posts yet. Start the trash talk!</p>`}</div></section>`;
  return`<section class="wall card" aria-labelledby="tt-h"><div class="wh"><h2 id="tt-h">Trash talk</h2><span class="meta">${posts.length} post${posts.length==1?"":"s"}</span></div>
    <p class="meta">Keep it friendly. The commissioner can remove any post.</p>
    ${canPost?`<form id="wf"><label for="wtext" class="tn">Say something to the league</label><textarea id="wtext" rows="3" maxlength="280" placeholder="Your captain is going home in the Round of 16…"></textarea>
      <div class="row" style="margin:6px 0 0;justify-content:space-between"><span class="meta" id="wcount">Posting as ${esc(ownerName()||"you")}${me.name?" · "+esc(me.name):""} · 0/280</span><button class="btn" type="submit" ${postBusy?"disabled":""}>Post</button></div></form>`
    :`<p class="note"><a href="#team">Sign in</a> to post and react.</p>`}
    ${isAdmin&&mode=="shared"?`<p class="cnote">You're the commissioner, so you see Delete on every post.</p>`:""}
    <div class="posts">${list||`<p class="meta" style="padding:14px 0">No posts yet. Start the trash talk!</p>`}</div></section>`}
function wallSeen(){try{return+(localStorage.getItem("rfWallSeen")||0)}catch{return 0}}
function wallNew(){const t=wallSeen();return posts.filter(p=>p.at>t&&p.uid!=uidMe()).length}
function markWallSeen(){const m=Math.max(0,...posts.map(p=>p.at));if(m>wallSeen())try{localStorage.setItem("rfWallSeen",m)}catch{}}
function cleanPost(d,id){const at=d&&d.at&&typeof d.at.toMillis=="function"?d.at.toMillis():(typeof d?.at=="number"?d.at:Date.now());
  return{id,uid:String(d?.uid||""),name:String(d?.name||"").slice(0,60),team:String(d?.team||"").slice(0,40),text:String(d?.text||"").slice(0,280),at}}
function savePostsLocal(){try{localStorage.setItem(LSP,JSON.stringify({posts,reacts}))}catch{}}
async function addPost(text){if(mode=="local"){posts.unshift({id:"p"+Date.now(),uid:"me",name:ownerName()||"You",team:me.name,text,at:Date.now()});savePostsLocal();render(true);return true}
  try{await fs.addDoc(LC("posts"),{uid:myId,name:ownerName(),team:(me.name||"").slice(0,40),text,at:fs.serverTimestamp()});return true}
  catch(e){toast(e&&e.code=="permission-denied"?"Couldn't post. The commissioner needs to update the Firestore rules (setup step 5).":"Couldn't post. Try again.");return false}}
async function react(pid,k){const id=pid+"_"+uidMe(),cur=reacts.find(x=>x.id==id);
  if(mode=="local"){reacts=reacts.filter(x=>x.id!=id);if(!cur||cur.kind!=k)reacts.push({id,uid:"me",post:pid,kind:k});savePostsLocal();render(true);return}
  try{if(cur&&cur.kind==k)await fs.deleteDoc(LDOC("reacts",id));else await fs.setDoc(LDOC("reacts",id),{uid:myId,post:pid,kind:k})}catch(e){toast("Couldn't react. Try again.")}}
async function delPost(pid){if(mode=="local"){posts=posts.filter(p=>p.id!=pid);reacts=reacts.filter(r=>r.post!=pid);savePostsLocal();render(true);return}
  try{await fs.deleteDoc(LDOC("posts",pid));toast("Post deleted")}catch(e){toast("Couldn't delete that post.")}}

/* ================= Big Board (TV mode) ================= */
let bbHist=[];
function bbRanks(){const P=pts(),sc=anyScores();const list=teams.filter(t=>t.picks.some(Boolean)).map(t=>({id:t.id,v:sc?teamTotal(t,P):teamProj(t)}));const R={};list.forEach(t=>R[t.id]=1+list.filter(o=>o.v>t.v+1e-9).length);return R}
function bbTick(){bbHist.push({t:Date.now(),r:bbRanks()});bbHist=bbHist.filter(h=>Date.now()-h.t<62*60e3)}
/* New leader flash */
let bbLead=null;
function bbLeader(list,cur){const top=list.filter(t=>cur[t.id]==1);if(top.length!=1||!anyScores())return null;const id=top[0].id;
  if(!bbLead)bbLead={id,t:0};else if(bbLead.id!=id)bbLead={id,t:Date.now()};return bbLead.t&&Date.now()-bbLead.t<3*60e3?id:null}
/* Upset alerts */
let bbSeen=null,bbQ=[],bbShowing=false;
function bbScanUpsets(){const done=[];for(const d of ORDER){const M=bracket(d);if(!M)continue;for(const k of MIDS){const m=M[k];if(m.w&&!m.bye&&m.a&&m.b)done.push({d,m})}}
  const keys=done.map(x=>x.d+x.m.id+x.m.w);if(!bbSeen){bbSeen=new Set(keys);return}
  done.forEach((x,i)=>{if(bbSeen.has(keys[i]))return;bbSeen.add(keys[i]);const w=x.m.w,l=x.m.a==w?x.m.b:x.m.a,sw=seedOf(w)||99,sl=seedOf(l)||99;
    if(sw-sl>=4)bbQ.push({d:x.d,w,l,sw,sl,rd:x.m.rd,n:teams.filter(t=>t.picks.includes(l)).length})});
  if(bbQ.length>3)bbQ=bbQ.sort((a,b)=>(b.sw-b.sl)-(a.sw-a.sl)).slice(0,3)}
function bbAlertHTML(u){if(u.rec)return`<div class="bbuav">${ART[slugN(BY[u.id].n)]?`<img class="bbart" src="${ART[slugN(BY[u.id].n)]}" alt="">`:av(BY[u.id].n,"bbal")}</div><div class="bbuat">${u.tie?"NATIONAL RECORD TIED!":"NEW NATIONAL RECORD!"}</div><div class="bbuas">${esc(BY[u.id].n)} shoots ${u.s} in ${DIV[u.d]}</div><div class="bbuan">${u.tie?`Matching ${esc(u.r.n)}'s ${u.r.s} from ${u.r.y}`:`Breaking ${esc(u.r.n)}'s ${u.r.s} from ${u.r.y}`}</div>`;
  if(u.demo&&u.demoRec)return`<div class="bbuat">NEW NATIONAL RECORD!</div><div class="bbuas">This is a preview. When an archer beats a Texas Ringer National Record, the alert shows here and the new record stays in the scrolling ticker.</div>`;
  if(u.demo)return`<div class="bbuat">UPSET!</div><div class="bbuas">This is a preview. When a lower seed knocks out a higher seed, the alert shows here for a few seconds.</div>`;
  return`<div class="bbuav">${av(BY[u.w].n,"bbal")}<span class="bbvs">over</span>${av(BY[u.l].n,"bbal out")}</div><div class="bbuat">UPSET!</div><div class="bbuas">#${u.sw} ${esc(BY[u.w].n)} knocks out #${u.sl} ${esc(BY[u.l].n)} · ${DIV[u.d]} ${esc(RLAB[u.rd]||"")}</div><div class="bbuan">${u.n?`${u.n} fantasy team${u.n==1?"":"s"} just lost ${u.n==1?"their":"a"} pick`:"No fantasy team had picked "+esc(BY[u.l].n)}</div>`}
function eosResume(){if(isAdmin&&!eosT&&eosAutoOn())eosAutoSet(true)}
function bbDemoCheck(){try{const t=+localStorage.getItem("rfBBDemo")||0;if(t&&Date.now()-t<60e3){localStorage.removeItem("rfBBDemo");bbQ.push({demo:true})}const r=+localStorage.getItem("rfBBDemoRec")||0;if(r&&Date.now()-r<60e3){localStorage.removeItem("rfBBDemoRec");bbQ.push({demo:true,demoRec:true})}}catch{}}
function bbNextAlert(){if(route()=="scoreboard")bbQ=bbQ.filter(u=>u.rec&&!bbElimState().ds.length);if(bbShowing||!bbQ.length||(route()!="bigboard"&&route()!="scoreboard"))return;const w=$(".bbw");if(!w)return;const u=bbQ.shift();bbShowing=true;
  const el=document.createElement("div");el.className="bbua"+(u.rec||u.demoRec?" rec":"");el.setAttribute("role","status");el.innerHTML=bbAlertHTML(u);w.appendChild(el);requestAnimationFrame(()=>el.classList.add("on"));
  setTimeout(()=>{el.classList.remove("on");setTimeout(()=>{el.remove();bbShowing=false;bbNextAlert()},400)},8000)}
/* Texas Ringer adult records (texasringer.com/records, adult table only) */
const RINGER_REC={BB:{n:"Jeremiah Jones",s:325,y:2025},TR:{n:"Gene Cross",s:295,y:2025},FC:{n:"Sawyer Sullivan",s:415,y:2025},BH:{n:"Griffin Witty",s:395,y:2025},RC:{n:"Ethan Chan",s:374,y:2025}};
const QMC=new WeakMap();
function qRow(id){const a=BY[id],LD=a&&liveDiv(a.d);if(!LD||!LD.q)return null;let M=QMC.get(LD);if(!M){M=new Map(LD.q.map(r=>[r[0],r]));QMC.set(LD,M)}return M.get(id)||null}
/* Qualification score right now: the posted score or the live running total, whichever is higher */
function qNow(id){const r=qRow(id),p=league.scores[id],run=r?(r[2]||0):0,mid=!!(r&&r[4]&&r[3]>0&&r[3]<r[4]);return{s:mid?run:Math.max(run,p??0),shot:r?(r[3]||0):0,of:r?(r[4]||0):0,has:p!=null||!!(r&&(r[2]>0||r[3]>0))}}
function recBest(d){const r=RINGER_REC[d];if(!r)return null;const xs=A.filter(a=>a.d==d&&qNow(a.id).has&&qNow(a.id).s>=r.s&&!(season=="2025"&&normN(a.n)==normN(r.n))).sort((a,b)=>qNow(b.id).s-qNow(a.id).s);
  if(!xs[0])return null;const top=qNow(xs[0].id).s,all=xs.filter(a=>qNow(a.id).s==top);return{a:xs[0],all,nm:all.map(a=>a.n).join(" & "),s:top,tie:top==r.s,r}}
const recHas=(h,id)=>!!(h&&h.all.some(x=>x.id==id));const recOthers=(h,id)=>h.all.filter(x=>x.id!=id).map(x=>x.n).join(" & ");
/* Archer still shooting who is on pace to beat the record */
function recWatch(d){const r=RINGER_REC[d];if(!r||recBest(d))return null;let best=null;
  for(const a of A){if(a.d!=d)continue;const q=qNow(a.id);if(!q.of||!q.shot||q.shot>=q.of||q.shot<q.of/3)continue;const pace=Math.round(q.s/q.shot*q.of);
    if(pace>r.s&&(!best||pace>best.pace))best={a,pace,need:r.s+1-q.s,left:q.of-q.shot}}return best}
let recSeen=null;
function bbScanRecords(){const hits=ORDER.map(d=>[d,recBest(d)]).filter(x=>x[1]);const hx=hits.flatMap(([d,h])=>h.all.map(a=>[d,h,a])),keys=hx.map(([d,h,a])=>d+a.id+h.s);
  if(!recSeen){recSeen=new Set(keys);return}
  hx.forEach(([d,h,a],i)=>{if(recSeen.has(keys[i]))return;recSeen.add(keys[i]);bbQ.unshift({rec:true,d,id:a.id,s:h.s,tie:h.tie,r:h.r})})}
function recTicker(broken){return ORDER.map(d=>{const r=RINGER_REC[d];if(!r)return"";const h=recBest(d);if(!!h!==broken)return"";
  if(h)return`<span class="tkrec">${h.tie?"TIES THE TEXAS RINGER NATIONAL RECORD":"NEW TEXAS RINGER NATIONAL RECORD"} · ${DIV[d]}: ${esc(h.nm)} ${h.s}${h.all.length>1?" (shared)":""}${h.tie?"":` (old record ${r.s}, ${esc(r.n)}, ${r.y})`}</span><span class="dot">•</span>`;
  return`<span><b>National record to beat</b> · ${DIV[d]}: ${r.s} by ${esc(r.n)} (${r.y})</span><span class="dot">•</span>`}).join("")}
/* What's at stake: how each live match would move the league */
const ORD=n=>n+(n%100>=11&&n%100<=13?"th":["th","st","nd","rd"][n%10]||"th");
function stakeFor(d,m){const N=teams.filter(t=>t.picks.some(Boolean));if(N.length<2)return null;
  const rank=P=>{const v=N.map(t=>({id:t.id,v:teamTotal(t,P)}));const r={};v.forEach(x=>r[x.id]=1+v.filter(o=>o.v>x.v+1e-9).length);return r};
  const P0=pts(),R0=rank(P0),lead0=N.filter(t=>R0[t.id]==1);
  const E=league.elim[d]||(league.elim[d]={}),had=Object.prototype.hasOwnProperty.call(E,m.id),old=E[m.id];
  const side=x=>{E[m.id]=x;const P1=pts(),R1=rank(P1);const lead1=N.filter(t=>R1[t.id]==1);const on=N.filter(t=>t.picks.includes(x));
    let line,imp=0;const nm=t=>`<b>${esc(t.name||"Unnamed team")}</b>`;
    const mv=N.map(t=>({t,g:R0[t.id]-R1[t.id]})).filter(o=>o.g>0).sort((a,b)=>R1[a.t.id]-R1[b.t.id]||b.g-a.g)[0];
    if(lead1.length==1&&!(lead0.length==1&&lead0[0].id==lead1[0].id)){line=`${nm(lead1[0])} takes over 1st`;imp=100}
    else if(mv){line=`${nm(mv.t)} climbs from ${ORD(R0[mv.t.id])} to ${ORD(R1[mv.t.id])}`;imp=10+mv.g}
    else{const gain=N.map(t=>({t,g:teamTotal(t,P1)-teamTotal(t,P0)})).filter(o=>o.g>0).sort((a,b)=>b.g-a.g)[0];
      line=gain?`${nm(gain.t)} gains ${fmt(gain.g)} pts${R1[gain.t.id]==1?" and stays in 1st":""}`:"No fantasy team has them";imp=gain?1:0}
    const caps=on.filter(t=>t.cap==x).length;
    return{id:x,seed:seedOf(x),line,n:on.length,caps,imp}};
  let out;try{out=[side(m.a),side(m.b)]}finally{if(had)E[m.id]=old;else delete E[m.id];pts()}
  const swing=out.reduce((a,o)=>a+o.imp,0)*100+out.reduce((a,o)=>a+o.n,0);return{d,m,sides:out,swing}}
function bbStake(live){const xs=live.map(({d,m})=>stakeFor(d,m)).filter(Boolean);if(!xs.length)return"";
  const RW={f:0,b:0,s:1,q:2,r:3};xs.sort((a,b)=>RW[a.m.rd]-RW[b.m.rd]||b.swing-a.swing);const top=xs.slice(0,3);stI%=top.length;
  return`<section class="bbbox bbstk">${top.map((x,i)=>`<div class="spc${i==stI?" on":""}"><div class="bbsh2"><h3>What's at stake</h3><span class="lv">${DIV[x.d]} ${esc(RLAB[x.m.rd])}</span></div>
    <div class="stg">${x.sides.map(o=>`<div class="sto"><div class="stn">${av(BY[o.id].n,"bbsm")}<div><span>#${o.seed}</span> If <b>${esc(BY[o.id].n)}</b> wins</div></div><div class="stl">${o.line}</div><div class="stm">On ${o.n} team${o.n==1?"":"s"}${o.caps?` · captain for ${o.caps}`:""}</div></div>`).join("")}</div></div>`).join("")}${top.length>1?`<div class="spd">${top.map((_,i)=>`<i class="${i==stI?"on":""}"></i>`).join("")}</div>`:""}</section>`}
let stI=0;
setInterval(()=>{const cs=document.querySelectorAll(".bbstk .spc");if(cs.length<2)return;stI=(stI+1)%cs.length;cs.forEach((c,i)=>c.classList.toggle("on",i==stI));document.querySelectorAll(".bbstk .spd i").forEach((d,i)=>d.classList.toggle("on",i==stI))},15e3);
/* Standings beyond the top 8, cycling */
let rsI=0;
function bbRest(list,cur,sc,from){const rest=list.slice(from);if(!rest.length)return"";const pages=[];for(let i=0;i<rest.length;i+=3)pages.push(rest.slice(i,i+3));rsI%=pages.length;
  return`<div class="bbrest">${pages.map((pg,i)=>`<div class="rsp${i==rsI?" on":""}"><div class="rsh">Ranks ${cur[pg[0].id]}–${cur[pg[pg.length-1].id]} of ${list.length}${pages.length>1?` · page ${i+1}/${pages.length}`:""}</div>${pg.map(t=>`<span><i>${cur[t.id]}.</i><u>${esc(t.name||"Unnamed team")}</u><b>${sc?fmt(t.v):Math.round(t.v)}</b></span>`).join("")}</div>`).join("")}</div>`}
setInterval(()=>{const cs=document.querySelectorAll(".bbrest .rsp");if(cs.length<2)return;rsI=(rsI+1)%cs.length;cs.forEach((c,i)=>c.classList.toggle("on",i==rsI))},5e3);
/* Trash talk box under the standings */
let talkLast=null,talkAt=0;
function bbFitTalk(){const box=$(".bbtalk");if(!box)return;const lim=box.getBoundingClientRect().bottom-4;box.querySelectorAll(".tkp").forEach((p,i)=>{if(i>0&&p.getBoundingClientRect().bottom>lim)p.style.display="none"})}
function bbTalk(){if(!league.bbTalk)return"";const xs=posts.slice(0,3);const top=xs[0]&&xs[0].id;
  if(talkLast===null)talkLast=top||"";else if(top&&top!=talkLast){talkLast=top;talkAt=Date.now()}
  const fresh=talkAt&&Date.now()-talkAt<90e3;
  return`<section class="bbtalk"><div class="bbsh"><h2>Trash talk</h2><span>Post yours at ${esc(siteHost())}</span></div>${xs.length?xs.map((p,i)=>`<div class="tkp${i==0&&fresh?" nw":""}"><b>${esc(p.name||"Someone")}${p.team?` <span>· ${esc(p.team)}</span>`:""}</b><q>${esc(p.text)}</q></div>`).join(""):`<p class="bbmsg">No trash talk yet. Be the first!</p>`}</section>`}
/* Live qualification news for the ticker */
const HILITE={FC:400,BH:385,RC:365,BB:315,TR:285};
const DTK=Object.fromEntries(Object.entries(DIVISIONS).map(([c,d])=>[c,d.tick]));
function liveTicker(){const sc=league.scores;const out=[];const dot='<span class="dot">•</span>';
  // highlights: at/over the division mark but under the record (record breaks have their own item)
  const hl=A.filter(a=>sc[a.id]!=null&&HILITE[a.d]&&sc[a.id]>=HILITE[a.d]&&!(RINGER_REC[a.d]&&sc[a.id]>=RINGER_REC[a.d].s)).sort((a,b)=>ORDER.indexOf(a.d)-ORDER.indexOf(b.d)||sc[b.id]-sc[a.id]).filter((a,i,arr)=>arr.slice(0,i).filter(o=>o.d==a.d).length<2);
  hl.forEach(a=>out.push(`<span class="tkhl">★ ${esc(a.n)} shoots ${sc[a.id]} in ${DIV[a.d]}</span>${dot}`));
  // close calls: 1st to 3rd within 3 points
  for(const d of ORDER){const q=qual(d).filter(x=>x.s!=null);if(q.length<3)continue;const gap=q[0].s-q[2].s;if(gap<=3)out.push(`<span><b>Close call</b> · ${DTK[d]}: ${gap==0?"1st through 3rd are tied in qualification":`only ${gap} point${gap==1?"":"s"} separate 1st and 3rd in qualification`}</span>${dot}`)}
  // big flight scores: latest flight with scores
  const {fl}=flights();let k=-1;fl.forEach((f,i)=>{if(f.scored>0)k=i});
  if(k>=0){const f=fl[k],upto=new Set(fl.slice(0,k+1).flatMap(x=>x.ids));
    for(const d of ORDER){const ids=f.ids.filter(id=>BY[id].d==d&&sc[id]!=null).sort((a,b)=>sc[b]-sc[a]||(league.xs[b]||0)-(league.xs[a]||0));if(!ids.length)continue;const top=ids[0];
      const best=!A.some(a=>a.d==d&&upto.has(a.id)&&a.id!=top&&sc[a.id]!=null&&sc[a.id]>sc[top]);
      out.push(`<span><b>${esc(f.label)} flight</b> · ${best?`${esc(BY[top].n)} posts ${sc[top]}, the best ${DTK[d]} score so far`:`top ${DTK[d]} score is ${sc[top]} by ${esc(BY[top].n)}`}</span>${dot}`)}}
  return out.join("")}
/* ================= Live tab (phones) ================= */
function liveNow(){if(!anyScores())return false;const {live}=flights();if(live>=0)return true;for(const d of ORDER){const M=bracket(d);if(!M)continue;for(const k of MIDS){const m=M[k];if(m.a&&m.b&&!m.w&&!m.dead)return true}}return false}
function liveMatches(){const out=[];for(const d of ORDER){const M=bracket(d);if(!M)continue;for(const k of MIDS){const m=M[k];if(m.a&&m.b&&!m.w&&!m.dead)out.push({d,m})}}return out}
const feedSeen={};let feedInit=false;
function liveFeed(){const sc=league.scores,items=[];const add=(key,ic,cls,html,sub,nm)=>items.push({key,ic,cls,html,sub,nm});const qualMode=!ORDER.some(d=>league.seeds[d]);
  for(const d of ORDER){const h=recBest(d);if(h)add("rec"+d+h.a.id+h.s,"★","gold",`<b>${h.tie?"TEXAS RINGER NATIONAL RECORD TIED":"NEW TEXAS RINGER NATIONAL RECORD"}</b> · ${DTK[d]}: ${esc(h.nm)} ${h.all.length>1?"both shoot":"shoots"} ${h.s}${h.tie?"":`, breaking ${esc(h.r.n)}'s ${h.r.s} (${h.r.y})`}`,"Qualification",h.a.n)}
  const RO={f:0,b:0,s:1,q:2,r:3};const done=[];for(const d of ORDER){const M=bracket(d);if(!M)continue;for(const k of MIDS){const m=M[k];if(m.w&&!m.bye&&m.a&&m.b)done.push({d,m})}}
  done.sort((x,y)=>RO[x.m.rd]-RO[y.m.rd]);
  done.filter(x=>x.m.rd=="f").forEach(({d,m})=>add("gold"+d+m.w,"1st","yel",`<b>${esc(BY[m.w].n)}</b> wins ${DIV[d]} gold`,"Gold match",BY[m.w].n));
  done.forEach(({d,m})=>{const w=m.w,l=m.a==w?m.b:m.a,sw=seedOf(w)||99,sl=seedOf(l)||99;if(sw-sl<4)return;const n=teams.filter(t=>t.picks.includes(l)).length;
    add("up"+d+m.id+w,"!","red",`<b>Upset!</b> #${sw} ${esc(BY[w].n)} knocks out #${sl} ${esc(BY[l].n)} in ${DIV[d]}.${n?` ${n} team${n==1?"":"s"} lost a pick.`:""}`,RLAB[m.rd],BY[w].n)});
  const hl=A.filter(a=>sc[a.id]!=null&&HILITE[a.d]&&sc[a.id]>=HILITE[a.d]&&!(RINGER_REC[a.d]&&sc[a.id]>=RINGER_REC[a.d].s)).sort((a,b)=>ORDER.indexOf(a.d)-ORDER.indexOf(b.d)||sc[b.id]-sc[a.id]).filter((a,i,arr)=>arr.slice(0,i).filter(o=>o.d==a.d).length<2);
  hl.forEach(a=>add("hl"+a.id+sc[a.id],"★","hl",`<span class="hlt">${esc(a.n)} shoots ${sc[a.id]} in ${DIV[a.d]}</span>`,SEASONS[season].times[a.tc]?SEASONS[season].times[a.tc]+" flight":"Qualification",a.n));
  if(qualMode)for(const d of ORDER){const q=qual(d);if(q.length<3)continue;const gap=q[0].s-q[2].s;if(gap<=3)add("cc"+d+gap+q[0].id+q[2].id,"≈","gray",`<b>Close call</b> · ${DTK[d]}: ${gap==0?"1st through 3rd are tied":`only ${gap} point${gap==1?"":"s"} separate 1st and 3rd`}`,"Qualification")}
  const N=teams.filter(t=>t.picks.some(Boolean));if(N.length>1&&anyScores()){const P=pts();const v=N.map(t=>({t,v:teamTotal(t,P)})).sort((a,b)=>b.v-a.v);if(v[0].v>v[1].v)add("lead"+v[0].t.id,"↑","gray",`<b>${esc(v[0].t.name||"Unnamed team")}</b> leads the league with ${fmt(v[0].v)} points`,"League")}
  const now=Date.now(),first=!feedInit;feedInit=true;items.forEach(it=>{if(!(it.key in feedSeen))feedSeen[it.key]=first?0:now;it.t=feedSeen[it.key]});
  return items.map((it,i)=>({...it,i})).sort((a,b)=>(b.t||0)-(a.t||0)||a.i-b.i)}
function ago(t){const m=Math.round((Date.now()-t)/60e3);return m<1?"just now":m<60?m+" min ago":Math.round(m/60)+" hr ago"}
function myStake(my,lm,G){const Y=G?"they":"you",O=G?"them":"you";const N=teams.filter(t=>t.picks.some(Boolean));const meT=N.find(t=>t.id==my.id)||my;if(!N.includes(meT))N.push(meT);
  const rank=P=>{const v=N.map(t=>({id:t.id,v:teamTotal(t,P)}));const r={};v.forEach(x=>r[x.id]=1+v.filter(o=>o.v>x.v+1e-9).length);return r};
  const out=[];for(const {d,m} of lm){const mine=my.picks.includes(m.a)?m.a:my.picks.includes(m.b)?m.b:null;if(!mine)continue;const opp=m.a==mine?m.b:m.a;if(my.picks.includes(opp))continue;
    const R0=rank(pts()),E=league.elim[d]||(league.elim[d]={}),had=Object.prototype.hasOwnProperty.call(E,m.id),old=E[m.id];let Rw,Rl;
    try{E[m.id]=mine;Rw=rank(pts());E[m.id]=opp;Rl=rank(pts())}finally{if(had)E[m.id]=old;else delete E[m.id];pts()}
    const r0=R0[meT.id],rw=Rw[meT.id],rl=Rl[meT.id],first=BY[mine].n.split(" ")[0];
    const win=rw<r0?`${Y} move up to <b>${ORD(rw)}</b>`:rw==1?`${Y} stay in <b>1st</b>`:`${Y} stay <b>${ORD(rw)}</b>`;
    const passer=N.filter(t=>t.id!=meT.id&&R0[t.id]>r0&&Rl[t.id]<=rl).sort((a,b)=>Rl[a.id]-Rl[b.id])[0];
    const lose=rl>r0?(passer?`<b>${esc(passer.name||"Unnamed team")}</b> passes ${O}`:`${Y} drop to <b>${ORD(rl)}</b>`):`${Y} stay <b>${ORD(rl)}</b>`;
    out.push(`<div class="lvstake">${av(BY[mine].n,"lvsm")}<span><b>What's at stake for ${G?esc(my.name||"them"):"you"}:</b> If ${esc(BY[mine].n)} wins this ${esc(RLAB[m.rd].toLowerCase())}, ${win}. If ${esc(first)} loses, ${lose}.</span></div>`)}
  return out.slice(0,2).join("")}
function natRecView(){return`<section class="lvrec">${ORDER.map(d=>{const r=RINGER_REC[d];if(!r)return"";const h=recBest(d);
    if(h)return`<div class="lvrr brk">${h.all.map(x=>av(x.n,"lvav")).join("")}<div class="lvan"><span class="tag t-${d}">${DSHORT[d]}</span><b>${esc(h.nm)}</b><small>${h.tie?"Ties":"NEW record! Broke"} ${esc(r.n)}'s ${r.s} (${r.y})</small></div><b class="lvrs">${h.s}</b></div>`;
    const inF=A.some(x=>x.d==d&&normN(x.n)==normN(r.n));
    return`<div class="lvrr">${av(r.n,"lvav")}<div class="lvan"><span class="tag t-${d}">${DSHORT[d]}</span><b>${esc(r.n)}</b><small>Set in ${r.y}${inF?" · defending":""} · ${r.s+1}+ breaks it</small></div><b class="lvrs">${r.s}</b></div>`}).join("")}</section>`}
let glExp=new Set();
function guestLeagueView(){const P=pts(),sc=anyScores(),L=locked();const v=t=>sc?teamTotal(t,P):teamProj(t);
  const N=teams.filter(t=>t.picks.some(Boolean)).map(t=>({t,v:v(t)}));N.forEach(x=>x.r=1+N.filter(o=>o.v>x.v+1e-9).length);
  N.sort((a,b)=>a.r-b.r||(a.t.name||"").localeCompare(b.t.name||""));const past=bbHist[0];
  const fi=N.findIndex(x=>x.t.id==follow);if(fi>0)N.unshift(N.splice(fi,1)[0]);
  const row=x=>{const t=x.t,f=follow==t.id,open=L&&glExp.has(t.id);const pr=past&&past.r[t.id];const mv=pr&&sc?pr-x.r:0;
    const ex=open?`<div class="glx"><a class="tmopen" href="${tmHref(t.id)}">Open team page →</a>${t.picks.filter(id=>id&&BY[id]).map(id=>{const l=archerLine(id);const c=t.cap==id;return`<div class="glxr${l.out?" o":""}">${av(BY[id].n,"glav")}<span class="glxn">${esc(BY[id].n)}${c?' <span class="lvcap">C '+CAPX+'×</span>':""} <span class="tag t-${BY[id].d}">${DSHORT[BY[id].d]}</span><small class="${l.gold?"gd":l.lv?"lv":""}">${l.lv?"● ":""}${l.t}</small></span><b>${P[id]!=null?fmt(P[id]*(c?CAPX:1)):"–"}</b></div>`}).join("")}</div>`:"";
    return`<li class="glr${f?" pin":""}${open?" open":""}"><button class="glst${f?" on":""}" data-act="follow" data-id="${t.id}" aria-label="${f?"Unfollow":"Follow"} ${esc(t.name||"team")}" aria-pressed="${f}">${f?"★":"☆"}</button><button class="glmain" data-act="glx" data-id="${t.id}" ${L?"":"disabled"} aria-expanded="${open}"><span class="glrk">${x.r}</span><span class="glnm"><b>${esc(t.name||"Unnamed team")}</b><small>${f?"Following · ":""}${esc(t.owner||"A manager")}</small></span>${mv>0?`<span class="up">▲${mv}</span>`:mv<0?`<span class="dn">▼${-mv}</span>`:""}<span class="glpt">${sc?fmt(x.v):Math.round(x.v)}<small>${sc?"pts":"proj"}</small></span></button>${ex}</li>`};
  const F=bbFanFeed().slice(0,8);
  return`<div class="lvwrap"><div class="lvhd"><h2>${liveNow()?'<span class="lvdot"></span>':""}Fantasy Live</h2><span class="mut sm">Updates every minute</span></div>
  <p class="mut sm">The league, live · ${N.length} team${N.length==1?"":"s"}${L?" · tap a team to see its archers · ☆ to follow":" · rosters show when lineups lock "+esc(lockShort())}</p>
  ${N.length?`<ul class="gl">${N.map(row).join("")}</ul>`:`<section class="lvcard"><p class="mut">No teams yet.</p></section>`}
  <h3 class="lvh">Fantasy feed</h3><section class="lvfeed">${F.length?F.map(feedItem).join(""):`<p class="mut">Lead changes, big climbs and captain scores show up here once shooting starts.</p>`}</section>
  <div style="margin-top:16px">${wallView()}</div>
  <p class="mut sm" style="margin-top:14px">Every match, record and upset is on <a href="#results">Live Scores</a>.</p></div>`}
function liveView(){if(isGuest())return guestLeagueView();const sc=anyScores(),P=pts(),L=locked();const lm=liveMatches();const {fl}=flights();
  const hasTeam=(mode=="local"||authUser)&&me&&me.picks.some(Boolean);const fT=!hasTeam&&isGuest()?followT():null;const T=hasTeam?me:fT,G=!!fT;
  const head=`<div class="lvwrap"><div class="lvhd"><h2>${liveNow()?'<span class="lvdot"></span>':""}Fantasy Live</h2><span class="mut sm">Updates every minute</span></div>`;
  const toScores=`<p class="mut sm" style="margin-top:14px">Every match, record and upset is on <a href="#results">Live Scores</a>.</p>`;
  if(!T){const msg=isGuest()?`<section class="lvcard"><p><b>Lineups are locked for the 2026 Ringer.</b> You're watching as a guest.</p><p class="mut sm">Cheering for someone? Tap <b>Follow</b> on any team in Standings and their team shows up here.</p><a class="btn" href="#standings" style="text-decoration:none;display:inline-block">Pick a team to follow</a></section>`
      :`<section class="lvcard"><p>${mode=="shared"&&!authUser?"Sign in and make a team":"Make a team"} to see your rank, your archers and what's at stake for you.</p><a class="btn" href="#team" style="text-decoration:none;display:inline-block">${L?"View My Team":"Make a team"}</a></section>`;
    return`${head}${msg}${toScores}</div>`}
  const N=teams.filter(t=>t.picks.some(Boolean));const meT=G?T:(N.find(t=>t.id==me.id||t.id==myId)||me);if(!N.includes(meT))N.push(meT);
  const v=t=>sc?teamTotal(t,P):teamProj(t);const myV=v(meT),rk=1+N.filter(t=>v(t)>myV+1e-9).length;
  const past=bbHist[0];const pr=past&&past.r[meT.id];const mv=pr&&sc?pr-rk:0;const mins=past?Math.round((Date.now()-past.t)/60e3):0;
  const mvTxt=mv>0?`<span class="up">▲ ${mv} in the last ${mins>=55?"hour":mins+" min"}</span>`:mv<0?`<span class="dn">▼ ${-mv} in the last ${mins>=55?"hour":mins+" min"}</span>`:"";
  const card=`<section class="lvcard"><div class="lvme"><div><span class="lvrk">${ORD(rk)}</span><span class="mut"> of ${N.length}${sc?"":" projected"}</span> ${mvTxt}<div class="mut">${G?"Following · ":""}${esc(meT.name||"Your team")}</div></div><div class="lvpts">${sc?fmt(myV):Math.round(myV)}<small>${sc?"points":"projected"}</small></div></div></section>`;
  const picks=T.picks.filter(id=>id&&BY[id]);const elimOn=ORDER.some(d=>bbRounds(d));
  const lines=picks.map(id=>({id,l:archerLine(id)}));const alive=lines.filter(x=>!x.l.out).length,shooting=lines.filter(x=>x.l.lv).length;
  lines.sort((a,b)=>(a.l.out?1:0)-(b.l.out?1:0)||(b.l.lv?1:0)-(a.l.lv?1:0));
  const arch=`<section class="lvcard"><div class="lvah"><b>${G?"Their":"Your"} archers</b><span class="mut sm">${elimOn?`${alive} of ${picks.length} alive`:shooting?`${shooting} shooting now`:""}</span></div>${lines.map(({id,l})=>`<div class="lvar2${l.out?" o":""}">${av(BY[id].n,"lvav")}<div class="lvan"><span>${esc(BY[id].n)}${T.cap==id?' <span class="lvcap">C '+CAPX+'×</span>':""} <span class="tag t-${BY[id].d}">${DSHORT[BY[id].d]}</span></span><small class="${l.gold?"gd":l.lv?"lv":""}">${l.lv?"● ":""}${l.t}</small>${ptsEq(id,T.cap==id)}</div><b>${P[id]!=null?fmt(P[id]*(T.cap==id?CAPX:1)):"–"}</b></div>`).join("")}</section>`;
  const stake=sc?myStake(G?T:{...me,id:meT.id},lm,G):"";
  const F=fantasyFeed({...T,id:meT.id},G);
  const feed=`<h3 class="lvh">${G?"Their":"Your"} feed</h3><section class="lvfeed">${F.length?F.slice(0,12).map(feedItem).join(""):`<p class="mut">${sc?"Nothing yet. Records, wins and knockouts for "+(G?"their":"your")+" archers show up here.":"Live updates start with the "+esc((fl[0]&&fl[0].label)||"first")+" flight."}</p>`}</section>`;
  return`${head}<h3 class="lvh">${G?"Team you follow":"Your team"}</h3>${card}${arch}${stake}${feed}${toScores}</div>`}
/* Rotating spotlight */
let spI=0;
function bbSpot(sc,P,liveIds){const N=teams.filter(t=>t.picks.some(Boolean)),L=locked(),cards=[];
  const sco=A.filter(a=>scoutOf(a));let pool=sco.filter(a=>liveIds.has(a.id));const now=pool.length>0;
  if(!now)pool=sco.filter(a=>!sc||path(a.id).alive);pool=pool.sort(()=>0).slice(0,40);
  const pick=[];const step=Math.max(1,Math.floor(pool.length/3));for(let i=(Math.floor(Date.now()/9e5))%Math.max(1,pool.length),c=0;c<Math.min(3,pool.length);c++,i=(i+step)%pool.length)if(!pick.includes(pool[i]))pick.push(pool[i]);
  pick.forEach(a=>{const f=scoutOf(a).f;cards.push({a:a.n,k:now?"Scouting report · on the line now":"Scouting report",t:a.n,s:`${DIV[a.d]} · ${sc&&P[a.id]!=null?fmt(P[a.id])+" pts so far":"projected "+projR(a.id)+" pts"}`,b:`<ul>${f.slice(0,2).map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`})});
  if(N.length>=2){const cnt={};N.forEach(t=>t.picks.forEach(id=>{if(id)cnt[id]=(cnt[id]||0)+1}));const top=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];
    if(top&&cnt[top]>1){const caps=L?N.filter(t=>t.cap==top).length:0;cards.push({a:BY[top].n,k:"Most picked",t:BY[top].n,s:DIV[BY[top].d],b:`<div class="spbig">${cnt[top]} of ${N.length}</div>teams have ${esc(BY[top].n.split(" ")[0])} on their roster.${caps?` ${caps} made ${caps==1?"them":"them"} captain.`:""}`})}}
  if(L&&sc){const ct=N.filter(t=>t.cap&&P[t.cap]!=null).sort((a,b)=>P[b.cap]-P[a.cap])[0];if(ct)cards.push({a:BY[ct.cap].n,k:"Captain watch",t:BY[ct.cap].n,s:`Captain of ${esc(ct.name||"Unnamed team")}`,b:`<div class="spbig">${fmt(P[ct.cap]*CAPX)} pts</div>after the ${CAPX}× bonus. The best-scoring captain right now.`})}
  if(sc){const h=A.filter(a=>P[a.id]!=null).sort((a,b)=>P[b.id]-P[a.id])[0];if(h)cards.push({a:h.n,k:"Hottest archer",t:h.n,s:`${DIV[h.d]} · ${esc(status(h.id)||"")}`,b:`<div class="spbig">${fmt(P[h.id])} pts</div>The most fantasy points of any archer so far.`});
    const picked=new Set(N.flatMap(t=>t.picks).filter(Boolean));const sl=[...picked].filter(id=>P[id]!=null).map(id=>[id,P[id]-(PROJ[id]||0)]).sort((a,b)=>b[1]-a[1])[0];
    if(sl&&sl[1]>0){const n=N.filter(t=>t.picks.includes(sl[0])).length;cards.push({a:BY[sl[0]].n,k:"Award race · preliminary",t:"Sleeper Pick",s:"Beating their projection by the most",b:`<div class="spbig">+${fmt(sl[1])}</div>${esc(BY[sl[0]].n)}, projected ${projR(sl[0])} and already at ${fmt(P[sl[0]])}. Picked by ${n} team${n==1?"":"s"}.`})}}
  else{const tp=[...A].sort((a,b)=>(PROJ[b.id]||0)-(PROJ[a.id]||0))[0];if(tp)cards.push({a:tp.n,k:"Top projected archer",t:tp.n,s:DIV[tp.d],b:`<div class="spbig">${projR(tp.id)} pts</div>projected, the highest in the field.`})}
  {const {fl,live:lv}=flights();let pool=A.filter(a=>anyCard(a.n)&&liveIds.has(a.id)),lab="on the line now",nx=null;
    if(!pool.length){nx=fl.find(f=>f.state=="next");if(nx){pool=A.filter(a=>anyCard(a.n)&&nx.ids.includes(a.id));lab="up next · "+nx.label}}
    const slot=Math.floor(Date.now()/6e4);let c;
    if(pool.length){const a=pool[slot%pool.length];const ac=cardOf(a.n);c={a:null,k:(ac?"ARCHÉMON card · ":"Player card · ")+lab,t:a.n,s:`${DIV[a.d]} · Bale ${a.b}`,img:ac||pcardOf(a.n),pc:!ac,b:`${sc&&P[a.id]!=null?`<div class="spbig">${fmt(P[a.id])} pts</div>so far.`:`Projected <b>${projR(a.id)}</b> fantasy points.`}`}}
    else{const all=[...CARDS];const k=all[slot%all.length];const a=A.find(x=>slugN(x.n)==k);const st=CSTAFF[k];c={a:null,k:"ARCHÉMON card",t:a?a.n:st?st[0]:k,s:a?DIV[a.d]:st?st[1]:"",img:ROOT+"img/cards/"+k+".jpg",b:""}}
    c.b+=c.pc?"":`<p style="color:#e8b93a;margin-top:1vh">Collect the 2026 Texas Ringer ARCHÉMON cards.</p>`;cards.splice(Math.min(cards.length,2),0,c)}
  {const rc=ORDER.flatMap(d=>{const r=RINGER_REC[d];if(!r)return[];const h=recBest(d);
      if(h)return h.all.map(ha=>({a:ha.n,brk:1,img:ART[slugN(ha.n)]||"",art:1,k:(h.tie?"Texas Ringer National Record tied · ":h.all.length>1?"NEW Texas Ringer National Record · shared · ":"NEW Texas Ringer National Record · ")+DIV[d],t:ha.n,s:`Set at the ${season} Ringer`,b:`<div class="spbig">${h.s}</div>${h.all.length>1?`Shares it with ${esc(recOthers(h,ha.id))}. `:""}${h.tie?"Ties":"Broke"} ${esc(r.n)}'s ${r.s} from ${r.y}.`}));
      const inF=A.some(x=>x.d==d&&normN(x.n)==normN(r.n));
      return[{a:r.n,k:"Texas Ringer National Record · "+DIV[d],t:r.n,s:`Record holder since ${r.y}`,b:`<div class="spbig">${r.s}</div>${inF?`${esc(r.n.split(" ")[0])} is back to defend it. `:""}Shoot <b>${r.s+1}</b> or better this weekend to take the record.`}]}).filter(Boolean);
    const brk=rc.filter(c=>c.brk),rest=rc.filter(c=>!c.brk),qualOn=!sc||ORDER.some(d=>qual(d).length&&!(league.elim[d]&&Object.keys(league.elim[d]).length));
    const per=qualOn?2:1,st=Math.floor(Date.now()/6e5);for(let i=0;i<Math.min(per,rest.length);i++)brk.push(rest[(st*per+i)%rest.length]);
    brk.forEach((c,i)=>cards.splice(Math.min(cards.length,1+i*2),0,c))}
  if(!cards.length)return"";spI%=cards.length;
  return`<section class="bbbox bbsp" aria-live="polite">${cards.map((c,i)=>`<div class="spc${i==spI?" on":""}"><div class="spk"${c.brk?' style="color:#e8b93a"':""}>${esc(c.k)}</div>${c.img?`<div class="spacw"><img class="spac${c.art?" spart":""}" src="${c.img}" alt=""><div><div class="spt">${esc(c.t)}</div><div class="sps">${c.s}</div><div class="spb">${c.b}</div></div></div>`:c.a?`<div class="sph">${av(c.a,"bbav")}<div><div class="spt">${esc(c.t)}</div><div class="sps">${c.s}</div></div></div>`:`<div class="spt">${esc(c.t)}</div><div class="sps">${c.s}</div>`}${c.img?"":`<div class="spb">${c.b}</div>`}</div>`).join("")}<div class="spd">${cards.map((_,i)=>`<i class="${i==spI?"on":""}"></i>`).join("")}</div></section>`}
setInterval(()=>{const cs=document.querySelectorAll(".bbsp .spc");if(!cs.length)return;spI=(spI+1)%cs.length;cs.forEach((c,i)=>c.classList.toggle("on",i==spI));document.querySelectorAll(".bbsp .spd i").forEach((d,i)=>d.classList.toggle("on",i==spI))},15e3);
/* Qualification flights: start times (Central) per season, from the schedule */
const FLIGHT_AT={F2:"2026-12-04T14:00:00-06:00",F6:"2026-12-04T18:00:00-06:00",S8:"2026-12-05T08:00:00-06:00",S12:"2026-12-05T12:00:00-06:00",S4:"2026-12-05T16:00:00-06:00",
  F6P:"2025-09-19T18:00:00-05:00",S9A:"2025-09-20T09:00:00-05:00",S1P:"2025-09-20T13:00:00-05:00",S5P:"2025-09-20T17:00:00-05:00"};
const FLIGHT_LEN=3.5*36e5;
function flights(){const codes=[...new Set(A.map(a=>a.tc))].filter(c=>TORD[c]!=null).sort((x,y)=>TORD[x]-TORD[y]);const now=Date.now();
  const fl=codes.map(c=>{const ids=A.filter(a=>a.tc==c&&!a.out).map(a=>a.id),scored=ids.filter(id=>league.scores[id]!=null).length,at=Date.parse(FLIGHT_AT[c]||"");
    return{c,label:SEASONS[season].times[c]||c,ids,scored,at,started:scored>0||(at&&now>=at)}});
  let live=-1;fl.forEach((f,i)=>{if(f.at&&now>=f.at&&now<f.at+FLIGHT_LEN)live=i});
  fl.forEach((f,i)=>{f.state=i==live?"live":(f.scored&&(i<live||live<0))||(f.at&&now>=f.at+FLIGHT_LEN&&f.scored)?"final":f.started?"final":"next"});
  return{fl,live}}
function leadersAfter(fl,k){const allowed=new Set(fl.slice(0,k+1).flatMap(f=>f.ids));const out={};
  for(const d of ORDER){const xs=A.filter(a=>a.d==d&&allowed.has(a.id)&&league.scores[a.id]!=null).sort((a,b)=>league.scores[b.id]-league.scores[a.id]||(league.xs[b.id]||0)-(league.xs[a.id]||0));out[d]=xs[0]||null}return out}
function bbQual(){const {fl,live}=flights();
  const cols=fl.map((f,i)=>{const L=f.state=="next"?null:leadersAfter(fl,i),prev=i>0&&fl[i-1].state!="next"?leadersAfter(fl,i-1):{};
    return`<div class="bbfc ${f.state}"><div class="bbfh"><b>After ${esc(f.label)}</b><span>${f.state=="live"?"Live":f.state=="final"?"Final":"Up next"}</span></div>${ORDER.map(d=>{const a=L&&L[d];
      return`<div class="bbfr"><i style="background:${TAGC[d]}"></i><span class="${a&&(!prev[d]||prev[d].id!=a.id)&&i>0?"nw":a&&i==0?"nw":""}">${a?esc(a.n):"–"}</span><b>${a?league.scores[a.id]:""}</b></div>`}).join("")}</div>`}).join("");
  let f=live>=0?fl[live]:null,title="On the line now",sub="";
  if(!f){const nx=fl.find(x=>x.state=="next");if(nx){f=nx;title="Up next";sub=`${esc(nx.label)} flight`}else{const last=[...fl].reverse().find(x=>x.scored);f=last;title=last?"Last flight":"On the line now";sub=last?`${esc(last.label)} flight · qualification complete`:""}}
  else sub=`${esc(f.label)} flight · live`;
  const rows=f?ORDER.map(d=>{const ids=f.ids.filter(id=>BY[id].d==d);if(!ids.length)return`<div class="bbl dim"><span class="tag t-${d}">${DSHORT[d]}</span><span>No ${DIV[d]} archers this flight</span></div>`;
    const sc2=ids.filter(id=>league.scores[id]!=null).sort((a,b)=>league.scores[b]-league.scores[a]||(league.xs[b]||0)-(league.xs[a]||0));const top=sc2[0];
    return`<div class="bbl"><span class="tag t-${d}">${DSHORT[d]}</span>${top?av(BY[top].n,"bbxs"):""}<span>${top?esc(BY[top].n):title=="Up next"?esc(ids.length+" archer"+(ids.length==1?"":"s")):"Waiting for scores"}</span><span class="bbrd">${top?"bale "+esc(BY[top].b)+" · ":""}${ids.length} shooting</span><b class="bbhp">${top?league.scores[top]:""}</b></div>`}).join(""):`<p class="bbmsg">Flight times will show here.</p>`;
  const sIdx=fl.map((x,i)=>x.state!="next"&&x.scored?i:-1).filter(i=>i>=0),li=sIdx.length?sIdx[sIdx.length-1]:-1;
  const LD=li>=0?leadersAfter(fl,li):null,PV=sIdx.length>1?leadersAfter(fl,sIdx[sIdx.length-2]):{};
  const lbox=LD?`<div class="bbsh2"><h3>Division leaders</h3><span class="lv">after ${esc(fl[li].label)}</span></div><p class="bbsub">Overall qualification leader in each division. <span class="bbnw">NEW</span> means they took the lead in the latest flight.</p>${ORDER.map(d=>{const a=LD[d];const nw=a&&sIdx.length>1&&(!PV[d]||PV[d].id!=a.id);
    return`<div class="bbl"><span class="tag t-${d}">${DSHORT[d]}</span><span>${a?esc(a.n):"–"}${nw?' <span class="bbnw">NEW</span>':""}</span><b class="bbhp">${a?league.scores[a.id]:""}</b></div>`}).join("")}`:"";
  if(LD&&f){const flTop=d=>{const ids=f.ids.filter(id=>BY[id].d==d&&league.scores[id]!=null).sort((a,b)=>league.scores[b]-league.scores[a]||(league.xs[b]||0)-(league.xs[a]||0));return ids[0]?BY[ids[0]]:null};
    const tbl=`<div class="bbsh2"><h3>Division leaders</h3><span class="lv">${sub}</span></div>
    <div class="bbdl bbdlh"><span></span><span>${title=="On the line now"?"Top this flight":"Top in "+esc(f.label)}</span><span>Overall leader</span></div>
    ${ORDER.map(d=>{const t=flTop(d),a=LD[d],nw=a&&sIdx.length>1&&(!PV[d]||PV[d].id!=a.id);
      return`<div class="bbdl"><span class="tag t-${d}">${DSHORT[d]}</span><span class="bbmu">${t?`${av(t.n,"bbxs")}<u>${esc(t.n)}</u><b>${league.scores[t.id]}</b>`:f.ids.some(id=>BY[id].d==d)?'<i class="mut">Waiting</i>':'<i class="mut">None shooting</i>'}</span><span class="bbmu">${a?`${av(a.n,"bbxs")}<u>${esc(a.n)}</u><b>${league.scores[a.id]}</b>${nw?' <span class="bbnw">NEW</span>':""}`:"–"}</span></div>`}).join("")}`;
    return{lbox:"",band:"",panel:tbl}}
  return{lbox:"",band:"",
    panel:`<div class="bbsh2"><h3>${title}</h3><span class="lv">${sub}</span></div><p class="bbsub">Top archer in each division${title=="Up next"?"":", live scores"}</p>${rows}`}}
/* ===== Player cards: Eyes on Score profile + past Ringer history + live status ===== */
const PROF={"randallchesnutt":{"s":"TX","t":"Texas Archery","y":"3 YRS","n":"Just having fun","h":"You name it"},"brianking":{"c":"Fort Collins","s":"CO","t":"RMS GEAR","y":"4 YRS","h":"Hunting","b":"Timberpoint","a":"Easton","r":"Shatterproof"},"donnyemitchell":{"c":"Midland","s":"TX","t":"Team Broadhead Barn","y":"1 YRS","n":"2x 4h 39m trad indoor. Deermans 3D 1st place Texas grand slam winner, 2x worlds 1st in trad, 7th at my 1st Asa tx state, 2nd in Pbaa club","h":"Hunting, Spending time with Family, I started shooting compound after my dad passed June2025.","b":"Prime Divide","a":"Altra Novum 246","r":"Stan Onnex","z":"Bee Stinger Premier Plus"},"christinemitchell":{"c":"Midland","s":"TX","t":"Team Broadhead Barn","y":"7 MOS","n":"3rd place at Crane 4-H indoor Archery Permian BasinFair & Expo, 1s at PBAA Women’s Compond, 6th at Texas State ASA, 1st in Abilene ASA Qualifer","h":"Hunting, Slinging arrows with my husband, making traditional bow strings, spending time with family, and fishing.","b":"Elite Emerse","a":"Victory HLR .204","r":"Trophy Ridge precise pro","z":"Affect and torque CBE hunting"},"griffinwitty":{"c":"College Station","s":"TX","t":"Texas A&M Target Archers","y":"7 YRS","n":"2025 Texas Ringer Champ, Texas Ringer Record Holder, Back-to-Back JOAD National Champion, #1 Nationally Ranked U21 Fixed Pin Mens, 4x USAT Archer","h":"Skiing, Guitar, Watersports, Wake Surfing","b":"Hoyt Concept X 40","a":"Easton X10 Parallel Pro 4mm","r":"TRUBall Ultimate Flex","z":"Conquest Control Freak"},"adamshackelford":{"c":"New Waverly","s":"TX","t":"Texas A&M","y":"6 YRS","n":"Reserve Grand - HLSR","h":"Gaming, Legos, archery, studying","b":"Mathews","a":"Black Eagle X Impact","r":"Carter","z":"Easton Contour"},"richardbolton":{"c":"Livingston","s":"TX","t":"Brazos county","y":"35 YRS","h":"Hunting, 3D tournament, indoor archery","b":"Vortex","a":"Easton SuperDrive 22","r":"Big Sky tab"},"paulbatchelder":{"c":"New Caney","s":"TX","y":"4 YRS","n":"I can find all my arrows after shooting","h":"Archery, Hunting, Fishing","b":"Timberpoint","a":"Black Eagle PS23 or Rocking H Design Wood Arrows","r":"Ginger Ninja","z":"I am the Stablilizer"},"leviharkey":{"c":"College Station","s":"TX","t":"TAMU Target Archers","y":"6 YRS","n":"USA Archery Collegiate All American","h":"Hunting & Fishing","b":"Mathews","a":"Black Eagle x-impact","r":"Stan","z":"Conquest"},"danalampman":{"c":"Bryan","s":"TX","t":"Brazos County Archery Club","y":"60 YRS","n":"2005 & 2006 ASA TEXAS STATE TRADITIONAL CHAMPION","h":"Hunting, fishing and Traditional Archery","a":"Carbon","r":"Glove"},"tylermcdaniel":{"c":"College Station","s":"TX","y":"<1 YR","h":"Gaming and reading","b":"Fleetwood Edge","a":"Easton Legacy","r":"MadeByLeather"},"taylorduhon":{"c":"College Station","s":"TX","y":"<1 YR","h":"Crochet, community theater, prop making, award winning cake decorator","b":"White Feather - Starling","a":"Victory VForce","r":"MadeOfLeather"},"jonstarks":{"c":"Louisville","s":"KY","t":"Junior Olympian Club if Louisville","y":"4 YRS","n":"3X National Champ, 2X USAA 3D Team Member, USAA Indoor Traditional National Record, 2025 Texas Ringer Runner-Up","h":"Archery and watching Ted Lasso with my beautiful wife","b":"Herwaybow","a":"Easton Legacy","r":"2 Trad Tabs"},"jacobgoff":{"c":"San Augustine","s":"TX","t":"SpiderX","y":"5 YRS","n":"Texas 4H Roundup Reserve Champion","h":"Archery, hunting, and fishing","b":"Darton (may change)","a":"Easton X10 Pro Tour","r":"Tru Ball Goat","z":"Conquest"},"curtisbelew":{"c":"Castroville","s":"TX","t":"Warrior Archery","y":"3 YRS","n":"2026 Warrior Games Gold medalist","b":"Elite","a":"Easton","r":"Scott STB-2","z":"Shrewd RevX"},"scooterfarber":{"c":"Plano","s":"TX","t":"Just trying to shoot straight","y":"2 YRS","n":"Keeping up with the Jones’s","h":"Grilling and shooting","b":"Uukha","a":"Warrior","r":"SafariTough"},"billdecker":{"c":"Bryan","s":"TX","y":"48 YRS","n":"TX Senior Games, 1-1st; 3-2nd; National Senior Games 6th","h":"Archery, Grandkids","b":"Horne or Bob Lee","a":"Gold Tip Velocity XT 60","r":"Black Widow Glove"},"justinrokohl":{"c":"Orange grove","s":"TX","t":"Darkhorse","y":"5 YRS","n":"State and USA winner","h":"Hunting","b":"Sauk trail","r":"Glove"},"paullemoine":{"c":"Port Neches","s":"TX","y":"45 YRS","n":"2026 3rd place Texas Senior Games, 2026 2nd place recurve open Tri States Trad Championship, 2026 Sherwood Archery Trad Champion","h":"Hunting, fishing, beekeeping, archery, woodworking, gardening","b":"Bob Lee","a":"Easton GT","r":"Omnivore tab"},"masontravelstead":{"c":"Azle","s":"TX","t":"Cinnamon Creek Ranch","y":"6 YRS","n":"Won Texas state Asa in 2025","h":"Archery","b":"Mathews title","a":"Black eagle","r":"Carter just because","z":"Shrewd"},"michaeldavenport":{"c":"Dahlgren","s":"IL","t":"3Under","y":"40 YRS","n":"IBO Champion, USA Archery Indoor record","h":"Hunting, Fishing, Brazilian Jiujitsu","b":"Twisted Ditch Bows","a":"Paul Jalon Elites","r":"Big Snow Fingertabs","z":"NADA Stabi"},"aidenmaloy":{"c":"Weatherford","s":"TX","t":"Spider X","y":"8 YRS","h":"Chess, hanging with friends","b":"Hoyt","a":"Zone","r":"Tru ball","z":"Bee stinger"},"marcellaurens":{"c":"Raleigh","s":"NC","t":"First Flight Archery","y":"7 YRS","n":"Old Man BB Pan American Field Champion 2023","h":"Photography","b":"Timberpoint Medusa","a":"Easton","r":"American Leather"},"johnblizzard":{"c":"Aubrey","s":"TX","t":"Cinnamon Creek Ranch","y":"2.5 YRS","n":"1st place in flight two in NFAA Indoor Nationals in Young Adult Male Freestyle","h":"Archery, bowhunting, fishing, and biking","b":"Mathews model: TRX 38g2","a":"Easton avance 4mm","r":"Truball hbc","z":"Easton small diameter"},"justinsperlazza":{"c":"Durham","s":"NC","t":"First Flight","y":"5 YRS","h":"3 kids","b":"Hoyt","a":"Easton Superdrive 23","r":"Yost"},"rayarquette":{"c":"Somerville Texas","s":"TX","y":"34 YRS","n":"Stalked and harvested a Black Bear with a recurve bow","h":"Archery and Fly Fishing","b":"DiRuzza's Custom Bows","a":"Sherwood Shafts or Easton Carbon Legacy","r":"Modified Yost"},"johnwinker":{"c":"Raleigh","s":"NC","t":"First Flight Archery","y":"20 YRS","n":"Indoor Nationals Finals 1st place","h":"Archery","b":"Hoyt","a":"Easton","r":"Yost","z":"Hoyt"},"kevinjensen":{"c":"Provo","s":"UT","t":"Timpanogos Archers","y":"50 YRS","n":"2026 Redding Champ, 2024 Indoor Nationals Senior High Qualifier, 2025 Redding 3rd Place","h":"Archery, Hunting, Fishing","b":"CD Archery","a":"Gold Tip Pierce Tour","r":"Yost","z":"Yost"},"alexgilliam":{"c":"Houston","s":"TX","t":"Texas A&M","y":"14 YRS","n":"2024 Olympic Trials Finalist, 2x Collegiate Champion","h":"Mario Kart; Hanging out with Ryan Booth","b":"Win and Win","a":"Easton X10","r":"Shibuya Apex Tab","z":"RamRods Vekton V2"},"ryanbooth":{"c":"Magnolia","s":"TX","t":"Texas A&M","y":"12 YRS","n":"3 world teams","h":"Knife sharpening and archery","b":"BowTech","a":"Easton","r":"Truball flex","z":"Conquest"},"chappost":{"c":"Pearland","s":"TX","t":"Texas A&M","y":"10 YRS","n":"2022 Aggie Invite Champion","h":"archery","b":"Gillo","a":"Pandarus","r":"Trubal Axcel Brady Ellison","z":"Ramrods"},"corbettpost":{"c":"Pearland","s":"TX","t":"X10","y":"8 YRS","n":"2024 Gator Cup medalist","h":"Archery/Hunting","b":"CD Riser","a":"McKinney","r":"Yost"},"davidday":{"c":"Dallas","s":"TX","t":"Golden Archers Academy","y":"4 YRS","n":"4 State Championships, 2 Sectional Championships, 2 National Championships","h":"Thinking about why my arrows go different places","b":"Wiawis","a":"Easton","r":"Jost","z":"Jost"},"jackkrengel":{"c":"College Station","s":"TX","t":"Texas A&M","y":"7 YRS","n":"Youth World Team Champion, 2x USAT, Multi-time National Champion","h":"Flying/Building Planes and Golfing","b":"Wiawis","a":"Pandarus CA320XT","r":"Shibuya Apex tab","z":"Axcel Acclaim Aero"},"piercemcadam":{"c":"Valencia","s":"CA","t":"TAMU Target Archers","y":"8 YRS","n":"2026 World Field Champion, 2023 Youth World Championships Team","h":"Golf, table tennis","b":"Wiawis","a":"Panderus CA-320XT","r":"Shibuya Apex","z":"Ramrods Vektor"},"samdornan":{"c":"Kelly","s":"WY","t":"Texas A&M Target Archers","y":"10 YRS","n":"3rd at Aggie Invite","h":"Fly Fishing","b":"Hoyt","a":"Easton Eclipses","r":"AAE","z":"Shrewd"},"coleware":{"c":"Centerville","s":"TX","t":"Spiderx","y":"6 YRS","h":"Hunting fishing and bowling","b":"BowTech","a":"Easton parallel pro","r":"Tribal HBC","z":"Dead eye or beestinger"},"lesleywinker":{"c":"Wendell","s":"NC","t":"First Flight Archery","y":"17 YRS","n":"Multiple Redding podiums","h":"Lifting heavy s#!+","b":"CD Archery","a":"Easton","r":"Yost"},"jeremywoodruff":{"c":"Houston","s":"TX","t":"TA","y":"21 YRS","h":"I work too much for hobbies…","b":"Mathews","a":"Easton/2712","r":"Ultraview","z":"Ramrods/Beast"},"alexblizzard":{"c":"Aubrey","s":"TX","t":"Cinnamon Creek Ranch","y":"2.5 YRS","n":"2nd In TFAA state Young Adult, Male, Freestyle","h":"Archery, Fishing, Mountain Biking, Photography","b":"PSE","a":"Easton, Superdrive Micro","r":"TruBall, Abyss Flex","z":"AAE, Denali"},"nailajuarez":{"c":"Leander","s":"TX","y":"1 YR","b":"Hoyt","a":"Easton","r":"Truball","z":"Shrewd"},"mikewynn":{"c":"Granbury","s":"TX","t":"Darton Archery / Legacy Archery DFW","y":"20 YRS","n":"I have almost won a couple of things","h":"Coaching archery and my daughters softball","b":"Darton","a":"Black Eagle","r":"I shoot a Stan","z":"Conquest"},"zacharysleigh":{"c":"Burleson","s":"TX","t":"Legacy Archery","y":"9 YRS","n":"2024 Texas ASA Known 50 Shooter Of The Year","h":"Riding my Harley, and shooting my bow!","b":"Darton","a":"Black Eagle PS27","r":"Tru ball GOAT","z":"Shrewd RevX"},"mattbowen":{"c":"Odessa","s":"TX","t":"Permian Basin Archers","y":"30 YRS","n":"Lifelong hunter, 2 years in competition","h":"All shooting sports, gun collecting, hunting, fishing","b":"Hoyt","a":"Altra Centrum 246","r":"Vintage Scott","z":"Hoyt 8” front bar"},"matthudson":{"c":"Okmulgee","s":"OK","y":"6 YRS","h":"Hunting","b":"Gillo","a":"Carbon express nano","r":"Bubba"},"juliejones":{"c":"Franklin","s":"TX","t":"Traditional Anarchy Coaching","y":"7 YRS","n":"2026 Texas Ringer Champion, 2026 USA 3D National Champion, 2026 3D World Championships","h":"Archery, art, and putting up with Cheyenne","b":"Bob Lee Bows","a":"Trad Tour","r":"Ginger Ninja","z":"Core strength"},"suziswanson":{"c":"Grasston","s":"MN","t":"Trad Tour","y":"11 YRS","n":"2025 USA Archery Longbow Women Champion-2026 3rd Place","h":"Blacksmithing","b":"TimberPoint Mercury","a":"Buckskinner, Sundries","r":"Garcia Primatives"},"spankybrooks":{"c":"Goddard","s":"KS","t":"Smokey valley Sports","y":"46 YRS","n":"7 national records in 2025","h":"Knife making","b":"CDWF","a":"Easton x7 eclipse","r":"Yost tab"},"sherrykessler":{"c":"Bruno","s":"MN","t":"Trad Tour","y":"11 YRS","n":"2026 & 2026 USA Archery National Silver Medalist for Women Longbow","h":"Blacksmith, Archery, Rendezvous","b":"TimberPoint Mecury","a":"BuckSkinner Sundries","r":"Glove"},"carterpearson":{"c":"Norman","s":"OK","t":"How 'Bout Dat Barebow","y":"3 YRS","n":"Silver Medalist 2026 NFAA Indoor Nationals, 2026 Oklahoma State Champion","h":"Photography, Ornithology, Video Games","b":"Hoyt GMX3","a":"Easton X10 Parallel Pro 4mm","r":"Bubba Tab"},"jewelblakey":{"c":"Shreveport","s":"LA","t":"Texas Archery/ SpiderX","y":"7 YRS","n":"2026 USA 3D Team, 2026 Arkansas, Louisiana and Texas State Champ","h":"Reading","b":"Mathews","a":"Victory","r":"TruBall","z":"Bee Stinger"},"landryblakey":{"c":"Shreveport","s":"LA","t":"Texas Archery/ SpiderX","y":"7 YRS","n":"Arkansas State Champ National Champion 2nd place S3DA Vegas","h":"Sewing","b":"Hoyt","a":"Easton","r":"Yost"},"belindahale":{"c":"Calvert","s":"TX","t":"Hale Longbow Specialists","n":"I hold a record or 2","h":"Chasing cats","b":"Timberpont","a":"Safari Tuff","r":"Yost"},"chasemanor":{"c":"Benton","s":"LA","t":"Hoot N Holler JOAD","y":"9 YRS","n":"USAT member,NFAA indoor national champion, Silver medalist US Archery outdoor nationals","h":"Archery, drones, Xbox","b":"Hoyt","a":"Easton","r":"TRU-ball","z":"Axcel"},"andylove":{"c":"Ocala","s":"FL","t":"Silver Springs Archery","y":"30+ YRS","n":"USA Archery indoor nations award, IBO 3-d awards","h":"Archery","b":"Timberpoint","a":"Goldtip Volocity Pro","r":"Yost"},"hectorleon":{"c":"Margate","s":"FL","t":"Fort Lauderdale Archers","y":"7 YRS","n":"2026 USA Archery Florida State Indoor Champion 2025 & 2026 NFAA Florida State Sectional Indoor Silver Medalist 2026 NFAA SE Sectional Bronze Medalist","h":"Dancing, Shooting pool & making my archery friends laugh while at mid draw.","b":"Hoyt Xceed (original)","a":"Black Eagle PS23","r":"Yost","z":"Dont need em"},"vivianwong":{"c":"Houston","s":"TX","t":"Houston Archery Lessons and JOAD","y":"1.5 YRS","n":"2 national records","h":"Crochet, reading","b":"wiawis","a":"A/C/E","r":"Fivics","z":"wiawis"},"earlebateman":{"c":"Canyon Lake","s":"TX","t":"Bateman","y":"61 YRS","n":"Texas Hall of Fame 2016 NFAA Bearbow federation hall of fame.","h":"Archery, wake surfing, hunting","b":"Sky","a":"Easton aluminum X7","r":"Bateman .Bubba Tab 4","z":"tungsten weights"},"nathanschoeneberg":{"c":"Lousie","s":"TX","t":"West Houston Archery","y":"4 YRS","n":"HLSR Grand Champion (2 years), TSAA Archer of the year (3years), Outdoor National Record Holder","h":"Archery, Robotics"},"elliebooth":{"c":"Magnolia","s":"TX","t":"SPIDERx","y":"4 YRS","n":"2026 S3DA National Champion, 2025 HLSR Grand Champion, 2024 Texas Ringer champion","h":"Painting","b":"WiaWis","a":"Easton","r":"Fivic","z":"RamRods"},"molliemcdonald":{"c":"Magnolia","s":"TX","t":"Texas Archery","y":"3 YRS","n":"Love to travel","h":"Decorating","b":"Gillio","a":"Easton","r":"bubba"},"stephenbonds":{"c":"Alexandria","s":"LA","t":"Team SOI","y":"2 YRS","n":"2026 LFAA State 3D Open Champion, Top 10 ASA SOY","h":"Family, Archery and Hunting","b":"Mathews","a":"Gold Tip Pierce","r":"Stan SX4 Brass","z":"Bee Stinger MicroHex"},"jasongilliland":{"c":"Canton","s":"TX","y":"4 YRS","n":"3rd Texas ASA state championship","h":"Archery","b":"Bowtech","a":"Victory VAP Target Elite","r":"Truball HT","z":"Bee stinger"},"jessicagilliland":{"c":"Canton","s":"TX","t":"Team SpiderX","y":"4 YRS","n":"2025 Arklatex SOTY","h":"Archery","b":"Bear","a":"Gold tip"},"johnsligh":{"c":"Ocala","s":"FL","h":"Archery","b":"Timberpoint","a":"Easton SuperDrive","r":"Bicaster"},"jeremiahjones":{"c":"Oronogo","s":"MO","y":"15 YRS","n":"2023 vegas barebow champ, 2025 outdoor Target nationals open champ 2025 texas ringer champ","h":"Fishing","b":"Hoyt","a":"CarbonExpress","r":"Aae tradtab","z":"Ramrods"},"terratimmerman":{"c":"Bryan","s":"TX","t":"ZBros Archery","y":"14 YRS","n":"2025 ASA Shooter of the Year Runner-Up","h":"Archery, Gardening, Canning, Cooking","b":"Mathews","a":"Black Eagle PS 23","r":"Stan Onnyx","z":"Bowfinger"},"nathanshaw":{"c":"Springfield","s":"MO","n":"Always the bridesmaid, never the bride","h":"Just about anything outside","b":"Hoyt","a":"Easton ACE","r":"Yost","z":"Hoyt barebow weight"},"williamluo":{"c":"Allen","s":"TX","t":"Cool bean","y":"5 YRS","n":"TX outdoor 2nd place","h":"Pistol","b":"W&W","a":"Easton","r":"Yost","z":"yost"},"steveholbert":{"c":"Kingwood","s":"TX","t":"Back Yard Archery","y":"6 YRS","n":"3 time TFAA State Champ 60-69, 50m outdoor National Record holder compound Para 60+","h":"Archery","b":"Fusion F35","a":"Black Eagle PS23 or Black Eagle X-Impact","r":"TruBall EXecute V2","z":"Bernie's Control Freak Falcon Featherlight"},"danweiss":{"c":"Fort Collins","s":"CO","y":"8 YRS","h":"Archery","b":"Hoyt","a":"Victory","r":"Bicaster"},"jessierhodes":{"c":"Bulverde","s":"TX","t":"Arrow Minded Outdoors","y":"5 YRS","n":"3rd TSAA State Outdoor 2026, 1st TFAA State 3D 2025, 1st TFAA State Field 2024 (BHFS)","h":"Watching insignificant sports on ESPN The Ocho","b":"CD Archery","a":"Easton","r":"Yost/Jager","z":"Yost"},"philipbarnes":{"c":"Bryan","s":"TX","t":"Trad Tour","y":"3 YRS","n":"Won Games of Texas 2026 Barebow","h":"Civil War Reenacting","b":"Trad Tour","a":"Esston","r":"Homemade"},"chrisbarden":{"c":"Friendswood","s":"TX","t":"Backyard Archery","y":"3 YRS","n":"#1 BBR in Texas, '26 State Champ Indoor and Field","h":"Working to pay for Archery","b":"Hoyt","a":"Victory 3DHV","r":"Yost Finger Tab","z":"Kaminski Barebow Weight"},"genecross":{"c":"Charleston","s":"AR","y":"4 YRS","h":"Archery hunting and fishing","b":"Warren Prewitt Vortex long bow","a":"Easton superdrive 23","r":"Self made finger tab"},"rileychildress":{"c":"Conroe","s":"TX","t":"Team SpiderX","y":"2 YRS","n":"Vegas Shoot; Indoor Nationals","h":"Reading, Archery","b":"Gillo","a":"Super cub1020","r":"Yost archery brass"},"jenniferchildress":{"c":"Willis","s":"TX","t":"SpiderX","y":"1.5 YRS","n":"Vegas Shoot","h":"Archery","b":"Gillo","a":"Easton Avance Sport","r":"Fingertab"},"angelama":{"c":"Houston","s":"TX","t":"Houston Archery Lessons & Range","y":"6 YRS","n":"2026 TSAA Indoor State Champion, 2026 NFAA Indoor Southern Sectionals Champion","h":"painting, crochet, pottery, origami","b":"Hoyt","a":"Easton A/C/E","r":"Fivics Saker 3","z":"Wiawis ACS-EL"},"joshuapoindexter":{"c":"Lafayette","s":"LA","t":"Bayou Bowmen Archery Club","y":"5 YRS","n":"2 years LFAA and Bayou Bowmen Shooter of the year. Multiple state records.","h":"Guitars, fishing, hunting, archery","b":"Mathews","a":"Easton X10 Parallel Pro","r":"Stan","z":"Shrewd and Quatro"},"scottysegura":{"c":"New Iberia","s":"LA","t":"Bayou Bowmen Archery Club","y":"7 YRS","h":"Archery, hunting, fishing","b":"Bowtech","a":"Gold Tip Ultralight Pros","r":"UV Button 2","z":"Beestinger Premier"},"amybooth":{"c":"Magnolia","s":"TX","t":"Team SPIDERx","y":"3 YRS","n":"It’s my Range :)","h":"Learning","b":"Gillio","a":"Easton x7","r":"Bubba"},"skjentsch":{"c":"College Station, TX","s":"TX","t":"TAMU Target Archers","y":"12 YRS","n":"2025 & 2026 USAT member, 2x collegiate national champion - 2024, 2026","h":"running/walks outside, spending time with family, photography"},"rayveuleman":{"c":"Florien","s":"LA","t":"Bow'd Up Archery","y":"34 YRS","n":"Minden ASA Senior Known Pro Shoot off","h":"Archery, Hunting, and Working out","b":"Hoyt","a":"Altra and Gold Tip","r":"Tru Ball Goat","z":"Conquest Pro 625"},"kevinfontenot":{"c":"Sugar Land","s":"TX","t":"X10","y":"1.5 YRS","n":"Won division at Aggie Invitational","h":"Archery","b":"Hoyt","a":"Black Eagle","r":"Like Mike 2","z":"Ram Rod"},"michaelveitch":{"c":"Port Arthur","s":"TX","t":"Golden Triangle Bowhunters","y":"60 YRS","h":"Hunting and fishing","b":"Sauk Trail Ascend 2","a":"Easton Superdrive 23s","r":"Bicaster / Brass tab"},"tomcalpouzos":{"c":"The Woodlands","s":"TX","y":"2 YRS","n":"Survived the 2025/26 Indoor season.","h":"Archery, photography, puzzles","b":"Win&Win","a":"Victory/VAP","r":"Bicaster"},"jerrylambert":{"c":"Opelousas","s":"LA","y":"36 YRS","n":"1996 IBO Louisiana State Champion Recurve Unaided","h":"Archery and Hunting","b":"Sauk Trail Archery","a":"Easton X7 Eclipse 2114","r":"Tab"},"jordansullivan":{"c":"Branch","s":"AR","y":"2 YRS","h":"Road hunting","b":"Vortex","a":"Wood","r":"Yost"},"marceyhouse":{"c":"Goldthwaite","s":"TX","t":"Legacy Archery DFW","y":"11 YRS","n":"4x Shooter of the year in 2026 (TFAA Indoor, TSAA, TxASA & TFAA Outdoor)","h":"Hunting and hanging out with my Service dog Teddy","b":"Bowtech","a":"Victory V-Tac 23s","r":"STAN SoleX","z":"WickSticks"},"joelbonner":{"c":"Huntsville","s":"TX","t":"Team SpiderX","y":"7 YRS","n":"National Champion, Texas State runner up, Aggie Invite runner up, 2026 Texas Ringer Next Gen runner up.","h":"Driving my mustang, cooking, drawing, history","b":"Mathews","a":"Victory vaps 400s","r":"Onnex resistance release","z":"Bowfinger stabilizers"},"craigcato":{"c":"The Woodlands","s":"TX","t":"Saddle Eiver Range","y":"10 YRS","n":"TFAA State Outdoor Record for Hunter and Field Round","h":"Archery, Hunting, Fishing","b":"PSE","a":"Black Eagle PS27","r":"Scott S2","z":"Conquest"},"venugopalkunnavakkam":{"c":"College Station","s":"TX","t":"Texas A&M","y":"8 YRS","n":"2x National record Holder, World University Games team member","h":"Cooking, sleeping, Watching the Aggies go 8-4","b":"MK","a":"Haven’t decided yet","r":"Shibuya","z":"Shibuya"},"chrismonaco":{"c":"Redondo Beach","s":"CA","t":"Let Go Life Archery","y":"2 YRS","n":"Gold Medal California State Games 2026. First Place Anteater Cup 2026. Last Place Socal Showdown 2025.","h":"Thinking about archery.","b":"Mykan","a":"Pandarus XT","r":"Yost","z":"Bow Arm"},"sarahphillips":{"c":"Spring","s":"TX","y":"5 YRS","n":"I’ve shot a deer…","h":"All grandma hobbies","b":"Matthew’s","a":"Easton/axis","r":"Ultraview UV thumb","z":"Beestinger"},"norelismedina":{"c":"Richardson","s":"TX","t":"Golden Archers Academy","y":"1.5 YRS","n":"Top 8 finish in USA Archery Target Nationals, 2nd Place TSAA State Indoor Championship","h":"Archery, Genealogy","b":"Win&Win","a":"Easton Parallel X10","r":"Yost"},"tylertoomer":{"c":"Bryan","s":"TX","y":"4 YRS","h":"Hunting","b":"Hoyt","a":"Victory","r":"Stan","z":"Quattro/Podium"},"willwallace":{"c":"Houston","s":"TX","t":"Bowtech","y":"2 YRS","h":"Archery, Golf","b":"Bowtech","a":"Gold Tip XXX","r":"Truball Goat","z":"Easton Halcyon"},"cheyennemcbride":{"c":"Wichita Falls","s":"TX","t":"Almost Lethal","y":"6 YRS","n":"Beat Julie Jones at a 4H tournament.","h":"Fishing,","b":"Hoyt","a":"Carbon Express Maxima Recurve RZ","r":"Bubba Tab"},"connorgoehring":{"c":"Victoria","s":"TX","t":"Team SpiderX","y":"12 YRS","n":"Grand Champion HLSR, U15 USAT Team,","h":"Fishing and Bowhunting","b":"Mathews","a":"Easton","r":"B3 Ranger","z":"AAE Skyline"},"rogerarmendariz":{"c":"Laredo","s":"TX","y":"16 YRS","n":"IBO podiums","h":"3D competition, and hunting.","b":"A&H","a":"What ever is good.","r":"Rick Barbee tabs","z":"Left arm."},"aarondominey":{"c":"Fort Worth","s":"TX","t":"Legacy Archery","y":"8 YRS","n":"2025 Texas 330 Champion/2025 K50 SOY/2026 TFAA State 3D Champion","h":"Hunting / Video games","b":"Darton","a":"Black Eagle Revelation","r":"Carter Quickie","z":"Conquest Smacdown"},"khadijahelabid":{"c":"Magnolia","s":"TX","t":"Spider X","y":"2 YRS","n":"HLSR Top Archer, 1st place HLSR Target","h":"Story design, baking with butter, milk, flour, sugar...","b":"BowTech","a":"Victory Vaps","r":"Truball hinge","z":"Conquest Smacdown"},"hasanelabid":{"c":"Magnolia","s":"TX","t":"Spider X","y":"1 YR","n":"1st in: HLSR twice, Junior Ringer twice, USAT Ranking","h":"lego design, asserting dominance, finding chaos emeralds","b":"BowTech","a":"Easton X10","r":"truball hinge","z":"conquest smacdown"},"caelanshanklin":{"c":"College Station","s":"TX","t":"SpiderX","y":"8 YRS","n":"world record, 3 national records, Vegas","h":"Legos, Robotics guru, Chess, hiking","b":"WiaWis","a":"Carbon Express","r":"Axcel","z":"Shrewd"},"sawyersullivan":{"c":"Bryan","s":"TX","t":"Texas a&m","y":"10 YRS","h":"Hunting and Fishing","b":"Mathews","a":"Easton","r":"Truball hbc","z":"Ram rods"},"richardhall":{"c":"Marble Falls","s":"TX","t":"Trad tour","y":"6 YRS","n":"Texas state champion x4, Sherwoo Forrest faire season champion x2","h":"Waterskiing, golf","b":"Hoyt","a":"Trad tour","r":"Yost"},"andresmolinamaturino":{"c":"San Antonio","s":"TX","t":"Warrior Archery","y":"9 MOS","h":"Reading Books","b":"Galaxy Archery House","a":"Galaxy Aspire","r":"Avalon Classic Barebow Tab with Prime Leather"},"gregchenoweth":{"c":"Belton","s":"TX","y":"30 YRS","h":"Reading","b":"Mathews Title 40","a":"Altra Phantom 350","r":"TruBall Ultimate Flex 3 finger","z":"Shrewd S2, 32\" front, twin 14\" rear."},"juliancastruita":{"c":"Midland","s":"TX","y":"6 YRS","n":"Won at Texas Asa state in 2025 for known 45 class. That was my first year ever shooting asa.","h":"No time for hobbies. It’s all about archery!!","b":"Mathews ARC 34","a":"Easton Axis","r":"Truball Ridge Point Pro","z":"AAE"},"carsonkrahe":{"c":"College Station","s":"TX","t":"Texas A&M","y":"8 YRS","n":"World Cup 2025 Silver, Lancaster Classic Silver, 2025 Collegiate Women's Compound Champion","h":"Reading, art, gaming","b":"Hoyt","a":"Carbon Express Nano Pro RZ","r":"Tru ball Aileron","z":"Axcel CarboFlax Acclaim 550"},"madelynyi":{"c":"Houston","s":"TX","t":"HALR","y":"9 YRS","n":"2026 U18 USAT, 2026 PanAm Youth Champion, 2026 Vegas Young Adult Champion","h":"Reading","b":"Wiawis","a":"Easton x10","r":"Fivics","z":"Ramrods"},"josiahherrington":{"c":"Newton","s":"TX","t":"Team SpiderX","y":"3 YRS","n":"Tallest Archer longest draw length","h":"Archery, Hunting Fishing","b":"Matthews","a":"PS 23","r":"Scott Pursuit","z":"Conquest .747 front and Shrewd Back"},"stephenogden":{"c":"Bryan","s":"TX","y":"1 YR","n":"Target","h":"Archery beer","b":"Matthews","a":"Easton 500s","r":"Stan","z":"Stinger"},"catalinagnoriega":{"c":"College Station","s":"TX","t":"Texas A&M","y":"11 YRS","n":"Collegiate Nationals 2x Mixed Team Gold Medalist","h":"Baking and Reading","b":"WiaWis","a":"Easton","r":"AAE","z":"RamRods"}};
const RHIST={"G":["freestyle compound under 15 (14yrs old or younger) ","Freestyle Compound 17U Open","Freestyle Compound Adult Open","Recurve Adult Open","Barebow Adult Open","Trad Adult Open","Recurve 17U Open","Barebow 17U Open","Bowhunter 17U Open","Bowhunter Adult Open","bowhunter freestyle adult ","Bowhunter Freestyle Adult Open","recurve under 15 (14yrs old or younger) ","Recurve 13U Open","Freestyle Compound 13U Open","Barebow 13U Open","barebow adult ","freestyle compound adult ","freestyle compound under 21 (20yrs old or youger) ","TRAD Adult Open"],"c":{"adamshackelford":[[0,0,305,7,11,60,[]],[1,1,367,10,24,60,[]],[2,1,364,10,17,60,[["R16",0,"Khloe Noelke",7,95,100]]],[3,2,391,12,22,60,[["R16",0,"Annabelle Moore",4,101,104]]],[4,1,397,6,19,60,[["QF",0,"Case Scott",3,92,104]]]],"aidenmaloy":[[5,1,366,13,24,60,[]]],"alexgilliam":[[3,3,369,4,17,60,[["R16",1,"Taylor Vader",13,92,71],["QF",1,"Pierce McAdam",5,90,87],["SF",1,"Ethan Chan",1,95,87],["F",0,"Trenton Cowles",2,90,91]]]],"amybooth":[[3,4,228,39,41,60,[]]],"andylove":[[3,5,287,6,34,60,[["R16",0,"Richard Bolton",11,68,69]]]],"angelama":[[3,3,273,16,17,60,[["R16",0,"Ethan Chan",1,71,97]]]],"belindahale":[[3,5,260,13,34,60,[["R16",0,"John Sligh",4,61,72]]]],"caelanshanklin":[[2,3,373,1,6,60,[["QF",1,"tri ngo",5,0,71],["SF",1,"tri ngo",5,102,74],["F",1,"Venugopal Kunnavakkam",2,90,83]]],[3,3,343,7,17,60,[["R16",1,"Micah Xie",10,87,80],["QF",0,"Trenton Cowles",2,90,94]]],[4,6,355,3,12,60,[["QF",1,"Shailesh Satewar",6,85,77],["SF",0,"Daniel Kim",2,87,91],["F",1,"Madeleine Dodson",4,86,72]]]],"carsonkrahe":[[1,2,390,8,29,60,[]],[2,2,387,7,16,60,[["R16",1,"Colby Scott",10,98,93],["QF",1,"Colton Converse",2,102,98],["SF",1,"Ellensohn Chris",3,102,101],["F",1,"Ryan Booth",1,103,92]]],[3,2,397,9,22,60,[["R16",1,"Bryce Talley",8,102,95],["QF",0,"Sawyer Sullivan",1,99,105]]]],"carterpearson":[[3,4,257,28,41,60,[]],[5,7,230,7,10,60,[["QF",1,"Dean Rosas",2,59,57],["SF",0,"Isabel Sladaritz",3,61,64],["F",1,"Austin Smith",5,57,54]]]],"chasemanor":[[2,8,338,1,3,60,[["SF",1,"Joel Bonner",3,0,67],["F",0,"Trustin Nelson",2,81,82]]],[3,9,366,5,13,60,[["R16",1,"Craig Jameson",8,93,84],["QF",1,"James Brown",4,98,93],["SF",0,"Griffin Witty",1,97,98],["F",1,"Aaron Roberts",3,94,94]]]],"cheyennemcbride":[[2,4,318,1,26,60,[["R16",0,"Tom Ramsbacher",16,66,67]]],[3,4,285,19,41,60,[]]],"chrisbarden":[[3,4,288,16,41,60,[["R16",0,"Jeremiah Jones",1,80,85]]]],"coleware":[[2,1,395,3,17,60,[["R16",1,"Joseph Burke",14,100,81],["QF",1,"Dax Algueseva",6,99,96],["SF",0,"Levi Harkey",2,93,99],["F",0,"Cash Moffett",1,90,91]]],[4,1,404,1,19,60,[["QF",1,"Weldon Bowers",8,100,96],["SF",0,"Julia Cook",4,96,97],["F",1,"Connor Goehring",2,105,100]]],[5,1,414,1,24,60,[["QF",1,"Jacob Goff",8,98,88],["SF",1,"Connor Goehring",4,102,95],["F",0,"Nash Thompson",7,103,105]]]],"connorgoehring":[[1,1,334,15,24,60,[]],[2,1,383,5,17,60,[["R16",1,"Chase McBroom",12,95,86],["QF",0,"Case Scott",4,94,95]]],[3,2,407,4,22,60,[["R16",0,"Bryan Padgett",13,96,99]]],[4,1,404,2,19,60,[["QF",1,"Nolan Hogan",7,99,97],["SF",0,"Case Scott",3,99,104],["F",0,"Cole Ware",1,100,105]]],[5,1,391,4,24,60,[["QF",1,"Weldon Bowers",5,99,95],["SF",0,"Cole Ware",1,95,102],["F",0,"Remington Whitehead",3,94,98]]]],"craigcato":[[0,10,386,3,10,60,[]],[1,11,361,3,10,60,[]],[3,9,381,2,13,60,[["QF",0,"Lilly Dillon",7,89,90]]]],"curtisbelew":[[3,2,371,15,22,60,[["R16",0,"Ryan Thomas",2,93,101]]]],"davidday":[[2,4,271,14,26,60,[["R16",0,"Nicholas Way",3,65,77]]],[3,4,280,20,41,60,[]]],"elliebooth":[[0,12,212,9,10,60,[]],[1,6,272,7,9,60,[]],[2,13,302,2,9,60,[["QF",1,"Nicole Simon",7,72,66],["SF",1,"Isaak Atkins",3,75,68],["F",1,"Micah Xie",1,75,70]]],[3,3,307,12,17,60,[["R16",0,"Pierce McAdam",5,85,87]]],[4,6,281,9,12,60,[]],[5,6,338,3,10,60,[["QF",0,"Mika Takagi",6,81,82]]]],"genecross":[[3,5,295,1,34,60,[["R16",1,"Dave Riggle",16,66,65],["QF",0,"Julie Jones",8,71,83]]]],"griffinwitty":[[3,9,395,1,13,60,[["R16",1,"Jason Gilliland",9,0,89],["QF",1,"Jason Gilliland",9,98,91],["SF",1,"Chase Manor",5,98,97],["F",1,"Lilly Dillon",7,99,88]]]],"hasanelabid":[[4,8,363,1,5,60,[["QF",1,"Andrew Hebert",5,0,78],["SF",1,"Joel Bonner",4,90,79],["F",1,"Lilly Dillon",2,94,82]]],[5,8,395,1,13,60,[["QF",1,"Griffin Retano",8,95,87],["SF",1,"Ava Lowe",5,95,90],["F",1,"Joel Bonner",2,99,87]]]],"jackkrengel":[[3,3,370,3,17,60,[["R16",1,"Sarah Hwang",14,89,79],["QF",0,"Catalina GNoriega",11,88,96]]]],"jacobgoff":[[2,14,320,3,3,60,[["SF",1,"Nash Thompson",1,75,0],["F",0,"Nash Thompson",1,83,92]]],[3,2,357,17,22,60,[]],[4,1,350,16,19,60,[]],[5,1,383,8,24,60,[["QF",0,"Cole Ware",1,88,98]]]],"jasongilliland":[[3,9,351,9,13,60,[["R16",1,"Griffin Witty",1,89,0],["QF",0,"Griffin Witty",1,91,98]]]],"jeremiahjones":[[3,4,325,1,41,60,[["R16",1,"Chris Barden",16,85,80],["QF",1,"Justin Sperlazza",9,83,76],["SF",1,"Nathan Schoeneberg",12,76,70],["F",1,"Zack Bisinger",3,80,75]]]],"jeremywoodruff":[[1,2,378,15,29,60,[]]],"jessicagilliland":[[3,5,246,20,34,60,[]]],"jewelblakey":[[2,1,351,13,17,60,[["R16",0,"Case Scott",4,88,101]]],[3,2,387,14,22,60,[["R16",0,"Julia Cook",3,94,99]]],[4,1,378,12,19,60,[]],[5,1,364,16,24,60,[]]],"joelbonner":[[2,8,309,3,3,60,[["SF",0,"Chase Manor",1,67,0]]],[4,8,303,4,5,60,[["QF",1,"Ava Hatchell",3,84,0],["SF",0,"Hasan El-Abid",1,79,90],["F",0,"Ava Hatchell",3,78,78]]],[5,8,383,2,13,60,[["QF",1,"Tucker Chiles",7,95,81],["SF",1,"Hagen Sleeper",3,98,94],["F",0,"Hasan El-Abid",1,87,99]]]],"johnsligh":[[3,5,292,4,34,60,[["R16",1,"Belinda Hale",13,72,61],["QF",1,"Clifton Montgomery",5,71,64],["SF",0,"Julie Jones",8,66,71],["F",1,"Mike Ellis",14,62,61]]]],"johnwinker":[[2,4,315,2,26,60,[["R16",1,"Sarah Kate [SK] Jentsch",14,70,68],["QF",0,"Lee Wilkins",7,74,78]]],[3,4,316,5,41,60,[["R16",0,"Nathan Schoeneberg",12,72,73]]]],"jonstarks":[[3,5,294,2,34,60,[["R16",1,"Marcus williamson",15,78,62],["QF",1,"Matthew Epp",7,77,71],["SF",1,"Mike Ellis",14,70,58],["F",0,"Julie Jones",8,66,69]]]],"josiahherrington":[[4,1,322,19,19,60,[]],[5,1,346,19,24,60,[]]],"juliejones":[[3,5,284,8,34,60,[["R16",1,"Stacey Carmichael",9,68,66],["QF",1,"Gene Cross",1,83,71],["SF",1,"John Sligh",4,71,66],["F",1,"Jon Starks",2,69,66]]]],"justinsperlazza":[[2,4,302,5,26,60,[["R16",1,"Darren Morse",12,84,67],["QF",0,"Spanky Brooks",4,75,77]]],[3,4,305,9,41,60,[["R16",1,"Lee Wilkins",8,75,74],["QF",0,"Jeremiah Jones",1,76,83]]]],"khadijahelabid":[[4,14,338,3,6,60,[]],[5,1,390,6,24,60,[["QF",0,"Remington Whitehead",3,91,93]]]],"landryblakey":[[2,15,68,3,3,60,[["SF",1,"Dean Rosas",1,57,0],["F",0,"Dean Rosas",1,48,65]]],[3,4,206,40,41,60,[]],[4,15,184,6,10,60,[]],[5,15,162,5,7,60,[["QF",1,"Andrew Meglasson",1,42,0],["SF",0,"Andrew Meglasson",1,45,69],["F",0,"Laura Schoeneberg",3,37,62]]]],"leviharkey":[[1,1,382,4,24,60,[]],[2,1,398,2,17,60,[["R16",1,"Cody johnson",15,101,91],["QF",1,"Khloe Noelke",7,99,94],["SF",1,"Cole Ware",3,99,93],["F",1,"Case Scott",4,104,92]]]],"madelynyi":[[0,12,301,1,10,60,[]],[1,6,328,3,9,60,[]],[4,6,347,5,12,60,[["QF",0,"Madeleine Dodson",4,82,85]]],[5,6,351,2,10,60,[["QF",1,"CJ Hood",7,92,76],["SF",1,"Mika Takagi",6,86,80],["F",0,"Vivian Wong",1,83,87]]]],"marcellaurens":[[2,4,297,6,26,60,[["R16",0,"Sanjeh Lok",11,72,73]]]],"marceyhouse":[[3,9,344,10,13,60,[["R16",0,"Lilly Dillon",7,88,90]]]],"michaeldavenport":[[3,5,292,3,34,60,[["R16",0,"Mike Ellis",14,66,74]]]],"molliemcdonald":[[2,4,240,25,26,60,[]],[3,4,230,38,41,60,[]]],"nathanschoeneberg":[[3,4,290,12,41,60,[["R16",1,"John Winker",5,73,72],["QF",1,"Matthew Yacca",4,73,71],["SF",0,"Jeremiah Jones",1,70,76],["F",1,"Marcus Cooley",15,70,63]]],[4,7,295,1,9,60,[["QF",1,"Chase Gilliland",8,72,51],["SF",0,"Tj Kole",5,69,77],["F",1,"Charli Long",2,73,63]]],[5,7,284,1,10,60,[["QF",1,"Jacob Craig",8,73,57],["SF",1,"Austin Smith",5,72,69],["F",0,"Isabel Sladaritz",3,69,71]]]],"philipbarnes":[[3,5,186,29,34,60,[]]],"piercemcadam":[[3,3,352,5,17,60,[["R16",1,"Ellie Booth",12,87,85],["QF",0,"Alex Gilliam",4,87,90]]]],"rayveuleman":[[2,2,394,5,16,60,[["R16",1,"Kat Stiegel",12,93,88],["QF",1,"Brannan Woelfel",4,97,95],["SF",0,"Ryan Booth",1,98,100],["F",0,"Ellensohn Chris",3,99,102]]]],"richardbolton":[[3,5,264,11,34,60,[["R16",1,"Andy Love",6,69,68],["QF",0,"Mike Ellis",14,62,66]]]],"richardhall":[[0,16,269,3,6,60,[]],[1,4,279,4,14,60,[]],[2,4,277,13,26,60,[["R16",0,"Spanky Brooks",4,68,77]]],[3,4,285,18,41,60,[]]],"rileychildress":[[5,7,201,9,10,60,[]]],"ryanbooth":[[0,17,404,2,18,60,[]],[0,18,401,1,5,60,[]],[1,2,381,12,29,60,[]],[2,2,410,1,16,60,[["R16",1,"BIlly Barber",16,103,31],["QF",1,"Josh Carter",9,100,95],["SF",1,"Ray Veuleman",5,100,98],["F",0,"Carson Krahe",7,92,103]]],[3,2,405,6,22,60,[["R16",1,"Josh Carter",11,101,101],["QF",0,"Julia Cook",3,99,99]]]],"samdornan":[[3,3,331,8,17,60,[["R16",1,"Madeleine Dodson",9,86,83],["QF",0,"Ethan Chan",1,75,88]]]],"sawyersullivan":[[3,2,415,1,22,60,[["R16",1,"Kirk Menard",16,105,94],["QF",1,"Carson Krahe",9,105,99],["SF",0,"Annabelle Moore",4,102,104],["F",0,"Julia Cook",3,101,102]]]],"scooterfarber":[[3,4,248,32,41,60,[]]],"sherrykessler":[[1,19,241,3,12,60,[]],[2,19,241,11,29,60,[["R16",1,"Suzi Swanson",6,73,62],["QF",0,"Stacey Carmichael",3,66,71]]],[3,5,251,17,34,60,[]]],"spankybrooks":[[2,4,314,4,26,60,[["R16",1,"Richard Hall",13,77,68],["QF",1,"Justin Sperlazza",5,77,75],["SF",1,"Johana Czako",8,74,67],["F",0,"Nicholas Way",3,78,79]]],[3,4,314,6,41,60,[["R16",1,"Bubba bateman",11,78,68],["QF",0,"Zack Bisinger",3,68,76]]]],"steveholbert":[[1,2,357,19,29,60,[]],[2,2,378,11,16,60,[["R16",0,"Bryan Padgett",6,94,94]]],[3,2,346,18,22,60,[]]],"suziswanson":[[1,19,219,9,12,60,[]],[2,19,252,6,29,60,[["R16",0,"Sherry Kessler",11,62,73]]]],"terratimmerman":[[3,9,322,11,13,60,[["R16",0,"Dennis Chen",6,83,90]]]],"tomcalpouzos":[[3,4,235,36,41,60,[]]],"venugopalkunnavakkam":[[2,3,369,2,6,60,[["QF",1,"Haydee Diaz",6,0,68],["SF",1,"Matthew Requa",3,93,85],["F",0,"Caelan Shanklin",1,83,90]]],[3,4,290,13,41,60,[["R16",0,"Matthew Yacca",4,72,79]]]],"vivianwong":[[4,13,278,3,5,60,[]],[5,6,371,1,10,60,[["QF",1,"Elyse Chan",8,87,74],["SF",1,"Jia Sanjana",4,91,82],["F",1,"Madelyn Yi",2,87,83]]]],"earlebateman":[[3,4,292,11,41,60,[["R16",0,"Spanky Brooks",6,68,78]]]],"skjentsch":[[2,4,271,14,26,60,[["R16",0,"john winker",2,68,70]]],[3,4,264,27,41,60,[]]],"paulbatchelder":[[3,5,251,18,34,60,[]]],"catalinagnoriega":[[3,3,313,11,17,60,[["R16",1,"Abby Kippes",6,99,86],["QF",1,"Jack Krengel",3,96,88],["SF",0,"Trenton Cowles",2,96,97],["F",0,"Ethan Chan",1,89,97]]]]}};
const RH_EV=["First Ringer","2023 Ringer","2024 Ringer","2025 Ringer","2025 Next Gen","2026 Next Gen"];
const profOf=a=>a&&PROF[nameKey(a.n)]||null;
const histOf=a=>a&&RHIST.c[nameKey(a.n)]||null;
const hasPC=a=>!!(profOf(a)||histOf(a));
const pcGroup=g=>String(g||"").replace(/\(.*?\)/g,"").replace(/\bunder\s*(\d+)/i,"U$1").replace(/\bopen\b/ig,"").replace(/\s+/g," ").trim().replace(/\b\w+/g,w=>w.length<=3&&/^(u\d+|\d+u)$/i.test(w)?w.toUpperCase():w[0].toUpperCase()+w.slice(1).toLowerCase()).replace(/^Trad\b/,"Trad");
function pcFinish(e){const ms=e[6]||[];if(!ms.length)return{lab:`Qual #${e[3]}`,ord:100+e[3],short:"Qual"};const L=ms[ms.length-1],R=L[0];
  if(R=="F"||R=="BR"){const br=R=="BR"||ms.some(m=>m[0]=="SF"&&m[1]!==1);if(br)return L[1]===1?{lab:"🥉 3rd",ord:3,short:"3rd"}:{lab:"4th",ord:4,short:"4th"};return L[1]===1?{lab:"🥇 1st",ord:1,short:"1st"}:{lab:"🥈 2nd",ord:2,short:"2nd"}}
  return{lab:R,ord:{SF:5,QF:6,R16:7}[R]||8,short:R}}
function pcElimTxt(e){const ms=e[6]||[];if(!ms.length)return"";const L=ms[ms.length-1];const op=String(L[2]||"").trim().split(/\s+/).pop();const sc=L[4]!=null&&L[5]!=null&&(L[4]||L[5])?` ${L[4]}–${L[5]}`:"";
  const f=pcFinish(e);if(f.ord<=4)return`${L[1]===1?"won":"lost"} ${f.ord<=2?"gold":"bronze"} match vs #${L[3]} ${esc(op)}${sc}`;return`lost to #${L[3]} ${esc(op)}${sc}`}
function pcSummary(a){const H=histOf(a)||[];let best=null,bq=null;H.forEach(e=>{const f=pcFinish(e);if(!best||f.ord<best.f.ord)best={f,e};if(!bq||e[2]>bq[2])bq=e});
  return{n:new Set(H.map(e=>e[0])).size,best,bq,H:[...H].sort((x,y)=>y[0]-x[0])}}
const STN={TX:"Texas",LA:"Louisiana",NC:"North Carolina",FL:"Florida",CO:"Colorado",CA:"California",OK:"Oklahoma",MN:"Minnesota",MO:"Missouri",AR:"Arkansas",KY:"Kentucky",IL:"Illinois",UT:"Utah",WY:"Wyoming",KS:"Kansas"};
const pcFlag=(p,cls="")=>p&&p.s?`<div class="pcflag ${cls}">${STN[p.s]?`<img src="${ROOT}img/flags/${p.s.toLowerCase()}.webp" alt="">`:""}<span>${esc(STN[p.s]||p.s)}</span></div>`:"";
const pcCity=p=>p?[String(p.c||"").replace(/,\s*[A-Za-z]{2}$/,""),p.s].filter(Boolean).join(", "):"";
/* What the archer is doing right now */
function pcLive(a,fan){const id=a.id;try{const e=elimStatus(id);if(e){const LD=liveDiv(a.d);let st=null;if(LD&&LD.rounds&&LD.rounds.length)st=matchStory(id,LD);else if(league.seeds[a.d])st=matchStoryB(id);
      const lv=!!(st&&st.lv);const m=lv&&LD?(()=>{let sc=null;LD.rounds.forEach(rd=>rd.m.forEach(mm=>{if(mm.some(x=>x&&x[0]==id)){const me=mm.find(x=>x&&x[0]==id),op=mm.find(x=>x&&x[0]!=id);if(me&&op)sc=`${me[3]??0}–${op[3]??0}`}}));return sc})():null;
      return{cls:lv?"lv":e.out?"out":/🥇|🥈|🥉/.test(e.t)?"gd":"",lab:(lv?"● LIVE · ":"")+(st?st.t:e.t),big:m||"",sub:""}}}catch{}
  const q=qNow(id);
  if(q.of&&q.shot>0&&q.shot<q.of){const L=A.filter(x=>x.d==a.d&&x.tc==a.tc).map(x=>{const k=qNow(x.id);return{id:x.id,o:{sc:k.s,shot:k.shot,of:k.of}}}).filter(x=>x.o.shot||x.o.sc).sort((x,y)=>prCmp(x.o,y.o));const rk=L.findIndex(x=>x.id==id)+1;
    if(fan){const lf=liveFP()[id];return{cls:"lv",lab:`● LIVE · ${q.shot}/${q.of}${lf?` · #${lf.rank} pace`:""}`,big:lf?`≈ ${lf.pts} pts`:"–",sub:lf?`${q.s} so far · avg ${(q.s/q.shot).toFixed(2)}`:`${q.s} so far · points after ${PR_MIN} arrows`}}
    return{cls:"lv",lab:`● LIVE · ${q.shot}/${q.of} arrows`,big:q.s,sub:`${q.shot>=PR_MIN?"avg "+(q.s/q.shot).toFixed(2)+" · ":""}${DSHORT[a.d]} #${rk} on this line`}}
  if(q.has){const L=A.filter(x=>x.d==a.d&&qNow(x.id).has).sort((x,y)=>qNow(y.id).s-qNow(x.id).s);const qq=qual(a.d).find(x=>x.id==id),rk=qq?qq.rank:L.findIndex(x=>x.id==id)+1;return{cls:"",lab:"Qualification",big:q.s,sub:`#${rk} of ${L.length} in ${DIV[a.d]}`}}
  return{cls:"",lab:`Shoots ${esc(TIMES[a.tc]||"TBD")}`,big:"",sub:`Bale ${esc(a.b||"TBD")}`}}
/* Compact card for the TV boards */
function pcMini(a,o={}){const p=profOf(a)||{},S=pcSummary(a),lv=pcLive(a,o.fan);const nm=String(a.n).trim().split(/\s+/),first=nm.slice(0,-1).join(" ")||nm[0],last=nm.length>1?nm[nm.length-1]:"";
  const hist=S.H.slice(0,2).map(e=>`<div class="pcmhr"><span>${RH_EV[e[0]]}</span><span>${esc(pcGroup(RHIST.G[e[1]]))}</span><b>${e[2]}</b><span>#${e[3]}</span><i>${pcFinish(e).lab}</i></div>`).join("");
  const own=o.fan?bbOwn(a.id):0,P=o.fan?pts():{};
  return`<div class="pcm">
  <div class="pcmk"><span>Scouting report ${spBy("scout")}</span>${o.count?`<i>${o.count}</i>`:""}</div>
  <div class="pcmh">${av(a.n,"pcmav")}<div class="pcmid"><div class="pcmt">${esc(p.t||"Free Agent")}</div><div class="pcmn${(first+last).length>12?" lng":""}">${esc(first)} <b>${esc(last)}</b></div><div class="pcmm"><span class="tag t-${a.d}">${DIV[a.d]}</span></div></div>${pcFlag(p)}</div>
  <div class="pcml ${lv.cls}"><div><span>${lv.lab}</span>${lv.sub?`<small>${lv.sub}</small>`:""}</div>${lv.big!==""?`<b>${lv.big}</b>`:""}</div>
  <div class="pcms"><div><small>Experience</small><b>${esc(p.y||"–")}</b></div><div><small>Ringers</small><b>${S.n}</b></div><div><small>Best finish</small><b>${S.best?esc(S.best.f.short):"Debut"}</b></div></div>
  ${hist?`<div class="pcmhist">${hist}</div>`:`<div class="pcmx">First Texas Ringer 🎯</div>`}
  ${p.b||p.a?`<div class="pcmg">${p.b?`<div><small>Bow</small>${esc(p.b)}</div>`:""}${p.a?`<div><small>Arrows</small>${esc(p.a)}</div>`:""}</div>`:""}
  ${p.n?`<div class="pcmx">🏆 ${esc(p.n)}</div>`:p.h?`<div class="pcmx">Off the line: ${esc(p.h)}</div>`:""}
  ${o.fan?(()=>{const cp=teams.filter(t=>t.cap==a.id).length,lf=liveFP()[a.id],q=qNow(a.id),mid=q.of&&q.shot&&q.shot<q.of;return`<div class="pcmf">On <b>${own}</b> fantasy team${own==1?"":"s"}${cp?` · captain on <b>${cp}</b>${mid&&lf?` (≈ ${fmt(lf.pts*CAPX)})`:""}`:""}${!mid&&P[a.id]!=null?` · <b>${fmt(P[a.id])}</b> pts banked`:!mid&&!q.has?` · projected ${projR(a.id)} pts`:""}</div>`})():""}
  </div>`}
/* Full card (Archers tab) */
function pcFull(a){const p=profOf(a)||{},S=pcSummary(a),lv=pcLive(a);const nm=String(a.n).trim().split(/\s+/),first=nm.slice(0,-1).join(" ")||nm[0],last=nm.length>1?nm[nm.length-1]:"";
  const box=(k,v)=>v?`<div class="pcfb"><small>${k}</small><span>${esc(v)}</span></div>`:"";
  return`<div class="pcf"><div class="pcfh">${season} Texas Ringer · Player card</div><div class="pcfw">
  <div class="pcfl"><div class="pcfp">${av(a.n,"pcfav")}</div><div class="pcfnm"><div class="pcft">${esc(p.t||"Free Agent")}</div><div class="pcfn1">${esc(first)}</div><div class="pcfn2">${esc(last)}</div></div>${pcFlag(p,"big")}
    <div class="pcfs"><div><small>Experience</small><b>${esc(p.y||"–")}</b></div><div><small>Ringers</small><b>${S.n}</b></div><div><small>Best finish</small><b>${S.best?esc(S.best.f.short):"Debut"}</b></div></div>
    <div class="pcml ${lv.cls}"><div><span>${lv.lab}</span>${lv.sub?`<small>${lv.sub}</small>`:""}</div>${lv.big!==""?`<b>${lv.big}</b>`:""}</div>${DET[a.id]||liveFP()[a.id]?`<div class="pceq"><small>Fantasy points</small>${ptsEq(a.id,false)}</div>`:""}</div>
  <div class="pcfr"><div class="pcfsec">Texas Ringer history</div>
    ${S.H.length?`<div class="pcftw"><table class="pcft2"><thead><tr><th>Event</th><th>Division</th><th>Qual</th><th>Rank</th><th>Avg</th><th>Eliminations</th></tr></thead><tbody>${S.H.map(e=>{const f=pcFinish(e);return`<tr><td>${PAST_RH[e[0]]?`<button class="lnk pclk" data-act="pgo" data-e="${PAST_RH[e[0]]}" data-g="${esc(pgLab(RHIST.G[e[1]]))}">${RH_EV[e[0]]}</button>`:RH_EV[e[0]]}</td><td>${esc(pcGroup(RHIST.G[e[1]]))}</td><td class="g">${e[2]}</td><td>#${e[3]}<small> of ${e[4]}</small></td><td>${e[5]?(e[2]/e[5]).toFixed(2):"–"}</td><td><span class="pcfch">${f.lab}</span> ${pcElimTxt(e)}</td></tr>`}).join("")}</tbody></table></div>`:`<p class="meta">First Texas Ringer. Welcome!</p>`}
    <div class="pcfg">${box("Bow",p.b)}${box("Arrows",p.a)}${box("Release / tab",p.r)}${box("Stabilizers",p.z)}</div>
    ${p.n?`<div class="pcfb wide"><small>Notable archery</small><span>${esc(p.n)}</span></div>`:""}${p.h?`<div class="pcfb wide"><small>Hobbies</small><span>${esc(p.h)}</span></div>`:""}</div></div>
  <div class="pcfban"><b>${esc(a.n)}</b><span>${S.n?`${S.n} Ringer appearance${S.n==1?"":"s"} · best qualifying ${S.bq[2]} (${RH_EV[S.bq[0]]})`:`${DIV[a.d]} · Ringer debut`}</span></div></div>`}
/* Rotation: archers on the line now (or in live matches), else the next line */
let pcI=0,pcArgs=null;
function pcPool(){let ids=[],label="on the line";try{const S=bbElimState();if(S.ds.length){S.ds.forEach(d=>S.RR[d].forEach(r=>r.ms.forEach(m=>{if(m.lv){if(m.a&&m.a.id)ids.push(m.a.id);if(m.b&&m.b.id)ids.push(m.b.id)}})));
      if(!ids.length){label="still alive";S.ds.forEach(d=>{const R=S.RR[d],c=R[bbCur(R)];if(c)c.ms.forEach(m=>{if(!m.done){if(m.a&&m.a.id)ids.push(m.a.id);if(m.b&&m.b.id)ids.push(m.b.id)}})})}}
    else{ids=A.filter(a=>{const q=qNow(a.id);return q.of&&q.shot>0&&q.shot<q.of}).map(a=>a.id);
      if(!ids.length){const {fl}=flights();const f=fl.find(x=>x.state=="live")||fl.find(x=>x.state=="next");if(f){ids=f.ids.slice();label=f.state=="live"?"on the line":"up next · "+f.label}}}}catch{}
  ids=[...new Set(ids)].filter(id=>BY[id]&&!BY[id].out);
  ids.sort((x,y)=>hasPC(BY[y])-hasPC(BY[x])||ORDER.indexOf(BY[x].d)-ORDER.indexOf(BY[y].d)||String(BY[x].b).localeCompare(String(BY[y].b)));return{ids,label}}
function pcSlot(fan){const {ids,label}=pcPool();if(!ids.length)return"";
  const k=pcI;const a=BY[ids[((k%ids.length)+ids.length)%ids.length]];return pcMini(a,{fan,label,count:ids.length>1?`${(((k%ids.length)+ids.length)%ids.length)+1} of ${ids.length}`:""})}
function pcFit(){const el=document.getElementById("pcslot");const c=el&&el.querySelector(".pcm");if(!c)return;for(const sel of [".pcmx:last-of-type",".pcmg",".pcmx",".pcmhist"]){if(c.scrollHeight<=c.clientHeight+1)break;c.querySelectorAll(sel).forEach(x=>x.style.display="none")}}
setInterval(()=>{const r=route();if(r!="bigboard"&&r!="scoreboard")return;const el=document.getElementById("pcslot");if(!el)return;pcI++;el.innerHTML=pcSlot(r=="bigboard");pcFit()},15e3);

/* ===== Sponsors ===== */
const SP_DEFAULT=[
 {k:"texas-archery",n:"Texas Archery",segs:["stand"]},
 {k:"eyes-on-score",n:"Eyes on Score",segs:["live"]},
 {k:"gas",n:"GAS Bowstrings",segs:["scout"]},
 {k:"raising-an-archer",n:"Raising an Archer",segs:["bracket"]},
 {k:"ew-bateman",n:"E.W. Bateman & Co.",segs:["record"]},
 {k:"darkside",n:"Darkside Systems",segs:["feed"]},
 {k:"trad-tour",n:"Trad Tour",segs:["line"]},
 {k:"specialty-archery",n:"Specialty Archery",segs:["happen"]},
 {k:"spidersilk",n:"Spidersilk Strings",segs:["bales"]},
 {k:"ttt-strings",n:"TTT Strings",segs:["medal"]},
 {k:"art-of-letting-go",n:"Archery: The Art of Letting Go",segs:["strip"]},
 {k:"garcia",n:"Garcia Primitives",segs:["prize"]},
 {k:"zbros",n:"Z-Bros Archery"},
 {k:"cd-archery",n:"CD Archery"}];
const SP_SEGS=[["","Sponsor bar only"],["stand","League standings (Fantasy)"],["line","On the line now (Fantasy, qualification)"],["feed","Fantasy feed"],["prize","What's at stake / podium (Fantasy)"],["scout","Scouting Report"],["bracket","Brackets"],["strip","\"On the line\" strip (eliminations)"],["medal","Medal tracker"],["live","Live scoring (Texas Ringer Live header)"],["happen","What's happening (Texas Ringer Live)"],["record","Record Watch"],["bales","Bale assignments (Bale Board)"]];
const SP_LOGOS=["texas-archery","eyes-on-score","gas","raising-an-archer","ew-bateman","darkside","trad-tour","specialty-archery","spidersilk","ttt-strings","art-of-letting-go","garcia","zbros","cd-archery"];
const SP_TALL=new Set(["texas-archery","eyes-on-score","art-of-letting-go","garcia","ew-bateman","specialty-archery","ttt-strings","zbros"]);
const segsOf=x=>Array.isArray(x&&x.segs)?x.segs:x&&x.seg?[x.seg]:[];
const spFor=seg=>spList().find(s=>segsOf(s).includes(seg));
const spList=()=>(INFO&&Array.isArray(INFO.sp)&&INFO.sp.length?INFO.sp:SP_DEFAULT).filter(x=>x&&x.n);
const spLogo=(x,cls="")=>!x?"":x.k?`<span class="spl${SP_TALL.has(x.k)?" tall":""}${cls?" "+cls:""}" title="${esc(x.n)}"><img src="${ROOT}img/sponsors/${esc(x.k)}.webp" alt="${esc(x.n)}"></span>`:`<span class="spl tx${cls?" "+cls:""}"><b>${esc(x.n)}</b></span>`;
function spBy(seg){const x=spFor(seg);return x?`<span class="spby">presented by ${spLogo(x)}</span>`:""}
let spRot=0;const SP_PER=7;
function spGroup(){const L=spList(),n=L.length,g=Math.max(1,Math.ceil(n/SP_PER)),i=spRot%g;return L.slice(i*SP_PER,i*SP_PER+SP_PER).map(x=>spLogo(x)).join("")}
function spBar(){return`<div class="spbar"><span class="spk">Thank you to our sponsors</span><div class="spg" id="spg">${spGroup()}</div></div>`}
function spThanks(){const r=route();if(!['bigboard','scoreboard','bales'].includes(r)||document.querySelector('.spthx'))return;const L=spList();if(!L.length)return;const o=document.createElement('div');o.className='spthx';o.innerHTML=`<h2>Thank you to our sponsors</h2><div class="grid">${L.map(x=>spLogo(x)).join('')}</div>`;document.body.appendChild(o);setTimeout(()=>o.remove(),8e3)}
setInterval(spThanks,10*60e3);
document.addEventListener("change",e=>{const k=e.target&&e.target.dataset&&e.target.dataset.k;if(k&&/^sp\.\d+\.g\./.test(k)&&typeof infoRead=="function"){infoRead();schedSkip=true;render(true)}});
setInterval(()=>{const el=document.getElementById("spg");if(!el)return;spRot++;el.classList.add("out");setTimeout(()=>{el.innerHTML=spGroup();el.classList.remove("out")},450)},10e3);
/* ===== Big Board v2: center panel for qualification, right column feed ===== */
/* Live fantasy points: what an archer would earn if qualification ended now.
   Finished archers use their final score; archers with at least PR_MIN arrows use their pace (average x 60).
   Archers under PR_MIN arrows are left out. Banked team points (pts()) are not changed by this. */
let LFP=null,LFPk=0;
function liveFP(){if(LFP&&Date.now()-LFPk<500)return LFP;
  const R={};for(const d of ORDER){const L=[];A.filter(a=>a.d==d&&!a.out).forEach(a=>{const q=qNow(a.id);if(!q.has&&!q.shot)return;const done=q.has&&(!q.of||q.shot>=q.of||!q.shot);
      if(done)L.push({id:a.id,v:q.s,x:league.xs[a.id]||0,done:1});else if(q.shot>=PR_MIN&&q.of)L.push({id:a.id,v:q.s/q.shot*q.of,x:0,done:0})});
    L.forEach(r=>{const rk=1+L.filter(o=>o.v>r.v+1e-9||(Math.abs(o.v-r.v)<1e-9&&o.x>r.x)).length;R[r.id]={rank:rk,pts:qualPts(rk)+(rk<=CUT?SC.cut:0),done:r.done}})}
  LFPk=Date.now();return LFP=R}
const lfpTeam=t=>{const L=liveFP();let s=0;t.picks.forEach(id=>{const r=id&&L[id];if(r&&!r.done)s+=r.pts*(t.cap==id?CAPX:1)});return s};
function bbQualCenter(){const {fl,live:lt}=flights();const prog=A.filter(a=>{const q=qNow(a.id);return q.of&&q.shot>0&&q.shot<q.of});
  let li=lt;if(prog.length){const c={};prog.forEach(a=>c[a.tc]=(c[a.tc]||0)+1);const tc=Object.keys(c).sort((x,y)=>c[y]-c[x])[0];const k=fl.findIndex(f=>f.c==tc);if(k>=0)li=k}
  const f=li>=0?fl[li]:null,nx=fl.find((x,i)=>i>li&&x.state=="next"&&x!==f)||null;
  const mode=f?"live":nx&&!fl.every(x=>x.scored)?"next":"done",F=mode=="live"?f:mode=="next"?nx:null;
  const avg=q=>q.shot?q.s/q.shot:0;
  const best=d=>A.filter(a=>a.d==d&&qNow(a.id).has).sort((a,b)=>qNow(b.id).s-qNow(a.id).s)[0];
  const box=d=>{const r=RINGER_REC[d];const ids=F?F.ids.filter(id=>BY[id]&&BY[id].d==d):A.filter(a=>a.d==d&&!a.out).map(a=>a.id);let rows;
    if(mode=="next")rows=[...ids].sort((a,b)=>(PROJ[b]||0)-(PROJ[a]||0)).slice(0,3).map(id=>({id,sub:`Bale ${esc(BY[id].b||"–")}`,big:projR(id),sm:"projected"}));
    else{const L=ids.filter(id=>qNow(id).has).map(id=>({id,q:qNow(id)}));
      L.sort(mode=="live"?(a,b)=>prCmp({sc:a.q.s,shot:a.q.shot,of:a.q.of},{sc:b.q.s,shot:b.q.shot,of:b.q.of}):(a,b)=>b.q.s-a.q.s||(league.xs[b.id]||0)-(league.xs[a.id]||0));
      const LF=liveFP(),PB=pts();rows=L.slice(0,3).map(x=>{const mid=x.q.of&&x.q.shot<x.q.of,lf=LF[x.id];
        if(mid)return lf?{id:x.id,big:`≈ ${lf.pts}`,pr:1,sm:`#${lf.rank} pace · ${x.q.s} · ${x.q.shot}/${x.q.of}`,pb:x.q.shot/x.q.of}:{id:x.id,big:"–",pr:1,sm:`${x.q.s} · ${x.q.shot}/${x.q.of} · pts after ${PR_MIN}`,pb:x.q.shot/x.q.of};
        const fp=PB[x.id]!=null?PB[x.id]:lf?lf.pts:0;return{id:x.id,big:fmt(fp),sm:`final #${DET[x.id]?DET[x.id].rank:lf?lf.rank:"–"} · ${x.q.s}`,pb:x.q.shot?1:null}})}
    const h=`<div class="qdh"><span class="tag t-${d}">${DSHORT[d]}</span><span class="mut">${mode=="next"?ids.length+" shooting · ":""}${r?"Record "+r.s:""}</span></div>`;
    if(!ids.length)return`<div class="qd">${h}<p class="qe">No ${DIV[d]} archers this flight</p></div>`;
    if(!rows.length)return`<div class="qd">${h}<p class="qe">Waiting for scores · ${ids.length} archer${ids.length==1?"":"s"}</p></div>`;
    const hb=recBest(d);
    return`<div class="qd">${h}${rows.map((x,i)=>`<div class="qr"><b class="qk">${i+1}</b>${av(BY[x.id].n,"qav")}<div class="qn"><u>${esc(BY[x.id].n)}${recHas(hb,x.id)?" 🏆":""}</u>${x.pb!=null?`<div class="qb"><i style="width:${Math.round(x.pb*100)}%"></i></div>`:x.sub?`<small>${x.sub}</small>`:""}</div><div class="qs"><b class="${x.pr?"lfp":""}">${x.big}</b><small>${x.sm}</small></div></div>`).join("")}</div>`};
  const leaders=ORDER.map(d=>{const a=best(d);return a?`<div class="qlr"><span class="tag t-${d}">${DSHORT[d]}</span><u>${esc(a.n)}</u><b>${qNow(a.id).s}</b></div>`:""}).join("");
  const sixth=mode=="live"?`<div class="qd qx"><div class="qdh"><b>Up next</b></div><p class="qxt">${nx?esc(nx.label)+" flight":"Eliminations"} <span class="qe">· ${nx?nx.ids.length+" archers":`top ${CUT} make the bracket`}</span></p>${leaders?`<div class="qdh" style="margin-top:.6vh"><b>Leaders so far</b></div>${leaders}`:""}</div>`
    :`<div class="qd qx"><div class="qdh"><b>${leaders?"Qualification leaders":"How it works"}</b></div>${leaders||`<p class="qe">Each archer shoots 60 arrows in qualification. The top ${CUT} in each division go to the bracket.</p>`}</div>`;
  const title=mode=="live"?`On the line now`:mode=="next"?`Up next`:`Qualification final`;
  const tag=mode=="live"?`● ${esc(f.label)} flight`:mode=="next"?`${esc(nx.label)} flight`:"";
  const sub=mode=="live"?"Top 3 in each division this flight · fantasy points if the round ended now (≈ = live, not banked yet)":mode=="next"?"Top projected archers in each division":"Top 3 in each division";
  return`<div class="bbch"><h2>${title} ${spBy("line")}</h2>${tag?`<span class="${mode=="live"?"lv":"nx"}">${tag}</span>`:""}</div><p class="bbcs">${sub}</p><div class="qg">${ORDER.map(box).join("")}${sixth}</div>`}
function bbRecList(){return ORDER.map(d=>{const r=RINGER_REC[d];if(!r)return"";const h=recBest(d),w=recWatch(d);
    return`<div class="nr${h?" new":""}"><span class="tag t-${d}">${DSHORT[d]}</span><b class="nrs">${h?h.s:r.s}</b><span class="nrn">${esc(h?h.nm:r.n)}${h?` <em>${h.tie?"TIED":h.all.length>1?"SHARED":"NEW"}</em>`:""}</span>${w?`<span class="nrw">🔥 ${esc(w.a.n)} on pace for ${w.pace}</span>`:h?`<span class="nro">was ${r.s} · ${esc(r.n)}</span>`:`<span class="nro">since ${r.y} · ${r.s+1}+ breaks it</span>`}</div>`}).join("")}
/* ===== Big Board top right: countdown before lock, fantasy feed during, podium at the end ===== */
const bbTn=t=>esc(t.name||t.owner||"Unnamed team");
function bbFinal(){const ds=ORDER.filter(d=>bbRounds(d));return ds.length>0&&ds.length==ORDER.filter(d=>A.some(a=>a.d==d)).length&&ds.every(d=>bbDone(bbRounds(d)))}
function bbPreLock(){const ms=Math.max(0,LOCK-Date.now()),d=Math.floor(ms/864e5),h=Math.floor(ms%864e5/36e5),m=Math.floor(ms%36e5/6e4);
  const n=teams.filter(t=>t.picks.some(Boolean)).length,Z=(INFO&&INFO.prizes)||{};
  const caps={};teams.forEach(t=>{if(t.cap&&BY[t.cap])caps[t.cap]=(caps[t.cap]||0)+1});const cl=Object.entries(caps).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const lt=LOCK.toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit",timeZone:"America/Chicago"}).replace(",","");
  return`<div class="bbff bbx"><div class="bbxk">Lineups lock ${esc(lt)}</div>
  <div class="bbcd"><div><b>${d}</b><small>day${d==1?"":"s"}</small></div><div><b>${h}</b><small>hr${h==1?"":"s"}</small></div><div><b>${m}</b><small>min</small></div></div>
  <div class="bbxs"><span>Teams entered</span><b>${n}</b></div>
  <h3>What's at stake ${spBy("prize")}</h3>${[1,2,3].map(i=>`<div class="bbxr"><i>${i}</i><span>${["","1st","2nd","3rd"][i]} place</span><em>${esc(Z[i]||"To be announced")}</em></div>`).join("")}
  ${cl.length?`<h3>Top captain picks</h3>${cl.map(([id,c])=>`<div class="bbxr">${av(BY[id].n,"bbxav")}<span>${esc(BY[id].n)}</span><em>${c}</em></div>`).join("")}`:""}</div>`}
function bbFanFeed(){const items=[],add=(key,ic,cls,html,sub,nm)=>items.push({key,ic,cls,html,sub,nm});const P=pts(),sc=anyScores();
  for(const d of ORDER){const h=recBest(d);if(h)for(const ha of h.all)add("lfr"+d+ha.id+h.s,"🏆","rec",`<span class="sfrt">${h.tie?"National Record tied":h.all.length>1?"New National Record · shared":"New National Record"} · ${DIV[d]}</span><b>${esc(ha.n)} shot ${h.s}</b>`,`On ${bbOwn(ha.id)} fantasy team${bbOwn(ha.id)==1?"":"s"}`,ha.n)}
  if(sc){const R=bbRanks(),T=teams.filter(t=>t.picks.some(Boolean));const top=T.filter(t=>R[t.id]==1);
    if(top.length==1){const t=top[0];add("lfl"+t.id,"👑","",`<b>${bbTn(t)}</b> leads the league`,`${t.owner?esc(t.owner)+" · ":""}${fmt(teamTotal(t,P))} pts`)}
    if(bbHist.length&&Date.now()-bbHist[0].t>10*60e3){const R0=bbHist[0].r;T.map(t=>({t,up:(R0[t.id]||R[t.id])-R[t.id]})).filter(x=>x.up>=3).sort((a,b)=>b.up-a.up).slice(0,3)
      .forEach(({t,up})=>add("lfc"+t.id+R[t.id],"📈","",`<b>${bbTn(t)}</b> jumps ${up} spots to ${(n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th"))(R[t.id])}`,"Last hour"))}}
  const caps={};teams.forEach(t=>{if(t.cap&&BY[t.cap])caps[t.cap]=(caps[t.cap]||0)+1});
  if(!ORDER.some(d=>bbRounds(d)))Object.entries(caps).filter(([id,c])=>{const q=qNow(id);return q.has&&!(q.of&&q.shot<q.of)}).sort((a,b)=>b[1]-a[1]||qNow(b[0]).s-qNow(a[0]).s).slice(0,4)
    .forEach(([id,c])=>add("lfk"+id+qNow(id).s,"⭐","",`Captain <b>${esc(BY[id].n)}</b> shoots ${qNow(id).s}, ${CAPX}× points for ${c} team${c==1?"":"s"}`,`${DIV[BY[id].d]} · qualification`,BY[id].n));
  for(const d of ORDER){const R=bbRounds(d);if(!R)continue;R.forEach(r=>r.ms.forEach((m,mi)=>{if(!m.done||m.bye||!m.a||!m.b)return;const w=m.a.w?m.a:m.b,l=w==m.a?m.b:m.a;const s=w.sc!=null&&l.sc!=null?` ${w.sc}–${l.sc}${w.sc==l.sc?" (shoot-off)":""}`:"";const rn=r.fin?(mi?"Bronze match":"Gold match"):r.t;
      if(r.fin){const n=bbOwn(w.id);if(n)add("lfm"+w.id+mi,mi?"🥉":"🥇","",`<b>${esc(w.n)}</b> wins ${DIV[d]} ${mi?"bronze":"gold"}${s}, points for ${n} team${n==1?"":"s"}`,DIV[d],w.n);return}
      const n=bbOwn(l.id);if(n>=2)add("lfo"+l.id+r.t,"💥","",`${n} teams lose <b>${esc(l.n)}</b>, out to #${esc(w.sd)} ${esc(w.n)}${s}`,`${DIV[d]} · ${rn}`,l.n)}))}
  const out=stampFeed(items);NEWS.forEach(n=>out.push({key:"cn"+n.id,ic:n.ic,cls:"",html:`<b>${esc(n.h)}</b>`,sub:n.sub,pin:n.pin,t:n.at,i:-1}));
  return out.sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||(b.cls=="rec"?1:0)-(a.cls=="rec"?1:0)||(b.t||0)-(a.t||0)||a.i-b.i)}
function bbPodium(P){const Z=(INFO&&INFO.prizes)||{};const T=teams.filter(t=>t.picks.some(Boolean)).map(t=>({t,v:teamTotal(t,P)})).sort((a,b)=>b.v-a.v||atv(a.t)-atv(b.t)).slice(0,3);
  const col=i=>{const x=T[i];return x?`<div class="bbpd p${i+1}"><span>${["1st","2nd","3rd"][i]}</span><b>${bbTn(x.t)}</b><small>${esc(x.t.owner||"")}</small></div>`:`<div class="bbpd p${i+1}"></div>`};
  return`<div class="bbff bbx"><div class="bbxk">Final · ${esc(season)} champions ${spBy("prize")}</div><div class="bbpod">${col(1)}${col(0)}${col(2)}</div>
  ${T.map((x,i)=>`<div class="bbxr"><i>${i+1}</i><span>${bbTn(x.t)} · ${fmt(x.v)} pts</span><em>${esc(Z[i+1]||"")}</em></div>`).join("")}
  <p class="bbmsg" style="margin-top:auto">Fun awards are on the Prizes tab. Ties go to the team submitted first.</p></div>`}
function bbRight(sc,P,liveIds){let top;
  if(!locked())top=bbPreLock();else if(bbFinal())top=bbPodium(P);
  else{const items=bbFanFeed().slice(0,7);top=`<div class="bbff"><h3>Fantasy feed ${spBy("feed")}</h3>${items.length?items.map(feedItem).join(""):`<p class="bbmsg">Lead changes, big climbs and captain scores show up here once shooting starts.</p>`}</div>`}
  pcArgs=[sc,P,liveIds];const sp=pcSlot(true);
  return`<aside class="bbfd">${top}${sp?`<div class="bbfsp pcslot" id="pcslot">${sp}</div>`:""}</aside>`}
/* Ticker moves at a steady reading speed however much text it has */
const TICK_PX_PER_SEC=55;
function tickSpeed(){document.querySelectorAll(".tickin").forEach(el=>{const w=el.scrollWidth/2;if(w>0)el.style.animationDuration=Math.max(30,Math.round(w/TICK_PX_PER_SEC))+"s"})}
function bbFitFeed(){const box=$(".bbff");if(!box)return;const lim=box.getBoundingClientRect().bottom-2;box.querySelectorAll(".sfi").forEach((p,i)=>{if(i>0&&p.getBoundingClientRect().bottom>lim)p.style.display="none"})}
/* ===== Live Scoreboard (second TV): archery only, no fantasy ===== */
let sbRot=0,sbRotOn=false;
function sbQual(){return`<section class="sbq">${ORDER.map(d=>{const r=RINGER_REC[d];const L=A.filter(a=>a.d==d&&qNow(a.id).has).map(a=>{const q=qNow(a.id);return{a,q,o:{sc:q.s,shot:q.shot,of:q.of}}});
    const live=L.filter(x=>x.q.of&&x.q.shot<x.q.of).length;const av_=x=>x.q.shot?x.q.s/x.q.shot:0;
    if(live)L.sort((x,y)=>prCmp(x.o,y.o));else L.sort((x,y)=>y.q.s-x.q.s||(league.xs[y.a.id]||0)-(league.xs[x.a.id]||0));
    const top=L.slice(0,CUT),nx=L[CUT],hb=recBest(d);
    const row=(x,i,o)=>{const mid=x.q.of&&x.q.shot<x.q.of;return`<div class="sbrw${mid?" lv":""}${o?" o":""}"><b class="k">${i+1}</b>${av(x.a.n,"sbav2")}<div class="nm"><u>${mid?'<i class="sdot">●</i> ':""}${esc(x.a.n)}${recHas(hb,x.a.id)?" 🏆":""}</u></div><div class="sc"><small>${mid?`${x.q.shot}/${x.q.of}${x.q.shot>=PR_MIN?" · "+av_(x).toFixed(2):""}`:live&&x.q.shot?av_(x).toFixed(2):"final"}</small><b>${x.q.s}</b></div></div>`};
    const head=`<div class="sbdh"><span class="tag t-${d}">${DIV[d]}</span><span class="mut">${r?"Record "+r.s:""}</span></div>`;
    if(!L.length){const n=A.filter(a=>a.d==d&&!a.out).length;return`<div class="sbd">${head}<p class="qe">No scores yet · ${n} archers</p></div>`}
    return`<div class="sbd">${head}${live?`<div class="rpb">⚡ Ringer Power Ranking · <b>${live} still shooting</b></div>`:`<div class="rpb fin">Final qualification · total score</div>`}${top.map((x,i)=>row(x,i)).join("")}${L.length>CUT?`<div class="cutl"><span>${live?"Projected cut":"Cut line"} · top ${CUT} advance</span></div>${nx?row(nx,CUT,1):""}`:`<div class="cutl"><span>All ${L.length} make the bracket</span></div>`}</div>`}).join("")}</section>`}
/* Active divisions: those shooting now plus any in the same session (same Round of 16 start time); if none is shooting, the next session that isn't finished */
function elimStart(S,d){const R=S.RR[d];const f=R.find(x=>x.dt);if(f)return f.dt.getTime();const h=ELIM_AT[d];return h!=null?new Date(2026,11,6,Math.floor(h),Math.round(h%1*60)).getTime():9e15}
function activeDivs(S){const pend=S.ds.filter(d=>!bbDone(S.RR[d]));
  if(S.lv.length){const ts=new Set(S.lv.map(d=>elimStart(S,d)));return S.ds.filter(d=>S.lv.includes(d)||(pend.includes(d)&&ts.has(elimStart(S,d))))}
  if(!pend.length)return S.ds.slice(-2);const mn=Math.min(...pend.map(d=>elimStart(S,d)));return pend.filter(d=>elimStart(S,d)==mn)}
/* Elimination start times (Sun Dec 6) from Eyes on Score, used until a pull brings the times in */
const ELIM_AT=EV.elimAt;
function sbElimPanel(){const S=bbElimState();sbRotOn=false;if(!S.ds.length)return"";if(S.medal)return bbMedalPanel(S,1);
  /* Only active brackets: divisions shooting now; if none, the divisions with the next start time */
  let act=activeDivs(S);
  const pairs=[];for(let i=0;i<act.length;i+=2)pairs.push(act.slice(i,i+2));sbRotOn=pairs.length>1;const pr=pairs[sbRot%pairs.length]||[];
  const half=d=>{const R=S.RR[d],ci=bbCur(R),from=R[ci].fin?Math.max(0,ci-1):ci,n=bbLiveN(R),nx=!n&&!bbDone(R);return`<div class="sbh"><div class="sbdh"><span class="tag t-${d}">${DIV[d]}</span>${R[ci].tl?`<span class="sbtl">${esc(R[ci].t)} · ${n?"started":"starts"} ${esc(R[ci].tl)}</span>`:`<span class="sbtl">${esc(R[ci].t)}</span>`}<span class="lvd">${n?`● ${n} live`:nx?"Up next":bbDone(R)?"Done":""}</span></div>${bbCols(R,0,0,pr.length>1?1:0)}</div>`};
  return`<div class="sbeh"><h2>Eliminations</h2><span class="sbdv">${act.map(d=>`<i class="${pr.includes(d)?"on":""}">${S.lv.includes(d)?'<b class="bbld">●</b> ':""}${DSHORT[d]}</i>`).join("")}</span>${sbRotOn?`<span class="mut">Two divisions at a time · next pair in 20 sec</span>`:""}</div><div class="sbsp">${pr.map(half).join("")}</div>`}
function sbRight(){const F=scoresFeed();const items=[...F.filter(x=>x.pin),...F.filter(x=>!x.pin)].slice(0,7);
  return`<aside class="sbr"><div class="sbf${items.length?"":" rec"}">${items.length?`<h3>What's happening ${spBy("happen")}</h3>${items.map(feedItem).join("")}`:`<h3>Record Watch ${spBy("record")}</h3>${bbRecList()}`}</div>${(()=>{const sp=pcSlot(false);return sp?`<div class="sbpc pcslot" id="pcslot">${sp}</div>`:`<div class="sbnr"><h3>Record Watch ${spBy("record")}</h3>${bbRecList()}</div>`})()}</aside>`}
/* Shrink each elimination bracket until it fits its panel, whatever the screen size */
function sbFitBr(){document.querySelectorAll(".sbw.em .sbh, .bbhalf, .bbel:not(:has(.bbhalf))").forEach(h=>{const br=h.querySelector(".bbbr");if(!br)return;
  br.style.transform="";br.style.width="";br.style.transformOrigin="";
  const lim=h.getBoundingClientRect().bottom-8,top=br.getBoundingClientRect().top,bot=Math.max(top+1,...[...br.querySelectorAll(".sbm,.sbye,h4")].map(e=>e.getBoundingClientRect().bottom));
  const sc=Math.max(.45,Math.min(1.25,(lim-top)/(bot-top)));if(Math.abs(sc-1)<.02)return;
  br.style.transformOrigin="top left";br.style.transform=`scale(${sc.toFixed(3)})`;br.style.width=(100/sc).toFixed(2)+"%"})}
function sbFit(){sbFitBr();const box=$(".sbf");if(!box)return;const lim=box.getBoundingClientRect().bottom-2;box.querySelectorAll(".sfi").forEach((p,i)=>{if(i>0&&p.getBoundingClientRect().bottom>lim)p.style.display="none"})}
function scoreBoardView(){bbScanRecords();const ES=bbElimState(),em=ES.ds.length>0;const now=new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
  const cnTk=[...NEWS].sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||b.at-a.at).slice(0,3).map(n=>`<span><b>${n.ic} ${esc(n.h)}</b>${n.sub?" · "+esc(n.sub):""}</span><span class="dot">•</span>`).join("");
  const tk=em?cnTk+`<span>Live scores and brackets at ${esc(siteHost())}</span><span class="dot">•</span>`:cnTk+recTicker(true)+`<span>Live scores at ${esc(siteHost())}</span><span class="dot">•</span>`+recTicker(false);
  const center=em?`<section class="sbe" id="sbel">${sbElimPanel()}</section>`:sbQual();
  return`<div class="bbw v2 sbw${em?" em":""}"><div class="bbs"><i></i><i></i><i></i></div>
  <div class="bbh"><img class="bblogo" alt="" src="${esc((document.querySelector(".logo")||{}).src||"")}"><div class="bbt">Texas Ringer <span>Live</span></div><span class="bblive"><i></i>LIVE</span>${spFor("live")?`<span class="spby hd">Live scoring presented by ${spLogo(spFor("live"))}</span>`:""}
    <div class="bbqrw"><div id="bbqr"></div><div class="bbqrt"><b>Scan to play &amp; follow live</b><span>${esc(siteHost())}</span><small>Free fantasy league · live scores · brackets</small></div></div><div class="bbinfo">${(()=>{const p=String(SEASONS[season].label).split(" · ");return`<b>${esc(p[0])}</b>${p.length>1?`<span>${esc(p.slice(1).join(" · "))}</span>`:""}`})()}<span>Updated ${now}</span></div>
    <div class="bbctl"><button class="btn ghost" data-act="fullscreen">Full screen</button><a class="btn ghost" href="#results" style="text-decoration:none;display:inline-flex;align-items:center">Exit</a></div></div>
  <div class="bbmain">${center}${em?"":sbRight()}</div>${em?bbOnLine(ES,1):""}
  ${em?"":spBar()}<div class="bbtick"><span class="bbtl">Texas Ringer</span><div class="tick"><div class="tickin">${tk}${tk}</div></div></div></div>`}
{let rz=null;addEventListener("resize",()=>{if(route()!="scoreboard"&&route()!="bigboard")return;clearTimeout(rz);rz=setTimeout(()=>render(true),300)})}
setInterval(()=>{if(route()=="scoreboard"&&sbRotOn){const el=$("#sbel");if(el){sbRot++;el.innerHTML=sbElimPanel();sbFitBr()}}},20e3);
function bigBoardView(){const P=pts(),sc=anyScores();const ES=bbElimState(),em=ES.ds.length>0;const qualMode=!em&&!ORDER.some(d=>league.seeds[d]);const maxRows=10;
  const list=teams.filter(t=>t.picks.some(Boolean)).map(t=>({...t,v:sc?teamTotal(t,P):teamProj(t)})).sort((a,b)=>b.v-a.v);
  const cur={};list.forEach(t=>cur[t.id]=1+list.filter(o=>o.v>t.v+1e-9).length);
  const past=bbHist.filter(h=>Date.now()-h.t>=4.5*60e3).pop()||bbHist[0];
  const nl=bbLeader(list,cur);bbScanUpsets();bbScanRecords();
  const rows=list.slice(0,maxRows).map(t=>{const mv=past&&past.r[t.id]?past.r[t.id]-cur[t.id]:0;
    return`<div class="bbr${cur[t.id]==1?" lead":""}${nl==t.id?" newlead":""}"><span class="bbk">${cur[t.id]}</span><span class="bbn${em?" bbn2":""}"><b>${esc(t.name||"Unnamed team")}${nl==t.id?'<span class="bbnl">NEW LEADER</span>':""}</b>${em?`<span class="bbol2">${t.owner?`<i class="bbow">${esc(t.owner)}</i>`:""}${bbDots(t)}</span>`:`<span class="bbow">${esc(t.owner||"")}${(()=>{const lv=lfpTeam(t);return lv>0?`<small class="bblv">▲ +${fmt(lv)} live</small>`:""})()}</span>`}</span><span class="bbm ${mv>0?"up":mv<0?"dn":""}">${mv>0?"▲ "+mv:mv<0?"▼ "+(-mv):"–"}</span><span class="bbp">${sc?fmt(t.v):Math.round(t.v)}</span></div>`}).join("");
  const RO={r:0,q:1,s:2,f:3,b:3};let live=[];
  for(const d of ORDER){const M=bracket(d);if(!M)continue;for(const k of MIDS){const m=M[k];if(m.a&&m.b&&!m.w&&!m.dead)live.push({d,m})}}
  live.sort((x,y)=>RO[y.m.rd]-RO[x.m.rd]);const stake=bbStake(live);live=live.slice(0,stake?3:4);
  let side1;if(live.length)side1=`<h3>Shooting now</h3>${live.map(({d,m})=>`<div class="bbl"><span class="tag t-${d}">${DSHORT[d]}</span><span class="bbrd">${({r:"R16",q:"QF",s:"SF",f:"Gold",b:"Bronze"})[m.rd]||RLAB[m.rd]}</span><span class="bbmu">${av(BY[m.a].n,"bbxs")}<u>${esc(BY[m.a].n)}</u><i>vs</i>${av(BY[m.b].n,"bbxs")}<u>${esc(BY[m.b].n)}</u></span></div>`).join("")}`;
  else{const lead=ORDER.map(d=>[d,qual(d)[0]]).filter(x=>x[1]);side1=lead.length?`<h3>Qualification leaders</h3>${lead.map(([d,q])=>`<div class="bbl"><span class="tag t-${d}">${DSHORT[d]}</span>${av(BY[q.id].n,"bbxs")}<span>${esc(BY[q.id].n)}</span><span class="bbrd" style="margin-left:auto">${q.s}</span></div>`).join("")}`:`<h3>Coming up</h3><p class="bbmsg">Scores appear here as soon as the first flight is posted.</p>`}
  const hot=(sc?A.filter(a=>P[a.id]!=null).sort((a,b)=>P[b.id]-P[a.id]):[...A].sort((a,b)=>(PROJ[b.id]||0)-(PROJ[a.id]||0))).slice(0,4);
  const side2=`<h3>${sc?"Hottest archers":"Top projected archers"}</h3>${hot.map(a=>`<div class="bbl">${av(a.n,"bbxs")}<span>${esc(a.n)}</span><span class="bbrd">${sc?esc(status(a.id)||DSHORT[a.d]):DSHORT[a.d]}</span><b class="bbhp">${sc?fmt(P[a.id]):Math.round(PROJ[a.id]||0)}</b></div>`).join("")}`;
  const tkp=`<span>It's not a competition; it's an Experience!</span><span class="dot">•</span>`;
  const cnTk=[...NEWS].sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||b.at-a.at).slice(0,3).map(n=>`<span><b>${n.ic} ${esc(n.h)}</b>${n.sub?" · "+esc(n.sub):""}</span><span class="dot">•</span>`).join("");const cut=(t,n)=>t.length>n?t.slice(0,n-1).trimEnd()+"…":t;const talkTk=league.bbTalk?posts.slice(0,5).map(p=>`<span>💬 <b>${esc(p.team||p.name||"Someone")}:</b> ${esc(cut(String(p.text||""),100))}</span><span class="dot">•</span>`).join(""):"";const siteTk=`<span>${locked()?"Follow every team, score and bracket live at":"Build your team at"} <b>${esc(siteHost())}</b></span><span class="dot">•</span>`;const tk=siteTk+cnTk+recTicker(true)+talkTk+(qualMode?liveTicker():"")+tkp+recTicker(false);
  const now=new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});const Q=qualMode?bbQual():null;
  const liveIds=new Set(qualMode?(()=>{const {fl,live:lv}=flights();return lv>=0?fl[lv].ids:[]})():live.flatMap(({m})=>[m.a,m.b]));
  
  return`<div class="bbw v2${qualMode?" qm":""}${em?" em":""}"><div class="bbs"><i></i><i></i><i></i></div>
  <div class="bbh"><img class="bblogo" alt="" src="${esc((document.querySelector(".logo")||{}).src||"")}"><div class="bbt">Ringer <span>Fantasy Games</span></div><span class="bblive"><i></i>LIVE</span>
    <div class="bbqrw"><div id="bbqr"></div><div class="bbqrt"><b>Scan to play &amp; follow live</b><span>${esc(siteHost())}</span><small>Free fantasy league · live scores · brackets</small></div></div><div class="bbinfo">${(()=>{const p=String(SEASONS[season].label).split(" · ");return`<b>${esc(p[0])}</b>${p.length>1?`<span>${esc(p.slice(1).join(" · "))}</span>`:""}`})()}<span>Updated ${now}</span></div>
    <div class="bbctl"><button class="btn ghost" data-act="fullscreen">Full screen</button><a class="btn ghost" href="#standings" style="text-decoration:none;display:inline-flex;align-items:center">Exit</a></div></div>
  <div class="bbmain"><section class="bbst"><div class="bbsh"><h2>${sc?"League standings":"Projected standings"}<span class="spblk">${spBy("stand")}</span></h2><span>${em?`<i class="bbleg"><i class="bbd al"></i>alive<i class="bbd out"></i>out<i class="bbd mc"></i>cut</i>`:`${list.length} team${list.length==1?"":"s"}${list.length>maxRows?" · top "+maxRows+", the rest below":""}`}</span></div>
    <div class="bbhd"><span class="bbk">Rank</span><span class="bbn">Team</span><span class="bbm">Move</span><span class="bbp">${sc?"Points":"Projected"}</span></div>${rows||`<p class="bbmsg">No teams yet.${locked()?"":` Build yours at ${esc(siteHost())}`}</p>`}${bbRest(list,cur,sc,maxRows)}</section>
    ${em?`<section class="bbel" id="bbel">${bbElimPanel()}</section>`:`<section class="bbct">${bbQualCenter()}</section>`}${bbRight(sc,P,liveIds)}</div>
  ${qualMode?Q.band:""}${em?bbOnLine(ES):""}${spBar()}<div class="bbtick"><span class="bbtl">Ringer Fantasy Games</span><div class="tick"><div class="tickin">${tk}${tk}</div></div></div></div>`}
/* ================= Big Board: eliminations ================= */
/* One shape for every division's bracket, from live Eyes on Score data or posted results */
function bbRounds(d){const LD=liveDiv(d);let R=null;
  if(LD&&LD.rounds&&LD.rounds.length){const nxN=LD.rounds.map((rd,ri)=>new Set(((LD.rounds[ri+1]||{}).m||[]).flat().filter(Boolean).map(x=>normN(x[1]||""))));
    R=LD.rounds.map((rd,ri)=>{const fin=/final/i.test(rd.n)&&!/semi|quarter/i.test(rd.n);
    const p0=rd.m.flat().find(x=>x&&x[8]),dt=p0&&tsDate(p0[8]),tl=dt?dt.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"";
    return{t:String(rd.n||"").replace(/^1\/8th Round$/,"Round of 16"),tl:tl&&rd.m.some(m=>!((m[0]&&m[0][4])||(m[1]&&m[1][4])))?tl:"",dt,fin,ms:rd.m.map(m=>{const s=x=>x?{id:x[0]||null,n:x[1]||"",sd:x[2]||"",sc:x[3],w:!!x[4]&&((x[5]||0)>=(x[6]||3)||nxN[ri].has(normN(x[1]||""))),e:x[5]||0,bl:String(x[7]||"")}:null;
      const a=s(m[0]),b=s(m[1]),bye=ri==0&&!!(a||b)&&!(a&&b),done=bye||!!((a&&a.w)||(b&&b.w));return{a,b,bye,done,lv:!!(a&&b&&!done&&(a.e>0||b.e>0)),end:Math.max(a?a.e:0,b?b.e:0)}})}})}
  else{const M=bracket(d);if(!M)return null;const s=(id,m)=>id&&BY[id]?{id,n:BY[id].n,sd:seedOf(id)||"",sc:null,w:m.w==id}:null;
    const g=ks=>ks.map(k=>{const m=M[k]||{};const bye=!!m.bye||!!m.dead;return{a:s(m.a,m),b:s(m.b,m),bye,done:bye||!!m.w,lv:false,end:0}});
    R=[{t:"Round of 16",ms:g(MIDS.slice(0,8))},{t:"Quarterfinals",ms:g(MIDS.slice(8,12))},{t:"Semifinals",ms:g(["s0","s1"])},{t:"Medal matches",fin:true,ms:g(["f","b"])}]}
  const tbd=()=>({a:null,b:null,bye:false,done:false,lv:false,end:0,tbd:1});
  for(let guard=0;guard<6&&!R[R.length-1].fin;guard++){const n=R[R.length-1].ms.length;
    if(n<=2)R.push({t:"Medal matches",fin:true,ms:[tbd(),tbd()]});else{const h=Math.ceil(n/2);R.push({t:h==4?"Quarterfinals":h==2?"Semifinals":"Next round",ms:Array.from({length:h},tbd)})}}
  /* Move byes (and any winner whose next match isn't posted yet) into their spot in the next round */
  for(let ri=0;ri+1<R.length;ri++){if(R[ri].fin)break;const nx=R[ri+1];if(nx.fin)continue;
    const inNx=new Set(nx.ms.flatMap(m=>[m.a,m.b]).filter(Boolean).map(x=>normN(x.n)));
    R[ri].ms.forEach((m,i)=>{const w=m.bye?(m.a||m.b):m.done?(m.a&&m.a.w?m.a:m.b&&m.b.w?m.b:null):null;if(!w||inNx.has(normN(w.n)))return;
      const t=nx.ms[Math.floor(i/2)];if(!t)return;const k=i%2?"b":"a";if(t[k])return;t[k]={...w,sc:null,w:false,e:0,bl:""};t.tbd=0})}
  return R}
const bbOwn=id=>id?teams.filter(t=>t.picks.includes(id)).length:0;
function bbLiveN(R){return R.reduce((s,r)=>s+r.ms.filter(m=>m.lv).length,0)}
function bbDone(R){const f=R[R.length-1];return f.fin&&f.ms[0]&&f.ms[0].done&&(!f.ms[1]||f.ms[1].done||(!f.ms[1].a&&!f.ms[1].b&&!f.ms[1].tbd))}
function bbMatch(m){const side=x=>!x?`<div class="sbye"><span>${m.bye?"Bye":"TBD"}</span><b></b></div>`:
    `<div class="${m.bye?"w":m.done?(x.w?"w":"l"):""}"><span class="sbn">${x.bl&&!m.done?`<i class="sbbl">${esc(x.bl)}</i>`:""}<s>${esc(x.sd)}</s>${av(x.n,"sbav")}<u>${esc(x.n)}</u><em class="bbown${bbOwn(x.id)?"":" z"}">${bbOwn(x.id)}</em></span><b>${m.bye?"":x.sc!=null&&(m.done||m.lv)?x.sc:"–"}</b></div>`;
  return`<div class="sbm${m.lv?" lv":""}">${m.lv?`<div class="sblvt">● LIVE · end ${m.end} of 3</div>`:""}${side(m.a)}${side(m.b)}${m.lv?`<div class="sbpg" title="End ${m.end} of 3"><i class="${m.end>=1?"on":""}"></i><i class="${m.end>=2?"on":""}"></i><i class="${m.end>=3?"on":""}"></i></div>`:""}</div>`}
function bbCols(R,from,count,split){const rs=R.slice(from,count?from+count:undefined);const medOn=rs.some(r=>r.fin&&r.ms.some(m=>m.a||m.b));const cols=rs.map(r=>({t:esc(r.t),f:r.fin?1:0,has:r.ms.some(m=>m.a||m.b),cls:medOn?(r.fin?" mf":r.ms.every(m=>m.done)?" dn":""):"",m:r.ms.map(bbMatch)}));
  const n=Math.max(1,...cols.map(c=>c.f?2:c.m.length));return`<div class="bbbr${n>=8?" dense":""}" style="--bbh:${((split?(route()=="scoreboard"&&bbElimState().ds.length?49:45):53)/n).toFixed(2)}vh">${brLayout(cols).replace("🥇 Gold medal match","🥇 Gold").replace("🥉 Bronze medal match","🥉 Bronze").replace("<h4>Medal matches</h4>","<h4>Medals</h4>")}</div>`}
const bbCur=R=>{const i=R.findIndex(r=>r.ms.some(m=>!m.done));return i<0?R.length-1:i};
let bbRot=0,bbRotOn=false;
function bbElimState(){const ds=ORDER.filter(d=>bbRounds(d));const RR={};ds.forEach(d=>RR[d]=bbRounds(d));
  const lv=ds.filter(d=>bbLiveN(RR[d])>0);const medal=ds.length&&ds.every(d=>{const f=RR[d][RR[d].length-1].ms[0];return f&&f.a&&f.b});
  return{ds,RR,lv,medal}}
function bbMedalPanel(S,noF){const cell=(x,lab)=>x?`<div class="bbmc">${av(x.n,"bbmav")}<div><b>${esc(x.n)}</b><span>${noF?(x.id&&qNow(x.id).has?"Qualified "+qNow(x.id).s:""):`on ${bbOwn(x.id)} fantasy team${bbOwn(x.id)==1?"":"s"}`}</span></div></div>`:`<div class="bbmc tbd">${lab||"TBD"}</div>`;
  const live=m=>`<div class="bbmc lvc"><b class="bbld">●</b> Live · end ${m.end} of 3<div><b>${esc(m.a.n)}</b> ${m.a.sc??0} – ${m.b.sc??0} <b>${esc(m.b.n)}</b></div></div>`;
  const rows=S.ds.map(d=>{const f=S.RR[d][S.RR[d].length-1].ms,g=f[0],bz=f[1];const W=m=>m&&m.done?(m.a&&m.a.w?m.a:m.b&&m.b.w?m.b:null):null,L=m=>m&&m.done?(m.a&&m.a.w?m.b:m.a):null;
    const gc=g&&g.lv?`<td colspan="2">${live(g)}</td>`:`<td>${cell(W(g),g&&g.a&&g.b?"Gold match up next":"TBD")}</td><td>${cell(L(g))}</td>`;
    const bc=bz&&bz.lv?`<td>${live(bz)}</td>`:`<td>${cell(W(bz),bz&&bz.a&&bz.b?"Bronze match up next":"TBD")}</td>`;
    return`<tr><th><span class="tag t-${d}">${DSHORT[d]}</span></th>${gc}${bc}</tr>`}).join("");
  return`<div class="bbeh"><h2>Medal tracker ${spBy("medal")}</h2><span class="mut">Fills in as the gold and bronze matches finish</span></div><table class="bbmt"><colgroup><col style="width:12%"><col><col><col></colgroup><thead><tr><th></th><th>🥇 Gold</th><th>🥈 Silver</th><th>🥉 Bronze</th></tr></thead><tbody>${rows}</tbody></table>`}
function bbElimPanel(){const S=bbElimState();bbRotOn=false;if(!S.ds.length)return"";
  if(S.medal)return bbMedalPanel(S);
  const chips=on=>`<span class="bbdv">${S.ds.map(d=>`<i class="${on.includes(d)?"on":""}">${S.lv.includes(d)?'<b class="bbld">●</b> ':""}${DSHORT[d]}</i>`).join("")}</span>`;
  const note=`<p class="bbenote">Gold numbers = how many fantasy teams picked that archer</p>`;
  const act=activeDivs(S);
  if(act.length==2){const half=d=>{const R=S.RR[d],ci=Math.min(bbCur(R),R.length-1);const from=R[ci].fin?Math.max(0,ci-1):ci,n=bbLiveN(R);
      return`<div class="bbhalf"><div class="bbeh"><h3>${DIV[d]}</h3><span class="bblvn">${n?`● ${n} live`:"Up next"}</span></div>${bbCols(R,0,0,1)}</div>`};
    return`<div class="bbeh"><h2>${S.lv.length?"On the line now":"Up next"} ${spBy("bracket")}</h2>${chips(act)}</div>${note}<div class="bbsplit">${half(act[0])}${half(act[1])}</div>`}
  let list=act.length?act:S.ds;
  bbRotOn=list.length>1;const d=list[bbRot%list.length],R=S.RR[d];
  return`<div class="bbeh"><h2>${DIV[d]} bracket ${spBy("bracket")}</h2>${chips([d])}${bbRotOn?`<span class="mut">Rotates every 20 sec</span>`:""}</div>${note}${bbCols(R,0)}`}
function bbOnLine(S,noF){const on=[];S.ds.forEach(d=>S.RR[d].forEach(r=>r.ms.forEach(m=>{if(m.lv)on.push({d,m})})));
  if(!on.length)return`<div class="bbol"><b class="bbolh">ON THE LINE ${spBy("strip")}</b><span class="mut">No matches being shot right now</span></div>`;
  const show=on.slice(0,2),more=on.length-show.length;
  return`<div class="bbol"><b class="bbolh">ON THE LINE ${spBy("strip")}</b>${show.map(({d,m})=>{const n=bbOwn(m.a.id)+bbOwn(m.b.id);
    return`<div class="bbolm"><span class="tag t-${d}">${DSHORT[d]}</span>${av(m.a.n,"bbolav")}<u>${esc(m.a.n)}</u><em>${m.a.sc??0}</em><span class="vs">–</span><em>${m.b.sc??0}</em><u>${esc(m.b.n)}</u>${av(m.b.n,"bbolav")}${noF?"":`<span class="bbolr">${n} team${n==1?"":"s"}</span>`}</div>`}).join("")}${more>0?`<span class="bbolmore">+${more} more</span>`:""}</div>`}
/* Survivor dots for a fantasy team during eliminations */
function bbDots(t){let alive=0,med=0;const dots=t.picks.map(id=>{if(!id||!BY[id])return'<i class="bbd mc"></i>';const e=elimStatus(id);if(!e)return'<i class="bbd wt" title="Waiting for bracket"></i>';
    if(/🥇/.test(e.t)){med++;return'<i class="bbd md">🥇</i>'}if(/🥈/.test(e.t)){med++;return'<i class="bbd md">🥈</i>'}if(/🥉/.test(e.t)){med++;return'<i class="bbd md">🥉</i>'}
    if(/Missed/.test(e.t))return'<i class="bbd mc"></i>';if(e.out)return'<i class="bbd out"></i>';alive++;return'<i class="bbd al"></i>'}).join("");
  const parts=[];if(alive||!med)parts.push(`<b class="bbalv">${alive}</b>`);if(med)parts.push(`<b class="bbmdl">${med}🏅</b>`);
  return`<span class="bbdots">${dots}<span class="bbal">${parts.join(" · ")}</span></span>`}
setInterval(()=>{if(route()=="bigboard"&&bbRotOn){const el=$("#bbel");if(el){bbRot++;el.innerHTML=bbElimPanel();sbFitBr()}}},20e3);

function drawQR(){const el=$("#bbqr");const gens=[...document.querySelectorAll(".qrgen")];if(!el&&!gens.length)return;
  if(!window.QRCode){if(!drawQR.loading){drawQR.loading=true;const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";s.onload=()=>drawQR();document.head.appendChild(s)}return}
  const mk=(e,txt)=>{e.innerHTML="";const sz=Math.max(96,Math.round(e.clientWidth||140));try{new QRCode(e,{text:txt,width:sz,height:sz,colorDark:"#000000",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M})}catch{}};if(el)mk(el,siteUrl());gens.forEach(g=>mk(g,g.dataset.qr))}
setInterval(()=>{bbTick();if(route()=="bigboard"||route()=="scoreboard"||route()=="bales"||route()=="live"||route()=="results"||route()=="tm")render()},60e3);

/* ================= Private player emails (commissioner only) ================= */
let contacts={},contactSub=null,lastContactKey="";
const PRIV_NOTE="Your email is only visible to the commissioner, so we can contact winners.";
async function saveContact(){if(mode!="shared"||!authUser||!authUser.email||!myId)return;const k=authUser.email+"|"+ownerName()+"|"+me.name;if(k==lastContactKey)return;
  try{await fs.setDoc(LDOC("contacts",myId),{email:authUser.email,name:ownerName(),team:(me.name||"").slice(0,40),at:Date.now()});lastContactKey=k}catch(e){console.warn("contact",e&&e.code)}}
function watchContacts(){if(mode!="shared")return;if(isAdmin&&!contactSub){contactSub=fs.onSnapshot(LC("contacts"),s=>{contacts={};s.docs.forEach(d=>{const x=d.data();contacts[d.id]={email:String(x.email||""),name:String(x.name||""),team:String(x.team||"")}});render()},e=>{console.warn("contacts",e&&e.code);contactSub=null})}
  else if(!isAdmin&&contactSub){contactSub();contactSub=null;contacts={}}}
const emailOf=id=>(contacts[id]&&contacts[id].email)||"";
let emOpen=false,rmOpen=false,rmArm=null;
function emailsBlock(rows,btnLabel,collapse){const list=rows.filter(r=>r.email);const all=[...new Set(list.map(r=>r.email))].join(", ");
  const tbl=`<table class="emt"><thead><tr><th>${rows[0]&&rows[0].label!=null?"Award":"Team"}</th><th>Manager</th><th>Email</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.label!=null?r.label+": "+r.team:r.team)}</td><td>${esc(r.owner)}</td><td>${r.email?`<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>`:`<span class="meta">Not recorded yet</span>`}</td></tr>`).join("")}</tbody></table>`;
  const btn=`<div class="row"><button class="btn" data-act="copyemails" data-e="${esc(all)}" ${all?"":"disabled"}>${btnLabel} (${new Set(list.map(r=>r.email)).size})</button></div>`;
  if(!collapse)return tbl+btn;
  const missing=rows.length-list.length;
  return`${btn}<details class="emd" id="emd"${emOpen?" open":""}><summary>${emOpen?"Hide":"Show"} the list: ${rows.length} team${rows.length==1?"":"s"}, ${list.length} email${list.length==1?"":"s"} recorded${missing?`, ${missing} not yet`:""}</summary>${tbl}</details>`}
async function copyText(t){try{await navigator.clipboard.writeText(t);toast("Copied. Paste into the BCC line of your email.");return}catch{}
  const ta=document.createElement("textarea");ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand("copy");toast("Copied. Paste into the BCC line of your email.")}catch{toast("Couldn't copy. Select the emails and copy them yourself.")}ta.remove()}

function startLocal(){if(mode=="shared")return;mode="local";isAdmin=true;isOwner=true;
  if(EOS_ROSTER)try{const x=JSON.parse(localStorage.getItem("rfRoster:"+LID)||"{}");ROSTER=JSON.parse(x.list||"[]");rosterAt=+x.at||0}catch{}
  try{EXTRA=cleanExtra({list:JSON.parse(localStorage.getItem("rfExtra")||"[]")});extrasLoaded=true;buildPool(season||HOME)}catch{extrasLoaded=true}NEWS=devNews();SCHED=loadLocalSched();INFO=loadLocalInfo();BALES=loadLocalBales();if(Object.keys(BALES).length)buildPool(season||HOME);
  try{const d=JSON.parse(localStorage.getItem(LS)||"null");if(d){league=cleanLeague(d.league);me=cleanTeam(d.me,"me")}}catch{}
  try{const d=JSON.parse(localStorage.getItem(LSP)||"null");if(d){posts=(d.posts||[]).map(p=>cleanPost(p,p.id));reacts=d.reacts||[]}}catch{}
  me.id="me";teams=[me];render(true)}
/* ---- Archer list from Eyes on Score (leagues whose roster source is "eos") ---- */
let rosterMsg="";
function rosterView(){const n=ROSTER.filter(r=>!r.out).length,o=ROSTER.filter(r=>r.out).length,when=rosterAt?new Date(rosterAt).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
  return`<h3 class="sec">Archer list from Eyes on Score</h3><div class="imp"><p class="meta">${n} archer${n==1?"":"s"} registered${o?` · ${o} withdrawn or moved`:""}${when?" · updated "+esc(when):" · not pulled yet"}. New registrations, withdrawals and division changes come in when you refresh. Teams keep their picks; a withdrawn archer is replaced by auto-pick at the lock.</p>${rosterMsg?`<p class="meta"><b>${esc(rosterMsg)}</b></p>`:""}<div class="row" style="margin:0"><button class="btn" data-act="rosterpull">Refresh archer list</button></div></div>`}
async function rosterPull(){if(!EOS_ROSTER||!isAdmin)return;rosterMsg="Refreshing…";render(true);
  try{const F=await fetchRoster({tournamentId:EV.scoring.tournamentId,allowed:EV.divisions});const m=mergeRoster(ROSTER,F);const doc={at:Date.now(),list:JSON.stringify(m.list)};
    if(mode=="shared"&&!devTest)await fs.setDoc(LD("roster"),doc);else{try{localStorage.setItem("rfRoster:"+LID,JSON.stringify(doc))}catch{}}
    ROSTER=m.list;rosterAt=doc.at;buildPool(season||HOME);poolChanged();
    rosterMsg=`Updated: ${F.length} registered${m.added?`, ${m.added} new`:""}${m.moved?`, ${m.moved} changed division`:""}${m.out?`, ${m.out} withdrew`:""}.`}
  catch(e){rosterMsg="Couldn't refresh: "+((e&&e.message)||e)}render(true)}
function poolChanged(){buildProj();if(mode=="local"){me=cleanTeam(me,"me");me.id="me";teams=[me];return}
  teams=teamsRaw.map(t=>cleanTeam(t.data,t.id));if(authUser&&loadedMine){adoptMine();overlayMine()}}
function adoptMine(){const mine=teams.find(t=>t.id==myId);me=mine?{name:mine.name,picks:[...(mine._op||mine.picks)],cap:mine._op?mine._oc:mine.cap}:{name:"",picks:Array(7).fill(null),cap:null}}
function overlayMine(){if(!authUser)return;const i=teams.findIndex(t=>t.id==myId);const live={id:myId,owner:ownerName(),name:me.name,picks:[...(me._op||me.picks)],cap:me._op?me._oc:me.cap};if(i<0)teams.push(live);else teams[i]=live}

buildProj();render(true);
if(SELF_FEED)setTimeout(selfPull,800);
(async()=>{if(!firebaseConfig.apiKey||String(firebaseConfig.apiKey).startsWith("PASTE"))return startLocal();
  const slowT=setTimeout(()=>{slow=true;if(mode=="loading")render()},10000);
  let app;
  try{const fbApp=await import(SDK+"firebase-app.js");[fs,fa]=await Promise.all([import(SDK+"firebase-firestore.js"),import(SDK+"firebase-auth.js")]);
    app=fbApp.initializeApp(firebaseConfig);db=fs.getFirestore(app);auth=fa.getAuth(app)}
  catch(e){clearTimeout(slowT);console.error(e);return startLocal()}
  let teamsLoaded=false;
  fs.onSnapshot(LC("teams"),s=>{clearTimeout(slowT);teamsRaw=s.docs.map(d=>({id:d.id,data:d.data()}));teams=teamsRaw.map(t=>cleanTeam(t.data,t.id));
      if(!s.metadata.fromCache)teamsLoaded=true;
      if(authUser&&!loadedMine&&teamsLoaded&&extrasLoaded){loadedMine=true;adoptMine();if(me.name)setTimeout(saveContact,500)}
      overlayMine();if(devTest)devTeamsApply();if(mode=="loading")mode="shared";render()},
    e=>{clearTimeout(slowT);console.error(e);mode="shared";render(true)});
  if(EOS_ROSTER)fs.onSnapshot(LD("roster"),d=>{const x=d.exists()?d.data():{};try{ROSTER=JSON.parse(x.list||"[]")}catch{ROSTER=[]}if(SELF_FEED&&lastFresh)ROSTER=mergeRoster(ROSTER,lastFresh).list;rosterAt=+x.at||0;buildPool(season||HOME);poolChanged();render(true)},()=>{});
    fs.onSnapshot(LD("bales"),s=>{const d=s.exists()?s.data():null;realBales=cleanBales(d);if(devTest)return;BALES=realBales;balesAt=d&&d.at||0;buildPool(season);poolChanged();render()},e=>console.warn("bales",e&&e.code));
  fs.onSnapshot(LD("pull"),s=>{PULL=s.exists()?s.data():null;if(route()=="commish")render()},e=>console.warn("pull",e&&e.code));
  fs.onSnapshot(LD("info"),s=>{{const sd=s.exists()?s.data():null;realInfo=cleanInfo(sd);if(realInfo&&!((+(sd&&sd.at)||0)>PAY_AT))realInfo.pay=JSON.parse(JSON.stringify(PAY_DEFAULT))}if(!devTest)INFO=realInfo;if(["schedule","awards","commish","bigboard","scoreboard"].includes(route())&&!infoDraft)render()},e=>console.warn("info",e&&e.code));
  fs.onSnapshot(LD("schedule"),s=>{const d=s.exists()?s.data():null;realSched=cleanSched(d);if(!devTest){SCHED=realSched;schedAt=d&&d.at||0}if(["schedule","commish"].includes(route())&&!schedDraft)render()},e=>console.warn("schedule",e&&e.code));
  fs.onSnapshot(LD("news"),s=>{realNews=cleanNews(s.exists()?s.data():null);NEWS=devTest?devNews():realNews;if(["results","commish","bigboard","scoreboard"].includes(route()))render()},e=>console.warn("news",e&&e.code));
  fs.onSnapshot(LD("extra"),s=>{const L=cleanExtra(s.exists()?s.data():null);const first=!extrasLoaded;extrasLoaded=true;
      if(first||JSON.stringify(L)!=JSON.stringify(EXTRA))applyExtra(L);
      if(authUser&&!loadedMine&&teamsLoaded){loadedMine=true;adoptMine();overlayMine();render()}},e=>{console.warn("extra",e&&e.code);extrasLoaded=true});
  fs.onSnapshot(LD("state"),s=>{realLeague=s.exists()?s.data():null;if(devTest)return;league=withFeed(cleanLeague(realLeague));render()},e=>console.error(e));
  fs.onSnapshot(LD("live"),s=>{realLive=s.exists()?s.data():null;if(devTest||(SELF_FEED&&feedOver))return;live=cleanLive(realLive);if(["results","live","bigboard","scoreboard","team","standings"].includes(route()))render()},e=>console.warn("live",e&&e.code));
  fs.onSnapshot(fs.query(LC("posts"),fs.orderBy("at","desc"),fs.limit(100)),s=>{posts=s.docs.map(d=>cleanPost(d.data(),d.id));render()},e=>console.warn("posts",e&&e.code));
  fs.onSnapshot(LC("reacts"),s=>{reacts=s.docs.map(d=>{const x=d.data();return{id:d.id,uid:String(x.uid||""),post:String(x.post||""),kind:x.kind=="o"?"o":"b"}});render()},e=>console.warn("reacts",e&&e.code));
  fa.onAuthStateChanged(auth,u=>{authUser=u;myId=u?u.uid:null;loadedMine=false;
    {const em=u&&u.emailVerified&&u.email?u.email.toLowerCase():"";
    isOwner=!!em&&em==OWNER_EMAIL;
    isAdmin=!!em&&(isOwner||COMMISSIONER_EMAILS.map(x=>String(x).toLowerCase()).includes(em));
    const flag=()=>{try{localStorage.setItem("rfCommish",isAdmin?"1":"0");window.dispatchEvent(new Event("rfcommish"))}catch{}};flag();
    /* Commissioners the owner added on the Commissioners tab live in the database */
    if(em&&!isAdmin)fs.getDoc(fs.doc(db,"commissioners",em)).then(d=>{if(d.exists()&&authUser===u){isAdmin=true;flag();watchContacts();render(true)}}).catch(()=>{});}
    if(u&&teamsLoaded){loadedMine=true;adoptMine();overlayMine()}
    if(mode=="loading")mode="shared";
    if(u&&me.name)setTimeout(saveContact,500);watchContacts();
    if(!u){me={name:"",picks:Array(7).fill(null),cap:null};teams=teams.filter(t=>t.picks.some(Boolean)||t.name)}
    render(true)});
})();
