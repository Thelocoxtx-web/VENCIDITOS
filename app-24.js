const DB_NAME = "venciditos-local-v1";
const DB_VERSION = 1;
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
    await ensureInventory(activeMonth);
    deviceId=(await get("settings","deviceId"))?.value||uid();
    await put("settings",{key:"deviceId",value:deviceId});
    aliases=(await get("settings","voiceAliases"))?.value||{};
    bindEvents();
    renderAliases();
    const savedCondition=(await get("settings","condition"))?.value;if(savedCondition==="broken")setCondition("broken");
    if(!$("#workerInput").value)$(".inventory-settings").open=true;
    await refreshAll();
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
    if (btn.dataset.view==="reportView") queue.then(refreshAll);
  }));
  $("#monthInput").addEventListener("change", async e => {
    if(!canLeaveDraft()){e.target.value=activeMonth;return;}
    await queue;
    selectedMovementIds.clear();
    activeMonth = e.target.value || monthNow();
    e.target.value = activeMonth;
    await ensureInventory(activeMonth);
    await refreshAll();
  });
  $("#workerInput").addEventListener("change", async e => {
    await setWorker(e.target.value.trim());
    renderCaption();
    showToast("Responsable actualizado.");
  });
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
  $("#expiredBtn").setAttribute("aria-pressed",String(condition==="expired"));
  $("#brokenBtn").setAttribute("aria-pressed",String(condition==="broken"));
  renderSelectedProduct();renderRecentProducts();
}
function renderCaption(){ $('#inventoryCaption').textContent=`· ${monthLabel(activeMonth)} · ${$('#workerInput').value.trim()||'Sin responsable'}`; }
async function refreshAll() {
  const month=activeMonth;
  const [products,movements] = await Promise.all([all("products"),getMonthMovements(month)]);
  if(month!==activeMonth)return;
  productsCache=products;movementsCache=movements;
  renderProductSelect(products);renderRecent(movements);renderProducts([...products]);renderSummary(movements);renderRecentProducts();renderCaption();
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
  $('#productSelect').value=id;
  $('#productSearch').value='';
  $('#productSearch').blur();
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
function resetDraft(){clearPreparedVoice();$('#quantityInput').value='0';$('#presentationSelect').value='unit';}
function cancelDraft(){if(confirming)return;resetDraft();$('#advancedPanel').open=false;renderSelectedProduct();showToast('Cantidad pendiente cancelada. No se modificaron los registros.');}
function renderSelectedProduct(){
 const p=productsCache.find(p=>p.id===$('#productSelect').value&&p.active!==false),condition=selectedCondition;
 const verified=isConversionVerified(p);
 $('#presentationSelect').querySelector('option[value="pack"]').disabled=!verified;
 $('#presentationSelect').querySelector('option[value="case"]').disabled=!verified;
 if(!verified && $('#presentationSelect').value!=='unit')$('#presentationSelect').value='unit';
 const d=draftInfo(),locked=hasDraft()||confirming;
 $('#counterName').textContent=p?productNameLabel(p):'Selecciona un producto';
 $('#counterMeta').textContent=p?`${p.grammage}${p.code?' · Código '+p.code:''}`:'';
 $('#counterValue').textContent=Number.isSafeInteger(d.units)?fmt(d.units):'—';
 $('#counterCondition').textContent=condition==='expired'?'Unidades vencidas por confirmar':'Unidades rotas por confirmar';
 $('#confirmedBalance').textContent=`Acumulado confirmado: ${fmt(d.confirmed)}${d.valid?' · Después: '+fmt(d.confirmed+d.units):''}`;
 $('#counterCard').classList.toggle('broken',condition==='broken');
 $$('[data-direct]').forEach(b=>b.disabled=!p||confirming||(Number(b.dataset.direct)<0&&d.confirmed+d.units<=0));
 $('#openAdvanced').disabled=!p||confirming;$('#addMovementBtn').disabled=!d.valid||confirming;$('#cancelDraftBtn').disabled=!hasDraft()||confirming;
 $('#addMovementBtn').textContent=confirming?'Guardando…':d.valid?`✓ Confirmar ${fmt(d.units)} unidad(es)`:'✓ Confirmar conteo';
 $('#quantityInput').disabled=!p||confirming;$('#presentationSelect').disabled=!p||confirming;
 $('#productSearch').readOnly=locked;$('#expiredBtn').disabled=locked;$('#brokenBtn').disabled=locked;$('#voiceBtn').disabled=locked;$('#scanBtn').disabled=locked;$('#parseVoiceBtn').disabled=locked;$('#undoBtn').disabled=locked;
 $('#draftStatus').textContent=confirming?'Guardando el conteo confirmado…':hasDraft()?(d.valid?'Conteo pendiente. Confirma o cancela antes de cambiar de producto o condición.':'Cantidad inválida. Corrige o cancela el conteo pendiente.'):'Selecciona un producto y cuenta. Confirma para guardar.';
 $('#draftStatus').classList.toggle('pending-draft',locked);
 $('#selectedProductInfo').textContent=p?(verified?`Paquete: ${p.unitsPerPack} unidades · Caja: ${p.unitsPerPack*p.packsPerCase} unidades`:'Conversión de paquete/caja pendiente de verificar. Usa conteo por unidad.') : '';
 $('#conversionPreview').textContent=d.valid?`${fmt(d.units)} unidades individuales por confirmar`:'';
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
 if(confirming)return;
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
 if(confirming)return;
 const d=draftInfo(),worker=$('#workerInput').value.trim();
 if(!d.valid)return showToast('Revisa la cantidad pendiente.');
 if(!worker){$('.inventory-settings').open=true;$('#workerInput').focus();return showToast('Escribe el nombre del responsable.');}
 const p=d.p,productId=p.id,month=activeMonth,condition=selectedCondition,{quantity,presentation,units}=d;
 confirming=true;renderSelectedProduct();
 return runQueued(async()=>{
  try{
   const tx=db.transaction('movements','readwrite'),done=transactionDone(tx),store=tx.objectStore('movements');
   const list=await requestPromise(store.index('month').getAll(month));
   if(productUnits(productId,condition,list)+units<0){await done;showToast('El acumulado cambió. Corrige la cantidad pendiente.');return;}
   const movement={id:uid(),month,productId,deviceId,brand:p.brand,name:p.name,grammage:p.grammage,code:p.code||'',barcode:p.barcode||'',condition,quantity,presentation,units,worker,createdAt:new Date().toISOString(),correction:units<0};
   store.add(movement);await done;
   resetDraft();$('#advancedPanel').open=false;
   if(navigator.vibrate)try{navigator.vibrate(25);}catch{}
   await refreshAll();showToast(`Conteo confirmado: ${fmt(units)} unidad(es).`);
  }finally{confirming=false;renderSelectedProduct();}
 });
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
async function removeMovementsSafely(ids,month){
 const wanted=new Set(ids),tx=db.transaction('movements','readwrite'),done=transactionDone(tx),store=tx.objectStore('movements');
 const list=await requestPromise(store.index('month').getAll(month));
 const chosen=list.filter(m=>wanted.has(m.id)),balances=new Map();
 for(const m of list){if(wanted.has(m.id))continue;const k=JSON.stringify([m.productId,m.condition]);balances.set(k,(balances.get(k)||0)+m.units);}
 if([...balances.values()].some(n=>n<0)){await done;showToast('La eliminación dejaría un total negativo. Incluye las correcciones de ese producto.');return;}
 chosen.forEach(m=>store.delete(m.id));await done;
 chosen.forEach(m=>selectedMovementIds.delete(m.id));await refreshAll();showToast(`${chosen.length} registro(s) eliminado(s).`);
}
async function removeMovementSafely(id,month){return removeMovementsSafely([id],month);}
function requestDelete(ids){
 if(!canLeaveDraft()||!ids.length)return;
 const month=activeMonth,chosen=movementsCache.filter(m=>ids.includes(m.id));
 if(!chosen.length)return;
 if(!confirm(`¿Eliminar ${chosen.length} movimiento(s) de ${monthLabel(month)}? Los totales se recalcularán. No se borrará el catálogo.`))return;
 return runQueued(()=>removeMovementsSafely(chosen.map(m=>m.id),month));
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
 $('#selectedMovementCount').textContent=`${n} seleccionado(s)`;$('#deleteSelectedBtn').disabled=!n;
 $$('[data-select-movement]').forEach(el=>{el.checked=selectedMovementIds.has(el.dataset.selectMovement);});
 $$('[data-select-product]').forEach(el=>{const ms=movementsCache.filter(m=>String(m.productId)===el.dataset.selectProduct),count=ms.filter(m=>selectedMovementIds.has(m.id)).length;el.checked=count>0&&count===ms.length;el.indeterminate=count>0&&count<ms.length;});
}
function movementCode(m){return m.code||productsCache.find(p=>p.id===m.productId)?.code||'';}
function aggregate(movements) {
  const map = new Map();
  for (const m of movements) {
    const key=m.productId||productKey(m);
    if (!map.has(key)) map.set(key,{brand:m.brand,name:m.name,grammage:m.grammage,code:movementCode(m),expired:0,broken:0,total:0});
    const row=map.get(key);if(!row.code)row.code=movementCode(m);
    if(m.condition==='expired')row.expired+=m.units;else row.broken+=m.units;row.total+=m.units;
  }
  return [...map.values()].sort((a,b)=>a.brand.localeCompare(b.brand,'es')||a.name.localeCompare(b.name,'es')||a.grammage.localeCompare(b.grammage,'es'));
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
  $("#mobileSummary").innerHTML=rows.length?rows.map(r=>`<article class="summary-card"><strong>${escapeHtml(brandProductLabel(r.brand,r.name))} · ${escapeHtml(r.grammage)}${r.code?" · Código "+escapeHtml(r.code):""}</strong><div><span>Vencidos <b>${fmt(r.expired)}</b></span><span>Rotos <b>${fmt(r.broken)}</b></span><span>Total <b>${fmt(r.total)}</b></span></div></article>`).join(''):'<p class="empty">Sin registros todavía.</p>';
  $("#summaryBody").innerHTML=rows.length?rows.map(r=>`<tr><td>${escapeHtml(r.code)}</td><td>${escapeHtml(brandProductLabel(r.brand,r.name))}</td><td>${escapeHtml(r.grammage)}</td><td>${fmt(r.expired)}</td><td>${fmt(r.broken)}</td><td><strong>${fmt(r.total)}</strong></td></tr>`).join(""):`<tr><td colspan="6" class="empty-cell">Sin registros todavía.</td></tr>`;
}
function renderRecent(movements) {
 const list=$('#recentMovements');$('#movementCount').textContent=`${movements.length} registro(s)`;
 const groups=new Map();
 for(const m of [...movements].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))){const k=String(m.productId);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m);}
 list.innerHTML=[...groups.entries()].map(([id,ms])=>{
  const first=ms[0],name=`${brandProductLabel(first.brand,first.name)} · ${first.grammage}${movementCode(first)?' · '+movementCode(first):''}`;
  return `<section class="movement-group"><label class="movement-group-head"><input type="checkbox" data-select-product="${escapeHtml(id)}"><span><strong>${escapeHtml(name)}</strong><small>Seleccionar producto completo (${ms.length} movimientos)</small></span></label>${ms.map(m=>{
   const date=new Date(m.createdAt).toLocaleString('es-PE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
   return `<div class="movement-item"><input type="checkbox" data-select-movement="${escapeHtml(m.id)}" aria-label="Seleccionar ${escapeHtml(name)} ${conditionLabel(m.condition)} ${fmt(m.units)} unidades"><div class="movement-main"><strong>${conditionLabel(m.condition)} · ${fmt(m.quantity)} ${presentationLabel(m.presentation)}</strong><small>${m.units<0?'Corrección · ':''}${escapeHtml(m.worker)} · ${date}</small></div><div class="movement-qty"><strong>${fmt(m.units)}</strong><small>unidades</small></div><button class="delete-movement" data-delete="${escapeHtml(m.id)}" type="button" aria-label="Eliminar registro">×</button></div>`;
  }).join('')}</section>`;
 }).join('')||'<p class="empty">Todavía no hay registros en este mes.</p>';
 syncMovementSelection();
}

