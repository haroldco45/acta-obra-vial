// Texto del acta (idéntico al documento original) y utilidades compartidas.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const val = (v, ph) => (v && String(v).trim() ? `<b>${esc(v)}</b>` : `<span class="ph">[${esc(ph)}]</span>`);

function actaEncabezado(c) {
  return `
  <h1 class="acta-title">ACTA DE REUNIÓN Y CONSTANCIA DE COMPROMISO COMUNITARIO DE OBRA CIVIL</h1>
  <table class="acta-head">
    <tr><th>Proyecto / Obra:</th><td>${val(c.proyecto, "Nombre o número del contrato de obra")}</td></tr>
    <tr><th>Contratista / Entidad Ejecutora:</th><td>${val(c.contratista, "Nombre de la empresa constructora o entidad responsable")}</td></tr>
    <tr><th>Interventoría:</th><td>${c.interventoria ? `<b>${esc(c.interventoria)}</b>` : "No aplica"}</td></tr>
    <tr><th>Ciudad y Fecha:</th><td>${val(c.ciudad, "Ciudad / Municipio")}, ${val(c.fecha, "Día de Mes de 2026")}</td></tr>
    <tr><th>Hora:</th><td>${val(c.hora, "Hora de inicio")}</td></tr>
    <tr><th>Lugar de reunión:</th><td>${val(c.lugar, "Dirección exacta o punto de encuentro")}</td></tr>
  </table>`;
}

function actaCuerpo(c) {
  return `
  <h2>1. OBJETO DEL ACTA</h2>
  <p>Dejar constancia formal de la manifestación, exigencia y acuerdo establecido entre los comerciantes, residentes, trabajadores y demás ciudadanos afectados por las obras de intervención vial, y los representantes de la obra/contratista, respecto a la programación, apertura y demolición de los tramos viales en el sector.</p>

  <h2>2. ANTECEDENTES Y PROBLEMÁTICA EXPUESTA</h2>
  <p>Los abajo firmantes, en calidad de propietarios de establecimientos comerciales, empresarios, empleados y habitantes directamente perjudicados por la ejecución de las obras viales, manifiestan su inconformidad y dejan constancia de las siguientes afectaciones:</p>
  <ul>
    <li><b>Desorden operativo y mala programación:</b> La ejecución desarticulada de las actividades de construcción, sumada a la apertura simultánea de frentes de obra sin concluir los tramos previamente intervenidos, ha generado bloqueos prolongados, falta de señalización adecuada y deterioro en la movilidad peatonal y vehicular del sector.</li>
    <li><b>Detrimento económico y pérdida de ventas:</b> Como consecuencia directa de las demoliciones inconclusas y el cierre prolongado de las vías, los negocios del sector han sufrido una disminución drástica en el flujo de clientes, lo que representa un grave detrimento en sus ingresos mensuales y pone en riesgo la sostenibilidad financiera de múltiples establecimientos comerciales.</li>
    <li><b>Afectación laboral y social:</b> La caída sostenida en las ventas repercute directamente en la estabilidad laboral de decenas de empleados y familias que dependen de la actividad económica de la zona, quienes ven amenazados sus puestos de trabajo e ingresos por la falta de cumplimiento en los cronogramas de entrega.</li>
  </ul>

  <h2>3. COMPROMISO Y CONDICIÓN DE NO INTERVENCIÓN</h2>
  <p>En virtud de lo anterior, la comunidad y el sector comercial afectado establecen de manera unánime e irrevocable la siguiente condición para la continuidad de los trabajos en el sector:</p>
  <ol>
    <li><b>Suspensión de nuevas aperturas o demoliciones:</b> No se permitirá bajo ninguna circunstancia la apertura, rotura, excavación ni demolición de la calzada o andenes en el tramo ubicado en la ${val(c.tramoNuevoDireccion, "Dirección del nuevo tramo")}, comprendido entre ${val(c.tramoNuevoInicio, "Punto de inicio")} y ${val(c.tramoNuevoFin, "Punto de finalización")}.</li>
    <li><b>Condición previa de cumplimiento al 100%:</b> El inicio de cualquier actividad de demolición o intervención en el tramo mencionado en el numeral anterior queda estrictamente condicionado a que el contratista haya <b>terminado al 100% la totalidad de la pavimentación en asfalto, demarcación, limpieza de escombros y habilitación total al tránsito vehicular y peatonal</b> del tramo anterior, ubicado en la ${val(c.tramoAnteriorDireccion, "Dirección del tramo anterior")}.</li>
  </ol>

  <h2>4. CONSTANCIA Y FIRMAS DE LOS AFECTADOS</h2>
  <p>Para constancia de lo aquí expuesto y en señal de respaldo a la presente determinación, firman los comerciantes, empresarios, trabajadores y ciudadanos afectados del sector, advirtiendo que, de incumplirse lo aquí pactado, se procederá a interponer las acciones legales, administrativas y de control ciudadano ante las autoridades competentes (Alcaldía, Secretaría de Infraestructura, Personería y Contraloría).</p>`;
}

async function api(path, opts = {}) {
  const pin = sessionStorageSafe("get", "acta_pin");
  const headers = { "content-type": "application/json", ...(opts.headers || {}) };
  if (pin) headers["x-admin-pin"] = pin;
  const r = await fetch("/api/" + path, { ...opts, headers });
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(data.error || "Error de conexión"), { status: r.status, data });
  return data;
}

function sessionStorageSafe(op, k, v) {
  try {
    if (op === "get") return sessionStorage.getItem(k);
    if (op === "set") return sessionStorage.setItem(k, v);
    if (op === "del") return sessionStorage.removeItem(k);
  } catch { return null; }
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

// En GitHub Pages no hay servidor para guardar firmas: avisar que se use Netlify.
if (/github\.io$/.test(location.hostname)) {
  document.addEventListener("DOMContentLoaded", () => {
    const d = document.createElement("div");
    d.style.cssText = "background:#c53030;color:#fff;padding:14px;text-align:center;font:600 15px system-ui";
    d.textContent = "Esta app no funciona en GitHub Pages porque necesita el servidor de Netlify para guardar las firmas. Ábrala desde su enlace de Netlify.";
    document.body.prepend(d);
  });
}
