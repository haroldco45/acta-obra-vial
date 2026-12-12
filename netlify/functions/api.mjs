// API del Acta de Compromiso Comunitario - Vibras Positivas HM
// Guarda configuración y firmas en Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { createHash, randomUUID } from "node:crypto";

export const config = { path: "/api/*" };

const ACTA_VERSION = "acta-obra-vial-v1";
const MAX_BODY = 400 * 1024; // 400 KB

const DEFAULT_CONFIG = {
  proyecto: "",
  contratista: "",
  interventoria: "",
  ciudad: "Caucasia, Antioquia",
  fecha: "",
  hora: "",
  lugar: "",
  tramoNuevoDireccion: "",
  tramoNuevoInicio: "",
  tramoNuevoFin: "",
  tramoAnteriorDireccion: "",
  locked: false,
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const clean = (v, n = 160) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

function bogotaNow() {
  const d = new Date();
  const txt = new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota", dateStyle: "long", timeStyle: "medium",
  }).format(d);
  return { iso: d.toISOString(), texto: txt + " (hora Colombia, UTC-5)" };
}

function isAdmin(req) {
  const pin = process.env.ADMIN_PIN || "1234";
  return req.headers.get("x-admin-pin") === pin;
}

async function readConfig(store) {
  const c = await store.get("config", { type: "json" });
  return { ...DEFAULT_CONFIG, ...(c || {}) };
}

function actaHash(cfg) {
  const { locked, ...rest } = cfg;
  return sha256(ACTA_VERSION + JSON.stringify(rest));
}

async function listFirmas(store) {
  const { blobs } = await store.list({ prefix: "firmas/" });
  const out = [];
  for (const b of blobs) {
    const f = await store.get(b.key, { type: "json" });
    if (f) out.push(f);
  }
  out.sort((a, b) => a.creado.iso.localeCompare(b.creado.iso));
  return out;
}

export default async (req, context) => {
  const store = getStore({ name: "acta-obra-vial", consistency: "strong" });
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const route = parts[0] || "";

  try {
    // ---------- Público ----------
    if (route === "config" && req.method === "GET") {
      const cfg = await readConfig(store);
      const firmas = await listFirmas(store);
      return json({
        config: cfg,
        actaHash: actaHash(cfg),
        totalAfectados: firmas.filter((f) => f.rol === "afectado").length,
        contratistaFirmo: firmas.some((f) => f.rol === "contratista"),
      });
    }

    if (route === "firmar" && req.method === "POST") {
      const raw = await req.text();
      if (raw.length > MAX_BODY) return json({ error: "La firma es demasiado grande. Bórrela y firme de nuevo." }, 413);
      let b;
      try { b = JSON.parse(raw); } catch { return json({ error: "Datos inválidos." }, 400); }

      const cfg = await readConfig(store);
      if (!cfg.proyecto || !cfg.tramoNuevoDireccion) {
        return json({ error: "El acta todavía no tiene los datos de la obra. Avísele al organizador." }, 409);
      }

      const rol = b.rol === "contratista" ? "contratista" : "afectado";
      const nombre = clean(b.nombre, 120);
      const cedula = clean(b.cedula, 20).replace(/[^\d.]/g, "");
      const firma = String(b.firma || "");

      if (nombre.length < 5) return json({ error: "Escriba su nombre completo." }, 400);
      if (cedula.replace(/\D/g, "").length < 5) return json({ error: "Escriba un número de cédula válido." }, 400);
      if (!firma.startsWith("data:image/png;base64,")) return json({ error: "Falta la firma." }, 400);
      if (b.acepta !== true) return json({ error: "Debe aceptar el contenido del acta." }, 400);

      const firmas = await listFirmas(store);
      const ced = cedula.replace(/\D/g, "");
      if (firmas.some((f) => f.rol === rol && f.cedula.replace(/\D/g, "") === ced)) {
        return json({ error: "Esta cédula ya firmó el acta." }, 409);
      }
      if (rol === "contratista" && firmas.some((f) => f.rol === "contratista")) {
        return json({ error: "La constancia de recibido del contratista ya fue firmada." }, 409);
      }

      const id = randomUUID();
      const creado = bogotaNow();
      const hActa = actaHash(cfg);
      const registro = {
        id, rol, nombre, cedula,
        establecimiento: clean(b.establecimiento, 120),
        direccion: clean(b.direccion, 140),
        telefono: clean(b.telefono, 30),
        cargoEmpresa: clean(b.cargoEmpresa, 140),
        firma,
        creado,
        actaHash: hActa,
        ip: context?.ip || req.headers.get("x-nf-client-connection-ip") || "",
        dispositivo: clean(req.headers.get("user-agent"), 200),
      };
      registro.huella = sha256(
        [hActa, id, rol, nombre, cedula, registro.establecimiento, registro.direccion,
         registro.telefono, registro.cargoEmpresa, creado.iso, sha256(firma)].join("|")
      );

      await store.setJSON(`firmas/${creado.iso}_${id}`, registro);
      // Al haber firmas, se bloquea el texto del acta.
      if (!cfg.locked) await store.setJSON("config", { ...cfg, locked: true });

      return json({ ok: true, id, creado, huella: registro.huella });
    }

    // ---------- Administrador ----------
    if (!isAdmin(req)) return json({ error: "PIN incorrecto." }, 401);

    if (route === "login") return json({ ok: true });

    if (route === "config" && req.method === "POST") {
      const b = await req.json();
      const cfg = await readConfig(store);
      if (cfg.locked && b.forzar !== true) {
        return json({ error: "Ya hay firmas. Cambiar los datos modificaría un acta ya firmada.", locked: true }, 409);
      }
      const nuevo = { ...DEFAULT_CONFIG };
      for (const k of Object.keys(DEFAULT_CONFIG)) if (k !== "locked") nuevo[k] = clean(b[k], 200);
      nuevo.locked = cfg.locked;
      await store.setJSON("config", nuevo);
      return json({ ok: true, config: nuevo });
    }

    if (route === "firmas" && req.method === "GET") {
      const cfg = await readConfig(store);
      return json({ config: cfg, actaHashActual: actaHash(cfg), firmas: await listFirmas(store), generado: bogotaNow() });
    }

    if (route === "firmas" && req.method === "DELETE" && parts[1]) {
      const { blobs } = await store.list({ prefix: "firmas/" });
      const hit = blobs.find((x) => x.key.endsWith("_" + parts[1]));
      if (!hit) return json({ error: "No encontrada." }, 404);
      await store.delete(hit.key);
      const quedan = (await store.list({ prefix: "firmas/" })).blobs.length;
      if (quedan === 0) {
        const cfg = await readConfig(store);
        await store.setJSON("config", { ...cfg, locked: false });
      }
      return json({ ok: true });
    }

    return json({ error: "Ruta no encontrada." }, 404);
  } catch (e) {
    return json({ error: "Error del servidor: " + e.message }, 500);
  }
};
