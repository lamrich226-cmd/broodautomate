// v5.38 (essai du 06/12/2026) : « ingest » enregistre le relevé, RÉPOND au boîtier, et seulement ensuite envoie les notifications
// (EdgeRuntime.waitUntil). Un service de notification lent (Google, Apple) ne fait plus attendre le boîtier.
// Faux Supabase (mémoire) + faux Firebase. Données inventées.
// node --experimental-strip-types --no-warnings tests/ingest/reponse0612.test.mts
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const ICI = path.dirname(new URL(import.meta.url).pathname);
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "ba-rep-")), tmp = path.join(dossier, "ingest.ts");
const SRC = path.join(ICI, "../../supabase/functions/ingest");
for (const f of ["ventes.ts", "fenetre.js", "evadts-parser.js"]) fs.copyFileSync(path.join(SRC, f), path.join(dossier, f));
fs.writeFileSync(tmp, fs.readFileSync(path.join(ICI, "../../supabase/functions/ingest/index.ts"), "utf8").replace('import { createClient } from "jsr:@supabase/supabase-js@2";', 'import { createClient } from "' + path.join(ICI, "faux-supabase.ts") + '";'));
let handler: any; const env: Record<string, string> = {};
(globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: any) => { handler = h; } };
const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
env.FCM_SERVICE_ACCOUNT = JSON.stringify({ client_email: "x@p.iam.gserviceaccount.com", private_key: privateKey, project_id: "projet-test" });
// le service de notification peut être rendu « lent » : les envois restent suspendus jusqu'à ce qu'on les lâche
const pushes: any[] = []; let lent = false; const enAttente: (() => void)[] = []; let panne = false;
(globalThis as any).fetch = async (url: string, o: any) => {
  if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "ya29.test", expires_in: 3600 }));
  if (panne) throw new Error("réseau coupé");
  if (lent) await new Promise<void>((r) => enAttente.push(r));
  pushes.push(JSON.parse(o.body).message); return new Response("{}");
};
// le moteur de Supabase : EdgeRuntime.waitUntil garde la fonction en vie jusqu'à la fin du travail confié
const confies: Promise<unknown>[] = [];
(globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { confies.push(p); } };
const { DB } = await import(path.join(ICI, "faux-supabase.ts"));
await import(tmp);
let ko = 0; const ok = (n: string, c: boolean, x?: unknown) => { console.log((c ? "  OK   " : "  ÉCHEC ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) ko++; };
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const KEY = "cle-inventee-du-boitier-5678";
DB.devices.push({ id: "dev1", name: "Machine 12", machine_id: "FAS-2012", key_hash: sha(KEY), last_seen: new Date(Date.now() - 600000).toISOString(), info: {} });
DB.ba_push_tokens.push({ token: "tel-admin", operateur: false });
const INVENTE = ["DXS*FAS000000001*VA*V1/6*1", "ST*001*0001", "ID1*FAS000000001* FASTER     *0091* !\"f*+120*", "ID5*261201*0930",
  "VA1*637720*501*0*7*0**0", "PA1*11*100*1100*0**1**0*99", "PA2*50*5000*7", "LA1*0*11*100*7*50",
  "EA1*EGS*261201*0925***+120", "EA2*EGS****0", "EA1*EGT*261201*0926***+120", "EA2*EGT****1", "EA1*ECF_38*261201*0800***+120", "EA2*ECF_38****1",
  "EA1*EOA*261201*0805***+120", "EA2*EOA****0", "EA7*2*5", "MA5*ERROR*261201*0800*16*38", "MA5*TEMPER*261201*0804*+170", "G85*0000", "SE*20*001*0001", "DXE*1*1"].join("\r\n") + "\r\n";
const appel = (b: any) => handler(new Request("https://x/ingest", { method: "POST", body: JSON.stringify(b) }));
const delai = (ms: number) => new Promise((r) => setTimeout(() => r("délai"), ms));

let r: any = await appel({ k: KEY, raw: INVENTE, role: "boitier", fw: "1.7.0" });
await Promise.all(confies.splice(0));
ok("1er relevé accepté (journal ancien noté sans notification)", r.status === 200 && DB.device_reports.length === 1 && DB.ba_notifications.length > 0 && DB.ba_notifications.every((n: any) => n.silencieux) && pushes.length === 0, { s: r.status, n: DB.ba_notifications.length });

console.log("\n== Service de notification lent");
lent = true;
const nbAvant = DB.device_reports.length;
r = await Promise.race([appel({ k: KEY, role: "machine", raw: "DXS*FAS*VA*V1/6*1\nEA1*ELB_3*261206*0431\nMA5*ERROR*261206*0430*45*54\nEA1*E45*261206*0430\nDXE*1*1" }), delai(3000)]);
ok("le boîtier reçoit sa réponse (200) sans attendre le service de notification", r !== "délai" && r.status === 200, r === "délai" ? "délai dépassé" : r.status);
ok("le relevé est enregistré AVANT la réponse", DB.device_reports.length === nbAvant + 1, DB.device_reports.length);
ok("les notifications ne sont pas encore parties, mais confiées au moteur (waitUntil)", pushes.length === 0 && confies.length === 1, { pushes: pushes.length, confies: confies.length });
for (let i = 0; i < 50 && !enAttente.length; i++) await new Promise((x) => setTimeout(x, 20));
lent = false; enAttente.splice(0).forEach((f) => f());
await Promise.race([Promise.all(confies.splice(0)), delai(5000)]);
ok("puis la notification part (les 2 pannes nouvelles, regroupées en un seul envoi)", pushes.length === 1 && /2 alertes/.test(String(pushes[0].notification && pushes[0].notification.title)), pushes.map((p) => p.notification && p.notification.title));

console.log("\n== Service de notification en panne");
panne = true;
r = await appel({ k: KEY, role: "machine", raw: "DXS*FAS*VA*V1/6*1\nEA1*ELB_4*261206*0531\nDXE*1*1" });
let erreur: unknown = null;
try { await Promise.all(confies.splice(0)); } catch (e) { erreur = e; }
ok("réseau coupé pendant les notifications : le relevé est quand même accepté et enregistré", r.status === 200 && DB.device_reports.length === nbAvant + 2, r.status);
ok("aucune erreur ne s'échappe du travail en arrière-plan", erreur === null, String(erreur));
ok("la notification reste « à envoyer » (repartira au prochain passage)", DB.ba_notifications.some((n: any) => !n.silencieux && !n.envoye_at && /ELB|épuis|vide/i.test(JSON.stringify(n))) || DB.ba_notifications.some((n: any) => !n.silencieux && !n.envoye_at), DB.ba_notifications.map((n: any) => ({ t: n.titre, e: n.envoye_at, s: n.silencieux })));
panne = false;

console.log("\n== Sans EdgeRuntime (essais locaux) : comme avant, les notifications partent avant la réponse");
delete (globalThis as any).EdgeRuntime;
const p0 = pushes.length;
r = await appel({ k: KEY, role: "machine", raw: "DXS*FAS*VA*V1/6*1\nEA1*ELB_5*261206*0631\nDXE*1*1" });
ok("réponse 200 et notification déjà partie", r.status === 200 && pushes.length > p0, { s: r.status, avant: p0, apres: pushes.length });
if (ko) { console.log("\n" + ko + " ÉCHEC(S)"); process.exit(1); } else console.log("\nTOUT EST OK");
