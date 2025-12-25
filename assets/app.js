
/* Health Interviews Ultimate - Stable SPA (static) */
"use strict";

/* ---------- Helpers ---------- */
const $ = (id)=>document.getElementById(id);
const q = (sel,root=document)=>root.querySelector(sel);
const qa = (sel,root=document)=>Array.from(root.querySelectorAll(sel));

const LS = {
  USERS: "hi_users_v3",
  SESSION: "hi_session_v3",
  CANDS: "hi_candidates_v3",
  FIELDS: "hi_fields_v3",
  AUDIT: "hi_audit_v3",
  SETTINGS: "hi_settings_v3",
};

const nowISO = ()=>new Date().toISOString();
const fmtDT = (iso)=>{
  try{
    const d=new Date(iso);
    return d.toLocaleString("ar-BH",{hour12:true});
  }catch{ return iso; }
};

function uid(prefix="id"){
  return prefix+"_"+Math.random().toString(16).slice(2)+Date.now().toString(16);
}

function saveLS(key,val){ localStorage.setItem(key, JSON.stringify(val)); }
function loadLS(key, fallback){
  try{ const v=localStorage.getItem(key); return v?JSON.parse(v):fallback; }catch{ return fallback; }
}

function toast(msg, kind="ok"){
  const el = $("toast");
  if(!el) return;
  el.classList.remove("show","ok","warn","err");
  el.classList.add("show", kind==="ok"?"ok":kind==="warn"?"warn":"err");
  el.innerText = msg;
  clearTimeout(toast._t);
  toast._t = setTimeout(()=>el.classList.remove("show"), 2200);
}

function openModal(id){
  const m=$(id);
  if(!m) return;
  m.classList.add("open");
  document.body.classList.add("modal-open");
}
function closeModal(id){
  const m=$(id);
  if(!m) return;
  m.classList.remove("open");
  document.body.classList.remove("modal-open");
}

/* ---------- Roles ---------- */
const ROLES = [
  {key:"advanced", label:"مدير متقدم"},
  {key:"reviewer", label:"مراجع"},
  {key:"reader", label:"قارئ"},
];

function roleLabel(key){
  if(key==="super") return "مدير النظام";
  const r=ROLES.find(x=>x.key===key);
  return r? r.label : key;
}
function canManageEverything(user){
  // per request: مدير النظام مثل Super Admin
  return !!user && (user.role==="super" || user.role==="system");
}
function canEdit(user){
  return !!user && (canManageEverything(user) || user.role==="advanced" || user.role==="reviewer");
}
function canViewAdmin(user){
  return !!user && (canManageEverything(user) || user.role==="advanced");
}

/* ---------- Default data ---------- */
const DEFAULT_USERS = [
  { username:"admin", password:"admin", role:"super", locked:true },
];

const SCORE_MAX = {1:2,2:1,3:1,4:1,5:1,6:1,7:2,8:1};

const DEFAULT_FIELDS = [
  { key:"name", label:"الاسم", type:"text" },
  { key:"nationalId", label:"الرقم الوطني", type:"text" },
  { key:"age", label:"العمر", type:"text" },
  { key:"interviewer", label:"اسم المقابل", type:"text", readonly:true },

  { key:"micQuality", label:"جودة المايك", type:"select", options:["0","1","2"] },
  { key:"hours", label:"عدد ساعات التواجد", type:"text", placeholder:"مثال: 5 ساعات" },

  { key:"prevJob", label:"وظيفة سابقة", type:"select", options:["عاطل","كهرب","تكسي","قمامه","سطحه","عدل","شرطه","مطعم","ورشه","منجم","تدوير","خياطه"] },
  { key:"criminal", label:"سجل إجرامي", type:"select", options:["—","نعم","لا"] },
  { key:"experience", label:"خبرة بالمجال", type:"select", options:["—","نعم","لا"] },
  { key:"license", label:"رخصة", type:"select", options:["—","نعم","لا"] },
  { key:"tattoos", label:"وشوم", type:"select", options:["—","نعم","لا"] },
  { key:"policeIntent", label:"نية الذهاب للشرطة", type:"select", options:["—","نعم","لا"] },
  { key:"noObjection", label:"شهادة عدم ممانعة", type:"select", options:["—","نعم","لا"] },
  { key:"exMedic", label:"مسعف سابق", type:"select", options:["—","نعم","لا"] },

  { key:"advantages", label:"المميزات", type:"textarea" },
  { key:"notes", label:"الملاحظات", type:"textarea" },

  // dynamic block marker
  { key:"_dynamic", label:"🧩 أسئلة/حقول المقابلة", type:"divider" },
];

