const DB_NAME = "venciditos-local-v1";
const DB_VERSION = 1;
let db;
let selectedCondition = "expired";
let activeMonth = "";
let toastTimer;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const fmt = (n) => new Intl.NumberFormat("es-PE").format(Number(n || 0));
const monthNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
};
const monthLabel = (month) => {
  if (!month) return "";
  const [y,m] = month.split("-").map(Number);
  return new Date(y, m-1, 1).toLocaleDateString("es-PE", {month:"long", year:"numeric"});
};
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function showToast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const d = request.result;
      if (!d.objectStoreNames.contains("products")) d.createObjectStore("products", {keyPath:"id"});
      if (!d.objectStoreNames.contains("inventories")) d.createObjectStore("inventories", {keyPath:"month"});
      if (!d.objectStoreNames.contains("movements")) {
        const store = d.createObjectStore("movements", {keyPath:"id"});
        store.createIndex("month", "month", {unique:false});
      }
      if (!d.objectStoreNames.contains("settings")) d.createObjectStore("settings", {keyPath:"key"});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function requestPromise(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function all(storeName) {
  return requestPromise(db.transaction(storeName,"readonly").objectStore(storeName).getAll());
}
async function get(storeName,key) {
  return requestPromise(db.transaction(storeName,"readonly").objectStore(storeName).get(key));
}
async function put(storeName,value) {
  return requestPromise(db.transaction(storeName,"readwrite").objectStore(storeName).put(value));
}
async function remove(storeName,key) {
  return requestPromise(db.transaction(storeName,"readwrite").objectStore(storeName).delete(key));
}
async function clearStore(storeName) {
  return requestPromise(db.transaction(storeName,"readwrite").objectStore(storeName).clear());
}
async function getMonthMovements(month=activeMonth) {
  return requestPromise(db.transaction("movements","readonly").objectStore("movements").index("month").getAll(month));
}
async function getWorker() {
  const value = await get("settings","workerName");
  return value?.value || "";
}
async function setWorker(value) {
  await put("settings",{key:"workerName",value});
}
async function ensureInventory(month) {
  let inventory = await get("inventories",month);
  if (!inventory) {
    inventory = {month, createdAt:new Date().toISOString(), status:"open"};
    await put("inventories",inventory);
  }
  return inventory;
}
async function init() {
  try {
    db = await openDB();
    activeMonth = monthNow();
    $("#monthInput").value = activeMonth;
    $("#workerInput").value = await getWorker();
    await ensureInventory(activeMonth);
    bindEvents();
    await refreshAll();
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(()=>{});
    }
  } catch (error) {
    console.error(error);
    showToast("No se pudo abrir el almacenamiento de este dispositivo.");
  }
}

