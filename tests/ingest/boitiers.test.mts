// v5.40.1 — Le serveur marche avec les DEUX boîtiers : v1.7 (en service) et v2.0.1 (téléversé ensuite sur le même boîtier).
// Messages fabriqués par les vrais programmes dans le simulateur (messages-boitiers.json, relevé inventé), par HTTPS et par UDP.
// node --experimental-strip-types --no-warnings tests/ingest/boitiers.test.mts
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const ICI = path.dirname(new URL(import.meta.url).pathname), SRC = path.join(ICI, "../../supabase/functions/ingest");
const ICCID = "89882280666680646327", SECRET = "s".repeat(40), CLE = "0123456789abcdef0123456789abcdef";
const env: Record<string, string> = { INGEST_UDP_SECRET: SECRET };
let handler: any; (globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: any) => { handler = h; } };
(globalThis as any).fetch = async () => new Response("{}");
console.warn = () => {};
let ko = 0; const ok = (n: string, c: boolean, x?: unknown) => { console.log((c ? "  OK   " : "  ÉCHEC ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) ko++; };
const M = JSON.parse(fs.readFileSync(path.join(ICI, "messages-boitiers.json"), "utf8"));
const NOUVEAUX = ["ram", "ramin", "rambl", "diag", "diagAt", "majr", "majrAt", "secours"];
// l'état du boîtier tel que la v5.39.9 l'enregistrait : un boîtier v1.7 ne doit rien avoir de plus, ni de moins
const V1 = ["fw", "mode", "seq", "up", "rssi", "op", "st", "stok", "lok", "hb", "rd", "lu", "ko", "premier", "ec", "porte", "pw", "pws", "pwv", "pwq"];

for (const canal of ["UDP", "HTTPS"]) {
  console.log("== " + canal);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ba-boitiers-")); fs.writeFileSync(path.join(d, "package.json"), '{"type":"module"}');
  for (const f of ["ventes.ts", "fenetre.js", "evadts-parser.js"]) fs.copyFileSync(path.join(SRC, f), path.join(d, f));
  fs.copyFileSync(path.join(ICI, "faux-supabase.ts"), path.join(d, "faux.ts"));
  fs.writeFileSync(path.join(d, "index.ts"), fs.readFileSync(path.join(SRC, "index.ts"), "utf8").replace('import { createClient } from "jsr:@supabase/supabase-js@2";', 'import { createClient } from "./faux.ts";'));
  const { DB } = await import(path.join(d, "faux.ts")); await import(path.join(d, "index.ts")); DB.ba_coupures = [];
  DB.devices.push({ id: "dev1", name: "Melrose", machine_id: "FAS-1", key_hash: crypto.createHash("sha256").update(CLE).digest("hex"), iccid: ICCID, last_seen: new Date().toISOString(), info: {} });
  const envoyer = async (m: any) => { const b = canal === "UDP" ? { ...m, iccid: ICCID } : { k: CLE, ...m };
    const r = await handler(new Request("https://x/ingest", { method: "POST", headers: canal === "UDP" ? { "x-ba-udp": SECRET } : {}, body: JSON.stringify(b) })); return { s: r.status, j: await r.json() }; };
  const info = () => DB.devices[0].info;
  let acc = 0; for (const m of M[canal].v17) { const r = await envoyer(m); if (r.s === 200 && r.j.ok) acc++; }
  ok("boîtier v1.7.0 : " + acc + "/" + M[canal].v17.length + " messages acceptés", acc === M[canal].v17.length);
  ok("v1.7.0 : exactement le même état qu'avant la v5.40 (aucun champ nouveau)", Object.keys(info()).sort().join() === [...V1].sort().join(), Object.keys(info()));
  acc = 0; for (const m of M[canal].v201) { const r = await envoyer(m); if (r.s === 200 && r.j.ok) acc++; }
  ok("même boîtier passé en v2.0.1 : " + acc + "/" + M[canal].v201.length + " messages acceptés", acc === M[canal].v201.length && /^2\.0\.1/.test(info().fw), info());
  ok("v2.0.1 : mémoire libre enregistrée, porte et journal des coupures gardés", info().ram > 0 && info().ramin > 0 && info().rambl > 0 && info().porte && info().pws, info());
  ok("tous les relevés rangés, dans l'ordre", DB.device_reports.length === [...M[canal].v17, ...M[canal].v201].filter((m: any) => m.raw).length);
  const vie = { ...M[canal].v201[0] }; delete vie.raw; delete vie.role; delete vie.liste;
  await envoyer({ ...vie, stok: false, st: "Lecture ratée", diag: "> 05 06 40\n< 15" }); await envoyer(vie);
  ok("derniers messages avant la panne : gardés jusqu'à la panne suivante", /05 06/.test(info().diag) && !!info().diagAt, info());
  await envoyer({ ...vie, secours: true }); const s1 = info().secours; await envoyer(vie);
  ok("code de secours : signalé, puis effacé quand le code normal revient", s1 === true && !("secours" in info()), info());
  await envoyer({ ...vie, majr: "vérification : MD5" }); ok("résultat d'une mise à jour à distance : gardé", info().majr === "vérification : MD5" && !!info().majrAt, info());
  const r = await envoyer(M[canal].v17[1]);
  ok("boîtier remis en v1.7.0 : accepté, mémoire libre retirée", r.s === 200 && /^1\.7\.0/.test(info().fw) && !("ram" in info()), info());
  ok("champs nouveaux connus de l'essai", Object.keys(info()).every(k => V1.includes(k) || NOUVEAUX.includes(k)), Object.keys(info()));
}
console.log(ko ? ko + " ÉCHEC(S)" : "TOUT EST BON"); process.exit(ko ? 1 : 0);