async function exportExcel(){
 await queue;const movements=await getMonthMovements();if(!movements.length)return showToast('Todavía no hay registros para exportar.');
 const rows=aggregate(movements),t=totals(movements),worker=[...new Set(movements.map(m=>m.worker))].join(', ');
 const sum=[['VENCIDITOS · INVENTARIO'],['Mes',monthLabel(activeMonth)],['Responsables',worker],['Código interno','Marca','Producto','Gramaje','Vencidos','Rotos','Total']];
 rows.forEach((r,i)=>sum.push([r.code,r.brand,r.name,r.grammage,r.expired,r.broken,{f:`SUM(E${i+5}:F${i+5})`,v:r.total}]));
 const end=sum.length;sum.push(['TOTAL','','','',...['E','F','G'].map((c,i)=>({f:`SUM(${c}5:${c}${end})`,v:[t.expired,t.broken,t.total][i]}))]);
 const detail=[['Fecha y hora','Responsable','Código interno','Marca','Producto','Gramaje','Condición','Cantidad','Presentación','Unidades','ID movimiento','Dispositivo','Operación']];
 [...movements].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).forEach(m=>detail.push([new Date(m.createdAt).toLocaleString('es-PE'),m.worker,movementCode(m),m.brand,m.name,m.grammage,conditionLabel(m.condition),m.quantity,presentationLabel(m.presentation),m.units,m.id,m.deviceId||'Versión 1',m.units<0?'Corrección':'Conteo']));
 downloadBlob(X.workbook([{name:'Resumen',rows:sum,header:4,total:sum.length,widths:[20,25,29,15,15,15,15]},{name:'Movimientos',rows:detail,header:1,widths:[23,22,20,18,24,13,14,13,17,15,40,40,16]}]),`Venciditos_${activeMonth}.xlsx`);showToast('Excel .xlsx descargado.');
}

