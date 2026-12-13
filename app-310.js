const DB_NAME = "venciditos-local-v1";
const DB_VERSION = 3;
let inventoryCache=null, rawMovements=[], allMovementsCache=[], withdrawalsCache=[], staffCache=[], draftId="", restoringDraft=false;
const draftKey="venciditos-draft-v3:"+location.pathname.replace(/index\.html$/, "");
const conditions=["expired","broken","both"];
const activeRecords=rows=>rows.filter(m=>!m.annulledAt);
const isClosed=()=>inventoryCache?.status==="closed";
const OFFICIAL_CATALOG_VERSION = "2026-12-12-v1";
let db;
let selectedCondition = "expired";
let activeMonth = "";
let toastTimer;
let confirming=false;
let selectedMovementIds=new Set();
let deviceId="";
let productsCache=[], movementsCache=[], aliases={}, queue=Promise.resolve(), pending=0;
let suggestionsOpen=false, activeSuggestionIndex=-1, currentSuggestions=[];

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
      if (!d.objectStoreNames.contains("withdrawals")) d.createObjectStore("withdrawals", {keyPath:"id"});
      if (!d.objectStoreNames.contains("settings")) d.createObjectStore("settings", {keyPath:"key"});
      if (!d.objectStoreNames.contains("staff")) { const staff=d.createObjectStore("staff", {keyPath:"id"}); staff.createIndex("nameKey","nameKey",{unique:true}); }
    };
    request.onblocked=()=>showToast("Cierra otras pestañas de Venciditos para actualizar el almacenamiento.");
    request.onsuccess = () => {request.result.onversionchange=()=>{request.result.close();showToast("Actualización disponible. Recarga Venciditos.");};resolve(request.result);};
    request.onerror = () => reject(request.error);
  });
}
function requestPromise(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function transactionDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||Error("No se guardó el cambio"));});}
async function all(storeName) {
  return requestPromise(db.transaction(storeName,"readonly").objectStore(storeName).getAll());
}
async function get(storeName,key) {
  return requestPromise(db.transaction(storeName,"readonly").objectStore(storeName).get(key));
}
async function put(storeName,value) {
  const tx=db.transaction(storeName,"readwrite");const done=transactionDone(tx);tx.objectStore(storeName).put(value);return done;
}
async function remove(storeName,key) {
  const tx=db.transaction(storeName,"readwrite");const done=transactionDone(tx);tx.objectStore(storeName).delete(key);return done;
}
async function clearStore(storeName) {
  return requestPromise(db.transaction(storeName,"readwrite").objectStore(storeName).clear());
}
async function getMonthMovements(month=activeMonth) {
  return activeRecords(await requestPromise(db.transaction("movements","readonly").objectStore("movements").index("month").getAll(month)));
}
async function getWorker() {
  const value = await get("settings","workerName");
  return value?.value || "";
}
async function setWorker(value) {
  let clean=String(value??"").trim();
  if(clean){const profile=await ensureStaffProfile(clean);clean=profile.name;}
  await put("settings",{key:"workerName",value:clean});
}
function workerKey(value){return String(value??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("es-PE");}
async function ensureStaffProfile(value){
  const name=String(value??"").trim().replace(/\s+/g," ").slice(0,70);
  if(!name)throw Error("Indica el responsable del conteo.");
  const key=workerKey(name),rows=await all("staff"),existing=rows.find(row=>row.nameKey===key);
  if(existing){
    if(existing.active===false)throw Error("Este responsable está desactivado. Actívalo desde Equipo.");
    const updated={...existing,lastUsedAt:new Date().toISOString()};
    await put("staff",updated);
    staffCache=[...rows.filter(row=>row.id!==updated.id),updated].sort((a,b)=>a.name.localeCompare(b.name,"es"));
    renderWorkerOptions();return updated;
  }
  const now=new Date().toISOString();
  const created={id:uid(),name,nameKey:key,active:true,createdAt:now,lastUsedAt:now,audit:[{action:"Alta",at:now,by:$("#workerInput")?.value.trim()||"Registro local"}]};
  try{await put("staff",created);}catch(error){
    const raced=(await all("staff")).find(row=>row.nameKey===key);
    if(raced&&raced.active!==false)return raced;
    throw error;
  }
  staffCache=[...rows,created].sort((a,b)=>a.name.localeCompare(b.name,"es"));
  renderWorkerOptions();return created;
}
async function seedLocalStaff(){
  const existing=await all("staff");
  const names=new Map(existing.map(row=>[row.nameKey,row]));
  const candidates=[await getWorker(),...(await all("movements")).map(row=>row.worker),...(await all("withdrawals")).map(row=>row.worker)];
  for(const value of candidates){
    const name=String(value??"").trim().replace(/\s+/g," ").slice(0,70),key=workerKey(name);
    if(!name||names.has(key))continue;
    const now=new Date().toISOString(),row={id:uid(),name,nameKey:key,active:true,createdAt:now,lastUsedAt:null,audit:[{action:"Migración de historial",at:now,by:"Venciditos 3.1"}]};
    await put("staff",row);names.set(key,row);
  }
  staffCache=[...names.values()].sort((a,b)=>a.name.localeCompare(b.name,"es"));
  // Attach stable local staff IDs to older movements and withdrawals without
  // changing their historical display names or quantities.
  const marker=await get("settings","staffIdMigrationV1");
  if(!marker?.value){
    const ids=new Map(staffCache.map(row=>[row.nameKey,row.id]));
    const [movements,withdrawals]=await Promise.all([all("movements"),all("withdrawals")]);
    const tx=db.transaction(["movements","withdrawals","settings"],"readwrite"),done=transactionDone(tx);
    for(const row of movements){if(!row.workerId&&row.worker){const workerId=ids.get(workerKey(row.worker));if(workerId)tx.objectStore("movements").put({...row,workerId});}}
    for(const row of withdrawals){if(!row.workerId&&row.worker){const workerId=ids.get(workerKey(row.worker));if(workerId)tx.objectStore("withdrawals").put({...row,workerId});}}
    tx.objectStore("settings").put({key:"staffIdMigrationV1",value:true});
    await done;
  }
}
function renderWorkerOptions(){
  const list=$("#workerOptions");if(!list)return;
  list.innerHTML=staffCache.filter(row=>row.active!==false).map(row=>`<option value="${escapeHtml(row.name)}"></option>`).join("");
}
function staffStats(personOrName){
  const person=personOrName&&typeof personOrName==="object"?personOrName:staffCache.find(row=>row.name===personOrName);
  const name=person?.name||String(personOrName||"");
  const belongs=row=>person?(row.workerId===person.id||(!row.workerId&&workerKey(row.worker)===person.nameKey)):row.worker===name;
  const rows=movementsCache.filter(belongs),t=totals(rows);
  const withdrawals=withdrawalsCache.filter(w=>w.month===activeMonth&&!w.annulledAt&&belongs(w)).reduce((n,w)=>n+w.units,0);
  return {totals:t,entries:rows.length,products:new Set(rows.map(m=>m.productId)).size,withdrawals,last:rows.reduce((latest,m)=>!latest||m.createdAt>latest?m.createdAt:latest,"")};
}
function renderTeam(){
  const root=$("#staffList");if(!root)return;
  const rows=staffCache.map(person=>({person,stats:staffStats(person)}));
  root.innerHTML=rows.length?rows.map(({person,stats})=>`<article class="staff-card ${person.active===false?"inactive":""}">
    <div class="staff-card-main">
      <div class="staff-card-head"><strong>${escapeHtml(person.name)}</strong><span class="staff-state ${person.active===false?"off":"on"}">${person.active===false?"Inactivo":"Activo"}</span></div>
      <div class="staff-stats"><span>Vencidos <b>${fmt(stats.totals.expired)}</b></span><span>Rotos <b>${fmt(stats.totals.broken)}</b></span><span>Ambos <b>${fmt(stats.totals.both)}</b></span><span>Total <b>${fmt(stats.totals.total)}</b></span></div>
      <small>${fmt(stats.entries)} conteo(s) · ${fmt(stats.products)} producto(s) · ${fmt(stats.withdrawals)} retiro(s) este mes${stats.last?" · Último: "+escapeHtml(new Date(stats.last).toLocaleString("es-PE",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})):""}</small>
    </div>
    <div class="staff-actions"><button type="button" class="small-btn" data-staff-export="${escapeHtml(person.id)}">Excel individual</button><button type="button" class="small-btn" data-staff-edit="${escapeHtml(person.id)}">Renombrar</button><button type="button" class="small-btn ${person.active===false?"":"danger"}" data-staff-toggle="${escapeHtml(person.id)}">${person.active===false?"Activar":"Desactivar"}</button></div>
  </article>`).join(""):'<p class="empty">Todavía no hay responsables registrados. Puedes agregarlos aquí o escribir su nombre en Conteo; se guardarán automáticamente.</p>';
  $("#staffCount").textContent=`${staffCache.length} responsable(s)`;
  $("#staffActiveCount").textContent=fmt(staffCache.filter(s=>s.active!==false).length);
  $("#teamMonthLabel").textContent=monthLabel(activeMonth);
}
async function addStaff(event){
  event.preventDefault();const name=$("#staffNameInput").value.trim().replace(/\s+/g," ");
  if(!name)return showToast("Escribe el nombre del responsable.");
  const key=workerKey(name),existing=staffCache.find(row=>row.nameKey===key);
  if(existing){if(existing.active===false)return showToast("Ese responsable está inactivo. Actívalo en la lista.");return showToast("Ese responsable ya está registrado.");}
  const now=new Date().toISOString(),row={id:uid(),name,nameKey:key,active:true,createdAt:now,lastUsedAt:null,audit:[{action:"Alta",at:now,by:$("#workerInput").value.trim()||"Administración local"}]};
  await put("staff",row);$("#staffNameInput").value="";await refreshAll();showToast("Responsable agregado a este celular.");
}
async function staffAction(event){
  const button=event.target.closest("[data-staff-edit],[data-staff-toggle],[data-staff-export]");if(!button)return;
  if(button.hasAttribute("data-staff-export")){exportWorkerExcel(button.dataset.staffExport);return;}
  const person=staffCache.find(row=>row.id===button.dataset.staffEdit||row.id===button.dataset.staffToggle);if(!person)return;
  const actor=$("#workerInput").value.trim()||"Administración local",now=new Date().toISOString();
  if(button.hasAttribute("data-staff-edit")){
    const name=prompt("Nuevo nombre del responsable:",person.name);if(name===null)return;
    const clean=name.trim().replace(/\s+/g," ").slice(0,70);if(!clean)return showToast("El nombre no puede quedar vacío.");
    const key=workerKey(clean);if(staffCache.some(row=>row.id!==person.id&&row.nameKey===key))return showToast("Ya existe un responsable con ese nombre.");
    await put("staff",{...person,name:clean,nameKey:key,updatedAt:now,audit:[...(person.audit||[]),{action:"Cambio de nombre",at:now,by:actor}]});
    if(workerKey($("#workerInput").value)===person.nameKey){$("#workerInput").value=clean;await setWorker(clean);}
    await refreshAll();showToast("Nombre actualizado. El historial anterior conserva el nombre registrado en cada movimiento.");
  }else{
    const active=person.active===false;
    if(!confirm(active?`¿Activar a ${person.name}?`:`¿Desactivar a ${person.name}? No se borrará su historial.`))return;
    await put("staff",{...person,active,updatedAt:now,audit:[...(person.audit||[]),{action:active?"Activación":"Desactivación",at:now,by:actor}]});
    if(!active&&workerKey($("#workerInput").value)===person.nameKey){$("#workerInput").value="";await setWorker("");}
    await refreshAll();showToast(active?"Responsable activado.":"Responsable desactivado; su historial se conserva.");
  }
}
async function ensureInventory(month) {
  let inventory = await get("inventories",month);
  if (!inventory) {
    inventory = {month, createdAt:new Date().toISOString(), status:"open"};
    await put("inventories",inventory);
  }
  return inventory;
}

async function seedOfficialCatalog() {
  const marker=await get("settings","officialCatalogVersion");
  if(marker?.value===OFFICIAL_CATALOG_VERSION) return {added:0,updated:0,skipped:0,already:true};
  const response=await fetch("./catalog.json",{cache:"no-store"});
  if(!response.ok) throw new Error("No se pudo cargar el catálogo oficial ("+response.status+").");
  const catalog=await response.json();
  if(catalog.catalogVersion!==OFFICIAL_CATALOG_VERSION||!Array.isArray(catalog.products)||catalog.products.length!==62) throw new Error("El catálogo oficial no pasó la validación.");
  const existing=await all("products");
  const movements=await all("movements");
  const byKey=new Map(existing.map(p=>[productKey(p),p]));
  const byCode=new Map(existing.filter(p=>p.code).map(p=>[codeKey(p.code),p]));
  const updates=[];let added=0,updated=0,skipped=0;
  for(const item of catalog.products){
    const same=byKey.get(productKey(item));
    const codeOwner=byCode.get(codeKey(item.code));
    if(codeOwner && codeOwner.id!==same?.id && productKey(codeOwner)!==productKey(item)){skipped++;continue;}
    if(same){
      const hasMovements=movements.some(m=>m.productId===same.id);
      updates.push({...same,code:item.code,brand:item.brand,name:item.name,grammage:item.grammage,
        sourceDescription:item.sourceDescription,packagingText:item.packagingText,catalogSource:item.catalogSource,
        catalogVersion:OFFICIAL_CATALOG_VERSION,barcode:same.barcode||"",unitsPerPack:1,packsPerCase:1,
        conversionVerified:false,active:same.active!==false,createdAt:same.createdAt||new Date().toISOString(),
        hasHistoricalMovements:hasMovements||same.hasHistoricalMovements||false});
      updated++;
    }else{
      if(codeOwner){skipped++;continue;}
      const fresh={...item,conversionVerified:false,unitsPerPack:1,packsPerCase:1,createdAt:new Date().toISOString()};
      updates.push(fresh);byKey.set(productKey(fresh),fresh);byCode.set(codeKey(fresh.code),fresh);added++;
    }
  }
  const tx=db.transaction(["products","settings"],"readwrite");
  const done=transactionDone(tx);const store=tx.objectStore("products");
  updates.forEach(p=>store.put(p));
  tx.objectStore("settings").put({key:"officialCatalogVersion",value:OFFICIAL_CATALOG_VERSION});
  tx.objectStore("settings").put({key:"officialCatalogSummary",value:{source:catalog.sourceFile,total:catalog.products.length,added,updated,skipped,importedAt:new Date().toISOString()}});
  await done;
  return {added,updated,skipped,already:false};
}
async function init() {
  try {
    db = await openDB();
    let catalogSeed={added:0,updated:0,skipped:0,already:true};
    try { catalogSeed=await seedOfficialCatalog(); } catch(catalogError) { console.warn(catalogError); }
    activeMonth = monthNow();
    $("#monthInput").value = activeMonth;
    $("#workerInput").value = await getWorker();
    await seedLocalStaff();
    await ensureInventory(activeMonth);
    deviceId=(await get("settings","deviceId"))?.value||uid();
    await put("settings",{key:"deviceId",value:deviceId});
    aliases=(await get("settings","voiceAliases"))?.value||{};
    bindEvents();
    renderAliases();
    const savedCondition=(await get("settings","condition"))?.value;if(conditions.includes(savedCondition))setCondition(savedCondition);
    if(!$("#workerInput").value)$(".inventory-settings").open=true;
    await refreshAll();
    await loadDraft();
    if(!catalogSeed.already && (catalogSeed.added||catalogSeed.updated)) showToast(`Catálogo oficial listo: 62 productos (${catalogSeed.added} nuevos, ${catalogSeed.updated} vinculados).`);
    if(catalogSeed.skipped) console.warn(`${catalogSeed.skipped} productos del catálogo no se vincularon por conflicto de código.`);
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
    if(btn.dataset.view!=="countView"&&!canLeaveDraft())return;
    $$(".tab").forEach(x => x.classList.toggle("active", x===btn));
    $$(".view").forEach(x => x.classList.toggle("active", x.id===btn.dataset.view));
    if (btn.dataset.view!=="countView") {stopScan();closeProductSuggestions();}
    if (["reportView","withdrawView","teamView"].includes(btn.dataset.view)) queue.then(refreshAll);
  }));
  $("#monthInput").addEventListener("change", async e => {
    if(!canLeaveDraft()){e.target.value=activeMonth;return;}
    await queue;
    selectedMovementIds.clear();
    activeMonth = e.target.value || monthNow();
    $("#productSelect").value=""; $("#productSearch").value="";closeProductSuggestions(); resetDraft();
    e.target.value = activeMonth;
    await ensureInventory(activeMonth);
    await refreshAll();
  });
  $("#workerInput").addEventListener("change", async e => {
    try{
      await setWorker(e.target.value.trim());
      e.target.value=await getWorker();
      staffCache=await all("staff");renderWorkerOptions();renderTeam();renderCaption();
      showToast("Responsable actualizado.");
    }catch(error){showToast(error.message||"No se pudo actualizar el responsable.");}
  });
  $("#staffForm").addEventListener("submit",addStaff);
  $("#staffList").addEventListener("click",staffAction);
  $("#productSearch").addEventListener("input", () => {
    if(!canLeaveDraft()){$("#productSearch").value="";return;}
    // Al iniciar otra búsqueda, exigir que se elija una coincidencia nueva evita
    // registrar por error sobre el producto que estaba seleccionado antes.
    $("#productSelect").value="";
    clearPreparedVoice();
    suggestionsOpen=!!$("#productSearch").value.trim();
    activeSuggestionIndex=-1;
    renderProductSelect(productsCache);
  });
  $("#productSearch").addEventListener("focus", () => {
    if(!canLeaveDraft())return;
    if($("#productSearch").value.trim()) { suggestionsOpen=true; renderProductSelect(productsCache); }
  });
  $("#productSearch").addEventListener("keydown", handleProductSearchKeys);
  // No cancelar pointerdown: en algunos Android eso suprime el click táctil de las opciones.
  $("#productSuggestions").addEventListener("click", e=>{
    const option=e.target.closest("[data-suggestion-id]");
    if(option) chooseProduct(option.dataset.suggestionId);
  });
  document.addEventListener("click", e=>{
    if(!$("#productAutocomplete").contains(e.target)) closeProductSuggestions();
  });
  $("#productSelect").addEventListener("change", ()=>{clearPreparedVoice();renderSelectedProduct();});
  $("#expiredBtn").addEventListener("click", () => setCondition("expired"));
  $("#brokenBtn").addEventListener("click", () => setCondition("broken"));
  $("#bothBtn").addEventListener("click", () => setCondition("both"));
  bindV3();
  $$("[data-add-qty]").forEach(btn => btn.addEventListener("click", () => {
    const input = $("#quantityInput");
    input.value = Number(btn.dataset.addQty); renderSelectedProduct();
  }));
  $("#addMovementBtn").addEventListener("click", confirmDraft);
  $("#cancelDraftBtn").addEventListener("click", cancelDraft);
  $$('[data-direct]').forEach(b=>b.addEventListener('click',()=>addMovement(Number(b.dataset.direct))));
  $("#quantityInput").addEventListener('input',()=>{if(hasDraft()){stopScan();closeProductSuggestions();}renderSelectedProduct();});
  $("#presentationSelect").addEventListener('change',renderSelectedProduct);
  $("#openAdvanced").addEventListener('click',()=>{$('#advancedPanel').open=true;$('#quantityInput').focus();});
  $('#recentProducts').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.recentAdd) addMovement(1,b.dataset.recentAdd);else if(b.dataset.choose) chooseProduct(b.dataset.choose);});
  $('#aliasForm').addEventListener('submit',saveAlias);
  $('#aliasList').addEventListener('click',removeAlias);
  $('#scanBtn').addEventListener('click',startScan);
  $('#stopScanBtn').addEventListener('click',stopScan);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopScan();});
  $("#undoBtn").addEventListener('click',undoLast);
  $("#voiceBtn").addEventListener('click',listenVoice);
  $("#parseVoiceBtn").addEventListener('click',parseVoice);
  $("#templateBtn").addEventListener('click',downloadTemplate);
  $("#catalogFile").addEventListener('change',importCatalog);
  $("#productForm").addEventListener("submit", saveProduct);
  $("#cancelEditBtn").addEventListener("click", resetProductForm);
  $("#productList").addEventListener("click", productListAction);
  $("#recentMovements").addEventListener("click", movementAction);
  $("#recentMovements").addEventListener("change", movementSelectionChange);
  $("#selectAllMovements").addEventListener("change", e=>{selectedMovementIds=new Set(e.target.checked?movementsCache.map(m=>m.id):[]);syncMovementSelection();});
  $("#deleteSelectedBtn").addEventListener("click",()=>requestDelete([...selectedMovementIds]));
  window.addEventListener('beforeunload',e=>{if(hasDraft()||confirming){e.preventDefault();e.returnValue='';}});
  $("#exportExcelBtn").addEventListener("click", exportExcel);
  $("#backupBtn").addEventListener("click", exportBackup);
  $("#restoreInput").addEventListener("change", restoreBackup);
}
function setCondition(condition) {
  if(condition!==selectedCondition&&!canLeaveDraft())return;
  selectedCondition = condition;
  if(db)put("settings",{key:"condition",value:condition}).catch(()=>{});
  $("#expiredBtn").classList.toggle("selected",condition==="expired");
  $("#brokenBtn").classList.toggle("selected",condition==="broken");
  $("#bothBtn").classList.toggle("selected",condition==="both");
  $("#bothBtn").setAttribute("aria-pressed",String(condition==="both"));
  $("#expiredBtn").setAttribute("aria-pressed",String(condition==="expired"));
  $("#brokenBtn").setAttribute("aria-pressed",String(condition==="broken"));
  renderSelectedProduct();renderRecentProducts();
}
function renderCaption(){ $('#inventoryCaption').textContent=`· ${monthLabel(activeMonth)} · ${$('#workerInput').value.trim()||'Sin responsable'}`; }
async function refreshAll() {
  const month=activeMonth;
  const [products,allMs,withdrawals,inv,staff] = await Promise.all([all("products"),all("movements"),all("withdrawals"),ensureInventory(month),all("staff")]);
  if(month!==activeMonth)return;
  productsCache=products;allMovementsCache=allMs;rawMovements=allMs.filter(m=>m.month===month);movementsCache=activeRecords(rawMovements);withdrawalsCache=withdrawals;inventoryCache=inv;staffCache=staff.sort((a,b)=>a.name.localeCompare(b.name,"es"));
  renderWorkerOptions();renderTeam();
  renderProductSelect(products);renderRecent(movementsCache);filterCatalog();renderSummary(movementsCache);renderRecentProducts();renderCaption();renderV3();
}
function codeKey(v){return String(v??'').trim().toLowerCase();}
function productNameLabel(p){return norm(p.brand)===norm(p.name)?p.brand:`${p.brand} ${p.name}`;}
function brandProductLabel(brand,name){return norm(brand)===norm(name)?brand:`${brand} ${name}`;}
function productLabel(p){return `${productNameLabel(p)} · ${p.grammage}`;}
function isConversionVerified(p){return !!p&&(p.conversionVerified===true||(p.conversionVerified===undefined&&(p.unitsPerPack>1||p.packsPerCase>1)));}
function matchesSearch(p,q){
  const n=norm(canonicalVoice(q));
  if(!n)return true;
  const hay=norm(canonicalVoice(`${p.code||''} ${p.barcode||''} ${p.brand} ${p.name} ${p.grammage} ${p.sourceDescription||''} ${p.packagingText||''}`));
  return n.split(' ').every(w=>hay.includes(w))||codeKey(p.code)===codeKey(q)||codeKey(p.barcode)===codeKey(q);
}
function sortSearchResults(items,query){
  const q=norm(canonicalVoice(query));
  const exactCode=items.filter(p=>codeKey(p.code)===codeKey(query)||codeKey(p.barcode)===codeKey(query));
  const exactIds=new Set(exactCode.map(p=>p.id));
  const exactBrand=items.filter(p=>norm(canonicalVoice(p.brand))===q);
  const brandIds=new Set(exactBrand.map(p=>p.id));
  return [...items].sort((a,b)=>{
    const ae=exactIds.has(a.id)?0:1,be=exactIds.has(b.id)?0:1;if(ae!==be)return ae-be;
    const ab=brandIds.has(a.id)?0:1,bb=brandIds.has(b.id)?0:1;if(ab!==bb)return ab-bb;
    const brand=String(a.brand).localeCompare(String(b.brand),'es');if(brand)return brand;
    const name=String(a.name).localeCompare(String(b.name),'es');if(name)return name;
    return String(a.grammage).localeCompare(String(b.grammage),'es',{numeric:true});
  });
}
function clearPreparedVoice(){
  const status=$('#voiceStatus');
  if(status.dataset.prepared){
    delete status.dataset.prepared;
    status.textContent='Revisa antes de registrar. El micrófono puede requerir Internet.';
    $('#quantityInput').value='0';
    $('#presentationSelect').value='unit';
  }
}
function closeProductSuggestions(){
  suggestionsOpen=false;activeSuggestionIndex=-1;currentSuggestions=[];
  $('#suggestionCount').textContent='';
  const box=$('#productSuggestions');box.classList.add('hidden');box.innerHTML='';
  $('#productSearch').setAttribute('aria-expanded','false');
  $('#productSearch').removeAttribute('aria-activedescendant');
}
function renderSuggestions(items,query){
  const box=$('#productSuggestions'),input=$('#productSearch');
  currentSuggestions=items;
  $('#suggestionCount').textContent=query&&suggestionsOpen?`${items.length} ${items.length===1?'coincidencia':'coincidencias'}`:'';
  if(!suggestionsOpen||!query){closeProductSuggestions();return;}
  input.setAttribute('aria-expanded','true');
  if(!items.length){box.innerHTML='<div class="suggestion-empty">No encontramos productos. Prueba con el código, otra parte del nombre o la marca.</div>';box.classList.remove('hidden');return;}
  box.innerHTML=items.map((p,i)=>`<button type="button" class="product-suggestion${i===activeSuggestionIndex?' active':''}" role="option" aria-selected="${i===activeSuggestionIndex?'true':'false'}" id="product-suggestion-${i}" data-suggestion-id="${escapeHtml(p.id)}"><span class="suggestion-main"><strong>${escapeHtml(productNameLabel(p))}</strong><small>${escapeHtml(p.brand)} · ${escapeHtml(p.grammage)}</small></span><span class="suggestion-code">${p.code?'Código '+escapeHtml(p.code):'Sin código'}</span></button>`).join('');
  box.classList.remove('hidden');
  if(activeSuggestionIndex>=0){input.setAttribute('aria-activedescendant',`product-suggestion-${activeSuggestionIndex}`);box.querySelector('.active')?.scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');
}
function handleProductSearchKeys(e){
  if(e.key==='Escape'){closeProductSuggestions();return;}
  if(!suggestionsOpen||!currentSuggestions.length)return;
  if(e.key==='ArrowDown'){e.preventDefault();activeSuggestionIndex=(activeSuggestionIndex+1)%currentSuggestions.length;renderSuggestions(currentSuggestions,$('#productSearch').value.trim());}
  else if(e.key==='ArrowUp'){e.preventDefault();activeSuggestionIndex=activeSuggestionIndex<=0?currentSuggestions.length-1:activeSuggestionIndex-1;renderSuggestions(currentSuggestions,$('#productSearch').value.trim());}
  else if(e.key==='Enter'&&(activeSuggestionIndex>=0||currentSuggestions.length===1)){e.preventDefault();chooseProduct(currentSuggestions[Math.max(0,activeSuggestionIndex)].id);}
}
function renderProductSelect(products=productsCache) {
  const search=$('#productSearch').value.trim(),select=$('#productSelect'),previous=select.value;
  const activeProducts=products.filter(p=>p.active!==false);
  // El select queda como estado interno para el resto de la app; la selección
  // visible se hace en la lista desplegable accesible bajo el buscador.
  select.innerHTML='<option value="">Selecciona un producto</option>'+activeProducts.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(productLabel(p))}${p.code?' · '+escapeHtml(p.code):''}</option>`).join('');
  if(activeProducts.some(p=>p.id===previous))select.value=previous;
  const matches=search?sortSearchResults(activeProducts.filter(p=>matchesSearch(p,search)),search):[];
  renderSuggestions(matches,search);
  renderSelectedProduct();
}
function chooseProduct(id){
  if(id===$('#productSelect').value&&hasDraft())return true;
  if(!canLeaveDraft())return false;
  const p=productsCache.find(item=>item.id===id&&item.active!==false);
  if(!p)return;
  if($('#productSelect').value!==id)resetDraft();
  $('#productSelect').value=id;
  $('#productSearch').value='';
  $('#productSearch').blur();
  stopScan();
  closeProductSuggestions();
  clearPreparedVoice();
  renderSelectedProduct();
  return true;
}
function productUnits(id,condition,ms=movementsCache){return ms.filter(m=>m.productId===id&&m.condition===condition).reduce((n,m)=>n+m.units,0);}
function draftInfo(){
 const p=productsCache.find(p=>p.id===$('#productSelect').value&&p.active!==false);
 const input=$('#quantityInput'),quantity=Number(input.value||0),presentation=$('#presentationSelect').value;
 const multiplier=p?(presentation==='case'?p.unitsPerPack*p.packsPerCase:presentation==='pack'?p.unitsPerPack:1):1;
 const units=quantity*multiplier,confirmed=p?productUnits(p.id,selectedCondition):0;
 const valid=!!p&&!input.validity.badInput&&Number.isSafeInteger(quantity)&&Number.isSafeInteger(units)&&quantity!==0&&confirmed+units>=0&&(quantity>0||presentation==='unit')&&(presentation==='unit'||isConversionVerified(p));
 return {p,quantity,presentation,units,confirmed,valid};
}
function hasDraft(){const input=$('#quantityInput');return !!input&&(input.validity.badInput||Number(input.value||0)!==0);}
function canLeaveDraft(){if(confirming||hasDraft()){showToast(confirming?'El conteo se está guardando.':'Confirma o cancela el conteo pendiente antes de cambiar.');return false;}return true;}
function resetDraft(){clearPreparedVoice();$('#quantityInput').value='0';$('#presentationSelect').value='unit';$('#zoneInput').value='';$('#noteInput').value='';draftId='';try{localStorage.removeItem(draftKey);}catch{}}
function cancelDraft(){if(confirming)return;resetDraft();$('#advancedPanel').open=false;renderSelectedProduct();showToast('Cantidad pendiente cancelada. No se modificaron los registros.');}
function renderSelectedProduct(){
 const p=productsCache.find(p=>p.id===$('#productSelect').value&&p.active!==false),condition=selectedCondition;
 const verified=isConversionVerified(p);
 $('#presentationSelect').querySelector('option[value="pack"]').disabled=!verified;
 $('#presentationSelect').querySelector('option[value="case"]').disabled=!verified;
 if(!verified && $('#presentationSelect').value!=='unit')$('#presentationSelect').value='unit';
 const d=draftInfo(),locked=hasDraft()||confirming;
 const closed=isClosed();
 $('#countStage').classList.toggle('hidden',!p);$('#searchStage').classList.toggle('hidden',!!p);$('#changeProductBtn').classList.toggle('hidden',!p);$('#changeProductBtn').disabled=locked;
 $('#bothBtn').disabled=locked||closed;
 $('#counterName').textContent=p?productNameLabel(p):'Selecciona un producto';
 $('#counterMeta').textContent=p?`${p.grammage}${p.code?' · Código '+p.code:''}`:'';
 $('#counterValue').textContent=Number.isSafeInteger(d.units)?fmt(d.units):'—';
 $('#counterCondition').textContent=condition==='expired'?'Solo vencidas por confirmar':condition==='broken'?'Solo rotas por confirmar':'Vencidas y rotas por confirmar';
 $('#confirmedBalance').textContent=`Acumulado confirmado: ${fmt(d.confirmed)}${d.valid?' · Después: '+fmt(d.confirmed+d.units):''}`;
 $('#counterCard').classList.toggle('broken',condition==='broken');
 $$('[data-direct]').forEach(b=>b.disabled=!p||confirming||closed||(Number(b.dataset.direct)<0&&d.confirmed+d.units<=0));
 $('#openAdvanced').disabled=!p||confirming||closed;$('#addMovementBtn').disabled=!d.valid||confirming||closed;$('#cancelDraftBtn').disabled=!hasDraft()||confirming;
 $('#addMovementBtn').textContent=confirming?'Guardando…':d.valid?`✓ Confirmar ${fmt(d.units)} unidad(es)`:'✓ Confirmar conteo';
 $('#quantityInput').disabled=!p||confirming||closed;$('#presentationSelect').disabled=!p||confirming||closed;
 $('#productSearch').readOnly=locked;$('#expiredBtn').disabled=locked;$('#brokenBtn').disabled=locked;$('#voiceBtn').disabled=locked||closed;$('#scanBtn').disabled=locked;$('#parseVoiceBtn').disabled=locked||closed;$('#undoBtn').disabled=locked||closed;
 $('#draftStatus').textContent=confirming?'Guardando el conteo confirmado…':hasDraft()?(d.valid?'Conteo pendiente. Confirma o cancela antes de cambiar de producto o condición.':'Cantidad inválida. Corrige o cancela el conteo pendiente.'):'Selecciona un producto y cuenta. Confirma para guardar.';
 $('#draftStatus').classList.toggle('pending-draft',locked);
 $('#selectedProductInfo').textContent=p?(verified?`Paquete: ${p.unitsPerPack} unidades · Caja: ${p.unitsPerPack*p.packsPerCase} unidades`:'Conversión de paquete/caja pendiente de verificar. Usa conteo por unidad.') : '';
 $('#conversionPreview').textContent=d.valid?`${fmt(d.units)} unidades individuales por confirmar`:'';
 if(closed)$('#draftStatus').textContent='Mes cerrado. Puedes consultar; reabre desde Historial para modificar.';
 if(!restoringDraft) persistDraft();
}
function renderRecentProducts(){
 // Keep rows in first-count order so a repeated tap cannot jump to another product.
 const ids=[...new Set([...movementsCache].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).map(m=>m.productId))];
 const ps=ids.map(id=>productsCache.find(p=>p.id===id&&p.active!==false)).filter(Boolean);
 const html=ps.map(p=>`<article class="recent-product"><button class="choose-recent" type="button" data-choose="${escapeHtml(p.id)}">${escapeHtml(productNameLabel(p))}<small>${escapeHtml(p.grammage+(p.code?' · '+p.code:''))}</small></button><b>${fmt(productUnits(p.id,selectedCondition))}</b><button class="recent-plus" type="button" data-recent-add="${escapeHtml(p.id)}" aria-label="Sumar uno a ${escapeHtml(productLabel(p))}">+1</button></article>`).join('');
 const root=$('#recentProducts'),signature=JSON.stringify(ps.map(p=>[p.id,p.brand,p.name,p.grammage,p.code]));
 if(root.dataset.signature!==signature){root.dataset.signature=signature;root.innerHTML=html||'<p class="empty">Aquí aparecerán los productos que vayas contando.</p>';}else{root.querySelectorAll('.recent-product b').forEach((el,i)=>el.textContent=fmt(productUnits(ps[i].id,selectedCondition)));}
}
function runQueued(fn){pending++;$('#saveStatus').textContent=`Guardando ${pending} operación(es)…`;const job=queue.then(fn);queue=job.catch(e=>{showToast('No se pudo guardar: '+e.message);$('#saveStatus').textContent='Error de guardado. Revisa el conteo.';}).finally(()=>{pending--;if(!pending&&$('#saveStatus').textContent.startsWith('Guardando'))$('#saveStatus').textContent='Cambios guardados en este celular.';});return queue;}
function addMovement(direct,overrideId){
 if(confirming||isClosed())return showToast("Mes cerrado o guardando.");
 if(overrideId&&overrideId!==$('#productSelect').value&&!chooseProduct(overrideId))return;
 const d=draftInfo();
 if(!d.p)return showToast('Selecciona un producto.');
 if(!Number.isSafeInteger(d.units)||$('#quantityInput').validity.badInput)return showToast('Corrige la cantidad pendiente.');
 const units=d.units+direct;
 if(!Number.isSafeInteger(units)||d.confirmed+units<0)return showToast('No se puede dejar el acumulado en negativo.');
 $('#presentationSelect').value='unit';$('#quantityInput').value=String(units);
 if(recognition)try{recognition.stop();}catch{};stopScan();closeProductSuggestions();
 renderSelectedProduct();
}
function confirmDraft(){
 if(confirming||isClosed())return showToast("Mes cerrado o guardando.");
 const d=draftInfo();let worker=requiredWorker();
 if(!d.valid)return showToast('Revisa la cantidad pendiente.');
 if(!worker)return;
 const p=d.p,productId=p.id,month=activeMonth,condition=selectedCondition,{quantity,presentation,units}=d;
 const id=draftId||uid(),zone=$("#zoneInput").value.trim(),note=$("#noteInput").value.trim();
 confirming=true;renderSelectedProduct();
 return runQueued(async()=>{
  let saved=false;
  try{
   const staffProfile=await ensureStaffProfile(worker);worker=staffProfile.name;
   await mutateLedger(month, ({ms,ws,store})=>{
    if(ms.some(m=>m.id===id))return;
    const movement={id,month,productId,deviceId,workerId:staffProfile.id,brand:p.brand,name:p.name,grammage:p.grammage,code:p.code||'',barcode:p.barcode||'',condition,quantity,presentation,units,worker,zone,note,createdAt:new Date().toISOString(),correction:units<0};
    validateLedger([...ms,movement],ws);store.add(movement);
   });
   // Volver al buscador solo cuando IndexedDB haya confirmado la transacción.
   saved=true;
   resetDraft();$('#advancedPanel').open=false;$('#notePanel').open=false;
   $('#productSelect').value='';$('#productSearch').value='';
   $('#voiceText').value='';$('#voicePanel').open=false;
   closeProductSuggestions();
   if(navigator.vibrate)try{navigator.vibrate(25);}catch{}
   await refreshAll();showToast(`Guardado: ${fmt(units)} unidad(es). Busca el siguiente producto.`);
  }finally{
   confirming=false;renderSelectedProduct();
   if(saved){
    const search=$('#productSearch');
    search.focus({preventScroll:true});
    search.scrollIntoView({block:'nearest',behavior:'instant'});
   }
  }
 });
}

function presentationLabel(p) { return p==="case"?"caja(s)":p==="pack"?"paquete(s)":"unidad(es)"; }
function conditionLabel(c) { return c==="expired"?"Solo vencido":c==="broken"?"Solo roto":"Ambos"; }

async function saveProduct(event) {
  event.preventDefault();
  const id = $("#editProductId").value || uid();
  const brand = $("#brandInput").value.trim();
  const name = $("#nameInput").value.trim();
  const grammage = $("#grammageInput").value.trim();
  const unitsPerPack = Number($("#unitsPerPackInput").value);
  const packsPerCase = Number($("#packsPerCaseInput").value);
  const conversionVerified = $("#conversionVerifiedInput").checked;
  if (!brand || !name || !grammage) return showToast("Completa marca, producto y gramaje.");
  if (!Number.isSafeInteger(unitsPerPack)||unitsPerPack<1||!Number.isSafeInteger(packsPerCase)||packsPerCase<1||!Number.isSafeInteger(unitsPerPack*packsPerCase)) return showToast("Las conversiones deben ser números enteros desde 1.");
  const code=$('#codeInput').value.trim(),barcode=$('#barcodeInput').value.trim();
  const existing = await get("products",id);
  const other=(await all('products')).filter(p=>p.id!==id);
  if(existing?.code&&codeKey(existing.code)!==codeKey(code)&&(await all("movements")).some(m=>m.productId===id))return showToast("Este código tiene movimientos. No se puede cambiar en esta versión.");
  if([code,barcode].some(v=>v&&other.some(p=>[p.code,p.barcode].some(x=>codeKey(x)===codeKey(v)))))return showToast('El código ya pertenece a otro producto.');
  if((await all('products')).some(p=>p.id!==id&&productKey(p)===productKey({brand,name,grammage})))return showToast('Este producto y gramaje ya existen. Revisa el catálogo.');
  if(existing && productKey(existing)!==productKey({brand,name,grammage}) && (await all('movements')).some(m=>m.productId===id))return showToast('Este producto tiene registros. Crea otro para cambiar su identidad.');
  await put("products",{id,brand,name,grammage,code,barcode,unitsPerPack,packsPerCase,conversionVerified,active:existing?.active!==false,sourceDescription:existing?.sourceDescription||"",packagingText:existing?.packagingText||"",createdAt:existing?.createdAt||new Date().toISOString()});
  resetProductForm();
  await refreshAll();
  showToast(existing?"Producto actualizado.":"Producto agregado al catálogo.");
}
function resetProductForm() {
  $("#productForm").reset();
  $("#editProductId").value="";
  $("#unitsPerPackInput").value="1";
  $("#packsPerCaseInput").value="1";
  $("#conversionVerifiedInput").checked=false;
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
      <div><strong>${escapeHtml(productLabel(p))}</strong><small>${p.code?"Código interno: "+escapeHtml(p.code)+" · ":""}${p.sourceDescription?"Catálogo: "+escapeHtml(p.sourceDescription)+" · ":""}${isConversionVerified(p)?`Paquete: ${fmt(p.unitsPerPack)} · Caja: ${fmt(p.unitsPerPack*p.packsPerCase)}`:"Conversión de empaque pendiente de verificar"} ${p.active===false?"· Inactivo":""}</small></div>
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
    $("#codeInput").value=p.code||"";$("#barcodeInput").value=p.barcode||"";
    $("#brandInput").value=p.brand;
    $("#nameInput").value=p.name;
    $("#grammageInput").value=p.grammage;
    $("#unitsPerPackInput").value=p.unitsPerPack;
    $("#packsPerCaseInput").value=p.packsPerCase;
    $("#conversionVerifiedInput").checked=isConversionVerified(p);
    $("#productFormTitle").textContent="Editar producto";
    $("#saveProductBtn").textContent="Guardar cambios";
    $("#cancelEditBtn").classList.remove("hidden");
    $(".catalog-editor").open=true;window.scrollTo({top:0,behavior:"smooth"});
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
async function removeMovementsSafely(ids,month,reason){
 const wanted=new Set(ids),worker=requiredWorker();if(!worker)throw Error('Indica el responsable.');
 const staffProfile=await ensureStaffProfile(worker);
 let count=0;await mutateLedger(month,({ms,ws,store})=>{
  const chosen=ms.filter(m=>m.month===month&&wanted.has(m.id)&&!m.annulledAt);count=chosen.length;
  const updates=new Map(chosen.map(m=>[m.id,{...m,annulledAt:new Date().toISOString(),annulledBy:worker,annulReason:reason,audit:[...(m.audit||[]),{action:'Anulación',reason,worker,workerId:staffProfile.id,at:new Date().toISOString()}]}]));
  validateLedger(ms.map(m=>updates.get(m.id)||m),ws);updates.forEach(m=>store.put(m));
 });selectedMovementIds.clear();await refreshAll();showToast(`${count} registro(s) anulado(s).`);
}
function requestDelete(ids){
 if(!canLeaveDraft()||!ids.length||isClosed())return showToast('El mes está cerrado o hay un conteo pendiente.');
 const month=activeMonth,chosen=movementsCache.filter(m=>ids.includes(m.id));if(!chosen.length)return;
 if(!requiredWorker())return;const reason=askReason(`Motivo para anular ${chosen.length} movimiento(s):`);if(!reason)return;
 if(!confirm(`¿Anular ${chosen.length} movimiento(s)? Se conservarán en la papelera.`))return;
 return runQueued(()=>removeMovementsSafely(chosen.map(m=>m.id),month,reason));
}
function movementAction(event){const id=event.target.closest('[data-delete]')?.dataset.delete;if(id)requestDelete([id]);}
function movementSelectionChange(event){
 const t=event.target;if(t.matches('[data-select-movement]')){if(t.checked)selectedMovementIds.add(t.dataset.selectMovement);else selectedMovementIds.delete(t.dataset.selectMovement);}
 else if(t.matches('[data-select-product]')){for(const m of movementsCache.filter(m=>String(m.productId)===t.dataset.selectProduct)){if(t.checked)selectedMovementIds.add(m.id);else selectedMovementIds.delete(m.id);}}
 syncMovementSelection();
}
function syncMovementSelection(){
 const valid=new Set(movementsCache.map(m=>m.id));selectedMovementIds=new Set([...selectedMovementIds].filter(id=>valid.has(id)));
 const n=selectedMovementIds.size,allBox=$('#selectAllMovements');
 allBox.checked=n>0&&n===valid.size;allBox.indeterminate=n>0&&n<valid.size;allBox.disabled=!valid.size;
 $('#selectedMovementCount').textContent=`${n} seleccionado(s)`;$('#deleteSelectedBtn').disabled=!n||isClosed();
 $$('[data-select-movement]').forEach(el=>{el.checked=selectedMovementIds.has(el.dataset.selectMovement);});
 $$('[data-select-product]').forEach(el=>{const ms=movementsCache.filter(m=>String(m.productId)===el.dataset.selectProduct),count=ms.filter(m=>selectedMovementIds.has(m.id)).length;el.checked=count>0&&count===ms.length;el.indeterminate=count>0&&count<ms.length;});
}
function movementCode(m){return m.code||productsCache.find(p=>p.id===m.productId)?.code||'';}
function aggregate(movements) {
  const map = new Map();
  for (const m of movements) {
    const key=m.productId||productKey(m);
    if (!map.has(key)) map.set(key,{brand:m.brand,name:m.name,grammage:m.grammage,code:movementCode(m),expired:0,broken:0,both:0,total:0});
    const row=map.get(key);if(!row.code)row.code=movementCode(m);
    row[m.condition]+=m.units;row.total+=m.units;
  }
  return [...map.values()].sort((a,b)=>a.brand.localeCompare(b.brand,'es')||a.name.localeCompare(b.name,'es')||a.grammage.localeCompare(b.grammage,'es'));
}

function totals(movements) {
  return movements.reduce((acc,m)=>{ acc[m.condition]+=m.units; acc.total+=m.units; return acc; },{expired:0,broken:0,both:0,total:0});
}
function renderSummary(movements) {
  const t=totals(movements), rows=aggregate(movements);
  $("#totalExpired").textContent=fmt(t.expired);
  $("#totalBroken").textContent=fmt(t.broken);$("#totalBoth").textContent=fmt(t.both);
  $("#totalAll").textContent=fmt(t.total);
  $("#reportExpired").textContent=fmt(t.expired);
  $("#reportBroken").textContent=fmt(t.broken);$("#reportBoth").textContent=fmt(t.both);
  $("#reportAll").textContent=fmt(t.total);
  $("#mobileSummary").innerHTML=rows.length?rows.map(r=>`<article class="summary-card"><strong>${escapeHtml(brandProductLabel(r.brand,r.name))} · ${escapeHtml(r.grammage)}${r.code?" · Código "+escapeHtml(r.code):""}</strong><div><span>Solo vencidos <b>${fmt(r.expired)}</b></span><span>Solo rotos <b>${fmt(r.broken)}</b></span><span>Ambos <b>${fmt(r.both)}</b></span><span>Total <b>${fmt(r.total)}</b></span></div></article>`).join(''):'<p class="empty">Sin registros todavía.</p>';
  $("#summaryBody").innerHTML=rows.length?rows.map(r=>`<tr><td>${escapeHtml(r.code)}</td><td>${escapeHtml(brandProductLabel(r.brand,r.name))}</td><td>${escapeHtml(r.grammage)}</td><td>${fmt(r.expired)}</td><td>${fmt(r.broken)}</td><td>${fmt(r.both)}</td><td><strong>${fmt(r.total)}</strong></td></tr>`).join(""):`<tr><td colspan="7" class="empty-cell">Sin registros todavía.</td></tr>`;
}
function renderRecent(movements) {
 const list=$('#recentMovements');$('#movementCount').textContent=`${movements.length} registro(s)`;
 const groups=new Map();
 for(const m of [...movements].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))){const k=String(m.productId);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m);}
 list.innerHTML=[...groups.entries()].map(([id,ms])=>{
  const first=ms[0],name=`${brandProductLabel(first.brand,first.name)} · ${first.grammage}${movementCode(first)?' · '+movementCode(first):''}`;
  return `<section class="movement-group"><label class="movement-group-head"><input type="checkbox" data-select-product="${escapeHtml(id)}"><span><strong>${escapeHtml(name)}</strong><small>Seleccionar producto completo (${ms.length} movimientos)</small></span></label>${ms.map(m=>{
   const date=new Date(m.createdAt).toLocaleString('es-PE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
   return `<div class="movement-item"><input type="checkbox" data-select-movement="${escapeHtml(m.id)}" aria-label="Seleccionar ${escapeHtml(name)} ${conditionLabel(m.condition)} ${fmt(m.units)} unidades"><div class="movement-main"><strong>${conditionLabel(m.condition)} · ${fmt(m.quantity)} ${presentationLabel(m.presentation)}</strong><small>${m.units<0?'Corrección · ':''}${escapeHtml(m.worker)} · ${date}${m.zone?' · '+escapeHtml(m.zone):''}${m.note?' · '+escapeHtml(m.note):''}</small></div><div class="movement-qty"><strong>${fmt(m.units)}</strong><small>unidades</small></div><button class="delete-movement" data-delete="${escapeHtml(m.id)}" type="button" aria-label="Anular registro" ${isClosed()?'disabled':''}>×</button></div>`;
  }).join('')}</section>`;
 }).join('')||'<p class="empty">Todavía no hay registros en este mes.</p>';
 syncMovementSelection();
}

async function exportExcel(){
 await queue;await refreshAll();const movements=movementsCache,rows=aggregate(movements),t=totals(movements);
 const sum=[['VENCIDITOS · INVENTARIO'],['Mes',monthLabel(activeMonth)],['Estado',isClosed()?'Cerrado':'Abierto'],['Código interno','Marca','Producto','Gramaje','Solo vencidos','Solo rotos','Ambos','Total físico']];
 rows.forEach((r,i)=>sum.push([r.code,r.brand,r.name,r.grammage,r.expired,r.broken,r.both,{f:`SUM(E${i+5}:G${i+5})`,v:r.total}]));
 const end=sum.length;sum.push(['TOTAL','','','',...['E','F','G','H'].map((c,i)=>end>=5?({f:`SUM(${c}5:${c}${end})`,v:[t.expired,t.broken,t.both,t.total][i]}):0)]);
 const detail=[['Fecha y hora','Responsable','Código interno','Marca','Producto','Gramaje','Condición','Cantidad','Presentación','Unidades','Estado','Motivo anulación','Anulado por','Fecha anulación','Zona / saco','Observación','ID movimiento','Dispositivo','Operación','Auditoría']];
 rawMovements.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).forEach(m=>detail.push([new Date(m.createdAt).toLocaleString('es-PE'),m.worker,movementCode(m),m.brand,m.name,m.grammage,conditionLabel(m.condition),m.quantity,presentationLabel(m.presentation),m.units,m.annulledAt?'Anulado':'Vigente',m.annulReason||'',m.annulledBy||'',m.annulledAt||'',m.zone||'',m.note||'',m.id,m.deviceId||'Versión 1',m.units<0?'Corrección':'Conteo',JSON.stringify(m.audit||[])]));
 const withdrawals=[['Fecha y hora','Responsable','Código','Producto','Gramaje','Condición','Unidades','Motivo / destino','Zona','Estado','Motivo anulación','ID','Auditoría']];
 withdrawalsCache.filter(w=>w.month===activeMonth).forEach(w=>withdrawals.push([w.createdAt,w.worker,w.code||'',brandProductLabel(w.brand,w.name),w.grammage,conditionLabel(w.condition),w.units,w.reason,w.zone||'',w.annulledAt?'Anulado':'Vigente',w.annulReason||'',w.id,JSON.stringify(w.audit||[])]));
 const stock=[['Código','Marca','Producto','Gramaje','Condición','Saldo inicial','Ingresos del mes','Retiros del mes','Saldo pendiente']];
 stockRows().forEach(r=>stock.push([r.code,r.brand,r.name,r.grammage,conditionLabel(r.condition),r.opening,r.added,r.removed,r.balance]));
 const log=[['Fecha','Acción','Responsable','Motivo']];(inventoryCache?.audit||[]).forEach(a=>log.push([a.at,a.action,a.worker,a.reason]));
 const byWorker=[['Responsable','Solo vencidos','Solo rotos','Ambos','Total','Conteos','Productos distintos','Retiros del mes']];
 const workerProfiles=[...staffCache];
 workerProfiles.forEach(person=>{const s=staffStats(person);byWorker.push([person.name,s.totals.expired,s.totals.broken,s.totals.both,s.totals.total,s.entries,s.products,s.withdrawals]);});
 downloadBlob(X.workbook([{name:'Resumen',rows:sum,header:4,total:sum.length,widths:[20,24,30,15,18,18,15,18]},{name:'Por responsable',rows:byWorker,header:1,widths:[28,18,18,15,18,14,20,20]},{name:'Movimientos',rows:detail,header:1,widths:[23,22,20,18,24,13,16,13,17,15,16,30,22,24,18,35,40,40,16,60]},{name:'Retiros',rows:withdrawals,header:1,widths:[25,22,18,30,15,16,15,36,18,16,30,40,60]},{name:'Saldo',rows:stock,header:1,widths:[18,20,30,15,18,18,18,18,18]},{name:'Cierres',rows:log,header:1,widths:[25,20,24,40]}]),`Venciditos_${activeMonth}.xlsx`);showToast('Excel .xlsx descargado con resumen por responsable.');
}

async function exportWorkerExcel(id){
 await queue;await refreshAll();
 const person=staffCache.find(row=>row.id===id)||staffCache.find(row=>row.name===id);
 const worker=person?.name||String(id||"").trim();if(!worker)return;
 const belongs=row=>person?(row.workerId===person.id||(!row.workerId&&workerKey(row.worker)===person.nameKey)):row.worker===worker;
 const rowsMov=movementsCache.filter(belongs),allRows=rawMovements.filter(belongs);
 const rows=aggregate(rowsMov),t=totals(rowsMov);
 const summary=[["VENCIDITOS · INVENTARIO INDIVIDUAL"],["Mes",monthLabel(activeMonth)],["Responsable",worker],["Código interno","Marca","Producto","Gramaje","Solo vencidos","Solo rotos","Ambos","Total"]];
 rows.forEach((r,i)=>summary.push([r.code,r.brand,r.name,r.grammage,r.expired,r.broken,r.both,{f:`SUM(E${i+5}:G${i+5})`,v:r.total}]));
 const end=summary.length;summary.push(["TOTAL","","","",rows.length?{f:`SUM(E5:E${end})`,v:t.expired}:t.expired,rows.length?{f:`SUM(F5:F${end})`,v:t.broken}:t.broken,rows.length?{f:`SUM(G5:G${end})`,v:t.both}:t.both,rows.length?{f:`SUM(H5:H${end})`,v:t.total}:t.total]);
 const detail=[["Fecha y hora","Responsable","Código","Marca","Producto","Gramaje","Condición","Cantidad","Presentación","Unidades","Estado","Motivo anulación","Zona / saco","Observación","ID movimiento"]];
 allRows.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).forEach(m=>detail.push([new Date(m.createdAt).toLocaleString("es-PE"),m.worker,movementCode(m),m.brand,m.name,m.grammage,conditionLabel(m.condition),m.quantity,presentationLabel(m.presentation),m.units,m.annulledAt?"Anulado":"Vigente",m.annulReason||"",m.zone||"",m.note||"",m.id]));
 const withdrawals=[["Fecha y hora","Responsable","Código","Producto","Gramaje","Condición","Unidades","Motivo / destino","Zona","Estado","Motivo anulación","ID"]];
 withdrawalsCache.filter(w=>w.month===activeMonth&&belongs(w)).forEach(w=>withdrawals.push([w.createdAt,w.worker,w.code||"",brandProductLabel(w.brand,w.name),w.grammage,conditionLabel(w.condition),w.units,w.reason,w.zone||"",w.annulledAt?"Anulado":"Vigente",w.annulReason||"",w.id]));
 downloadBlob(X.workbook([{name:"Resumen",rows:summary,header:4,total:summary.length,widths:[20,24,30,15,18,18,15,18]},{name:"Movimientos",rows:detail,header:1,widths:[23,22,20,18,24,13,16,13,17,15,16,30,18,35,40]},{name:"Retiros",rows:withdrawals,header:1,widths:[25,22,18,30,15,16,15,36,18,16,30,40]}]),`Venciditos_${activeMonth}_${worker.replace(/[^a-z0-9]+/gi,"_")}.xlsx`);
 showToast(`Excel individual de ${worker} descargado.`);
}

function downloadBlob(blob,filename) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function exportBackup() {
  await queue;
  const data={
    app:"Venciditos",schemaVersion:3,exportedAt:new Date().toISOString(),
    products:await all("products"),inventories:await all("inventories"),
    movements:await all("movements"),withdrawals:await all("withdrawals"),staff:await all("staff"),settings:await all("settings"),draft:readDraft()
  };
  downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),`Venciditos_respaldo_${new Date().toISOString().slice(0,10)}.json`);
  showToast("Copia de seguridad descargada.");
}
async function restoreBackup(event) {
  await queue;
  const file=event.target.files?.[0];
  if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(data.app!=="Venciditos"||!Array.isArray(data.products)||!Array.isArray(data.movements)||!Array.isArray(data.inventories))throw new Error("El archivo no parece ser un respaldo válido de Venciditos.");
    if(!confirm("Restaurar reemplazará los datos guardados actualmente en este celular. ¿Deseas continuar?"))return;
    const names=["products","inventories","movements","settings","withdrawals","staff"];
    if(!data.products.every(p=>p&&typeof p.id==='string'&&typeof p.brand==='string'&&typeof p.name==='string'&&typeof p.grammage==='string'&&Number.isSafeInteger(p.unitsPerPack)&&p.unitsPerPack>0&&Number.isSafeInteger(p.packsPerCase)&&p.packsPerCase>0)||!data.movements.every(m=>m&&typeof m.id==='string'&&typeof m.month==='string'&&typeof m.productId==='string'&&typeof m.createdAt==='string'&&typeof m.brand==='string'&&typeof m.name==='string'&&typeof m.grammage==='string'&&conditions.includes(m.condition)&&Number.isSafeInteger(m.units)&&(m.units>0||(m.units<0&&m.correction===true))))throw Error('Respaldo con registros inválidos.');
    const ws=data.withdrawals||[];if(!Array.isArray(ws)||!ws.every(w=>w&&typeof w.id==='string'&&typeof w.productId==='string'&&/^\d{4}-\d{2}$/.test(w.month)&&conditions.includes(w.condition)&&Number.isSafeInteger(w.units)&&w.units>0))throw Error('Retiros inválidos en el respaldo.');
    const staffRows=Array.isArray(data.staff)?data.staff:[];
    if(!staffRows.every(s=>s&&typeof s.id==='string'&&typeof s.name==='string'&&typeof s.nameKey==='string'&&typeof s.active==='boolean'))throw Error('Equipo inválido en el respaldo.');
    validateLedger(data.movements,ws);
    const tx=db.transaction(names,'readwrite');const done=new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||Error('Restauración cancelada'));});
    try{for(const n of names){const st=tx.objectStore(n);st.clear();const rows=n==="staff"?staffRows:(data[n]||[]);for(const row of rows)st.add(row);} }catch(err){tx.abort();await done.catch(()=>{});throw err;}await done;
    resetDraft();selectedMovementIds.clear();
    if(data.draft)try{localStorage.setItem(draftKey,JSON.stringify(data.draft));}catch{}
    deviceId=(await get('settings','deviceId'))?.value||uid();await put('settings',{key:'deviceId',value:deviceId});
    await ensureInventory(activeMonth);
    $("#workerInput").value=await getWorker();
    if(!staffRows.length)await seedLocalStaff();
    aliases=(await get("settings","voiceAliases"))?.value||{};renderAliases();
    await refreshAll();await loadDraft();
    showToast("Respaldo restaurado correctamente.");
  }catch(error){showToast(error.message||"No se pudo restaurar el respaldo.");}
  finally{event.target.value="";}
}

const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9.,]+/g,' ').trim().replace(/\s+/g,' ');
function gramKey(s){let t=norm(s).replace(/\s/g,'').replace(/(?:gramos?|grs?|gr)$/,'g').replace(',','.');return /^\d+(\.\d+)?g?$/.test(t)?Number(t.replace(/g$/,''))+'g':t;}
function productKey(p){return JSON.stringify([norm(p.brand).replace(/[^a-z0-9]/g,''),norm(p.name).replace(/[^a-z0-9]/g,''),gramKey(p.grammage)]);}
function undoLast(){if(!canLeaveDraft()||isClosed())return;const m=[...movementsCache].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];if(!m)return showToast('No hay registros para deshacer.');return requestDelete([m.id]);}
const defaultAliases={'likes':'lays','liques':'lays','le is':'lays','leis':'lays','leys':'lays','lay s':'lays','chitos':'cheetos','chetos':'cheetos','che tos':'cheetos','chistris':'cheese tris','chis tris':'cheese tris','cheestres':'cheese tris','cheesetris':'cheese tris','piqueo s':'piqueo snax','piqueos':'piqueo snax','piqueo snack':'piqueo snax','piqueo snacks':'piqueo snax','kuates':'cuates','coates':'cuates','chizito':'chizitos','dorito':'doritos','q a':'qa','torteis':'tortees','tor tees':'tortees','carinto':'karinto','natu chips':'natuchips','natu chip':'natuchips','rafles':'ruffles','rufles':'ruffles'};
function aliasMap(){return {...defaultAliases,...aliases};}
function canonicalVoice(text){const map=aliasMap(),keys=Object.keys(map).filter(k=>/^[a-z0-9 ]+$/.test(k)&&typeof map[k]==='string').sort((a,b)=>b.length-a.length);return keys.length?norm(text).replace(new RegExp('\\b(?:'+keys.join('|')+')\\b','g'),w=>norm(map[w])):norm(text);}
function renderAliases(){const map=aliasMap();$('#aliasList').innerHTML=Object.entries(map).sort().map(([a,b])=>`<div class="alias-row"><span>${escapeHtml(a)} → <strong>${escapeHtml(b)}</strong></span>${Object.hasOwn(aliases,a)?`<button class="small-btn" type="button" data-alias="${escapeHtml(a)}">Quitar</button>`:''}</div>`).join('');}
async function saveAlias(e){e.preventDefault();const a=norm($('#aliasInput').value),b=norm($('#aliasTarget').value);if(!/^[a-z0-9 ]+$/.test(a)||!b||['constructor','prototype','__proto__'].includes(a))return showToast('Escribe una equivalencia válida.');aliases={...aliases,[a]:b};await put('settings',{key:'voiceAliases',value:aliases});e.target.reset();renderAliases();showToast('Equivalencia guardada.');}
async function removeAlias(e){const a=e.target.dataset.alias;if(!a)return;delete aliases[a];await put('settings',{key:'voiceAliases',value:aliases});renderAliases();}
let scanStream=null,scanToken=0;
function stopScan(){scanToken++;if(scanStream)scanStream.getTracks().forEach(t=>t.stop());scanStream=null;$('#scanVideo').srcObject=null;$('#scanPanel').classList.add('hidden');}
async function startScan(){if(!canLeaveDraft())return;if(scanStream){stopScan();return;}if(!window.BarcodeDetector||!navigator.mediaDevices?.getUserMedia){showToast('Escáner no compatible. Escribe el código de barras en el buscador.');$('#productSearch').focus();return;}const token=++scanToken;$('#scanPanel').classList.remove('hidden');$('#scanStatus').textContent='Abriendo cámara…';try{const supported=await BarcodeDetector.getSupportedFormats();const formats=['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf'].filter(x=>supported.includes(x));if(!formats.length)throw Error('No hay formatos compatibles');const detector=new BarcodeDetector({formats});const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(token!==scanToken){stream.getTracks().forEach(t=>t.stop());return;}scanStream=stream;const video=$('#scanVideo');video.srcObject=stream;await video.play();$('#scanStatus').textContent='Apunta al código de barras.';while(token===scanToken){const found=await detector.detect(video);if(found.length){const code=found[0].rawValue;stopScan();if(!canLeaveDraft())return;$('#productSearch').value=code; suggestionsOpen=true;activeSuggestionIndex=-1;$('#productSelect').value='';clearPreparedVoice();renderProductSelect();const exact=productsCache.filter(p=>p.active!==false&&[p.barcode,p.code].some(v=>v&&codeKey(v)===codeKey(code)));if(exact.length===1)chooseProduct(exact[0].id);else renderSelectedProduct();if(exact.length!==1)showToast('Código leído, pero no hay coincidencia exacta única.');else showToast('Producto encontrado. Revisa antes de contar.');return;}await new Promise(r=>setTimeout(r,160));}}catch(e){if(token===scanToken){stopScan();showToast('Cámara no disponible: '+e.message);}}}

let recognition;
function listenVoice(){if(isClosed())return showToast('Mes cerrado. Reabre para contar.');if(!canLeaveDraft())return;$('#voicePanel').open=true;const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){$('#voiceStatus').textContent='Micrófono no disponible en este navegador. Usa el dictado del teclado Android o escribe el comando.';$('#voiceText').focus();return;}if(recognition){recognition.stop();return;}const r=new R();recognition=r;r.lang='es-PE';r.interimResults=false;r.maxAlternatives=1;r.onstart=()=>{$('#voiceBtn').textContent='■ Detener dictado';$('#voiceStatus').textContent='Escuchando…';};r.onresult=e=>{$('#voiceText').value=e.results[0][0].transcript;parseVoice();};r.onerror=e=>{$('#voiceStatus').textContent='No se pudo reconocer la voz ('+e.error+'). Puedes usar el teclado o escribir.';};r.onend=()=>{recognition=null;$('#voiceBtn').textContent='🎙 Dictar conteo';if($('#voiceStatus').textContent==='Escuchando…')$('#voiceStatus').textContent='No se recibió un comando. Intenta nuevamente.';};try{r.start();}catch(e){recognition=null;$('#voiceStatus').textContent='No se pudo iniciar el micrófono.';}}
const smallNums={cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintiun:21,veintiuna:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100};
function numericWords(t){return t.replace(/\b(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) y (uno|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g,(_,a,b)=>smallNums[a]+smallNums[b]).replace(/\b[a-z]+\b/g,w=>Object.hasOwn(smallNums,w)?String(smallNums[w]):w);}
function editDistance(a,b){
 const m=a.length,n=b.length;if(!m)return n;if(!n)return m;
 let prev=Array.from({length:n+1},(_,i)=>i),cur=new Array(n+1);
 for(let i=1;i<=m;i++){cur[0]=i;for(let j=1;j<=n;j++)cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));[prev,cur]=[cur,prev];}
 return prev[n];
}
function tokenSimilarity(a,b){if(a===b)return 1;if(Math.min(a.length,b.length)<4)return 0;return 1-editDistance(a,b)/Math.max(a.length,b.length);}
function voiceProductTokens(p){return [...new Set(canonicalVoice(`${p.brand} ${p.name}`).split(' ').filter(w=>w&&!['los','las','el','la','de','del','y'].includes(w)))];}
function spokenProductTokens(text){text=text.replace(/\bambos\b/g,' ');
 return canonicalVoice(text).replace(/\b(vencid[oa]s?|caducad[oa]s?|rot[oa]s?|danad[oa]s?|gramos?|grs?|gr|g|paquetes?|paquete|cajas?|caja|unidades?|unidad|bolsitas?|bolsa|codigo|interno|barras|de|del|el|la|los|las|y|por)\b/g,' ')
   .replace(/\b\d+(?:[.,]\d+)?\b/g,' ').split(' ').filter(Boolean);
}
function productVoiceScore(p,heard){
 const target=voiceProductTokens(p);if(!target.length||!heard.length)return 0;
 let total=0,matched=0;
 for(const token of target){let best=0;for(const h of heard)best=Math.max(best,tokenSimilarity(token,h));if(best>=0.72){matched++;total+=best;}}
 // A short product name can be matched by its brand plus gramaje; ambiguity is handled below.
 return (matched/target.length)*0.65+(matched?total/matched:0)*0.35;
}
async function parseVoice(){
 if(isClosed()||!canLeaveDraft())return;
 const status=$('#voiceStatus');delete status.dataset.prepared;
 const text=numericWords(canonicalVoice($('#voiceText').value));
 const expired=/\b(vencid[oa]s?|caducad[oa]s?)\b/.test(text),broken=/\b(rot[oa]s?|danad[oa]s?)\b/.test(text);
 const both=expired&&broken||/\bambos\b/.test(text);
 const grams=[...text.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(?:gramos?|grs?|gr|g)\b/g)];
 if(grams.length>1){status.textContent='Dicta un solo producto por comando.';return;}
 let rem=grams.length?text.replace(grams[0][0],' '):text;
 let candidates=productsCache.filter(p=>p.active!==false);
 const codeMatch=rem.match(/\bcodigo(?: interno| de barras)?\s+([a-z0-9]+(?:\s+\d+)*)/);
 if(codeMatch){
   const codeWords=codeMatch[1].split(/\s+/);let match=null,used='';
   for(let i=codeWords.length;i>=1;i--){const code=codeWords.slice(0,i).join(''),found=candidates.filter(p=>[p.code,p.barcode].some(v=>v&&codeKey(v)===codeKey(code)));if(found.length===1){match=found;used=codeWords.slice(0,i).join(' ');break;}}
   if(!match){status.textContent='Código no encontrado. Revisa los dígitos en el catálogo.';return;}
   candidates=match;rem=rem.replace(codeMatch[0].slice(0,codeMatch[0].length-codeMatch[1].length)+used,' ');
 }else{
   if(grams.length!==1){status.textContent='Para evitar confusiones, indica el gramaje o utiliza el código interno.';return;}
   candidates=candidates.filter(p=>gramKey(p.grammage)===gramKey(grams[0][1]));
   const heard=spokenProductTokens(rem);
   const scored=candidates.map(p=>({p,score:productVoiceScore(p,heard)})).filter(x=>x.score>=0.62);
   scored.sort((a,b)=>b.score-a.score);
   if(!scored.length){status.textContent='No encontré una coincidencia clara en el catálogo. Prueba con el código o agrega una equivalencia al diccionario.';return;}
   if(scored.length>1 && (scored[0].score-scored[1].score<0.10 || scored[0].score<0.82)){
     status.textContent='Hay varios productos posibles. Especifica mejor el nombre o utiliza el código interno.';return;
   }
   candidates=[scored[0].p];
 }
 if(grams.length)candidates=candidates.filter(p=>gramKey(p.grammage)===gramKey(grams[0][1]));
 const nums=[...rem.matchAll(/\b\d+\b/g)];
 if(nums.length!==1||!Number.isSafeInteger(Number(nums[0][0]))||Number(nums[0][0])<1){status.textContent='Indica una sola cantidad entera positiva.';return;}
 if(candidates.length!==1){status.textContent=candidates.length?'Hay varios productos posibles. Especifica el nombre completo o código.':'El producto no coincide con el gramaje del catálogo.';return;}
 const pack=/\bpaquetes?\b/.test(rem),box=/\bcajas?\b/.test(rem);if(pack&&box){status.textContent='Dicta una sola presentación.';return;}
 const p=candidates[0];if((pack||box)&&!isConversionVerified(p)){status.textContent='Conversión de empaque no verificada. Confirma físicamente las unidades antes de contar paquetes o cajas.';return;}chooseProduct(p.id);setCondition(both?'both':expired?'expired':broken?'broken':selectedCondition);$('#quantityInput').value=nums[0][0];
 const verified=isConversionVerified(p);
 $('#presentationSelect').value=(box||pack)&&!verified?'unit':box?'case':pack?'pack':'unit';
 $('#advancedPanel').open=true;renderSelectedProduct();status.dataset.prepared='1';
 status.textContent=`Preparado: ${nums[0][0]} ${presentationLabel($('#presentationSelect').value)} · ${productLabel(p)} · ${conditionLabel(selectedCondition)}. Revisa y pulsa Confirmar conteo.`;
 if((pack||box)&&!verified)status.textContent+=' La conversión de empaque aún no está verificada; se dejó como unidad.';
 $('#counterCard').scrollIntoView({behavior:'smooth',block:'nearest'});
}
const catHeaders=['Marca','Producto','Gramaje','Unidades por paquete','Paquetes por caja','Código interno','Código de barras','Descripción original del Excel','Notación de empaque'];
function downloadTemplate(){downloadBlob(X.workbook([{name:'Catalogo',rows:[catHeaders,['EJEMPLO (eliminar)','Producto de prueba','39 g','','','00125','','','']],header:1,widths:[24,30,18,24,24,20,22,42,26]}]),'Plantilla_Venciditos.xlsx');}

function parseCSV(t){t=t.replace(/^\ufeff/,'');const sep=(t.split(/\r?\n/)[0].match(/;/g)||[]).length>=(t.split(/\r?\n/)[0].match(/,/g)||[]).length?';':',';let rows=[],row=[],field='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(c==='"'){if(q&&t[i+1]==='"'){field+='"';i++;}else q=!q;}else if(!q&&c===sep){row.push(field);field='';}else if(!q&&(c==='\n'||c==='\r')){if(c==='\r'&&t[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}if(q)throw Error('CSV con comillas sin cerrar.');if(row.length||field)rows.push([...row,field]);return rows;}
async function importCatalog(e){const f=e.target.files?.[0],status=$('#importStatus');if(!f)return;try{if(f.size>10*1024*1024)throw Error('Máximo 10 MB.');const rows=/\.csv$/i.test(f.name)?parseCSV(await f.text()):await X.read(f);if(rows.length>5001)throw Error('Máximo 5000 productos por archivo.');const head=(rows[0]||[]).map(norm),ix=catHeaders.map(h=>head.indexOf(norm(h)));if(ix[5]<0)ix[5]=head.indexOf('codigo');if(ix.slice(0,3).some(i=>i<0))throw Error('La primera fila debe incluir Marca, Producto y Gramaje. Usa la plantilla.');const existingProducts=await all('products'),keys=new Set(existingProducts.map(productKey)),codes=new Set(existingProducts.flatMap(p=>[p.code,p.barcode]).filter(Boolean).map(codeKey)),items=[];let dup=0,bad=0;for(const row of rows.slice(1)){if(!row.some(v=>String(v||'').trim()))continue;const [brand,name,grammage]=ix.slice(0,3).map(i=>String(row[i]??'').trim());if(brand==='EJEMPLO (eliminar)')continue;const unitsPerPack=Number(row[ix[3]]||1),packsPerCase=Number(row[ix[4]]||1);if(!brand||!name||!grammage||brand.length>60||name.length>90||grammage.length>30||!Number.isSafeInteger(unitsPerPack)||unitsPerPack<1||!Number.isSafeInteger(packsPerCase)||packsPerCase<1||!Number.isSafeInteger(unitsPerPack*packsPerCase)){bad++;continue;}const code=String(row[ix[5]]??'').trim(),barcode=String(row[ix[6]]??'').trim();if(code.length>50||barcode.length>50){bad++;continue;}if([code,barcode].some(v=>v&&codes.has(codeKey(v)))){dup++;continue;}const sourceDescription=ix[7]>=0?String(row[ix[7]]??'').trim():'';const packagingText=ix[8]>=0?String(row[ix[8]]??'').trim():'';const p={id:uid(),brand,name,code,barcode,grammage:/^\d+(?:[.,]\d+)?$/.test(grammage)?grammage+' g':grammage,unitsPerPack,packsPerCase,conversionVerified:false,sourceDescription,packagingText,active:true,createdAt:new Date().toISOString()};const k=productKey(p);if(keys.has(k)){dup++;continue;}keys.add(k);[code,barcode].filter(Boolean).forEach(v=>codes.add(codeKey(v)));items.push(p);}const msg=`${items.length} nuevos, ${dup} duplicados omitidos, ${bad} filas inválidas. Las conversiones vacías se toman como 1: verifica antes de contar paquetes o cajas.`;status.textContent=msg;if(!items.length||!confirm(msg+' ¿Importar?'))return;const tx=db.transaction('products','readwrite');const done=new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||Error('Importación cancelada'));});items.forEach(p=>tx.objectStore('products').add(p));await done;await refreshAll();status.textContent='Importación completada. '+msg;showToast('Catálogo importado.');}catch(err){status.textContent='Error: '+err.message;}finally{e.target.value='';}}

// V3 extension
// V3: all changes affecting stock use the same IndexedDB transaction.
function requiredWorker(){const w=$('#workerInput').value.trim();if(!w){$('.inventory-settings').open=true;$('#workerInput').focus();showToast('Escribe el nombre del responsable.');return "";}const person=staffCache.find(row=>row.nameKey===workerKey(w));if(person&&person.active===false){showToast('Este responsable está desactivado. Actívalo desde Equipo.');return "";}return person?.name||w;}
function askReason(msg){const value=prompt(msg);if(value===null)return '';const reason=value.trim().slice(0,250);if(!reason)showToast('El motivo es obligatorio.');return reason;}
function ledgerKey(m){return JSON.stringify([m.productId,m.condition]);}
function validateLedger(ms,ws){
 const byMonth=new Map(),monthly=new Map();
 function add(m,units){if(!conditions.includes(m.condition)||!Number.isSafeInteger(units)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(m.month))throw Error('Movimiento inválido.');if(!byMonth.has(m.month))byMonth.set(m.month,new Map());const map=byMonth.get(m.month),k=ledgerKey(m);map.set(k,(map.get(k)||0)+units);}
 for(const m of activeRecords(ms)){const k=JSON.stringify([m.month,ledgerKey(m)]);monthly.set(k,(monthly.get(k)||0)+m.units);add(m,m.units);}
 if([...monthly.values()].some(n=>!Number.isSafeInteger(n)||n<0))throw Error('El conteo de un producto en ese mes quedaría negativo. Incluye las correcciones relacionadas.');
 for(const w of activeRecords(ws))add(w,-w.units);
 const balances=new Map();for(const month of [...byMonth.keys()].sort()){for(const [k,n] of byMonth.get(month)){const next=(balances.get(k)||0)+n;if(!Number.isSafeInteger(next)||next<0)throw Error('La operación dejaría un retiro sin saldo en '+monthLabel(month)+'. Revisa los retiros relacionados.');balances.set(k,next);}}
}
async function mutateLedger(month, fn){
 const tx=db.transaction(['movements','withdrawals','inventories'],'readwrite'),done=transactionDone(tx),store=tx.objectStore('movements'),withdrawStore=tx.objectStore('withdrawals'),invStore=tx.objectStore('inventories');
 try{const [ms,ws,inv]=await Promise.all([requestPromise(store.getAll()),requestPromise(withdrawStore.getAll()),requestPromise(invStore.get(month))]);if(inv?.status==='closed')throw Error('El mes está cerrado. Reábrelo desde Historial.');fn({ms,ws,store,withdrawStore});await done;}
 catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}
}
function readDraft(){try{return JSON.parse(localStorage.getItem(draftKey)||'null');}catch{return null;}}
function persistDraft(){if(!hasDraft()){if(draftId){draftId='';try{localStorage.removeItem(draftKey);}catch{}}return;}const p=$('#productSelect').value;if(!p)return;if(!draftId)draftId=uid();try{localStorage.setItem(draftKey,JSON.stringify({id:draftId,month:activeMonth,productId:p,condition:selectedCondition,quantity:$('#quantityInput').value,presentation:$('#presentationSelect').value,zone:$('#zoneInput').value,note:$('#noteInput').value}));}catch{$('#draftStatus').textContent+=' No se pudo guardar el borrador para recuperar después.';}}
async function loadDraft(){const d=readDraft();if(!d||!d.id||!conditions.includes(d.condition)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month)||!Number.isSafeInteger(Number(d.quantity))||Number(d.quantity)===0)return;if(await get('movements',d.id)){resetDraft();return;}const p=productsCache.find(p=>p.id===d.productId&&p.active!==false);if(!p){showToast('Hay un borrador de un producto inactivo. Reactívalo para recuperarlo.');return;}if(d.presentation!=='unit'&&!isConversionVerified(p)){showToast('Hay un borrador con conversión sin verificar. Revisa la presentación antes de continuar.');return;}restoringDraft=true;try{activeMonth=d.month;$('#monthInput').value=activeMonth;await ensureInventory(activeMonth);await refreshAll();chooseProduct(p.id);setCondition(d.condition);$('#quantityInput').value=String(d.quantity);$('#presentationSelect').value=['unit','pack','case'].includes(d.presentation)?d.presentation:'unit';$('#zoneInput').value=d.zone||'';$('#noteInput').value=d.note||'';draftId=d.id;$('#advancedPanel').open=d.presentation!=='unit';renderSelectedProduct();showToast('Conteo pendiente recuperado. Confirma o cancela.');}finally{restoringDraft=false;persistDraft();}}
function filterCatalog(){const q=$('#catalogSearch').value.trim();renderProducts(productsCache.filter(p=>matchesSearch(p,q)));}
function bindV3(){
 $('#changeProductBtn').addEventListener('click',()=>{if(!canLeaveDraft())return;$('#productSelect').value='';resetDraft();renderSelectedProduct();$('#productSearch').focus();});
 ['zoneInput','noteInput'].forEach(id=>$('#'+id).addEventListener('input',persistDraft));
 $('#catalogSearch').addEventListener('input',filterCatalog);
 $('#closeMonthBtn').addEventListener('click',toggleMonth);
 $('#withdrawProduct').addEventListener('change',renderWithdrawAvailable);
 $('#withdrawBtn').addEventListener('click',confirmWithdrawal);
 $('#stockSearch').addEventListener('input',renderStockList);
 $('#stockList').addEventListener('click',e=>{const btn=e.target.closest('[data-stock-key]');if(btn){$('#withdrawProduct').value=btn.dataset.stockKey;renderWithdrawAvailable();$('#withdrawQty').focus();}});
 $('#withdrawHistory').addEventListener('click',e=>{const b=e.target.closest('[data-withdraw-action]');if(b)changeRecordState('withdrawals',b.dataset.withdrawAction,b.dataset.restore==='1');});
 $('#trashList').addEventListener('click',e=>{const b=e.target.closest('[data-restore-movement]');if(b)changeRecordState('movements',b.dataset.restoreMovement,true);});
}
function stockRows(month=activeMonth,ms=allMovementsCache,ws=withdrawalsCache){
 const map=new Map();function row(m){const k=ledgerKey(m);if(!map.has(k))map.set(k,{key:k,productId:m.productId,brand:m.brand,name:m.name,grammage:m.grammage,code:movementCode(m),condition:m.condition,opening:0,added:0,removed:0,balance:0});return map.get(k);}
 for(const m of activeRecords(ms).filter(m=>m.month<=month)){const r=row(m);if(m.month<month)r.opening+=m.units;else r.added+=m.units;}
 for(const w of activeRecords(ws).filter(w=>w.month<=month)){const r=row(w);if(w.month<month)r.opening-=w.units;else r.removed+=w.units;}
 return [...map.values()].map(r=>({...r,balance:r.opening+r.added-r.removed})).sort((a,b)=>a.brand.localeCompare(b.brand,'es')||a.name.localeCompare(b.name,'es')||a.grammage.localeCompare(b.grammage,'es',{numeric:true})||a.condition.localeCompare(b.condition));
}
function renderStockList(){const query=$('#stockSearch').value.trim();const rows=stockRows().filter(r=>r.balance>0&&matchesSearch(r,query));$('#stockList').innerHTML=rows.map(r=>`<button type="button" class="stock-row" data-stock-key="${escapeHtml(r.key)}"><span class="weight-chip">${escapeHtml(r.grammage)}</span><span><strong>${escapeHtml(brandProductLabel(r.brand,r.name))}</strong><small>${escapeHtml(r.code||'Sin código')} · ${conditionLabel(r.condition)}</small></span><b>${fmt(r.balance)}</b></button>`).join('')||'<p class="empty">No hay productos pendientes para esta búsqueda.</p>';}
function renderWithdrawAvailable(){const r=stockRows().find(r=>r.key===$('#withdrawProduct').value);$('#withdrawAvailable').textContent=r?`Disponible: ${fmt(r.balance)} unidades`:'Selecciona un producto con saldo.';$('#withdrawQty').max=r?String(r.balance):'';$('#withdrawBtn').disabled=!r||r.balance<=0||isClosed();}
function renderV3(){
 const closed=isClosed(),inv=inventoryCache,rows=stockRows(),tot=rows.reduce((a,r)=>({opening:a.opening+r.opening,added:a.added+r.added,removed:a.removed+r.removed,balance:a.balance+r.balance}),{opening:0,added:0,removed:0,balance:0});
 $('#monthState').textContent=closed?'Mes cerrado · Solo consulta':'Mes abierto · Conteo habilitado';$('#monthState').classList.toggle('closed',closed);$('#closeTitle').textContent=closed?'Mes cerrado':'Mes abierto';$('#closeBadge').textContent=closed?'Cerrado':'Abierto';$('#closeMonthBtn').textContent=closed?'Reabrir mes':'Cerrar mes';$('#closeDescription').textContent=closed?'No se permiten cambios en este mes. Para corregirlo, registra una reapertura con motivo.':'Cierra el mes cuando termines de contar y registrar retiros. Los saldos pendientes pasan al siguiente mes.';
 $('#closureLog').innerHTML=(inv?.audit||[]).slice().reverse().map(a=>`<p class="audit-line"><strong>${escapeHtml(a.action)}</strong> · ${escapeHtml(a.worker)}<small>${escapeHtml(a.at)} · ${escapeHtml(a.reason||'')}</small></p>`).join('')||'<p class="empty">Todavía no hay cierres ni reaperturas.</p>';
 for(const [id,val] of [['stockOpening',tot.opening],['stockAdded',tot.added],['stockRemoved',tot.removed],['stockTotal',tot.balance]])$('#'+id).textContent=fmt(val);
 const select=$('#withdrawProduct'),prev=select.value;select.innerHTML='<option value="">Selecciona producto y condición</option>'+rows.filter(r=>r.balance>0).map(r=>`<option value="${escapeHtml(r.key)}">${escapeHtml(brandProductLabel(r.brand,r.name)+' · '+r.grammage+' · '+r.code+' · '+conditionLabel(r.condition))} (${fmt(r.balance)})</option>`).join('');if([...select.options].some(o=>o.value===prev))select.value=prev;
 renderStockList();renderWithdrawAvailable();
 const ws=withdrawalsCache.filter(w=>w.month===activeMonth).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));$('#withdrawHistory').innerHTML=ws.map(w=>`<article class="audit-item ${w.annulledAt?'annulled':''}"><div><strong>${escapeHtml(brandProductLabel(w.brand,w.name))} · ${escapeHtml(w.grammage)}</strong><small>${fmt(w.units)} unidades · ${conditionLabel(w.condition)} · ${escapeHtml(w.worker)} · ${escapeHtml(w.reason||'')}</small><small>${escapeHtml(new Date(w.createdAt).toLocaleString('es-PE'))}${w.zone?' · '+escapeHtml(w.zone):''}</small>${w.annulledAt?`<small>Anulado por ${escapeHtml(w.annulledBy)}: ${escapeHtml(w.annulReason)}</small>`:''}</div><button type="button" class="small-btn" data-withdraw-action="${escapeHtml(w.id)}" data-restore="${w.annulledAt?'1':'0'}" ${closed?'disabled':''}>${w.annulledAt?'Recuperar':'Anular'}</button></article>`).join('')||'<p class="empty">No hay retiros este mes.</p>';
 const trash=rawMovements.filter(m=>m.annulledAt);$('#trashCount').textContent=String(trash.length);$('#trashList').innerHTML=trash.map(m=>`<article class="audit-item annulled"><div><strong>${escapeHtml(brandProductLabel(m.brand,m.name))} · ${escapeHtml(m.grammage)}</strong><small>${fmt(m.units)} unidades · ${conditionLabel(m.condition)} · ${escapeHtml(m.worker)}</small><small>Anulado por ${escapeHtml(m.annulledBy)} · ${escapeHtml(m.annulledAt)} · ${escapeHtml(m.annulReason)}</small></div><button class="small-btn" type="button" data-restore-movement="${escapeHtml(m.id)}" ${closed?'disabled':''}>Recuperar</button></article>`).join('')||'<p class="empty">No hay movimientos anulados.</p>';
 renderSelectedProduct();
}
async function toggleMonth(){
 if(!canLeaveDraft())return;const worker=requiredWorker();if(!worker)return;const month=activeMonth,wasClosed=isClosed(),reason=wasClosed?askReason('Motivo para reabrir el mes:'):'Cierre de inventario';if(!reason||!confirm(`${wasClosed?'¿Reabrir':'¿Cerrar'} ${monthLabel(month)}?`))return;
 return runQueued(async()=>{const staffProfile=await ensureStaffProfile(worker);const tx=db.transaction('inventories','readwrite'),done=transactionDone(tx),store=tx.objectStore('inventories');const inv=await requestPromise(store.get(month));if((inv?.status==='closed')!==wasClosed){await done;throw Error('El estado del mes cambió. Recarga la aplicación.');}store.put({...inv,month,status:wasClosed?'open':'closed',audit:[...(inv?.audit||[]),{at:new Date().toISOString(),action:wasClosed?'Reapertura':'Cierre',worker,workerId:staffProfile.id,reason}]});await done;await refreshAll();showToast(wasClosed?'Mes reabierto.':'Mes cerrado.');});
}
function confirmWithdrawal(){
 if(!canLeaveDraft()||isClosed())return;const worker=requiredWorker();if(!worker)return;const month=activeMonth,r=stockRows().find(r=>r.key===$('#withdrawProduct').value),units=Number($('#withdrawQty').value),reason=$('#withdrawReason').value.trim(),zone=$('#withdrawZone').value.trim();if(!r||!Number.isSafeInteger(units)||units<1||units>r.balance||!reason)return showToast('Selecciona producto, cantidad disponible y motivo.');if(!confirm(`¿Retirar ${units} unidades de ${brandProductLabel(r.brand,r.name)} · ${r.grammage} (${conditionLabel(r.condition)})?`))return;
 const baseWithdrawal={id:uid(),month,productId:r.productId,brand:r.brand,name:r.name,grammage:r.grammage,code:r.code,condition:r.condition,units,reason,zone,worker,deviceId,createdAt:new Date().toISOString()};$('#withdrawBtn').disabled=true;return runQueued(async()=>{try{const staffProfile=await ensureStaffProfile(worker);const w={...baseWithdrawal,worker:staffProfile.name,workerId:staffProfile.id};await mutateLedger(month,({ms,ws,withdrawStore})=>{validateLedger(ms,[...ws,w]);withdrawStore.add(w);});$('#withdrawQty').value='';$('#withdrawReason').value='';$('#withdrawZone').value='';await refreshAll();showToast('Retiro confirmado.');}finally{renderWithdrawAvailable();}});
}
function changeRecordState(type,id,restore){
 if(!canLeaveDraft()||isClosed())return;const worker=requiredWorker();if(!worker)return;const month=activeMonth,reason=askReason(restore?'Motivo para recuperar el registro:':'Motivo para anular el retiro:');if(!reason||!confirm(restore?'¿Recuperar este registro?':'¿Anular este retiro?'))return;
 return runQueued(async()=>{const staffProfile=await ensureStaffProfile(worker);await mutateLedger(month,({ms,ws,store,withdrawStore})=>{const list=type==='movements'?ms:ws,record=list.find(m=>m.id===id&&m.month===month);if(!record||Boolean(record.annulledAt)!==restore)throw Error('El registro cambió. Recarga la aplicación.');const next={...record,audit:[...(record.audit||[]),{action:restore?'Recuperación':'Anulación',reason,worker,workerId:staffProfile.id,at:new Date().toISOString()}]};if(restore){delete next.annulledAt;delete next.annulledBy;delete next.annulReason;}else{next.annulledAt=new Date().toISOString();next.annulledBy=worker;next.annulReason=reason;}const updated=list.map(m=>m.id===id?next:m);validateLedger(type==='movements'?updated:ms,type==='withdrawals'?updated:ws);(type==='movements'?store:withdrawStore).put(next);});await refreshAll();showToast(restore?'Registro recuperado.':'Retiro anulado.');});
}

init();
