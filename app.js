const DB_NAME = "venciditos-local-v1";
const DB_VERSION = 1;
let db;
let selectedCondition = "expired";
let activeMonth = "";
let toastTimer;
let busy=false;
let deviceId="";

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
    deviceId=(await get("settings","deviceId"))?.value||uid();
    await put("settings",{key:"deviceId",value:deviceId});
    bindEvents();
    await refreshAll();
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").then(r=>r.update()).catch(()=>{});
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
  $("#productSearch").addEventListener("input", () => renderProductSelect());
  $("#productSelect").addEventListener("change", renderSelectedProduct);
  $("#expiredBtn").addEventListener("click", () => setCondition("expired"));
  $("#brokenBtn").addEventListener("click", () => setCondition("broken"));
  $$("[data-add-qty]").forEach(btn => btn.addEventListener("click", () => {
    const input = $("#quantityInput");
    input.value = Number(btn.dataset.addQty); renderSelectedProduct();
  }));
  $("#addMovementBtn").addEventListener("click", () => addMovement());
  $$('[data-direct]').forEach(b=>b.addEventListener('click',()=>addMovement(Number(b.dataset.direct))));
  $("#quantityInput").addEventListener('input',renderSelectedProduct);
  $("#presentationSelect").addEventListener('change',renderSelectedProduct);
  $("#undoBtn").addEventListener('click',undoLast);
  $("#voiceBtn").addEventListener('click',listenVoice);
  $("#parseVoiceBtn").addEventListener('click',parseVoice);
  $("#templateBtn").addEventListener('click',downloadTemplate);
  $("#catalogFile").addEventListener('change',importCatalog);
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
  const products = Array.isArray(productsArg)?productsArg:await all("products");
  const search = ($("#productSearch").value||"").trim().toLocaleLowerCase("es");
  const active = products.filter(p => p.active !== false && norm(`${p.brand} ${p.name} ${p.grammage}`).includes(norm(search)));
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
    $("#conversionPreview").textContent="";
    return;
  }
  $("#selectedProductInfo").textContent = `Paquete: ${p.unitsPerPack} unidades · Caja: ${p.unitsPerPack*p.packsPerCase} unidades`;
  const mode=$("#presentationSelect").value, q=Number($("#quantityInput").value), n=q*(mode==='case'?p.unitsPerPack*p.packsPerCase:mode==='pack'?p.unitsPerPack:1);
  $("#conversionPreview").textContent=Number.isSafeInteger(n)&&n>0?`Se registrarán ${fmt(n)} unidades individuales`:'';
}
async function addMovement(direct) {
  if(busy)return; busy=true;
  const buttons=$$("#addMovementBtn, [data-direct], #undoBtn");buttons.forEach(b=>b.disabled=true);
  try {
  const productId = $("#productSelect").value;
  const month=activeMonth,condition=selectedCondition;
  const quantity = direct ?? Number($("#quantityInput").value);
  const presentation = direct?"unit":$("#presentationSelect").value;
  const worker = ($("#workerInput").value||"").trim();
  const product = productId ? await get("products",productId) : null;
  if (!product || product.active===false) return showToast("Primero selecciona un producto.");
  if (!Number.isSafeInteger(quantity) || quantity < 1) return showToast("Ingresa una cantidad entera mayor que cero.");
  if (!worker) {
    $("#workerInput").focus();
    return showToast("Escribe el nombre del responsable.");
  }
  const multiplier = presentation==="case" ? product.unitsPerPack*product.packsPerCase : presentation==="pack" ? product.unitsPerPack : 1;
  const units = quantity * multiplier;
  if (!Number.isSafeInteger(units) || units < 1) return showToast("La conversión supera el límite permitido.");
  const movement = {
    id:uid(), month, productId:product.id, deviceId,
    brand:product.brand, name:product.name, grammage:product.grammage,
    condition, quantity, presentation, units,
    worker, createdAt:new Date().toISOString()
  };
  await put("movements",movement);
  $("#quantityInput").value = "1";
  await refreshAll();
  showToast(`Registrado: ${fmt(units)} unidad(es) ${condition==="expired"?"vencidas":"rotas"}.`);
  }catch(e){showToast("No se pudo registrar: "+e.message);}finally{busy=false;buttons.forEach(b=>b.disabled=false);}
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
  if (!Number.isSafeInteger(unitsPerPack)||unitsPerPack<1||!Number.isSafeInteger(packsPerCase)||packsPerCase<1||!Number.isSafeInteger(unitsPerPack*packsPerCase)) return showToast("Las conversiones deben ser números enteros desde 1.");
  const existing = await get("products",id);
  if((await all('products')).some(p=>p.id!==id&&productKey(p)===productKey({brand,name,grammage})))return showToast('Este producto y gramaje ya existen. Revisa el catálogo.');
  if(existing && productKey(existing)!==productKey({brand,name,grammage}) && (await all('movements')).some(m=>m.productId===id))return showToast('Este producto tiene registros. Crea otro para cambiar su identidad.');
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
  const products = Array.isArray(productsArg)?productsArg:await all("products");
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
    const key = productKey(m);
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
  $("#mobileSummary").innerHTML=rows.length?rows.map(r=>`<article class="summary-card"><strong>${escapeHtml(r.brand)} · ${escapeHtml(r.name)} · ${escapeHtml(r.grammage)}</strong><div><span>Vencidos <b>${fmt(r.expired)}</b></span><span>Rotos <b>${fmt(r.broken)}</b></span><span>Total <b>${fmt(r.total)}</b></span></div></article>`).join(''):'<p class="empty">Sin registros todavía.</p>';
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

async function exportExcel(){
 const movements=await getMonthMovements(); if(!movements.length)return showToast('Todavía no hay registros para exportar.');
 const rows=aggregate(movements),t=totals(movements),worker=[...new Set(movements.map(m=>m.worker))].join(', ');
 const sum=[['VENCIDITOS · INVENTARIO'],['Mes',monthLabel(activeMonth)],['Responsables',worker],['Marca','Producto','Gramaje','Vencidos','Rotos','Total']];
 rows.forEach((r,i)=>sum.push([r.brand,r.name,r.grammage,r.expired,r.broken,{f:`SUM(D${i+5}:E${i+5})`,v:r.total}]));
 const end=sum.length;sum.push(['TOTAL','','',...['D','E','F'].map((c,i)=>({f:`SUM(${c}5:${c}${end})`,v:[t.expired,t.broken,t.total][i]}))]);
 const detail=[['Fecha y hora','Responsable','Marca','Producto','Gramaje','Condición','Cantidad','Presentación','Unidades','ID movimiento','Dispositivo']];
 [...movements].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).forEach(m=>detail.push([new Date(m.createdAt).toLocaleString('es-PE'),m.worker,m.brand,m.name,m.grammage,conditionLabel(m.condition),m.quantity,presentationLabel(m.presentation),m.units,m.id,m.deviceId||'Versión 1']));
 downloadBlob(X.workbook([{name:'Resumen',rows:sum,header:4,total:sum.length,widths:[25,29,15,15,15,15]},{name:'Movimientos',rows:detail,header:1,widths:[23,22,18,24,13,14,13,17,15,40,40]}]),`Venciditos_${activeMonth}.xlsx`);showToast('Excel .xlsx descargado.');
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
    const names=["products","inventories","movements","settings"];
    if(!data.products.every(p=>p&&typeof p.id==='string'&&typeof p.brand==='string'&&typeof p.name==='string'&&typeof p.grammage==='string'&&Number.isSafeInteger(p.unitsPerPack)&&p.unitsPerPack>0&&Number.isSafeInteger(p.packsPerCase)&&p.packsPerCase>0)||!data.movements.every(m=>m&&typeof m.id==='string'&&typeof m.month==='string'&&typeof m.createdAt==='string'&&typeof m.brand==='string'&&typeof m.name==='string'&&typeof m.grammage==='string'&&['expired','broken'].includes(m.condition)&&Number.isSafeInteger(m.units)&&m.units>0))throw Error('Respaldo con registros inválidos.');
    const tx=db.transaction(names,'readwrite');const done=new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||Error('Restauración cancelada'));});
    try{for(const n of names){const st=tx.objectStore(n);st.clear();for(const row of data[n]||[])st.add(row);} }catch(err){tx.abort();await done.catch(()=>{});throw err;}await done;
    deviceId=(await get('settings','deviceId'))?.value||uid();await put('settings',{key:'deviceId',value:deviceId});
    await ensureInventory(activeMonth);
    $("#workerInput").value=await getWorker();
    await refreshAll();
    showToast("Respaldo restaurado correctamente.");
  }catch(error){showToast(error.message||"No se pudo restaurar el respaldo.");}
  finally{event.target.value="";}
}