function downloadBlob(blob,filename) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function exportBackup() {
  await queue;
  const data={
    app:"Venciditos",schemaVersion:1,exportedAt:new Date().toISOString(),
    products:await all("products"),inventories:await all("inventories"),
    movements:await all("movements"),settings:await all("settings")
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
    const names=["products","inventories","movements","settings"];
    if(!data.products.every(p=>p&&typeof p.id==='string'&&typeof p.brand==='string'&&typeof p.name==='string'&&typeof p.grammage==='string'&&Number.isSafeInteger(p.unitsPerPack)&&p.unitsPerPack>0&&Number.isSafeInteger(p.packsPerCase)&&p.packsPerCase>0)||!data.movements.every(m=>m&&typeof m.id==='string'&&typeof m.month==='string'&&typeof m.createdAt==='string'&&typeof m.brand==='string'&&typeof m.name==='string'&&typeof m.grammage==='string'&&['expired','broken'].includes(m.condition)&&Number.isSafeInteger(m.units)&&(m.units>0||(m.units<0&&m.correction===true))))throw Error('Respaldo con registros inválidos.');
    const balances=new Map();for(const m of data.movements){const k=JSON.stringify([m.month,m.productId,m.condition]);balances.set(k,(balances.get(k)||0)+m.units);}if([...balances.values()].some(n=>n<0))throw Error('Respaldo con totales negativos.');
    const tx=db.transaction(names,'readwrite');const done=new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||Error('Restauración cancelada'));});
    try{for(const n of names){const st=tx.objectStore(n);st.clear();for(const row of data[n]||[])st.add(row);} }catch(err){tx.abort();await done.catch(()=>{});throw err;}await done;
    selectedMovementIds.clear();
    deviceId=(await get('settings','deviceId'))?.value||uid();await put('settings',{key:'deviceId',value:deviceId});
    await ensureInventory(activeMonth);
    $("#workerInput").value=await getWorker();aliases=(await get("settings","voiceAliases"))?.value||{};renderAliases();
    await refreshAll();
    showToast("Respaldo restaurado correctamente.");
  }catch(error){showToast(error.message||"No se pudo restaurar el respaldo.");}
  finally{event.target.value="";}
}