function bindEvents() {
  $$(".tab").forEach(btn => btn.addEventListener("click", () => {
    $$(".tab").forEach(x => x.classList.toggle("active", x===btn));
    $$(".view").forEach(x => x.classList.toggle("active", x.id===btn.dataset.view));
    if (btn.dataset.view==="reportView") refreshAll();
  }));
  $("#monthInput").addEventListener("change", async e => {
    activeMonth = e.target.value || monthNow();
    e.target.value = activeMonth;
    await ensureInventory(activeMonth);
    await refreshAll();
  });
  $("#workerInput").addEventListener("change", async e => {
    await setWorker(e.target.value.trim());
    showToast("Responsable actualizado.");
  });
  $("#productSearch").addEventListener("input", renderProductSelect);
  $("#productSelect").addEventListener("change", renderSelectedProduct);
  $("#expiredBtn").addEventListener("click", () => setCondition("expired"));
  $("#brokenBtn").addEventListener("click", () => setCondition("broken"));
  $$(".quick-buttons button").forEach(btn => btn.addEventListener("click", () => {
    const input = $("#quantityInput");
    input.value = Math.max(0, Number(input.value)||0) + Number(btn.dataset.addQty);
  }));
  $("#addMovementBtn").addEventListener("click", addMovement);
  $("#productForm").addEventListener("submit", saveProduct);
  $("#cancelEditBtn").addEventListener("click", resetProductForm);
  $("#productList").addEventListener("click", productListAction);
  $("#recentMovements").addEventListener("click", movementAction);
  $("#exportExcelBtn").addEventListener("click", exportExcel);
  $("#backupBtn").addEventListener("click", exportBackup);
  $("#restoreInput").addEventListener("change", restoreBackup);
}
function setCondition(condition) {
  selectedCondition = condition;
  $("#expiredBtn").classList.toggle("selected",condition==="expired");
  $("#brokenBtn").classList.toggle("selected",condition==="broken");
  $("#expiredBtn").setAttribute("aria-pressed",String(condition==="expired"));
  $("#brokenBtn").setAttribute("aria-pressed",String(condition==="broken"));
}
async function refreshAll() {
  const [products,movements] = await Promise.all([all("products"),getMonthMovements()]);
  renderProductSelect(products);
  renderSelectedProduct();
  renderRecent(movements);
  renderProducts(products);
  renderSummary(movements);
}
async function renderProductSelect(productsArg) {
  const products = productsArg || await all("products");
  const search = ($("#productSearch").value||"").trim().toLocaleLowerCase("es");
  const active = products.filter(p => p.active !== false && `${p.brand} ${p.name} ${p.grammage}`.toLocaleLowerCase("es").includes(search));
  const select = $("#productSelect");
  const previous = select.value;
  select.innerHTML = active.length ? active.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.brand)} · ${escapeHtml(p.name)} · ${escapeHtml(p.grammage)}</option>`).join("") : `<option value="">${products.length ? "No hay coincidencias" : "Primero agrega productos al catálogo"}</option>`;
  if (active.some(p=>p.id===previous)) select.value = previous;
  renderSelectedProduct();
}
async function renderSelectedProduct() {
  const id = $("#productSelect").value;
  const p = id ? await get("products",id) : null;
  if (!p) {
    $("#selectedProductInfo").textContent = "Selecciona un producto para ver sus presentaciones.";
    $("#presentationSelect").value = "unit";
    return;
  }
  $("#selectedProductInfo").textContent = `Paquete: ${p.unitsPerPack} unidades · Caja: ${p.unitsPerPack*p.packsPerCase} unidades`;
}
async function addMovement() {
  const productId = $("#productSelect").value;
  const product = productId ? await get("products",productId) : null;
  const quantity = Number($("#quantityInput").value);
  const presentation = $("#presentationSelect").value;
  const worker = ($("#workerInput").value||"").trim();
  if (!product) return showToast("Primero selecciona un producto.");
  if (!Number.isSafeInteger(quantity) || quantity < 1) return showToast("Ingresa una cantidad entera mayor que cero.");
  if (!worker) {
    $("#workerInput").focus();
    return showToast("Escribe el nombre del responsable.");
  }
  const multiplier = presentation==="case" ? product.unitsPerPack*product.packsPerCase : presentation==="pack" ? product.unitsPerPack : 1;
  const units = quantity * multiplier;
  if (!Number.isSafeInteger(units) || units < 1) return showToast("La conversión supera el límite permitido.");
  const movement = {
    id:uid(), month:activeMonth, productId:product.id,
    brand:product.brand, name:product.name, grammage:product.grammage,
    condition:selectedCondition, quantity, presentation, units,
    worker, createdAt:new Date().toISOString()
  };
  await put("movements",movement);
  $("#quantityInput").value = "1";
  await refreshAll();
  showToast(`Registrado: ${fmt(units)} unidad(es) ${selectedCondition==="expired"?"vencidas":"rotas"}.`);
}
function presentationLabel(p) { return p==="case"?"caja(s)":p==="pack"?"paquete(s)":"unidad(es)"; }
function conditionLabel(c) { return c==="expired"?"Vencido":"Roto"; }

async function saveProduct(event) {
  event.preventDefault();
  const id = $("#editProductId").value || uid();
  const brand = $("#brandInput").value.trim();
  const name = $("#nameInput").value.trim();
  const grammage = $("#grammageInput").value.trim();
  const unitsPerPack = Number($("#unitsPerPackInput").value);
  const packsPerCase = Number($("#packsPerCaseInput").value);
  if (!brand || !name || !grammage) return showToast("Completa marca, producto y gramaje.");
  if (!Number.isSafeInteger(unitsPerPack)||unitsPerPack<1||!Number.isSafeInteger(packsPerCase)||packsPerCase<1) return showToast("Las conversiones deben ser números enteros desde 1.");
  const existing = await get("products",id);
  await put("products",{id,brand,name,grammage,unitsPerPack,packsPerCase,active:existing?.active!==false,createdAt:existing?.createdAt||new Date().toISOString()});
  resetProductForm();
  await refreshAll();
  showToast(existing?"Producto actualizado.":"Producto agregado al catálogo.");
}
function resetProductForm() {
  $("#productForm").reset();
  $("#editProductId").value="";
  $("#unitsPerPackInput").value="1";
  $("#packsPerCaseInput").value="1";
  $("#productFormTitle").textContent="Agregar producto";
  $("#saveProductBtn").textContent="Guardar producto";
  $("#cancelEditBtn").classList.add("hidden");
}
async function renderProducts(productsArg) {
  const products = productsArg || await all("products");
  $("#productCount").textContent = `${products.length} producto(s)`;
  const list = $("#productList");
  if (!products.length) {
    list.innerHTML = `<div class="panel empty">Todavía no hay productos. Agrega el primero con el formulario.</div>`;
    return;
  }
  list.innerHTML = products.sort((a,b)=>a.brand.localeCompare(b.brand,"es")||a.name.localeCompare(b.name,"es")).map(p => `
    <article class="product-item">
      <div><strong>${escapeHtml(p.brand)} · ${escapeHtml(p.name)}</strong><small>${escapeHtml(p.grammage)} · Paquete: ${fmt(p.unitsPerPack)} unid. · Caja: ${fmt(p.unitsPerPack*p.packsPerCase)} unid. ${p.active===false?"· Inactivo":""}</small></div>
      <div class="product-actions">
        <button class="small-btn" data-edit="${escapeHtml(p.id)}" type="button">Editar</button>
        <button class="small-btn ${p.active===false?"":"danger"}" data-toggle="${escapeHtml(p.id)}" type="button">${p.active===false?"Activar":"Desactivar"}</button>
      </div>
    </article>`).join("");
}
async function productListAction(event) {
  const editId = event.target.dataset.edit;
  const toggleId = event.target.dataset.toggle;
  if (editId) {
    const p = await get("products",editId);
    if (!p) return;
    $("#editProductId").value=p.id;
    $("#brandInput").value=p.brand;
    $("#nameInput").value=p.name;
    $("#grammageInput").value=p.grammage;
    $("#unitsPerPackInput").value=p.unitsPerPack;
    $("#packsPerCaseInput").value=p.packsPerCase;
    $("#productFormTitle").textContent="Editar producto";
    $("#saveProductBtn").textContent="Guardar cambios";
    $("#cancelEditBtn").classList.remove("hidden");
    window.scrollTo({top:0,behavior:"smooth"});
  }
  if (toggleId) {
    const p = await get("products",toggleId);
    if (!p) return;
    p.active = p.active===false;
    await put("products",p);
    await refreshAll();
    showToast(p.active?"Producto activado.":"Producto desactivado.");
  }
}
async function movementAction(event) {
  const id = event.target.dataset.delete;
  if (!id) return;
  if (!confirm("¿Eliminar este registro? Los totales se recalcularán.")) return;
  await remove("movements",id);
  await refreshAll();
  showToast("Registro eliminado y totales actualizados.");
}
function aggregate(movements) {
  const map = new Map();
  for (const m of movements) {
    const key = `${m.productId}|${m.brand}|${m.name}|${m.grammage}`;
    if (!map.has(key)) map.set(key,{brand:m.brand,name:m.name,grammage:m.grammage,expired:0,broken:0,total:0});
    const row = map.get(key);
    if (m.condition==="expired") row.expired += m.units;
    else row.broken += m.units;
    row.total += m.units;
  }
  return [...map.values()].sort((a,b)=>a.brand.localeCompare(b.brand,"es")||a.name.localeCompare(b.name,"es")||a.grammage.localeCompare(b.grammage,"es"));
}
function totals(movements) {
  return movements.reduce((acc,m)=>{ if(m.condition==="expired") acc.expired+=m.units; else acc.broken+=m.units; acc.total+=m.units; return acc; },{expired:0,broken:0,total:0});
}
function renderSummary(movements) {
  const t=totals(movements), rows=aggregate(movements);
  $("#totalExpired").textContent=fmt(t.expired);
  $("#totalBroken").textContent=fmt(t.broken);
  $("#totalAll").textContent=fmt(t.total);
  $("#reportExpired").textContent=fmt(t.expired);
  $("#reportBroken").textContent=fmt(t.broken);
  $("#reportAll").textContent=fmt(t.total);
  $("#summaryBody").innerHTML=rows.length?rows.map(r=>`<tr><td>${escapeHtml(r.brand)} · ${escapeHtml(r.name)}</td><td>${escapeHtml(r.grammage)}</td><td>${fmt(r.expired)}</td><td>${fmt(r.broken)}</td><td><strong>${fmt(r.total)}</strong></td></tr>`).join(""):`<tr><td colspan="5" class="empty-cell">Sin registros todavía.</td></tr>`;
}
function renderRecent(movements) {
  const list=$("#recentMovements");
  $("#movementCount").textContent=`${movements.length} registro(s)`;
  const recent=[...movements].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,15);
  if(!recent.length){list.innerHTML=`<p class="empty">Todavía no hay registros en este mes.</p>`;return;}
  list.innerHTML=recent.map(m=>{
    const date=new Date(m.createdAt).toLocaleString("es-PE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
    return `<div class="movement-item"><div class="movement-main"><strong>${escapeHtml(m.brand)} · ${escapeHtml(m.name)} · ${escapeHtml(m.grammage)}</strong><small>${conditionLabel(m.condition)} · ${fmt(m.quantity)} ${presentationLabel(m.presentation)} · ${escapeHtml(m.worker)} · ${date}</small></div><div class="movement-qty"><strong>${fmt(m.units)}</strong><small>unidades</small></div><button class="delete-movement" data-delete="${escapeHtml(m.id)}" type="button" aria-label="Eliminar registro">×</button></div>`;
  }).join("");
}

function xmlEscape(value) {
  return String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
}
function excelCell(value, type="String", style="") {
  const styleAttr=style?` ss:StyleID="${style}"`:"";
  return `<Cell${styleAttr}><Data ss:Type="${type}">${xmlEscape(value)}</Data></Cell>`;
}
function excelRow(values) { return `<Row>${values.join("")}</Row>`; }
async function exportExcel() {
  const movements=await getMonthMovements();
  if(!movements.length) return showToast("Todavía no hay registros para exportar.");
  const rows=aggregate(movements), t=totals(movements), worker=($("#workerInput").value||"").trim()||"Sin indicar";
  const summaryRows=[
    excelRow([excelCell("VENCIDITOS · RESUMEN DE INVENTARIO","String","Title")]),
    excelRow([excelCell("Mes"),excelCell(monthLabel(activeMonth))]),
    excelRow([excelCell("Responsable"),excelCell(worker)]),
    excelRow([excelCell("Total vencidos"),excelCell(t.expired,"Number")]),
    excelRow([excelCell("Total rotos"),excelCell(t.broken,"Number")]),
    excelRow([excelCell("Total general"),excelCell(t.total,"Number")]),
    excelRow([excelCell("Marca"),excelCell("Producto"),excelCell("Gramaje"),excelCell("Vencidos"),excelCell("Rotos"),excelCell("Total")])
  ];
  for(const r of rows) summaryRows.push(excelRow([excelCell(r.brand),excelCell(r.name),excelCell(r.grammage),excelCell(r.expired,"Number"),excelCell(r.broken,"Number"),excelCell(r.total,"Number")]));
  summaryRows.push(excelRow([excelCell("TOTAL"),excelCell(""),excelCell(""),excelCell(t.expired,"Number"),excelCell(t.broken,"Number"),excelCell(t.total,"Number")]));
  const detailRows=[
    excelRow([excelCell("FECHA Y HORA"),excelCell("RESPONSABLE"),excelCell("MARCA"),excelCell("PRODUCTO"),excelCell("GRAMAJE"),excelCell("CONDICIÓN"),excelCell("CANTIDAD REGISTRADA"),excelCell("PRESENTACIÓN"),excelCell("UNIDADES INDIVIDUALES")])
  ];
  [...movements].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).forEach(m=>{
    detailRows.push(excelRow([
      excelCell(new Date(m.createdAt).toLocaleString("es-PE")),excelCell(m.worker),excelCell(m.brand),excelCell(m.name),excelCell(m.grammage),
      excelCell(conditionLabel(m.condition)),excelCell(m.quantity,"Number"),excelCell(presentationLabel(m.presentation)),excelCell(m.units,"Number")
    ]));
  });
  const workbook=`<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Title"><Font ss:Bold="1" ss:Size="14"/></Style></Styles><Worksheet ss:Name="Resumen"><Table>${summaryRows.join("")}</Table></Worksheet><Worksheet ss:Name="Movimientos"><Table>${detailRows.join("")}</Table></Worksheet></Workbook>`;
  downloadBlob(new Blob(["\ufeff",workbook],{type:"application/vnd.ms-excel;charset=utf-8"}),`Venciditos_${activeMonth}.xls`);
  showToast("Excel descargado.");
}
function downloadBlob(blob,filename) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function exportBackup() {
  const data={
    app:"Venciditos",schemaVersion:1,exportedAt:new Date().toISOString(),
    products:await all("products"),inventories:await all("inventories"),
    movements:await all("movements"),settings:await all("settings")
  };
  downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),`Venciditos_respaldo_${new Date().toISOString().slice(0,10)}.json`);
  showToast("Copia de seguridad descargada.");
}
async function restoreBackup(event) {
  const file=event.target.files?.[0];
  if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(data.app!=="Venciditos"||!Array.isArray(data.products)||!Array.isArray(data.movements)||!Array.isArray(data.inventories))throw new Error("El archivo no parece ser un respaldo válido de Venciditos.");
    if(!confirm("Restaurar reemplazará los datos guardados actualmente en este celular. ¿Deseas continuar?"))return;
    for(const name of ["products","inventories","movements","settings"]) await clearStore(name);
    for(const p of data.products) await put("products",p);
    for(const i of data.inventories) await put("inventories",i);
    for(const m of data.movements) await put("movements",m);
    for(const s of (data.settings||[])) await put("settings",s);
    await ensureInventory(activeMonth);
    $("#workerInput").value=await getWorker();
    await refreshAll();
    showToast("Respaldo restaurado correctamente.");
  }catch(error){showToast(error.message||"No se pudo restaurar el respaldo.");}
  finally{event.target.value="";}
}

init();