/* ---------- State ---------- */
const state = {
  users: [],
  session: null,
  cands: [],
  fields: [],
  audit: [],
  settings: { intro:false },
  currentRoute: "#/dash",
  activeCandId: null,
};

/* ---------- Audit ---------- */
function audit(action, details={}){
  const user = getUser();
  const item = {
    id: uid("a"),
    at: nowISO(),
    by: user? user.username : "guest",
    action,
    ...details,
  };
  state.audit.unshift(item);
  saveLS(LS.AUDIT, state.audit.slice(0,500));
}

function auditText(it){
  const who = it.by || "-";
  const when = fmtDT(it.at);
  const act = it.action;
  const target = it.target || it.username || it.candidateName || it.fieldLabel || "";
  return `${when} — ${who} — ${act}${target?` — ${target}`:""}`;
}

/* ---------- Load/Init ---------- */
function ensureDefaults(){
  state.users = loadLS(LS.USERS, null) || DEFAULT_USERS;
  // normalize and remove duplicate "advanced" labels etc.
  // keep only allowed roles plus super.
  state.users = state.users.map(u=>{
    const role = (u.role==="مدير متقدم") ? "advanced" : u.role;
    return {...u, role};
  });
  saveLS(LS.USERS, state.users);

  state.session = loadLS(LS.SESSION, null);

  state.cands = loadLS(LS.CANDS, []);
  // if previous versions stored other shape, keep as-is.
  state.fields = loadLS(LS.FIELDS, null) || DEFAULT_FIELDS;
  saveLS(LS.FIELDS, state.fields);

  state.audit = loadLS(LS.AUDIT, []);
  state.settings = loadLS(LS.SETTINGS, {intro:false});
}

function getUser(){
  if(!state.session) return null;
  return state.users.find(u=>u.username===state.session.username) || null;
}

/* ---------- Routing / Screens ---------- */
function showScreen(id){
  qa(".screen").forEach(s=>s.classList.add("hidden"));
  const el=$(id);
  if(el) el.classList.remove("hidden");
}

function showRoute(route){
  state.currentRoute = route || "#/dash";
  const user = getUser();
  if(!user){
    showScreen("screenLogin");
    return;
  }
  showScreen("screenShell");

  // left nav highlight
  qa(".navbtn").forEach(b=>{
    const r=b.getAttribute("data-route");
    b.classList.toggle("active", r===state.currentRoute);
  });

  // permission gated
  const adminBtn = q('[data-route="#/admin"]');
  const controlBtn = q('[data-route="#/control"]');
  const auditBtn = q('[data-route="#/audit"]');

  if(adminBtn) adminBtn.style.display = canViewAdmin(user) ? "" : "none";
  if(controlBtn) controlBtn.style.display = canManageEverything(user) ? "" : "none";
  if(auditBtn) auditBtn.style.display = canViewAdmin(user) ? "" : "none";

  // views
  qa(".view").forEach(v=>v.classList.add("hidden"));
  const map = {
    "#/dash":"viewDash",
    "#/interview":"viewInterview",
    "#/admin":"viewAdmin",
    "#/control":"viewControl",
    "#/audit":"viewAudit",
  };
  const vid = map[state.currentRoute] || "viewDash";
  const v=$(vid);
  if(v) v.classList.remove("hidden");

  renderAll();
}

function onHashChange(){
  const r = location.hash || "#/dash";
  showRoute(r);
}

/* ---------- Render ---------- */
function renderHeader(){
  const user=getUser();
  const elUser=$("chipUser");
  if(elUser){
    if(user){
      elUser.querySelector(".chip-name").textContent = user.username;
      elUser.querySelector(".chip-role").textContent = roleLabel(user.role);
      elUser.classList.remove("hidden");
    }else{
      elUser.classList.add("hidden");
    }
  }
}