const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9.,]+/g,' ').trim().replace(/\s+/g,' ');
function gramKey(s){let t=norm(s).replace(/\s/g,'').replace(/(?:gramos?|grs?|gr)$/,'g').replace(',','.');return /^\d+(\.\d+)?g?$/.test(t)?Number(t.replace(/g$/,''))+'g':t;}
function productKey(p){return JSON.stringify([norm(p.brand).replace(/[^a-z0-9]/g,''),norm(p.name).replace(/[^a-z0-9]/g,''),gramKey(p.grammage)]);}
function undoLast(){if(!canLeaveDraft())return;const month=activeMonth;return runQueued(async()=>{const m=(await getMonthMovements(month)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];if(!m)return showToast('No hay registros para deshacer.');if(confirm(`¿Deshacer ${m.units} unidades de ${m.brand} ${m.name} (${conditionLabel(m.condition)})?`))await removeMovementSafely(m.id,month);});}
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
function listenVoice(){if(!canLeaveDraft())return;$('#voicePanel').open=true;const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){$('#voiceStatus').textContent='Micrófono no disponible en este navegador. Usa el dictado del teclado Android o escribe el comando.';$('#voiceText').focus();return;}if(recognition){recognition.stop();return;}const r=new R();recognition=r;r.lang='es-PE';r.interimResults=false;r.maxAlternatives=1;r.onstart=()=>{$('#voiceBtn').textContent='■ Detener dictado';$('#voiceStatus').textContent='Escuchando…';};r.onresult=e=>{$('#voiceText').value=e.results[0][0].transcript;parseVoice();};r.onerror=e=>{$('#voiceStatus').textContent='No se pudo reconocer la voz ('+e.error+'). Puedes usar el teclado o escribir.';};r.onend=()=>{recognition=null;$('#voiceBtn').textContent='🎙 Dictar conteo';if($('#voiceStatus').textContent==='Escuchando…')$('#voiceStatus').textContent='No se recibió un comando. Intenta nuevamente.';};try{r.start();}catch(e){recognition=null;$('#voiceStatus').textContent='No se pudo iniciar el micrófono.';}}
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
function spokenProductTokens(text){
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
 if(!canLeaveDraft())return;
 const status=$('#voiceStatus');delete status.dataset.prepared;
 const text=numericWords(canonicalVoice($('#voiceText').value));
 const expired=/\b(vencid[oa]s?|caducad[oa]s?)\b/.test(text),broken=/\b(rot[oa]s?|danad[oa]s?)\b/.test(text);
 if(expired&&broken){status.textContent='Dicta una sola condición.';return;}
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
 const p=candidates[0];if((pack||box)&&!isConversionVerified(p)){status.textContent='Conversión de empaque no verificada. Confirma físicamente las unidades antes de contar paquetes o cajas.';return;}chooseProduct(p.id);setCondition(expired?'expired':broken?'broken':selectedCondition);$('#quantityInput').value=nums[0][0];
 const verified=isConversionVerified(p);
 $('#presentationSelect').value=(box||pack)&&!verified?'unit':box?'case':pack?'pack':'unit';
 $('#advancedPanel').open=true;renderSelectedProduct();status.dataset.prepared='1';
 status.textContent=`Preparado: ${nums[0][0]} ${presentationLabel($('#presentationSelect').value)} · ${productLabel(p)} · ${selectedCondition==='expired'?'Vencidos':'Rotos'}. Revisa y pulsa Confirmar conteo.`;
 if((pack||box)&&!verified)status.textContent+=' La conversión de empaque aún no está verificada; se dejó como unidad.';
 $('#advancedPanel').scrollIntoView({behavior:'smooth',block:'nearest'});
}
const catHeaders=['Marca','Producto','Gramaje','Unidades por paquete','Paquetes por caja','Código interno','Código de barras','Descripción original del Excel','Notación de empaque'];
function downloadTemplate(){downloadBlob(X.workbook([{name:'Catalogo',rows:[catHeaders,['EJEMPLO (eliminar)','Producto de prueba','39 g','','','00125','','','']],header:1,widths:[24,30,18,24,24,20,22,42,26]}]),'Plantilla_Venciditos.xlsx');}