const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9.,]+/g,' ').trim().replace(/\s+/g,' ');
function gramKey(s){let t=norm(s).replace(/\s/g,'').replace(/(?:gramos?|grs?|gr)$/,'g').replace(',','.');return /^\d+(\.\d+)?g?$/.test(t)?Number(t.replace(/g$/,''))+'g':t;}
function productKey(p){return JSON.stringify([norm(p.brand).replace(/[^a-z0-9]/g,''),norm(p.name).replace(/[^a-z0-9]/g,''),gramKey(p.grammage)]);}
async function undoLast(){const m=(await getMonthMovements()).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];if(!m)return showToast('No hay registros para deshacer.');if(confirm(`¿Deshacer ${m.units} unidades de ${m.brand} ${m.name} (${conditionLabel(m.condition)})?`)){await remove('movements',m.id);await refreshAll();showToast('Último registro deshecho.');}}
let recognition;
function listenVoice(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){$('#voiceStatus').textContent='Micrófono no disponible en este navegador. Usa el dictado del teclado Android o escribe el comando.';$('#voiceText').focus();return;}if(recognition){recognition.stop();return;}const r=new R();recognition=r;r.lang='es-PE';r.interimResults=false;r.maxAlternatives=1;r.onstart=()=>{$('#voiceBtn').textContent='■ Detener dictado';$('#voiceStatus').textContent='Escuchando…';};r.onresult=e=>{$('#voiceText').value=e.results[0][0].transcript;parseVoice();};r.onerror=e=>{$('#voiceStatus').textContent='No se pudo reconocer la voz ('+e.error+'). Puedes usar el teclado o escribir.';};r.onend=()=>{recognition=null;$('#voiceBtn').textContent='🎙 Dictar conteo';if($('#voiceStatus').textContent==='Escuchando…')$('#voiceStatus').textContent='No se recibió un comando. Intenta nuevamente.';};try{r.start();}catch(e){recognition=null;$('#voiceStatus').textContent='No se pudo iniciar el micrófono.';}}
const smallNums={cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintiun:21,veintiuna:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100};
function numericWords(t){return t.replace(/\b(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) y (uno|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g,(_,a,b)=>smallNums[a]+smallNums[b]).replace(/\b[a-z]+\b/g,w=>Object.hasOwn(smallNums,w)?String(smallNums[w]):w);}
async function parseVoice(){const status=$('#voiceStatus'),text=numericWords(norm($('#voiceText').value));const grams=[...text.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(?:gramos?|grs?|gr|g)\b/g)];const expired=/\b(vencid[oa]s?|caducad[oa]s?)\b/.test(text),broken=/\b(rot[oa]s?|danad[oa]s?)\b/.test(text);if(grams.length!==1||expired===broken){status.textContent='Indica un gramaje y una sola condición (vencidos o rotos). Ej.: 5 Lays clásicas de 39 gramos vencidas.';return;}const remaining=text.replace(grams[0][0],' ').replace(/[.,](?!\d)/g,' '),nums=[...remaining.matchAll(/\b\d+\b/g)];if(nums.length!==1||Number(nums[0][0])<1){status.textContent='Indica una sola cantidad entera positiva, además del gramaje.';return;}const candidates=(await all('products')).filter(p=>p.active!==false&&gramKey(p.grammage)===gramKey(grams[0][1])&&norm(`${p.brand} ${p.name}`).split(' ').every(w=>remaining.split(' ').includes(w)));if(candidates.length!==1){status.textContent=candidates.length?'Hay varios productos posibles. Especifica el nombre completo.':'No encontré un producto exacto. Revisa el nombre y gramaje en el catálogo.';return;}const p=candidates[0],pack=/\bpaquetes?\b/.test(remaining),box=/\bcajas?\b/.test(remaining);if(pack&&box){status.textContent='Dicta una sola presentación por comando.';return;}$('#productSearch').value='';await renderProductSelect();$('#productSelect').value=p.id;$('#quantityInput').value=nums[0][0];$('#presentationSelect').value=box?'case':pack?'pack':'unit';setCondition(expired?'expired':'broken');await renderSelectedProduct();status.textContent=`Preparado: ${nums[0][0]} ${presentationLabel($('#presentationSelect').value)} · ${p.brand} ${p.name} ${p.grammage} · ${expired?'Vencidos':'Rotos'}. Revisa y pulsa Registrar conteo.`;$('#countForm').scrollIntoView({behavior:'smooth',block:'start'});}
const catHeaders=['Marca','Producto','Gramaje','Unidades por paquete','Paquetes por caja'];
function downloadTemplate(){downloadBlob(X.workbook([{name:'Catalogo',rows:[catHeaders,['EJEMPLO (eliminar)','Producto de prueba','39 g',10,5]],header:1,widths:[24,30,18,24,24]}]),'Plantilla_Venciditos.xlsx');}
function parseCSV(t){t=t.replace(/^\ufeff/,'');const sep=(t.split(/\r?\n/)[0].match(/;/g)||[]).length>=(t.split(/\r?\n/)[0].match(/,/g)||[]).length?';':',';let rows=[],row=[],field='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(c==='"'){if(q&&t[i+1]==='"'){field+='"';i++;}else q=!q;}else if(!q&&c===sep){row.push(field);field='';}else if(!q&&(c==='\n'||c==='\r')){if(c==='\r'&&t[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}if(q)throw Error('CSV con comillas sin cerrar.');if(row.length||field)rows.push([...row,field]);return rows;}
async function importCatalog(e){const f=e.target.files?.[0],status=$('#importStatus');if(!f)return;try{if(f.size>10*1024*1024)throw Error('Máximo 10 MB.');const rows=/\.csv$/i.test(f.name)?parseCSV(await f.text()):await X.read(f);if(rows.length>5001)throw Error('Máximo 5000 productos por archivo.');const head=(rows[0]||[]).map(norm),ix=catHeaders.map(h=>head.indexOf(norm(h)));if(ix.slice(0,3).some(i=>i<0))throw Error('La primera fila debe incluir Marca, Producto y Gramaje. Usa la plantilla.');const keys=new Set((await all('products')).map(productKey)),items=[];let dup=0,bad=0;for(const row of rows.slice(1)){if(!row.some(v=>String(v||'').trim()))continue;const [brand,name,grammage]=ix.slice(0,3).map(i=>String(row[i]??'').trim());if(brand==='EJEMPLO (eliminar)')continue;const unitsPerPack=Number(row[ix[3]]||1),packsPerCase=Number(row[ix[4]]||1);if(!brand||!name||!grammage||brand.length>60||name.length>90||grammage.length>30||!Number.isSafeInteger(unitsPerPack)||unitsPerPack<1||!Number.isSafeInteger(packsPerCase)||packsPerCase<1||!Number.isSafeInteger(unitsPerPack*packsPerCase)){bad++;continue;}const p={id:uid(),brand,name,grammage:/^\d+(?:[.,]\d+)?$/.test(grammage)?grammage+' g':grammage,unitsPerPack,packsPerCase,active:true,createdAt:new Date().toISOString()};const k=productKey(p);if(keys.has(k)){dup++;continue;}keys.add(k);items.push(p);}const msg=`${items.length} nuevos, ${dup} duplicados omitidos, ${bad} filas inválidas. Las conversiones vacías se toman como 1: verifica antes de contar paquetes o cajas.`;status.textContent=msg;if(!items.length||!confirm(msg+' ¿Importar?'))return;const tx=db.transaction('products','readwrite');const done=new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||Error('Importación cancelada'));});items.forEach(p=>tx.objectStore('products').add(p));await done;await refreshAll();status.textContent='Importación completada. '+msg;showToast('Catálogo importado.');}catch(err){status.textContent='Error: '+err.message;}finally{e.target.value='';}}

init();