function renderDash(){
  const total = state.cands.length;
  const accepted = state.cands.filter(c=>c.finalStatus==="مقبول").length;
  const rejected = state.cands.filter(c=>c.finalStatus==="مرفوض").length;
  const el=$("dashStats");
  if(el){
    el.innerHTML = `
      <div class="stat"><div class="statN">${total}</div><div class="statT">إجمالي المرشحين</div></div>
      <div class="stat"><div class="statN">${accepted}</div><div class="statT">مقبول</div></div>
      <div class="stat"><div class="statN">${rejected}</div><div class="statT">مرفوض</div></div>
    `;
  }
  const latest = state.cands.slice().sort((a,b)=>(b.updatedAt||"").localeCompare(a.updatedAt||"")).slice(0,5);
  const ul=$("dashLatest");
  if(ul){
    ul.innerHTML = latest.map(c=>`<li>${c.name||"—"} — ${c.nationalId||"—"} <span class="muted">(${fmtDT(c.updatedAt||c.createdAt||nowISO())})</span></li>`).join("") || `<li class="muted">لا يوجد</li>`;
  }
}

function renderCandidateList(){
  const list=$("candList");
  if(!list) return;

  const search = ($("candSearch")?.value||"").trim();
  const pageSize = 10;
  const pageInput = $("candPage");
  let page = parseInt(pageInput?.value||"1",10);
  if(!Number.isFinite(page) || page<1) page=1;

  let filtered = state.cands.slice();
  if(search){
    const s=search.toLowerCase();
    filtered = filtered.filter(c=>
      (c.name||"").toLowerCase().includes(s) ||
      (c.nationalId||"").toLowerCase().includes(s)
    );
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length/pageSize));
  if(page>totalPages) page=totalPages;
  if(pageInput) pageInput.value = String(page);

  const start=(page-1)*pageSize;
  const items=filtered.slice(start,start+pageSize);

  list.innerHTML = items.map(c=>{
    const status=c.finalStatus||"—";
    const score = (typeof c.scoreTotal==="number") ? c.scoreTotal : 0;
    return `
      <div class="candCard">
        <div class="candTop">
          <div class="candName">${escapeHtml(c.name||"—")}</div>
          <div class="candMeta">${escapeHtml(c.nationalId||"—")} • ${escapeHtml(c.age||"—")}</div>
        </div>
        <div class="candBottom">
          <div class="pill">${escapeHtml(status)}</div>
          <div class="pill pillScore">المجموع: ${score}</div>
          <button class="btn primary" data-action="openCand" data-id="${c.id}">عرض التفاصيل</button>
          <button class="btn danger" data-action="delCand" data-id="${c.id}">حذف</button>
        </div>
      </div>
    `;
  }).join("") || `<div class="muted">لا يوجد مرشحين.</div>`;

  const pag=$("candPagination");
  if(pag){
    const nums=[];
    for(let i=1;i<=totalPages;i++){
      nums.push(`<button class="pg ${i===page?"active":""}" data-action="gotoPage" data-page="${i}">${i}</button>`);
    }
    pag.innerHTML = nums.join("");
  }
}