function parseCSV(t){t=t.replace(/^\ufeff/,'');const sep=(t.split(/\r?\n/)[0].match(/;/g)||[]).length>=(t.split(/\r?\n/)[0].match(/,/g)||[]).length?';':',';let rows=[],row=[],field='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(c==='"'){if(q&&t[i+1]==='"'){field+='"';i++;}else q=!q;}else if(!q&&c===sep){row.push(field);field='';}else if(!q&&(c==='\n'||c==='\r')){if(c==='\r'&&t[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}if(q)throw Error('CSV con comillas sin cerrar.');if(row.length||field)rows.push([...row,field]);return rows;}
async function importCatalog(e){const f=e.target.files?.[0],status=$('#importStatus');if(!f)return;try{if(f.size>10*1024*1024)throw Error('Máximo 10 MB.');const rows=/\.csv$/i.test(f.name)?parseCSV(await f.text()):await X.read(f);if(rows.length>5001)throw Error('Máximo 5000 productos por archivo.');const head=(rows[0]||[]).map(norm),ix=catHeaders.map(h=>head.indexOf(norm(h)));if(ix[5]<0)ix[5]=head.indexOf('codigo');if(ix.slice(0,3).some(i=>i<0))throw Error('La primera fila debe incluir Marca, Producto y Gramaje. Usa la plantilla.');const existingProducts=await all('products'),keys=new Set(existingProducts.map(productKey)),codes=new Set(existingProducts.flatMap(p=>[p.code,p.barcode]).filter(Boolean).map(codeKey)),items=[];let dup=0,bad=0;for(const row of rows.slice(1)){if(!row.some(v=>String(v||'').trim()))continue;const [brand,name,grammage]=ix.slice(0,3).map(i=>String(row[i]??'').trim());if(brand==='EJEMPLO (eliminar)')continue;const unitsPerPack=Number(row[ix[3]]||1),packsPerCase=Number(row[ix[4]]||1);if(!brand||!name||!grammage||brand.length>60||name.length>90||grammage.length>30||!Number.isSafeInteger(unitsPerPack)||unitsPerPack<1||!Number.isSafeInteger(packsPerCase)||packsPerCase<1||!Number.isSafeInteger(unitsPerPack*packsPerCase)){bad++;continue;}const code=String(row[ix[5]]??'').trim(),barcode=String(row[ix[6]]??'').trim();if(code.length>50||barcode.length>50){bad++;continue;}if([code,barcode].some(v=>v&&codes.has(codeKey(v)))){dup++;continue;}const sourceDescription=ix[7]>=0?String(row[ix[7]]??'').trim():'';const packagingText=ix[8]>=0?String(row[ix[8]]??'').trim():'';const p={id:uid(),brand,name,code,barcode,grammage:/^\d+(?:[.,]\d+)?$/.test(grammage)?grammage+' g':grammage,unitsPerPack,packsPerCase,conversionVerified:false,sourceDescription,packagingText,active:true,createdAt:new Date().toISOString()};const k=productKey(p);if(keys.has(k)){dup++;continue;}keys.add(k);[code,barcode].filter(Boolean).forEach(v=>codes.add(codeKey(v)));items.push(p);}const msg=`${items.length} nuevos, ${dup} duplicados omitidos, ${bad} filas inválidas. Las conversiones vacías se toman como 1: verifica antes de contar paquetes o cajas.`;status.textContent=msg;if(!items.length||!confirm(msg+' ¿Importar?'))return;const tx=db.transaction('products','readwrite');const done=new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||Error('Importación cancelada'));});items.forEach(p=>tx.objectStore('products').add(p));await done;await refreshAll();status.textContent='Importación completada. '+msg;showToast('Catálogo importado.');}catch(err){status.textContent='Error: '+err.message;}finally{e.target.value='';}}

init();