function renderAdmin(){
  const user=getUser();
  const wrap=$("usersTable");
  const addWrap=$("userAddWrap");
  if(addWrap) addWrap.style.display = canViewAdmin(user) ? "" : "none";
  if(!wrap) return;

  wrap.innerHTML = `
    <div class="tbl">
      <div class="tr th">
        <div>اسم المستخدم</div>
        <div>الصلاحية</div>
        <div>إجراءات</div>
      </div>
      ${state.users.map(u=>{
        const canEditThis = canManageEverything(user) && !u.locked;
        return `
          <div class="tr">
            <div>${escapeHtml(u.username)}</div>
            <div>
              <select class="sel" data-action="setRole" data-username="${escapeHtml(u.username)}" ${canEditThis?"":"disabled"}>
                <option value="super" ${u.role==="super"?"selected":""}>مدير النظام</option>
                <option value="advanced" ${u.role==="advanced"?"selected":""}>مدير متقدم</option>
                <option value="reviewer" ${u.role==="reviewer"?"selected":""}>مراجع</option>
                <option value="reader" ${u.role==="reader"?"selected":""}>قارئ</option>
              </select>
            </div>
            <div class="tdActions">
              <button class="btn ghost" data-action="editUser" data-username="${escapeHtml(u.username)}" ${canEditThis?"":"disabled"}>تعديل</button>
              <button class="btn danger" data-action="delUser" data-username="${escapeHtml(u.username)}" ${canEditThis?"":"disabled"}>حذف</button>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderControl(){
  const user=getUser();
  if(!canManageEverything(user)){
    const el=$("controlGate");
    if(el) el.innerHTML = `<div class="muted">هذه الصفحة خاصة بمدير النظام فقط.</div>`;
    return;
  }
  const list=$("fieldsTable");
  if(!list) return;

  const rows = state.fields.filter(f=>f.type!=="divider").map(f=>{
    const opts = (f.type==="select") ? (f.options||[]).length : "-";
    return `
      <div class="tr">
        <div>${escapeHtml(f.label)}</div>
        <div>${escapeHtml(f.type)}</div>
        <div>${opts==="-"?"-":opts+" خيار"}</div>
        <div class="tdActions">
          <button class="btn ghost" data-action="editField" data-key="${escapeHtml(f.key)}">تعديل</button>
          <button class="btn danger" data-action="delField" data-key="${escapeHtml(f.key)}">حذف</button>
        </div>
      </div>
    `;
  }).join("");

  list.innerHTML = `
    <div class="tbl">
      <div class="tr th">
        <div>الحقل</div><div>النوع</div><div>خيارات</div><div>إجراءات</div>
      </div>
      ${rows || `<div class="tr"><div class="muted">لا يوجد</div></div>`}
    </div>
  `;
}

function renderAudit(){
  const wrap=$("auditList");
  if(!wrap) return;
  wrap.innerHTML = state.audit.slice(0,150).map(it=>`
    <div class="auditItem">
      <div class="auditMain">${escapeHtml(auditText(it))}</div>
      <button class="btn ghost" data-action="auditDetails" data-aid="${it.id}">تفاصيل</button>
    </div>
  `).join("") || `<div class="muted">لا يوجد</div>`;
}

function renderAll(){
  renderHeader();
  const r = state.currentRoute;
  if(r==="#/dash") renderDash();
  if(r==="#/interview") renderCandidateList();
  if(r==="#/admin") renderAdmin();
  if(r==="#/control") renderControl();
  if(r==="#/audit") renderAudit();
}

/* ---------- Candidate Modal ---------- */
function openCandidate(id){
  const cand = state.cands.find(c=>c.id===id);
  if(!cand) return;
  state.activeCandId = id;
  const user=getUser();

  // Fill header
  $("candModalTitle").textContent = `ملف المرشح: ${cand.name||"—"}`;

  // image
  const img=$("candImg");
  if(img){
    if(cand.imageData){
      img.src=cand.imageData;
      img.classList.remove("hidden");
    }else{
      img.removeAttribute("src");
      img.classList.add("hidden");
    }
  }

  // fields form
  const form=$("candForm");
  if(form){
    const fields = state.fields;
    const dynamicFields = loadLS("hi_dynamic_fields_v3", []); // legacy; also stored as part of fields? we'll store in LS.FIELDS as well.
    // we treat any fields with key starting dyn_ as dynamic, but control UI writes to state.fields too.
    const combined = fields;

    form.innerHTML = combined.map(f=>{
      if(f.type==="divider"){
        return `<div class="divider">${escapeHtml(f.label)}</div>`;
      }
      const val = (cand[f.key] ?? "");
      const disabled = (!canEdit(user) || f.readonly) ? "disabled" : "";
      if(f.key==="interviewer"){
        const v = cand.interviewer || user.username;
        cand.interviewer = v;
        return fieldRow(f, v, "disabled");
      }
      return fieldRow(f, val, disabled);
    }).join("");
  }

  // scores
  const scoresWrap=$("scoreGrid");
  if(scoresWrap){
    cand.scores = cand.scores || {1:0,2:0,3:0,4:0,5:0,6:0,7:0,8:0};
    scoresWrap.innerHTML = [1,2,3,4,5,6,7,8].map(i=>{
      const max=SCORE_MAX[i];
      const cur = Number(cand.scores[i] ?? 0);
      const opts = Array.from({length:max+1}, (_,k)=>k);
      return `
        <div class="scoreCard" data-q="${i}">
          <div class="scoreLbl">السؤال ${i} :</div>
          <select class="scoreSel score-${cur}" data-action="setScore" data-q="${i}">
            ${opts.map(o=>`<option value="${o}" ${o===cur?"selected":""}>${o}</option>`).join("")}
          </select>
          <div class="scoreHint">${max===2?"(درجتين)":"(درجة واحدة)"}</div>
        </div>
      `;
    }).join("");
  }

  // total/status
  updateCandTotals(cand);
  $("candTotal").textContent = String(cand.scoreTotal||0);
  $("candStatus").value = cand.finalStatus || "تحت المراجعة";
  $("candStatus").disabled = !canEdit(user);

  // summary
  $("candSummary").textContent = buildSummary(cand);

  // gate save
  $("candSaveBtn").disabled = !canEdit(user);

  openModal("candModal");
}

function fieldRow(f,val,disabledAttr){
  const key=escapeAttr(f.key);
  const id = `f_${key}`;
  const label = escapeHtml(f.label);
  const ph = escapeAttr(f.placeholder||"");
  if(f.type==="textarea"){
    return `
      <div class="fRow">
        <label for="${id}">${label}</label>
        <textarea id="${id}" data-key="${key}" class="inp" placeholder="${ph}" ${disabledAttr||""}>${escapeHtml(String(val||""))}</textarea>
      </div>
    `;
  }
  if(f.type==="select"){
    const opts = (f.options||[]).map(o=>`<option value="${escapeAttr(o)}" ${String(o)===String(val)?"selected":""}>${escapeHtml(o)}</option>`).join("");
    return `
      <div class="fRow">
        <label for="${id}">${label}</label>
        <select id="${id}" data-key="${key}" class="inp" ${disabledAttr||""}>
          ${opts}
        </select>
      </div>
    `;
  }
  return `
    <div class="fRow">
      <label for="${id}">${label}</label>
      <input id="${id}" data-key="${key}" class="inp" value="${escapeAttr(String(val||""))}" placeholder="${ph}" ${disabledAttr||""} />
    </div>
  `;
}

function updateCandTotals(cand){
  const scores=cand.scores||{};
  let total=0;
  for(const i of [1,2,3,4,5,6,7,8]){
    total += Number(scores[i]||0);
  }
  cand.scoreTotal = total;
}

function buildSummary(c){
  const cert = (c.noObjection && c.noObjection!=="—") ? c.noObjection : "";
  return `الاسم : ${c.name||""}
الرقم الوطني : ${c.nationalId||""}
العمر : ${c.age||""}
جودة المايك : ${c.micQuality||""}
عدد ساعات التواجد : ${c.hours||""}
جميع الاجوبة : المجموع: ${c.scoreTotal||0}
المميزات : ${c.advantages||""}
الملاحظات : ${c.notes||""}
مسعف سابق: ${c.exMedic||""}
شهادة : ${cert}
المقابل: ${c.interviewer||""}
<@&827121686499295252>`;
}

/* ---------- CRUD ---------- */
function addCandidateFlow(){
  const user=getUser();
  if(!user) return;
  const id=uid("c");
  const cand={
    id,
    createdAt: nowISO(),
    updatedAt: nowISO(),
    name:"",
    nationalId:"",
    age:"",
    interviewer:user.username,
    finalStatus:"تحت المراجعة",
    scores:{1:0,2:0,3:0,4:0,5:0,6:0,7:0,8:0},
    scoreTotal:0,
    imageData:"",
  };
  state.cands.unshift(cand);
  saveLS(LS.CANDS, state.cands);
  audit("إضافة مرشح", {candidateName:"(جديد)", target:id});
  toast("تمت إضافة مرشح جديد");
  showRoute("#/interview");
  openCandidate(id);
}

function saveCandidateFromModal(){
  const user=getUser();
  if(!canEdit(user)) return;
  const id = state.activeCandId;
  const cand = state.cands.find(c=>c.id===id);
  if(!cand) return;

  // fields
  qa("#candForm [data-key]").forEach(el=>{
    const k=el.getAttribute("data-key");
    cand[k] = el.value;
  });

  // status
  cand.finalStatus = $("candStatus").value;

  // totals
  updateCandTotals(cand);

  cand.updatedAt = nowISO();
  saveLS(LS.CANDS, state.cands);
  audit("تعديل مرشح", {candidateName:cand.name||"(بدون اسم)", target:cand.id});
  $("candTotal").textContent = String(cand.scoreTotal||0);
  $("candSummary").textContent = buildSummary(cand);
  toast("تم حفظ التعديلات");
  renderAll();
}

function confirmDialog(title, msg, onYes){
  $("confirmTitle").textContent = title;
  $("confirmMsg").textContent = msg;
  openModal("confirmModal");
  confirmDialog._yes = onYes;
}

function deleteCandidate(id){
  const cand = state.cands.find(c=>c.id===id);
  if(!cand) return;
  confirmDialog("تأكيد الحذف", `هل تريد حذف المرشح: ${cand.name||"—"} ؟`, ()=>{
    state.cands = state.cands.filter(c=>c.id!==id);
    saveLS(LS.CANDS, state.cands);
    audit("حذف مرشح", {candidateName:cand.name||"(بدون اسم)", target:id});
    toast("تم حذف المرشح","warn");
    renderAll();
  });
}

function addUser(){
  const user=getUser();
  if(!canManageEverything(user)) return;

  const un = ($("newUsername").value||"").trim();
  const pw = ($("newPassword").value||"").trim();
  const role = ($("newRole").value||"reader");
  if(!un || !pw){
    toast("أدخل اسم المستخدم وكلمة المرور","warn");
    return;
  }
  if(state.users.some(u=>u.username===un)){
    toast("اسم المستخدم موجود مسبقًا","warn");
    return;
  }
  state.users.push({username:un,password:pw,role});
  saveLS(LS.USERS, state.users);
  audit("إضافة مستخدم", {username:un, target:un});
  $("newUsername").value=""; $("newPassword").value="";
  toast("تمت إضافة المستخدم");
  renderAdmin();
}

function deleteUser(username){
  const me=getUser();
  if(!canManageEverything(me)) return;
  const u = state.users.find(x=>x.username===username);
  if(!u || u.locked) return;
  confirmDialog("تأكيد الحذف", `حذف المستخدم: ${username} ؟`, ()=>{
    state.users = state.users.filter(x=>x.username!==username);
    saveLS(LS.USERS, state.users);
    audit("حذف مستخدم", {username, target:username});
    toast("تم حذف المستخدم","warn");
    renderAdmin();
  });
}

function editUser(username){
  const me=getUser();
  if(!canManageEverything(me)) return;
  const u = state.users.find(x=>x.username===username);
  if(!u || u.locked) return;

  $("userEditTitle").textContent = `تعديل المستخدم: ${username}`;
  $("editUsername").value = username;
  $("editPassword").value = "";
  openModal("userEditModal");
}

function saveUserEdit(){
  const me=getUser();
  if(!canManageEverything(me)) return;
  const username = $("editUsername").value;
  const pw = ($("editPassword").value||"").trim();
  const u = state.users.find(x=>x.username===username);
  if(!u || u.locked) return;
  if(pw){
    u.password = pw;
    saveLS(LS.USERS, state.users);
    audit("تعديل كلمة مرور", {username, target:username});
    toast("تم تحديث كلمة المرور");
  }else{
    toast("أدخل كلمة مرور جديدة","warn");
  }
  closeModal("userEditModal");
  renderAdmin();
}

function setUserRole(username, role){
  const me=getUser();
  if(!canManageEverything(me)) return;
  const u = state.users.find(x=>x.username===username);
  if(!u || u.locked) return;
  u.role = role;
  saveLS(LS.USERS, state.users);
  audit("تعديل صلاحية", {username, target:username});
  toast("تم تحديث الصلاحية");
  renderAdmin();
}

/* ---------- Control (Fields) ---------- */
function openFieldEditor(fieldKey=null){
  const me=getUser();
  if(!canManageEverything(me)) return;
  const f = fieldKey ? state.fields.find(x=>x.key===fieldKey) : null;
  $("fieldKey").value = f? f.key : "";
  $("fieldLabel").value = f? f.label : "";
  $("fieldType").value = f? f.type : "text";
  $("fieldOpts").value = f && f.type==="select" ? (f.options||[]).join("\n") : "";
  openModal("fieldModal");
}

function saveField(){
  const me=getUser();
  if(!canManageEverything(me)) return;

  const keyRaw = ($("fieldKey").value||"").trim();
  const label = ($("fieldLabel").value||"").trim();
  const type = $("fieldType").value;
  const optsRaw = ($("fieldOpts").value||"").trim();

  if(!label){
    toast("أدخل اسم الحقل","warn"); return;
  }
  const key = keyRaw || ("dyn_"+uid("f").replace(/[^a-z0-9_]/gi,""));
  const existing = state.fields.find(x=>x.key===key);
  const field = { key, label, type };
  if(type==="select"){
    field.options = optsRaw ? optsRaw.split("\n").map(s=>s.trim()).filter(Boolean) : ["—"];
  }

  if(existing){
    Object.assign(existing, field);
    audit("تعديل سؤال/حقل", {fieldLabel:label, target:key});
    toast("تم تعديل الحقل");
  }else{
    // insert before divider if exists
    const idx = state.fields.findIndex(x=>x.type==="divider");
    if(idx>=0) state.fields.splice(idx,0,field);
    else state.fields.push(field);
    audit("إضافة سؤال/حقل", {fieldLabel:label, target:key});
    toast("تمت إضافة الحقل");
  }
  saveLS(LS.FIELDS, state.fields);
  closeModal("fieldModal");
  renderControl();
  // If modal open on candidate, re-render it to reflect instantly
  const cid = state.activeCandId;
  if(cid) openCandidate(cid);
}

function delField(key){
  const me=getUser();
  if(!canManageEverything(me)) return;
  const f = state.fields.find(x=>x.key===key);
  if(!f) return;
  confirmDialog("تأكيد الحذف", `حذف الحقل: ${f.label} ؟`, ()=>{
    state.fields = state.fields.filter(x=>x.key!==key);
    saveLS(LS.FIELDS, state.fields);
    audit("حذف سؤال/حقل", {fieldLabel:f.label, target:key});
    toast("تم حذف الحقل","warn");
    renderControl();
    const cid = state.activeCandId;
    if(cid) openCandidate(cid);
  });
}

/* ---------- Login/Logout ---------- */
function login(){
  const u = ($("loginUser").value||"").trim();
  const p = ($("loginPass").value||"").trim();
  const found = state.users.find(x=>x.username===u && x.password===p);
  if(!found){
    toast("بيانات الدخول غير صحيحة","err");
    return;
  }
  state.session = { username: found.username, at: nowISO() };
  saveLS(LS.SESSION, state.session);
  audit("تسجيل دخول", {username:found.username, target:found.username});
  toast("تم تسجيل الدخول");
  showRoute("#/dash");
}

function logout(){
  const u=getUser();
  confirmDialog("تسجيل خروج", "هل أنت متأكد؟", ()=>{
    audit("تسجيل خروج", {username:u?u.username:"-", target:u?u.username:"-"});
    state.session=null;
    saveLS(LS.SESSION, null);
    showScreen("screenLogin");
    location.hash = "#/dash";
    toast("تم تسجيل الخروج","warn");
  });
}

/* ---------- Image Upload / Paste ---------- */
function handleImageFile(file){
  if(!file) return;
  const id=state.activeCandId;
  const cand=state.cands.find(c=>c.id===id);
  if(!cand) return;
  const reader = new FileReader();
  reader.onload = ()=>{
    cand.imageData = String(reader.result||"");
    cand.updatedAt = nowISO();
    saveLS(LS.CANDS, state.cands);
    audit("تحديث صورة مرشح", {candidateName:cand.name||"(بدون اسم)", target:cand.id});
    const img=$("candImg");
    if(img){
      img.src=cand.imageData;
      img.classList.remove("hidden");
      img.classList.add("pop");
      setTimeout(()=>img.classList.remove("pop"), 300);
    }
    toast("تم تحديث الصورة");
  };
  reader.readAsDataURL(file);
}

/* ---------- Escaping ---------- */
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function escapeAttr(s){ return escapeHtml(s).replace(/`/g,""); }

/* ---------- Events (delegation) ---------- */
function bindEvents(){
  document.addEventListener("click",(e)=>{
    const btn = e.target.closest("[data-action]");
    if(!btn) return;
    const act = btn.getAttribute("data-action");
    if(!act) return;

    if(act==="login") return login();
    if(act==="openCand") return openCandidate(btn.getAttribute("data-id"));
    if(act==="delCand") return deleteCandidate(btn.getAttribute("data-id"));
    if(act==="gotoPage"){
      $("candPage").value = btn.getAttribute("data-page");
      renderCandidateList();
      return;
    }
    if(act==="auditDetails"){
      const it = state.audit.find(x=>x.id===btn.getAttribute("data-aid"));
      if(!it) return;
      $("auditModalBody").textContent = JSON.stringify(it,null,2);
      openModal("auditModal");
      return;
    }
    if(act==="editField") return openFieldEditor(btn.getAttribute("data-key"));
    if(act==="delField") return delField(btn.getAttribute("data-key"));
    if(act==="editUser") return editUser(btn.getAttribute("data-username"));
    if(act==="delUser") return deleteUser(btn.getAttribute("data-username"));
  });

  // nav
  qa(".navbtn").forEach(b=>{
    b.addEventListener("click", ()=>{
      const r=b.getAttribute("data-route");
      if(r){ location.hash=r; }
    });
  });

  on("loginBtn","click", login);
  on("sidebarLogoutBtn","click", logout);

  on("addCandidateBtn","click", addCandidateFlow);
  on("candSearch","input", ()=>{ $("candPage").value="1"; renderCandidateList(); });
  on("candPageGo","click", ()=>renderCandidateList());

  on("candCloseBtn","click", ()=>closeModal("candModal"));
  on("candSaveBtn","click", saveCandidateFromModal);
  on("candCopyBtn","click", ()=>{
    const txt = $("candSummary").textContent || "";
    navigator.clipboard?.writeText(txt);
    toast("تم نسخ الملخص");
  });

  on("candStatus","change", ()=>{
    const id=state.activeCandId;
    const cand=state.cands.find(c=>c.id===id);
    if(!cand) return;
    cand.finalStatus = $("candStatus").value;
    audit("تغيير حالة", {candidateName:cand.name||"(بدون اسم)", target:cand.id});
  });

  // score change
  document.addEventListener("change",(e)=>{
    const sel = e.target.closest('[data-action="setScore"]');
    if(!sel) return;
    const qn = Number(sel.getAttribute("data-q"));
    const val = Number(sel.value);
    const id=state.activeCandId;
    const cand=state.cands.find(c=>c.id===id);
    if(!cand) return;
    cand.scores = cand.scores || {};
    cand.scores[qn]=val;

    // color class
    sel.classList.remove("score-0","score-1","score-2");
    sel.classList.add("score-"+val);

    updateCandTotals(cand);
    $("candTotal").textContent = String(cand.scoreTotal||0);
    $("candSummary").textContent = buildSummary(cand);
  });

  // confirm modal
  on("confirmYes","click", ()=>{
    closeModal("confirmModal");
    try{ confirmDialog._yes && confirmDialog._yes(); }finally{ confirmDialog._yes=null; }
  });
  on("confirmNo","click", ()=>{ closeModal("confirmModal"); confirmDialog._yes=null; });
  on("confirmX","click", ()=>{ closeModal("confirmModal"); confirmDialog._yes=null; });

  // user add
  on("addUserBtn","click", addUser);
  on("userEditSave","click", saveUserEdit);
  on("userEditClose","click", ()=>closeModal("userEditModal"));

  // role change
  document.addEventListener("change",(e)=>{
    const sel = e.target.closest('[data-action="setRole"]');
    if(!sel) return;
    setUserRole(sel.getAttribute("data-username"), sel.value);
  });

  // field editor
  on("fieldAddBtn","click", ()=>openFieldEditor(null));
  on("fieldSaveBtn","click", saveField);
  on("fieldCloseBtn","click", ()=>closeModal("fieldModal"));

  // image upload
  on("candImageInput","change", (e)=>handleImageFile(e.target.files?.[0]));
  on("candImageBtn","click", ()=>$("candImageInput")?.click());

  // paste image Ctrl+V inside modal
  document.addEventListener("paste",(e)=>{
    const m = $("candModal");
    if(!m || !m.classList.contains("open")) return;
    const items = e.clipboardData?.items;
    if(!items) return;
    for(const it of items){
      if(it.type && it.type.startsWith("image/")){
        const file = it.getAsFile();
        handleImageFile(file);
        e.preventDefault();
        break;
      }
    }
  });

  // audit modal close
  on("auditModalClose","click", ()=>closeModal("auditModal"));
}

/* on helper */
function on(id, evt, fn){ const el=$(id); if(el) el.addEventListener(evt, fn); }

/* ---------- Intro ---------- */
function runIntro(){
  const intro = $("cinematicIntro");
  if(!intro) return;
  intro.classList.add("cinIntro"); // CSS anim handles hide
  // ensure after 4.1s we show correct screen
  setTimeout(()=>{
    const user=getUser();
    if(user){
      showRoute(location.hash || "#/dash");
    }else{
      showScreen("screenLogin");
    }
  }, 4100);
}

/* ---------- Boot ---------- */

function bindLoginKeys(){
  const u = $("loginUser");
  const p = $("loginPass");
  if(u) u.addEventListener("keydown",(e)=>{ if(e.key==="Enter"){ e.preventDefault(); login(); } });
  if(p) p.addEventListener("keydown",(e)=>{ if(e.key==="Enter"){ e.preventDefault(); login(); } });
}

function init(){
  ensureDefaults();
  bindEvents();
  bindLoginKeys();
  window.addEventListener("hashchange", onHashChange);

  // intro: replace old card style (still uses same element but different look in CSS)
  runIntro();

  // in case intro disabled later
  if(!$("cinematicIntro") || getComputedStyle($("cinematicIntro")).display==="none"){
    onHashChange();
  }
}

document.addEventListener("DOMContentLoaded", init);
