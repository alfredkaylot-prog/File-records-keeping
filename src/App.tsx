import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Plus, ArrowLeft, ArrowRight, FileText, Clock, MapPin, ShieldCheck, AlertTriangle, X, ChevronRight, ChevronDown, History, CheckCircle2, CircleAlert, Tags, Pencil, Trash2, RotateCcw, ArrowUp, ArrowDown, Settings, Lock, LogOut, KeyRound, Home, Upload, Download, FileJson, Database, Filter, ArrowDownWideNarrow } from "lucide-react";

type DocValue = { docId: string; title: string; type: "Incoming" | "Outgoing" | "Internal"; originator: string; category: string; priority: string; dateCreated: string; referenceNo: string; notes: string; status: string; currentHolder: string; allReferences?: string[]; };
type MoveValue = { movementId: string; documentId: string; dateTime: string; date?: string; otherParty?: string; from: string; to: string; actionTaken: string; handledBy: string; statusAfterMove: string; isCorrection: boolean; isDeletion: boolean; correctedMovementId?: string; sourceFileNumber?: string; direction?: string; remarks?: string; senderOrRecipient?: string; sentTo?: string; purpose?: string; expectedReturn?: string; returnedFrom?: string; previousHolderUnknown?: boolean; circulationNotes?: string; isCreation?: boolean; };
type CatValue = { name: string; color?: string; isDefault?: boolean };
type LocValue = { name: string; isDefault?: boolean };
type ChipValue = { text: string; order: number; isDefault?: boolean };
type PinValue = { pin: string };
type MigrationAuditValue = { originalId: string; timestamp: string; action: string; details: string; officerName: string; fileNumber: string; source: string };
type AuditRaw = { id: string; timestamp: string; action: string; details: string; officerName: string };
type Rec<T> = { id: string; value: T; created_at: string; updated_at: string };

const DEFAULT_CATEGORIES = ["Correspondence", "Memo", "Letter", "Report", "Circular", "Other"];
const PRIORITIES = ["Normal", "Urgent", "Confidential"];
const STATUSES = ["Active", "Awaiting Action", "In Transit", "With Holder", "Returned", "Closed"];
const DEFAULT_LOCATIONS = ["Registry Clerk", "CCO Registry", "CCO", "Admin Officer", "Records Assistant", "Records", "Regional Office", "Finance", "Human Resources", "Front Desk"];
const DEFAULT_CHIPS = ["Received and logged", "Forwarded for vetting", "Returned with comments", "Submitted for approval", "Approved", "Awaiting action", "Filed / Closed"];
const CAT_COLORS = ["#0B1F4A", "#166534", "#92400E", "#1D4ED8", "#6B21A8", "#991B1B", "#0F766E", "#9A3412"];
const CLERK_NAME = "Registry Clerk";
const HUB = "CCO Registry";
const UNKNOWN_HOLDER = "Unknown / Previous holder unknown";
const BLOCKED_LOCATION = "New";
const NEW_LOCATION_WARNING = "New is an old v2 officer name, not a location/office. Use the office name e.g. H|Legal, GM|HR&A";
// "New" was a v2 officer name (assignedTo). It is never a location / Other Party.
// assignedTo is never read anywhere: not for location, Other Party, From/To, display, or storage.
function cleanOtherParty(v: string) { const s = (v || "").trim(); return s === BLOCKED_LOCATION ? "" : s; }
function resolveFromTo(direction: string, senderOrRecipient: string) {
  const s = cleanOtherParty(senderOrRecipient);
  if ((direction || "").toLowerCase().includes("out")) return { from: HUB, to: s || "(Unknown recipient)" };
  return { from: s || "(Unknown)", to: HUB };
}
function legDirection(m: MoveValue): "Incoming" | "Outgoing" | "" {
  if (m.isCreation) return "";
  const d = (m.direction || "").toLowerCase();
  if (d.includes("out")) return "Outgoing";
  if (d.includes("in")) return "Incoming";
  if (m.to === HUB && m.from !== HUB) return "Incoming";
  if (m.from === HUB && m.to !== HUB) return "Outgoing";
  return "";
}
function displayLeg(m: MoveValue, docOriginator?: string) {
  if (m.isCreation) return { direction: "" as const, from: HUB, to: HUB, recordedSender: "" };
  if (m.isDeletion) {
    const from = m.from === BLOCKED_LOCATION ? "(Unknown)" : m.from;
    const to = m.to === BLOCKED_LOCATION ? "(Unknown)" : m.to;
    return { direction: legDirection(m), from: from || HUB, to: to || HUB, recordedSender: cleanOtherParty(m.otherParty || m.senderOrRecipient || "") || "(Unknown)" };
  }
  const other = cleanOtherParty(m.otherParty || m.senderOrRecipient || "");
  const dir = legDirection(m);
  if (dir === "Outgoing") return { direction: dir, from: HUB, to: other || "(Unknown recipient)", recordedSender: other || "(Unknown)" };
  if (dir === "Incoming") return { direction: dir, from: other || "(Unknown)", to: HUB, recordedSender: other || "(Unknown)" };
  if (m.from === BLOCKED_LOCATION && m.to === HUB) return { direction: dir, from: other || "(Unknown)", to: HUB, recordedSender: other || "(Unknown)" };
  if (m.from === HUB && m.to === BLOCKED_LOCATION) return { direction: dir, from: HUB, to: other || "(Unknown recipient)", recordedSender: other || "(Unknown)" };
  if (m.from === BLOCKED_LOCATION || m.to === BLOCKED_LOCATION) return { direction: dir, from: HUB, to: HUB, recordedSender: other || "(Unknown)" };
  return { direction: dir, from: m.from, to: m.to, recordedSender: other };
}
function correctedMovementValue(m: MoveValue): MoveValue | null {
  if (m.isCreation) {
    if (m.from !== HUB || m.to !== HUB || m.otherParty === BLOCKED_LOCATION || m.senderOrRecipient === BLOCKED_LOCATION) return { ...m, from: HUB, to: HUB, otherParty: "", senderOrRecipient: "" };
    return null;
  }
  if (m.isDeletion) {
    if (m.from === BLOCKED_LOCATION || m.to === BLOCKED_LOCATION || m.otherParty === BLOCKED_LOCATION || m.senderOrRecipient === BLOCKED_LOCATION) return { ...m, from: m.from === BLOCKED_LOCATION ? "(Unknown)" : m.from, to: m.to === BLOCKED_LOCATION ? "(Unknown)" : m.to, otherParty: m.otherParty === BLOCKED_LOCATION ? "(Unknown)" : m.otherParty, senderOrRecipient: m.senderOrRecipient === BLOCKED_LOCATION ? "(Unknown)" : m.senderOrRecipient };
    return null;
  }
  const hasBad = m.from === BLOCKED_LOCATION || m.to === BLOCKED_LOCATION || m.otherParty === BLOCKED_LOCATION || m.senderOrRecipient === BLOCKED_LOCATION;
  if (!hasBad) return null;
  const sender = cleanOtherParty(m.senderOrRecipient || m.otherParty || "");
  const dir = legDirection(m) || (m.from === HUB ? "Outgoing" : m.to === HUB ? "Incoming" : "");
  if (dir === "Outgoing") return { ...m, from: HUB, to: sender || "(Unknown recipient)", otherParty: sender || "(Unknown)", senderOrRecipient: sender || "(Unknown)" };
  if (dir === "Incoming") return { ...m, from: sender || "(Unknown)", to: HUB, otherParty: sender || "(Unknown)", senderOrRecipient: sender || "(Unknown)" };
  return { ...m, from: HUB, to: HUB, otherParty: sender || "(Unknown)", senderOrRecipient: sender || "(Unknown)" };
}
function correctedDocumentValue(docRec: Rec<DocValue>, allMoves: Rec<MoveValue>[], corrected: Map<string, MoveValue>): DocValue | null {
  const doc = docRec.value;
  let changed = false;
  const next = { ...doc };
  const related = allMoves.filter(r => r.value.documentId === docRec.id).map(r => ({ ...r, value: corrected.get(r.id) || r.value })).sort((a, b) => (a.value.date || a.value.dateTime.slice(0, 10) || "").localeCompare(b.value.date || b.value.dateTime.slice(0, 10) || "") || a.created_at.localeCompare(b.created_at));
  if (next.currentHolder === BLOCKED_LOCATION) {
    const last = related[related.length - 1];
    const holder = last ? displayLeg(last.value, doc.originator).to : HUB;
    next.currentHolder = holder === BLOCKED_LOCATION ? HUB : holder;
    changed = true;
  }
  if (next.originator === BLOCKED_LOCATION) {
    const isCreated = related.some(r => r.value.isCreation);
    if (isCreated) next.originator = HUB;
    else {
      const first = related[0];
      const sender = first ? cleanOtherParty(first.value.senderOrRecipient || first.value.otherParty || "") : "";
      next.originator = sender || "(Unknown)";
    }
    changed = true;
  }
  return changed ? next : null;
}
const DEFAULT_PIN = "3333";
const STORE_KEY = "cco_register_v3";
const COLLECTIONS = ["documents", "movements", "categories", "locations", "action_chips", "clerk_settings", "migration_audit"] as const;
type Store = Record<string, Rec<any>[]>;
function emptyStore(): Store {
  return Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as Store;
}
function loadStore(): Store {
  if (typeof localStorage === "undefined") return emptyStore();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Store;
    const base = emptyStore();
    for (const c of COLLECTIONS) base[c] = Array.isArray(parsed[c]) ? parsed[c] : [];
    return base;
  } catch {
    return emptyStore();
  }
}
function saveStore(store: Store) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}
async function api(action: string, args: any) {
  const store = loadStore();
  const col = String(args?.collection || "");
  if (!COLLECTIONS.includes(col as (typeof COLLECTIONS)[number])) throw new Error("Unknown collection");
  if (action === "records.list") return { records: store[col] };
  if (action === "records.create") {
    const now = new Date().toISOString();
    const rec = { id: uid("rec"), value: args.value, created_at: now, updated_at: now };
    store[col].push(rec);
    saveStore(store);
    return rec;
  }
  if (action === "records.replace") {
    const rec = store[col].find((r) => r.id === args.id);
    if (!rec) throw new Error("Record not found");
    rec.value = args.value;
    rec.updated_at = new Date().toISOString();
    saveStore(store);
    return rec;
  }
  if (action === "records.delete") {
    store[col] = store[col].filter((r) => r.id !== args.id);
    saveStore(store);
    return { ok: true };
  }
  throw new Error("Unknown action");
}
function uid(prefix: string) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`; }
function displayStatus(s: string) { return s === "With Officer" ? "With Holder" : s; }
function fmtDate(iso: string) { if (!iso) return "—"; const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso); return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); }
function fmtDateTime(iso: string) { if (!iso) return "—"; const d = new Date(iso); return isNaN(d.getTime()) ? iso : d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
function badgeForStatus(s: string) { const v = displayStatus(s); if (v === "Closed") return { bg: "var(--green-bg)", fg: "var(--green)" }; if (v === "Awaiting Action" || v === "Returned") return { bg: "var(--amber-bg)", fg: "var(--amber)" }; if (v === "In Transit") return { bg: "var(--blue-bg)", fg: "var(--blue)" }; if (v === "With Holder") return { bg: "var(--purple-bg)", fg: "var(--purple)" }; return { bg: "#EEF2F7", fg: "var(--navy)" }; }
function badgeForPriority(p: string) { if (p === "Urgent") return { bg: "var(--red-bg)", fg: "var(--red)" }; if (p === "Confidential") return { bg: "var(--purple-bg)", fg: "var(--purple)" }; return { bg: "#EEF2F7", fg: "var(--muted)" }; }

type PreviewEvent = { dateTime: string; createdAt?: string; from: string; to: string; actionTaken: string; handledBy: string; statusAfterMove: string; sourceType: string; rawRef: string; senderOrRecipient?: string };
type PreviewGroup = { key: string; reference: string; title: string; category: string; priority: string; dateCreated: string; originator: string; events: PreviewEvent[]; sourceCount: number; hasIncoming: boolean; hasOutgoing: boolean; isPair: boolean; isOrphan: boolean; originalDocId?: string; fileNumber?: string; direction?: string; remarks?: string };
type ParsedBackup = { format: "v2" | "v3"; totalOld: number; groups: PreviewGroup[]; categories: string[]; locations: string[]; chips: string[]; orphanRows: number; incomingOnly: number; outgoingOnly: number; mergedPairs: number; incomingCount: number; outgoingCount: number; officersIgnored: number; auditTotal: number; audit: AuditRaw[]; statuses: string[]; warnings: string[]; duplicatesInFile: number; duplicateFileNumbers: string[] };
function normRef(v: string) { return (v || "").trim().toUpperCase().replace(/[\s\-–—_\/\\]+/g, ""); }
function normTitle(v: string) { return (v || "").trim().toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " "); }
function normDateOnly(v: string) { return (v || "").slice(0, 10); }
function normalizeTitleKey(v: string) { const s = (v || "").trim().toLowerCase().replace(/[\s]+/g, " "); return s.replace(/[.,;:!?\-\u2013\u2014]+$/g, "").trim(); }
type TitleGroup = { key: string; normalizedTitle: string; displayTitle: string; instances: PreviewGroup[]; count: number; dateRange: string; fileNumbers: string[]; senders: string[]; actions: string[]; originalTitles: string[] };
function buildTitleGroups(groups: PreviewGroup[]): TitleGroup[] {
  const map = new Map<string, PreviewGroup[]>();
  for (const g of groups) { const k = normalizeTitleKey(g.title); if (!k) continue; const arr = map.get(k) || []; arr.push(g); map.set(k, arr); }
  const out: TitleGroup[] = [];
  for (const [key, arr] of map.entries()) {
    if (arr.length < 2) continue;
    const sorted = [...arr].sort((a, b) => (a.dateCreated || a.events[0]?.dateTime || "").localeCompare(b.dateCreated || b.events[0]?.dateTime || "") || (a.events[0]?.createdAt || "").localeCompare(b.events[0]?.createdAt || ""));
    const longest = [...arr].sort((a, b) => (b.title || "").trim().length - (a.title || "").trim().length)[0];
    const dates = sorted.map(g => g.dateCreated).filter(Boolean);
    out.push({ key, normalizedTitle: key, displayTitle: (longest.title || "").trim(), instances: sorted, count: sorted.length, dateRange: dates.length ? (dates[0] === dates[dates.length - 1] ? dates[0] : `${dates[0]} to ${dates[dates.length - 1]}`) : "—", fileNumbers: sorted.map(g => g.fileNumber || g.reference), senders: sorted.map(g => g.originator), actions: sorted.map(g => g.events[0]?.actionTaken || ""), originalTitles: sorted.map(g => g.title) });
  }
  return out.sort((a, b) => b.count - a.count || a.displayTitle.localeCompare(b.displayTitle));
}
function unwrapVal(v: any) { return v && typeof v === "object" && "value" in v ? v.value : v; }
function asArrayVal(v: any): any[] { return Array.isArray(v) ? v : []; }
function toISOFrom(v: string, fallback?: string) { if (!v) return fallback || new Date().toISOString(); const d = new Date(v.length === 10 ? v + "T09:00:00" : v); return isNaN(d.getTime()) ? (fallback || new Date().toISOString()) : d.toISOString(); }
function parseBackup(input: any): ParsedBackup {
  const root: any = input && typeof input === "object" ? input : {};
  const hasV2Keys = !!(root.files || root.incoming || root.outgoing || root.cco_files_v2 || root.cco_movements_v2 || root.v2);
  const isV3 = Array.isArray(root.documents) && !Array.isArray(root.incoming) && !Array.isArray(root.outgoing);
  if (!isV3 && !Array.isArray(root.incoming) && !Array.isArray(root.outgoing)) throw new Error("Not a v2 backup - missing incoming/outgoing");
  if (!isV3 && (Array.isArray(root.incoming) || Array.isArray(root.outgoing))) {
    const incomingRaw: any[] = Array.isArray(root.incoming) ? root.incoming : [];
    const outgoingRaw: any[] = Array.isArray(root.outgoing) ? root.outgoing : [];
    const officersIgnored = Array.isArray(root.officers) ? root.officers.length : 0;
    const catObj: any = root.categories && typeof root.categories === "object" && !Array.isArray(root.categories) ? root.categories : {};
    const inCats: string[] = Array.isArray(catObj.incoming) ? catObj.incoming.map((c: any) => String(c)) : [];
    const outCats: string[] = Array.isArray(catObj.outgoing) ? catObj.outgoing.map((c: any) => String(c)) : [];
    const statuses: string[] = Array.isArray(catObj.statuses) ? catObj.statuses.map((c: any) => String(c)) : [];
    const catSeen = new Map<string, string>();
    [...inCats, ...outCats].forEach((c: string) => { const k = c.toLowerCase(); if (!catSeen.has(k)) catSeen.set(k, c); });
    const mergedCats = [...catSeen.values()];
    const auditRaw: AuditRaw[] = (Array.isArray(root.audit) ? root.audit : []).map((a: any) => ({ id: String(a.id || ""), timestamp: String(a.timestamp || ""), action: String(a.action || ""), details: String(a.details || ""), officerName: String(a.officerName || "") }));
    const groups: PreviewGroup[] = [];
    const allLocs = new Set<string>();
    const titleCounts = new Map<string, number>();
    let emptySender = 0;
    const seenFileNumbers = new Set<string>();
    let dupFileNumbers = 0;
    const buildGroup = (r: any, direction: "Incoming" | "Outgoing", idx: number): PreviewGroup => {
      const fileNumber = String(r.fileNumber ?? "");
      const title = String(r.title ?? "").trim();
      // assignedTo is never read: v2 assignedTo ("New" / officer names) is not a location or Other Party.
      const senderRaw = String(r.senderOrRecipient ?? "");
      const sender = senderRaw.trim() === "New" ? "" : senderRaw;
      const actionTaken = String(r.actionTaken ?? "");
      const status = String(r.status ?? "");
      const remarks = String(r.remarks ?? "");
      const category = String(r.category ?? "Correspondence").trim() || "Correspondence";
      const dateCreated = String(r.date || r.createdAt || "").slice(0, 10);
      const dateTime = toISOFrom(String(r.date || r.createdAt || ""));
      if (sender) allLocs.add(sender);
      if (!sender) emptySender++;
      const tKey = title.toLowerCase();
      titleCounts.set(tKey, (titleCounts.get(tKey) || 0) + 1);
      if (fileNumber) { if (seenFileNumbers.has(fileNumber)) dupFileNumbers++; else seenFileNumbers.add(fileNumber); }
      const flow = resolveFromTo(direction, sender);
      const ev: PreviewEvent = { dateTime, createdAt: String(r.createdAt || ""), from: flow.from, to: flow.to, actionTaken, handledBy: CLERK_NAME, statusAfterMove: status, sourceType: direction, rawRef: fileNumber, senderOrRecipient: sender };
      return { key: "FILE:" + (fileNumber || `${direction}-${idx}`), reference: fileNumber, title, category, priority: "Normal", dateCreated, originator: sender, events: [ev], sourceCount: 1, hasIncoming: direction === "Incoming", hasOutgoing: direction === "Outgoing", isPair: false, isOrphan: false, originalDocId: fileNumber || undefined, fileNumber, direction, remarks };
    };
    const seenIds = new Set<string>(); const seenFnDate = new Set<string>(); let duplicatesInFile = 0; const duplicateFileNumbers: string[] = [];
    const pushDeduped = (r: any, direction: "Incoming" | "Outgoing", idx: number) => {
      const recId = String(r.id ?? "").trim(); const fn = String(r.fileNumber ?? "").trim(); const createdAtRaw = String(r.createdAt || r.date || "").trim(); const fnDateKey = fn ? `${fn}|${createdAtRaw}` : "";
      if ((recId && seenIds.has(recId)) || (fnDateKey && seenFnDate.has(fnDateKey))) { duplicatesInFile++; if (fn && !duplicateFileNumbers.includes(fn)) duplicateFileNumbers.push(fn); return; }
      if (recId) seenIds.add(recId); if (fnDateKey) seenFnDate.add(fnDateKey); groups.push(buildGroup(r, direction, idx));
    };
    incomingRaw.forEach((r: any, i: number) => pushDeduped(r, "Incoming", i));
    outgoingRaw.forEach((r: any, i: number) => pushDeduped(r, "Outgoing", i));
    const warnings: string[] = [];
    if ([...titleCounts.values()].some(n => n > 1)) warnings.push("Titles repeat - kept separate by fileNumber");
    if (emptySender > 0) warnings.push(`Empty senderOrRecipient kept as empty (${emptySender} record${emptySender === 1 ? "" : "s"})`);
    warnings.push("actionTaken free-text preserved verbatim");
    warnings.push("fileNumber preserved exactly as Reference Number - never re-numbered, never parsed as a number");
    if (dupFileNumbers > 0) warnings.push(`Duplicate fileNumber inside this file: ${dupFileNumbers} - later copies will be treated as duplicates on import`);
    if (officersIgnored > 0) warnings.push(`Officers ignored: ${officersIgnored} (v3 uses single Clerk login, PINs not carried over)`);
    if (duplicatesInFile > 0) warnings.push(`Duplicate in file - skipped ${duplicatesInFile} (same fileNumber + createdAt or same id, imported once)`);
    return { format: "v2", totalOld: incomingRaw.length + outgoingRaw.length, groups, categories: mergedCats, locations: [...allLocs], chips: [], orphanRows: 0, incomingOnly: incomingRaw.length, outgoingOnly: outgoingRaw.length, mergedPairs: 0, incomingCount: incomingRaw.length, outgoingCount: outgoingRaw.length, officersIgnored, auditTotal: auditRaw.length, audit: auditRaw, statuses, warnings, duplicatesInFile, duplicateFileNumbers };
  }
  if (isV3) {
    const docsRaw = asArrayVal(root.documents).map(unwrapVal);
    const movesRaw = asArrayVal(root.movements).map(unwrapVal);
    const groups: PreviewGroup[] = docsRaw.map((d: any, idx: number) => {
      const docId = String(d.docId || "");
      const related = movesRaw.filter((m: any) => String(m.documentId || "") === String(d.id || "") || String(m.documentDocId || "") === docId || String(m.documentId || "") === docId);
      const sorted = [...related].sort((a: any, b: any) => String(a.dateTime || "").localeCompare(String(b.dateTime || "")));
      const events: PreviewEvent[] = sorted.length ? sorted.map((m: any) => { const rawFrom = String(m.from || ""); const rawTo = String(m.to || ""); const needsRepair = rawFrom === "New" || rawTo === "New"; const senderForFlow = cleanOtherParty(String(m.senderOrRecipient || m.otherParty || d.originator || "")); const flow = needsRepair ? resolveFromTo(String(m.direction || d.type || ""), senderForFlow) : { from: rawFrom, to: rawTo }; return { dateTime: toISOFrom(String(m.dateTime || m.date || "")), from: flow.from, to: flow.to, actionTaken: String(m.actionTaken || ""), handledBy: String(m.handledBy || CLERK_NAME), statusAfterMove: String(m.statusAfterMove || m.status || "Active"), sourceType: String(d.type || "Incoming"), rawRef: String(d.referenceNo || "") }; }) : [];
      return { key: "V3:" + (docId || idx), reference: String(d.referenceNo || ""), title: String(d.title || ""), category: String(d.category || "Correspondence"), priority: String(d.priority || "Normal"), dateCreated: String(d.dateCreated || ""), originator: cleanOtherParty(String(d.originator || "")), events, sourceCount: 1, hasIncoming: true, hasOutgoing: false, isPair: false, isOrphan: false, originalDocId: docId || undefined };
    });
    return { format: "v3", totalOld: groups.length, groups, categories: asArrayVal(root.categories).map(unwrapVal).map((c: any) => String(c.name || c || "")).filter(Boolean), locations: asArrayVal(root.locations || root.people).map(unwrapVal).map((c: any) => String(c.name || c || "")).filter((n: string) => Boolean(n) && n !== "New"), chips: asArrayVal(root.chips || root.action_chips || root.actionChips).map(unwrapVal).map((c: any) => String(c.text || c || "")).filter(Boolean), orphanRows: 0, incomingOnly: 0, outgoingOnly: 0, mergedPairs: 0, incomingCount: 0, outgoingCount: 0, officersIgnored: 0, auditTotal: 0, audit: [], statuses: [], warnings: [], duplicatesInFile: 0, duplicateFileNumbers: [] };
  }
  let rows: any[] = [];
  if (Array.isArray(root.files)) rows.push(...root.files.map((r: any) => ({ ...r, _src: "file" })));
  if (Array.isArray(root.incoming)) rows.push(...root.incoming.map((r: any) => ({ ...r, type: r.type || "Incoming" })));
  if (Array.isArray(root.outgoing)) rows.push(...root.outgoing.map((r: any) => ({ ...r, type: r.type || "Outgoing" })));
  if (Array.isArray(root.cco_files_v2)) rows.push(...root.cco_files_v2);
  if (Array.isArray(root.cco_movements_v2)) rows.push(...root.cco_movements_v2);
  if (Array.isArray(root.v2)) rows.push(...root.v2);
  if (Array.isArray(root)) rows.push(...root);
  if (Array.isArray(root.records)) rows.push(...root.records);
  if (root.data && Array.isArray(root.data.files)) rows.push(...root.data.files);
  if (Array.isArray(root.documents) && hasV2Keys) rows.push(...root.documents);
  const expanded: any[] = [];
  for (const raw of rows) { const r = unwrapVal(raw); if (Array.isArray(r.movements) && r.movements.length) { for (const mv of r.movements) expanded.push({ ...r, ...unwrapVal(mv), movements: undefined }); } else expanded.push(r); }
  const map = new Map<string, PreviewGroup>(); let orphanRows = 0;
  const allCats = new Set<string>(); const allLocs = new Set<string>(); const allChips = new Set<string>();
  asArrayVal(root.categories).map(unwrapVal).forEach((c: any) => { const n = String(c.name || c || ""); if (n) allCats.add(n); });
  asArrayVal(root.officers).forEach((o: any) => { const n = String(o.name || o || ""); if (n) allLocs.add(n); });
  asArrayVal(root.locations).map(unwrapVal).forEach((c: any) => { const n = String(c.name || c || ""); if (n) allLocs.add(n); });
  for (let idx = 0; idx < expanded.length; idx++) {
    const r = expanded[idx]; const ref = String(r.referenceNo || r.reference || r.ref || r.fileNo || r.fileRef || "").trim(); const title = String(r.title || r.subject || r.name || "").trim(); const date = String(r.dateCreated || r.date || r.created || r.createdAt || "").slice(0, 10); const typeRaw = String(r.type || r.direction || r.flow || "").toLowerCase(); const type = typeRaw.includes("out") ? "Outgoing" : typeRaw.includes("in") ? "Incoming" : "Incoming"; const from = String(r.from || r.originator || r.sender || r.source || "").trim(); const to = String(r.to || r.recipient || r.destination || r.holder || r.currentHolder || "").trim(); const action = String(r.actionTaken || r.action || r.remarks || r.description || "").trim() || (type === "Outgoing" ? "Sent / Forwarded" : "Received and logged"); const handledBy = String(r.handledBy || r.officer || r.clerk || CLERK_NAME).trim() || CLERK_NAME; const status = String(r.status || r.statusAfterMove || "Active"); const category = String(r.category || "Correspondence").trim() || "Correspondence"; const priority = String(r.priority || "Normal").trim() || "Normal"; const isOrphan = !ref && !title; if (isOrphan) orphanRows++; if (category) allCats.add(category); if (from && from !== "New") allLocs.add(from); if (to && to !== "New") allLocs.add(to); if (handledBy) allLocs.add(handledBy);
    const key = normRef(ref) ? "REF:" + normRef(ref) : (normTitle(title) ? "TITLE:" + normTitle(title) + "|" + normDateOnly(date) : "ORPHAN:" + idx);
    const hubFlow = resolveFromTo(type, type === "Outgoing" ? to : from);
    const ev: PreviewEvent = { dateTime: toISOFrom(String(r.dateTime || r.date || date || "")), from: hubFlow.from, to: hubFlow.to, actionTaken: action, handledBy, statusAfterMove: status, sourceType: type, rawRef: ref, senderOrRecipient: type === "Outgoing" ? to : from };
    const existing = map.get(key);
    if (existing) { existing.events.push(ev); existing.sourceCount += 1; if (type === "Incoming") existing.hasIncoming = true; if (type === "Outgoing") existing.hasOutgoing = true; existing.isPair = existing.hasIncoming && existing.hasOutgoing; if (!existing.reference && ref) existing.reference = ref; if (!existing.title && title) existing.title = title; }
    else { map.set(key, { key, reference: ref, title, category, priority, dateCreated: date, originator: cleanOtherParty(from), events: [ev], sourceCount: 1, hasIncoming: type === "Incoming", hasOutgoing: type === "Outgoing", isPair: false, isOrphan }); }
  }
  const groups = [...map.values()].map(g => ({ ...g, events: [...g.events].sort((a, b) => a.dateTime.localeCompare(b.dateTime)) })).sort((a, b) => (a.dateCreated || "").localeCompare(b.dateCreated || "") || a.title.localeCompare(b.title));
  return { format: "v2", totalOld: expanded.length, groups, categories: [...allCats], locations: [...allLocs], chips: [...allChips], orphanRows, incomingOnly: groups.filter(g => g.hasIncoming && !g.hasOutgoing).length, outgoingOnly: groups.filter(g => !g.hasIncoming && g.hasOutgoing).length, mergedPairs: groups.filter(g => g.hasIncoming && g.hasOutgoing).length, incomingCount: 0, outgoingCount: 0, officersIgnored: 0, auditTotal: 0, audit: [], statuses: [], warnings: [], duplicatesInFile: 0, duplicateFileNumbers: [] };
}
function buildSampleV2() {
  return { officers: [{ id: "off-001", name: "Alfred", role: "Registry Clerk", staffId: "REG-2021-01", pin: "0010", canDeleteFiles: true, canManageOfficers: true, avatar: "A" }, { id: "off-004", name: "Chief Commercial Officer", role: "CCO", staffId: "CCO-001", pin: "0000", canDeleteFiles: false, canManageOfficers: false, avatar: "CCO" }], incoming: [{ id: "sample-in-1", createdAt: "2026-12-01T12:00:01.268Z", fileNumber: "CCO/IN/2026/0075", title: "\t2026 GHANA STATISTICAL SERVICE REBASING SURVEY", senderOrRecipient: "GM|HR&A", date: "2026-12-01", category: "Correspondence", actionTaken: "Pending", status: "Pending", remarks: "" }, { id: "sample-in-2", createdAt: "2026-11-30T14:36:35.683Z", fileNumber: "CCO/IN/2026/0074", title: "SOCIAL MEDIA MANAGEMENT", senderOrRecipient: "H|Legal", date: "2026-11-30", category: "Correspondence", actionTaken: "Pending", status: "Pending", remarks: "" }, { id: "sample-in-3", createdAt: "2026-11-30T10:11:09.813Z", fileNumber: "CCO/IN/2026/0073", title: "SOCIAL MEDIA MANAGEMENT", senderOrRecipient: "", date: "2026-11-30", category: "Correspondence", actionTaken: "Brought through EMS", status: "Pending", remarks: "Kept as sample" }], outgoing: [{ id: "sample-out-1", createdAt: "2026-11-27T16:02:39.012Z", fileNumber: "CCO/OUT/2026/0135", title: "SOCIAL MEDIA MANAGEMENT", senderOrRecipient: "H|Comms", date: "2026-11-27", category: "Response Letter", actionTaken: "Dispatched", status: "Dispatched", remarks: "" }, { id: "sample-out-2", createdAt: "2026-11-27T16:01:30.316Z", fileNumber: "CCO/OUT/2026/0134", title: "Application for Ghana Post GPS API - SENDA Logistics", senderOrRecipient: "H\\LEGAL", date: "2026-11-27", category: "SLA", actionTaken: "signed by NPA\n", status: "Dispatched", remarks: "" }], audit: [{ id: "sample-audit-1", timestamp: "2026-12-01T12:00:01.268Z", action: "Created Incoming", details: "CCO/IN/2026/0075 by Alfred", officerName: "Alfred" }, { id: "sample-audit-2", timestamp: "2026-12-01T15:47:32.581Z", action: "Login", details: "Alfred logged in", officerName: "System" }, { id: "sample-audit-3", timestamp: "2026-11-27T16:02:39.012Z", action: "Created Outgoing", details: "CCO/OUT/2026/0135 by Alfred", officerName: "Alfred" }], categories: { incoming: ["Correspondence", "SLA"], outgoing: ["Response Letter", "SLA"], statuses: ["Pending", "Dispatched", "Filed"] }, version: "2.4.1", date: "2026-12-01T15:47:36.149Z" };
}
// Parse CCO/YYYY/NNNN and legacy CCO/IN/YYYY/NNNN / CCO/OUT/YYYY/NNNN — trailing number only, year-scoped.
function parseRef(docId: string): { year: string; num: number } | null { const m = String(docId || "").trim().match(/CCO\/(?:IN\/|OUT\/)?(\d{4})\/(\d+)\s*$/); if (!m) return null; return { year: m[1], num: parseInt(m[2], 10) }; }


async function seedSampleDocuments() {
  const parsed = parseBackup(buildSampleV2());
  for (const g of parsed.groups) {
    const docValue: DocValue = {
      docId: g.reference || uid("DOC"),
      title: (g.title || "Untitled").trim() || "Untitled",
      type: g.hasOutgoing && !g.hasIncoming ? "Outgoing" : "Incoming",
      originator: g.originator || HUB,
      category: g.category || "Correspondence",
      priority: g.priority || "Normal",
      dateCreated: g.dateCreated || new Date().toISOString().slice(0, 10),
      referenceNo: g.reference || "",
      notes: g.remarks || "",
      status: "Active",
      currentHolder: HUB,
    };
    const created = await api("records.create", { collection: "documents", value: docValue });
    const ev = g.events[0];
    if (!ev) continue;
    await api("records.create", {
      collection: "movements",
      value: {
        movementId: uid("MVT"),
        documentId: created.id,
        dateTime: ev.dateTime,
        date: (ev.dateTime || "").slice(0, 10),
        otherParty: ev.senderOrRecipient || "",
        from: ev.from,
        to: ev.to,
        actionTaken: ev.actionTaken || "Received and logged",
        handledBy: CLERK_NAME,
        statusAfterMove: ev.statusAfterMove || "Active",
        isCorrection: false,
        isDeletion: false,
        direction: ev.sourceType,
        senderOrRecipient: ev.senderOrRecipient || "",
        sourceFileNumber: g.reference,
      },
    });
  }
}

export default function App() {
  const [docs, setDocs] = useState<Rec<DocValue>[]>([]);
  const [moves, setMoves] = useState<Rec<MoveValue>[]>([]);
  const [migrationAudit, setMigrationAudit] = useState<Rec<MigrationAuditValue>[]>([]);
  const [cats, setCats] = useState<Rec<CatValue>[]>([]);
  const [locations, setLocations] = useState<Rec<LocValue>[]>([]);
  const [chips, setChips] = useState<Rec<ChipValue>[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "manage">("list");
  const [manageTab, setManageTab] = useState<"categories" | "locations" | "chips" | "settings" | "migration">("categories");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [fCat, setFCat] = useState("All");
  const [fPriority, setFPriority] = useState("All");
  const [fPri, setFPri] = useState("All");
  const [fStatus, setFStatus] = useState("All");
  const [showCreate, setShowCreate] = useState(false);
  const [showMoveForm, setShowMoveForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState("");
  const [preview, setPreview] = useState<ParsedBackup | null>(null);
  const [previewFileName, setPreviewFileName] = useState("");
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [duplicateChoices, setDuplicateChoices] = useState<Record<string, "skip" | "replace">>({});
  const [migrationMode, setMigrationMode] = useState<"safe" | "group">("safe");
  const [mergeChoices, setMergeChoices] = useState<Record<string, boolean>>({});
  const [replaceAll, setReplaceAll] = useState(false);
  const [replaceText, setReplaceText] = useState("");
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [showDownloadPrompt, setShowDownloadPrompt] = useState(false);
  const [downloadedBeforeImport, setDownloadedBeforeImport] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{ imported: number; merged: number; skipped: number; beforeV2: number; afterTotal: number; beforeDocs: number; auditImported: number; officersIgnored: number; categoriesAdded: number; duplicatesInFile: number } | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [fileInputKey, setFileInputKey] = useState(0);
  const [authenticated, setAuthenticated] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [storedPin, setStoredPin] = useState(DEFAULT_PIN);
  const [pinRecordId, setPinRecordId] = useState<string | null>(null);
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const headerRef = useRef<any>(null);
  const [stickyOffset, setStickyOffset] = useState(0);
  const [locFilter, setLocFilter] = useState<"All" | "In Office" | "With Counterparty">("All");
  const [listSort, setListSort] = useState<"latest" | "earliest">("latest");
  const [showFilters, setShowFilters] = useState(false);
  const detailsRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const measure = () => { const h = headerRef.current?.offsetHeight || 0; setStickyOffset(prev => prev === h ? prev : h); };
    measure();
    window.addEventListener("resize", measure);
    const ro = headerRef.current ? new ResizeObserver(measure) : null;
    if (headerRef.current && ro) ro.observe(headerRef.current);
    const t = setTimeout(measure, 300);
    return () => { window.removeEventListener("resize", measure); ro?.disconnect(); clearTimeout(t); };
  }, [authenticated, view]);
  const stickyTop = `calc(var(--safe-area-inset-top) + ${stickyOffset}px)`;

  const [form, setForm] = useState({ title: "", start: "received" as "received" | "created", otherParty: "", category: "Correspondence", priority: "Normal", dateCreated: new Date().toISOString().slice(0, 10), notes: "", firstAction: "" });
  const [mForm, setMForm] = useState({ otherParty: "", date: new Date().toISOString().slice(0, 10), actionTaken: "", remarks: "" });
  const [saveNewLocMove, setSaveNewLocMove] = useState(true);
  const [saveNewLocCreate, setSaveNewLocCreate] = useState(true);
  const [newCatName, setNewCatName] = useState(""); const [newCatColor, setNewCatColor] = useState(CAT_COLORS[0]);
  const [editingCatId, setEditingCatId] = useState<string | null>(null); const [editCatName, setEditCatName] = useState(""); const [editCatColor, setEditCatColor] = useState(CAT_COLORS[0]);
  const [deletingCatId, setDeletingCatId] = useState<string | null>(null); const [replacementCat, setReplacementCat] = useState("");
  const [newLocName, setNewLocName] = useState(""); const [editingLocId, setEditingLocId] = useState<string | null>(null); const [editLocName, setEditLocName] = useState(""); const [deletingLocId, setDeletingLocId] = useState<string | null>(null); const [replacementLoc, setReplacementLoc] = useState("");
  const [newChipText, setNewChipText] = useState(""); const [editingChipId, setEditingChipId] = useState<string | null>(null); const [editChipText, setEditChipText] = useState(""); const [deletingChipId, setDeletingChipId] = useState<string | null>(null);

  async function reloadRecords() {
    const [d, m, c, l, ch, p, ma] = await Promise.all([ api("records.list", { collection: "documents", limit: 100 }), api("records.list", { collection: "movements", limit: 100 }), api("records.list", { collection: "categories", limit: 100 }), api("records.list", { collection: "locations", limit: 100 }), api("records.list", { collection: "action_chips", limit: 100 }), api("records.list", { collection: "clerk_settings", limit: 100 }).catch(() => ({ records: [] })), api("records.list", { collection: "migration_audit", limit: 100 }).catch(() => ({ records: [] })) ]);
    setDocs(d.records || []); setMoves(m.records || []); setCats(c.records || []); setLocations(l.records || []); setChips(ch.records || []); setMigrationAudit(ma.records || []);
    const pinRecs: Rec<PinValue>[] = p.records || [];
    const pinRec = [...pinRecs].filter(r => r.value?.pin).sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at))[0];
    if (pinRec) { setStoredPin(String(pinRec.value.pin).trim()); setPinRecordId(pinRec.id); }
    return { docs: d.records || [], moves: m.records || [], cats: c.records || [], locations: l.records || [], chips: ch.records || [] };
  }
  async function runNewCleanup(current: { docs: Rec<DocValue>[]; moves: Rec<MoveValue>[]; locations: Rec<LocValue>[] }) {
    let changed = false;
    const corrected = new Map<string, MoveValue>();
    for (const rec of current.moves) { const fixed = correctedMovementValue(rec.value); if (fixed) corrected.set(rec.id, fixed); }
    for (const [id, fixed] of corrected) { await api("records.replace", { collection: "movements", id, value: fixed }); changed = true; }
    for (const rec of current.docs) { const fixedDoc = correctedDocumentValue(rec, current.moves, corrected); if (fixedDoc) { await api("records.replace", { collection: "documents", id: rec.id, value: fixedDoc }); changed = true; } }
    for (const loc of current.locations) { if (loc.value.name === "New") { await api("records.delete", { collection: "locations", id: loc.id }); changed = true; } }
    return changed;
  }
  const cleanupDoneRef = useRef(false);
  useEffect(() => { (async () => { try { const loaded = await reloadRecords(); setApiError(null); if (loaded.cats.length === 0) { for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) { await api("records.create", { collection: "categories", value: { name: DEFAULT_CATEGORIES[i], color: CAT_COLORS[i % CAT_COLORS.length], isDefault: true }, idempotency_key: uid("seed") }); } } if (loaded.locations.length === 0) { for (let i = 0; i < DEFAULT_LOCATIONS.length; i++) { await api("records.create", { collection: "locations", value: { name: DEFAULT_LOCATIONS[i], isDefault: true }, idempotency_key: uid("seed") }); } } if (loaded.chips.length === 0) { for (let i = 0; i < DEFAULT_CHIPS.length; i++) { await api("records.create", { collection: "action_chips", value: { text: DEFAULT_CHIPS[i], order: i, isDefault: true }, idempotency_key: uid("seed") }); } } let reloaded = loaded; if (loaded.cats.length === 0 || loaded.locations.length === 0 || loaded.chips.length === 0) reloaded = await reloadRecords(); if ((reloaded.docs || []).length === 0) { await seedSampleDocuments(); reloaded = await reloadRecords(); } if (!cleanupDoneRef.current) { cleanupDoneRef.current = true; try { const cleaned = await runNewCleanup(reloaded); if (cleaned) await reloadRecords(); } catch {} } } catch (e) { setApiError(e instanceof Error ? e.message : String(e)); } finally { setLoading(false); } })(); }, []);

  const categoryNames = useMemo(() => cats.map(c => c.value.name), [cats]);
  const categoryOptions = useMemo(() => cats.length === 0 ? DEFAULT_CATEGORIES : cats.map(c => c.value.name), [cats]);
  const locationNames = useMemo(() => locations.map(l => l.value.name), [locations]);
  const locationOptions = useMemo(() => locations.length === 0 ? DEFAULT_LOCATIONS : [...locations].filter(l => l.value.name !== "New").sort((a, b) => a.value.name.localeCompare(b.value.name)).map(l => l.value.name), [locations]);
  const sortedChips = useMemo(() => [...chips].sort((a, b) => (a.value.order ?? 0) - (b.value.order ?? 0) || a.created_at.localeCompare(b.created_at)), [chips]);
  const chipTexts = useMemo(() => sortedChips.map(c => c.value.text), [sortedChips]);
  useEffect(() => { if (categoryOptions.length && !categoryOptions.includes(form.category)) setForm(f => ({ ...f, category: categoryOptions[0] })); }, [categoryOptions.join("|")]);
  useEffect(() => { if (fCat !== "All" && cats.length && !categoryNames.includes(fCat)) setFCat("All"); }, [cats]);

  function nextRefForYear(year: string, list: Rec<DocValue>[]): string {
    let max = 0;
    for (const d of list) { const p = parseRef(d.value.docId); if (p && p.year === year) max = Math.max(max, p.num); const p2 = parseRef(d.value.referenceNo || ""); if (p2 && p2.year === year) max = Math.max(max, p2.num); }
    return `CCO/${year}/${String(max + 1).padStart(4, "0")}`;
  }
  const previewRef = useMemo(() => nextRefForYear((form.dateCreated || "2026").slice(0, 4), docs), [form.dateCreated, docs]);

  // Timeline order: assigned date ASC, tie-breaker createdAt ASC.
  const movesByDoc = useMemo(() => {
    const map = new Map<string, Rec<MoveValue>[]>();
    for (const m of moves) { const arr = map.get(m.value.documentId) || []; arr.push(m); map.set(m.value.documentId, arr); }
    for (const arr of map.values()) arr.sort((a, b) => (a.value.date || a.value.dateTime.slice(0, 10) || "").localeCompare(b.value.date || b.value.dateTime.slice(0, 10) || "") || a.created_at.localeCompare(b.created_at));
    return map;
  }, [moves]);

  const enriched = useMemo(() => docs.map(d => {
    const list = movesByDoc.get(d.id) || [];
    const last = list[list.length - 1];
    // Current Location derived from last leg: OUT -> recipient (last.to), IN / Created -> CCO Registry (last.to is Hub).
    const holder = last ? displayLeg(last.value, d.value.originator).to : HUB;
    const moveStamp = last
      ? `${last.value.date || last.value.dateTime.slice(0, 10) || ""} ${last.value.dateTime || ""} ${last.created_at}`
      : `${d.value.dateCreated || ""} ${d.created_at}`;
    return { rec: d, v: d.value, holder, lastDate: last ? (last.value.date || last.value.dateTime) : d.value.dateCreated, moveStamp, status: displayStatus(last ? last.value.statusAfterMove : d.value.status), count: list.length };
  }).sort((a, b) => b.moveStamp.localeCompare(a.moveStamp) || b.v.docId.localeCompare(a.v.docId)), [docs, movesByDoc]);

  const selected = enriched.find(e => e.rec.id === selectedId) || null;
  const selectedMoves = selected ? (movesByDoc.get(selected.rec.id) || []) : [];
  const isAtHub = !selected || selected.holder === HUB;
  const stats = useMemo(() => ({ total: enriched.length, active: enriched.filter(e => e.status === "Active").length, awaiting: enriched.filter(e => e.status === "Awaiting Action").length, closed: enriched.filter(e => e.status === "Closed").length, outstanding: enriched.filter(e => e.status !== "Closed").length }), [enriched]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = enriched.filter(e => {
      const atHub = e.holder === HUB;
      if (locFilter === "In Office" && !atHub) return false;
      if (locFilter === "With Counterparty" && atHub) return false;
      if (fCat !== "All" && e.v.category !== fCat) return false;
      if (fPriority !== "All" && (e.v.priority || "Normal") !== fPriority) return false;
      if (q && !`${e.v.docId} ${e.v.title} ${e.v.originator} ${e.holder} ${e.v.category} ${e.v.priority}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => listSort === "latest" ? b.moveStamp.localeCompare(a.moveStamp) || b.v.docId.localeCompare(a.v.docId) : a.moveStamp.localeCompare(b.moveStamp) || a.v.docId.localeCompare(b.v.docId));
  }, [enriched, search, locFilter, listSort, fCat, fPriority]);
  const inOfficeCount = useMemo(() => enriched.filter(e => e.holder === HUB).length, [enriched]);
  const withCounterpartyCount = useMemo(() => enriched.length - inOfficeCount, [enriched, inOfficeCount]);
  const recentMovements = useMemo(() => {
    const all = [...moves].sort((a, b) => (b.value.date || b.value.dateTime.slice(0, 10) || "").localeCompare(a.value.date || a.value.dateTime.slice(0, 10) || "") || (b.value.dateTime || "").localeCompare(a.value.dateTime || "") || b.created_at.localeCompare(a.created_at));
    const out: { rec: Rec<MoveValue>; from: string; to: string }[] = [];
    for (const m of all) {
      const leg = displayLeg(m.value);
      if (leg.from === HUB && leg.to === HUB) continue;
      out.push({ rec: m, from: leg.from, to: leg.to });
      if (out.length >= 5) break;
    }
    return out;
  }, [moves]);
  const visibleMoves = useMemo(() => {
    if (!selected) return [];
    return selectedMoves.filter(m => { const leg = displayLeg(m.value, selected.v.originator); return !(leg.from === HUB && leg.to === HUB); });
  }, [selectedMoves, selected]);

  const catCounts = useMemo(() => { const map = new Map<string, number>(); for (const e of enriched) map.set(e.v.category, (map.get(e.v.category) || 0) + 1); return map; }, [enriched]);
  const locCounts = useMemo(() => { const map = new Map<string, number>(); for (const m of moves) { if (m.value.from) map.set(m.value.from, (map.get(m.value.from) || 0) + 1); if (m.value.to) map.set(m.value.to, (map.get(m.value.to) || 0) + 1); } return map; }, [moves]);
  const chipCounts = useMemo(() => { const map = new Map<string, number>(); for (const c of sortedChips) { const needle = c.value.text.toLowerCase(); let n = 0; for (const m of moves) if ((m.value.actionTaken || "").toLowerCase().includes(needle)) n++; map.set(c.value.text, n); } return map; }, [moves, sortedChips]);

  // Keep movement form's Other Party in sync with the one-button direction.
  useEffect(() => {
    if (!selected) return;
    setMForm(f => ({ ...f, otherParty: isAtHub ? "" : selected.holder === "(Unknown recipient)" ? "(Unknown)" : selected.holder, date: new Date().toISOString().slice(0, 10) }));
    setShowMoveForm(false); setCorrecting(null); setConfirmDelete(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.rec.id, selected?.holder]);

  async function createRow(collection: string, value: any) { return api("records.create", { collection, value, idempotency_key: uid("key") }); }
  async function ensureLocations(names: string[]) { const existing = new Set(locationNames.map(n => n.toLowerCase())); for (const raw of names) { const name = raw.trim(); if (name === "New") continue; if (!name || existing.has(name.toLowerCase())) continue; await createRow("locations", { name, isDefault: false }); existing.add(name.toLowerCase()); } }
  function handleLogin(e?: { preventDefault?: () => void }) {
    e?.preventDefault?.();
    if (loading) return;
    const entered = pinInput.trim();
    const expected = String(storedPin || DEFAULT_PIN).trim();
    if (entered && entered === expected) {
      setAuthenticated(true);
      setPinError(null);
      setPinInput("");
    } else {
      setPinError(expected === DEFAULT_PIN ? "That PIN did not match. The starting PIN is 3333." : "That PIN did not match. 3333 only works until you change it.");
    }
  }
  function handleLogout() { setAuthenticated(false); setPinInput(""); setPinError(null); setView("list"); setSelectedId(null); setShowCreate(false); }
  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault(); setErrorMsg(null); setNotice(null);
    if (oldPin.trim() !== String(storedPin).trim()) { setErrorMsg("Old PIN did not match."); return; }
    if (newPin.length < 4) { setErrorMsg("New PIN must be at least 4 characters."); return; }
    if (newPin !== confirmPin) { setErrorMsg("New PIN and confirmation do not match."); return; }
    setBusy(true);
    try { if (pinRecordId) await api("records.replace", { collection: "clerk_settings", id: pinRecordId, value: { pin: newPin } }); else { const created = await createRow("clerk_settings", { pin: newPin }); setPinRecordId(created.id); } setStoredPin(newPin); setNotice("Clerk PIN changed. Use the new PIN next time you log in."); setOldPin(""); setNewPin(""); setConfirmPin(""); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  }

  async function handleCreateDoc(e: React.FormEvent) {
    e.preventDefault(); setErrorMsg(null); setNotice(null);
    const other = form.otherParty.trim();
    if (other === "New") { setErrorMsg(NEW_LOCATION_WARNING); return; }
    if (!form.title.trim()) { setErrorMsg("Title is required."); return; }
    if (form.start === "received" && !other) { setErrorMsg("Received from — enter the Other Party."); return; }
    setBusy(true);
    try {
      if (saveNewLocCreate && other) await ensureLocations([other]);
      const year = (form.dateCreated || "2026").slice(0, 4);
      const docId = nextRefForYear(year, docs);
      const originator = form.start === "received" ? other : HUB;
      const docValue: DocValue = { docId, title: form.title.trim(), type: form.start === "received" ? "Incoming" : "Internal", originator, category: form.category, priority: form.priority, dateCreated: form.dateCreated, referenceNo: docId, notes: form.notes.trim(), status: "Active", currentHolder: HUB, allReferences: [docId] };
      const createdDoc = await createRow("documents", docValue);
      if (form.start === "received") {
        const firstMove: MoveValue = { movementId: uid("MVT"), documentId: createdDoc.id, dateTime: new Date(form.dateCreated + "T09:00:00").toISOString(), date: form.dateCreated, otherParty: other, from: other, to: HUB, actionTaken: form.firstAction.trim() || "Received and logged", handledBy: CLERK_NAME, statusAfterMove: "Active", isCorrection: false, isDeletion: false, sourceFileNumber: docId, direction: "Incoming", senderOrRecipient: other };
        await createRow("movements", firstMove);
      } else {
        const marker: MoveValue = { movementId: uid("MVT"), documentId: createdDoc.id, dateTime: new Date(form.dateCreated + "T09:00:00").toISOString(), date: form.dateCreated, otherParty: "", from: HUB, to: HUB, actionTaken: form.firstAction.trim() || "Created at CCO Registry", handledBy: CLERK_NAME, statusAfterMove: "Active", isCorrection: false, isDeletion: false, isCreation: true, sourceFileNumber: docId, direction: "", senderOrRecipient: "" };
        await createRow("movements", marker);
      }
      await reloadRecords();
      setNotice(`${docId} created by ${CLERK_NAME}. Current Location: ${HUB}.`);
      setShowCreate(false);
      setForm({ title: "", start: "received", otherParty: "", category: categoryOptions[0] || "Correspondence", priority: "Normal", dateCreated: new Date().toISOString().slice(0, 10), notes: "", firstAction: "" });
      setSelectedId(createdDoc.id); setView("list");
    } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); try { await reloadRecords(); } catch {} } finally { setBusy(false); }
  }

  async function handleAddMovement(e: React.FormEvent) {
    e.preventDefault(); if (!selected) return; setErrorMsg(null); setNotice(null);
    const otherParty = mForm.otherParty.trim();
    if (otherParty === "New") { setErrorMsg(NEW_LOCATION_WARNING); return; }
    if (!otherParty) { setErrorMsg(isAtHub ? "Enter where this document is going (To)." : "Enter where it is coming from (From)."); return; }
    if (!mForm.actionTaken.trim()) { setErrorMsg("Action taken is required."); return; }
    setBusy(true);
    try {
      const mvDate = mForm.date || new Date().toISOString().slice(0, 10);
      const hub = isAtHub ? { from: HUB, to: otherParty, direction: "Outgoing", statusAfterMove: "With Holder" } : { from: otherParty, to: HUB, direction: "Incoming", statusAfterMove: "Active" };
      if (saveNewLocMove) await ensureLocations([otherParty].filter(n => n && n !== HUB));
      const mv: MoveValue = { movementId: uid("MVT"), documentId: selected.rec.id, dateTime: new Date(mvDate + "T09:00:00").toISOString(), date: mvDate, otherParty, from: hub.from, to: hub.to, actionTaken: mForm.actionTaken.trim(), handledBy: CLERK_NAME, statusAfterMove: hub.statusAfterMove, isCorrection: false, isDeletion: false, sourceFileNumber: selected.v.referenceNo || undefined, direction: hub.direction, senderOrRecipient: otherParty, remarks: mForm.remarks.trim() || undefined };
      await createRow("movements", mv);
      await api("records.replace", { collection: "documents", id: selected.rec.id, value: { ...selected.v, status: mv.statusAfterMove, currentHolder: mv.to } });
      await reloadRecords();
      setNotice(`Movement recorded by ${CLERK_NAME}: ${mv.from} → ${mv.to}. Current Location is now ${mv.to}.`);
      setShowMoveForm(false);
      setMForm({ otherParty: hub.to === HUB ? "" : hub.to === "(Unknown recipient)" ? "(Unknown)" : hub.to, date: new Date().toISOString().slice(0, 10), actionTaken: "", remarks: "" });
    } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  }

  async function handleCorrection(m: Rec<MoveValue>) {
    if (!selected || !correctionText.trim()) { setErrorMsg("Enter the corrected action for this movement."); return; }
    setBusy(true);
    try { const leg = displayLeg(m.value, selected.v.originator); const mv: MoveValue = { movementId: uid("MVT"), documentId: selected.rec.id, dateTime: new Date().toISOString(), date: new Date().toISOString().slice(0, 10), from: leg.from, to: leg.to, actionTaken: `Correction to ${m.value.movementId}: ${correctionText.trim()}`, handledBy: CLERK_NAME, statusAfterMove: m.value.statusAfterMove, isCorrection: true, isDeletion: false, correctedMovementId: m.value.movementId, sourceFileNumber: m.value.sourceFileNumber || selected.v.referenceNo || undefined, direction: m.value.direction, senderOrRecipient: m.value.senderOrRecipient, isCreation: m.value.isCreation }; await createRow("movements", mv); await reloadRecords(); setNotice("Correction event added by Registry Clerk. The original movement was not overwritten."); setCorrecting(null); setCorrectionText(""); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  }
  async function handleDeleteMovement(m: Rec<MoveValue>) {
    if (!selected) return; setBusy(true);
    try { await api("records.delete", { collection: "movements", id: m.id }); const legDel = displayLeg(m.value, selected.v.originator); const del: MoveValue = { movementId: uid("MVT"), documentId: selected.rec.id, dateTime: new Date().toISOString(), date: new Date().toISOString().slice(0, 10), from: legDel.to, to: selected.holder, actionTaken: `Deletion event: movement ${m.value.movementId} (${legDel.from} → ${legDel.to}) was deleted from the timeline. Original entry removed; this audit entry remains.`, handledBy: CLERK_NAME, statusAfterMove: selected.status, isCorrection: false, isDeletion: true, direction: legDel.direction || undefined, senderOrRecipient: m.value.senderOrRecipient }; await createRow("movements", del); await reloadRecords(); setNotice("Movement deleted and a deletion event was logged."); setConfirmDelete(null); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  }

  async function handleAddCategory(e: React.FormEvent) { e.preventDefault(); const name = newCatName.trim(); if (!name) { setErrorMsg("Category name is required."); return; } if (categoryNames.some(n => n.toLowerCase() === name.toLowerCase())) { setErrorMsg(`"${name}" already exists.`); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { await createRow("categories", { name, color: newCatColor, isDefault: false }); await reloadRecords(); setNotice(`Category "${name}" added.`); setNewCatName(""); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function handleRenameCategory(cat: Rec<CatValue>) { const newName = editCatName.trim(); if (!newName) { setErrorMsg("New name is required."); return; } if (newName.toLowerCase() === cat.value.name.toLowerCase() && editCatColor === cat.value.color) { setEditingCatId(null); return; } if (categoryNames.some(n => n.toLowerCase() === newName.toLowerCase() && n !== cat.value.name)) { setErrorMsg(`"${newName}" already exists. Choose a different name.`); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { const oldName = cat.value.name; await api("records.replace", { collection: "categories", id: cat.id, value: { ...cat.value, name: newName, color: editCatColor } }); const affected = docs.filter(d => d.value.category === oldName); for (const d of affected) await api("records.replace", { collection: "documents", id: d.id, value: { ...d.value, category: newName } }); await reloadRecords(); setNotice(affected.length ? `Renamed "${oldName}" to "${newName}". ${affected.length} document${affected.length === 1 ? "" : "s"} updated.` : `Renamed "${oldName}" to "${newName}".`); setEditingCatId(null); if (fCat === oldName) setFCat(newName); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); try { await reloadRecords(); } catch {} } finally { setBusy(false); } }
  async function handleDeleteCategory(cat: Rec<CatValue>) { const count = catCounts.get(cat.value.name) || 0; if (count > 0 && !replacementCat) { setErrorMsg(`Cannot delete "${cat.value.name}" — ${count} document${count === 1 ? "" : "s"} use it. Choose a replacement category to move them to.`); return; } if (count > 0 && replacementCat === cat.value.name) { setErrorMsg("Replacement must be a different category."); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { if (count > 0) { const affected = docs.filter(d => d.value.category === cat.value.name); for (const d of affected) await api("records.replace", { collection: "documents", id: d.id, value: { ...d.value, category: replacementCat } }); if (fCat === cat.value.name) setFCat(replacementCat); } await api("records.delete", { collection: "categories", id: cat.id }); await reloadRecords(); setNotice(count > 0 ? `Deleted "${cat.value.name}". ${count} document${count === 1 ? "" : "s"} moved to "${replacementCat}".` : `Deleted "${cat.value.name}".`); setDeletingCatId(null); setReplacementCat(""); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); try { await reloadRecords(); } catch {} } finally { setBusy(false); } }
  async function handleRestoreDefaults() { setBusy(true); setErrorMsg(null); setNotice(null); try { const existingLower = new Set(categoryNames.map(n => n.toLowerCase())); let added = 0; for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) { const name = DEFAULT_CATEGORIES[i]; if (!existingLower.has(name.toLowerCase())) { await createRow("categories", { name, color: CAT_COLORS[i % CAT_COLORS.length], isDefault: true }); added++; } } await reloadRecords(); setNotice(added ? `Restored ${added} default categor${added === 1 ? "y" : "ies"}. Custom categories kept.` : "All default categories already present. Custom categories kept."); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function handleAddLocation(e: React.FormEvent) { e.preventDefault(); const name = newLocName.trim(); if (name === "New") { setErrorMsg(NEW_LOCATION_WARNING); return; } if (!name) { setErrorMsg("Person / location name is required."); return; } if (locationNames.some(n => n.toLowerCase() === name.toLowerCase())) { setErrorMsg(`"${name}" already exists.`); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { await createRow("locations", { name, isDefault: false }); await reloadRecords(); setNotice(`Person / location "${name}" added.`); setNewLocName(""); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function handleRenameLocation(loc: Rec<LocValue>) { const newName = editLocName.trim(); if (newName === "New") { setErrorMsg(NEW_LOCATION_WARNING); return; } if (!newName) { setErrorMsg("New person / location name is required."); return; } if (newName.toLowerCase() === loc.value.name.toLowerCase()) { setEditingLocId(null); return; } if (locationNames.some(n => n.toLowerCase() === newName.toLowerCase() && n !== loc.value.name)) { setErrorMsg(`"${newName}" already exists. Choose a different name.`); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { const oldName = loc.value.name; await api("records.replace", { collection: "locations", id: loc.id, value: { ...loc.value, name: newName } }); const affectedMoves = moves.filter(m => m.value.from === oldName || m.value.to === oldName); for (const m of affectedMoves) await api("records.replace", { collection: "movements", id: m.id, value: { ...m.value, from: m.value.from === oldName ? newName : m.value.from, to: m.value.to === oldName ? newName : m.value.to } }); const affectedDocs = docs.filter(d => d.value.currentHolder === oldName || d.value.originator === oldName); for (const d of affectedDocs) await api("records.replace", { collection: "documents", id: d.id, value: { ...d.value, currentHolder: d.value.currentHolder === oldName ? newName : d.value.currentHolder, originator: d.value.originator === oldName ? newName : d.value.originator } }); await reloadRecords(); setNotice(`Renamed "${oldName}" to "${newName}". ${affectedMoves.length} movement${affectedMoves.length === 1 ? "" : "s"} and ${affectedDocs.length} document${affectedDocs.length === 1 ? "" : "s"} updated. History kept — no entries were duplicated or deleted.`); setEditingLocId(null); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); try { await reloadRecords(); } catch {} } finally { setBusy(false); } }
  async function handleDeleteLocation(loc: Rec<LocValue>) { const count = locCounts.get(loc.value.name) || 0; if (count > 0 && !replacementLoc) { setErrorMsg(`Cannot delete "${loc.value.name}" — ${count} movement reference${count === 1 ? "" : "s"} use it as From or To. Choose a replacement to remap them to.`); return; } if (count > 0 && replacementLoc === loc.value.name) { setErrorMsg("Replacement must be a different person / location."); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { if (count > 0) { const affectedMoves = moves.filter(m => m.value.from === loc.value.name || m.value.to === loc.value.name); for (const m of affectedMoves) await api("records.replace", { collection: "movements", id: m.id, value: { ...m.value, from: m.value.from === loc.value.name ? replacementLoc : m.value.from, to: m.value.to === loc.value.name ? replacementLoc : m.value.to } }); const affectedDocs = docs.filter(d => d.value.currentHolder === loc.value.name || d.value.originator === loc.value.name); for (const d of affectedDocs) await api("records.replace", { collection: "documents", id: d.id, value: { ...d.value, currentHolder: d.value.currentHolder === loc.value.name ? replacementLoc : d.value.currentHolder, originator: d.value.originator === loc.value.name ? replacementLoc : d.value.originator } }); } await api("records.delete", { collection: "locations", id: loc.id }); await reloadRecords(); setNotice(count > 0 ? `Deleted "${loc.value.name}". ${count} movement reference${count === 1 ? "" : "s"} remapped to "${replacementLoc}". Nothing was orphaned.` : `Deleted "${loc.value.name}".`); setDeletingLocId(null); setReplacementLoc(""); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); try { await reloadRecords(); } catch {} } finally { setBusy(false); } }
  async function handleRestoreDefaultLocations() { setBusy(true); setErrorMsg(null); setNotice(null); try { const existingLower = new Set(locationNames.map(n => n.toLowerCase())); let added = 0; for (const name of DEFAULT_LOCATIONS) { if (!existingLower.has(name.toLowerCase())) { await createRow("locations", { name, isDefault: true }); added++; } } await reloadRecords(); setNotice(added ? `Restored ${added} default person / location${added === 1 ? "" : "s"}. Custom entries kept.` : "All default people / locations already present. Custom entries kept."); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function handleAddChip(e: React.FormEvent) { e.preventDefault(); const text = newChipText.trim(); if (!text) { setErrorMsg("Chip text is required."); return; } if (chipTexts.some(t => t.toLowerCase() === text.toLowerCase())) { setErrorMsg(`"${text}" already exists.`); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { const order = chips.length ? Math.max(...chips.map(c => c.value.order ?? 0)) + 1 : 0; await createRow("action_chips", { text, order, isDefault: false }); await reloadRecords(); setNotice(`Quick chip "${text}" added.`); setNewChipText(""); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function handleRenameChip(chip: Rec<ChipValue>) { const newText = editChipText.trim(); if (!newText) { setErrorMsg("New chip text is required."); return; } if (newText.toLowerCase() === chip.value.text.toLowerCase()) { setEditingChipId(null); return; } if (chipTexts.some(t => t.toLowerCase() === newText.toLowerCase() && t !== chip.value.text)) { setErrorMsg(`"${newText}" already exists.`); return; } setBusy(true); setErrorMsg(null); setNotice(null); try { await api("records.replace", { collection: "action_chips", id: chip.id, value: { ...chip.value, text: newText } }); await reloadRecords(); setNotice(`Renamed chip to "${newText}". Past movement text was not rewritten — only future chips use the new label.`); setEditingChipId(null); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function handleDeleteChip(chip: Rec<ChipValue>) { setBusy(true); setErrorMsg(null); setNotice(null); try { await api("records.delete", { collection: "action_chips", id: chip.id }); await reloadRecords(); setNotice(`Removed chip "${chip.value.text}" from future suggestions. Past movements were not changed.`); setDeletingChipId(null); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function moveChip(chip: Rec<ChipValue>, dir: -1 | 1) { const idx = sortedChips.findIndex(c => c.id === chip.id); const target = idx + dir; if (idx < 0 || target < 0 || target >= sortedChips.length) return; const reordered = [...sortedChips]; const [item] = reordered.splice(idx, 1); reordered.splice(target, 0, item); setBusy(true); setErrorMsg(null); setNotice(null); try { for (let i = 0; i < reordered.length; i++) { if (reordered[i].value.order !== i) await api("records.replace", { collection: "action_chips", id: reordered[i].id, value: { ...reordered[i].value, order: i } }); } await reloadRecords(); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }
  async function handleRestoreDefaultChips() { setBusy(true); setErrorMsg(null); setNotice(null); try { const existingLower = new Set(chipTexts.map(t => t.toLowerCase())); let order = chips.length ? Math.max(...chips.map(c => c.value.order ?? 0)) + 1 : 0; let added = 0; for (const text of DEFAULT_CHIPS) { if (!existingLower.has(text.toLowerCase())) { await createRow("action_chips", { text, order: order++, isDefault: true }); added++; } } await reloadRecords(); setNotice(added ? `Restored ${added} default chip${added === 1 ? "" : "s"}. Custom chips kept.` : "All default chips already present. Custom chips kept."); } catch (err) { setErrorMsg(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); } }

  function downloadJsonFile(filename: string, data: any) { const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function handleExportV3() { const backup = { format: "cco-v3", version: "3.0", exportedAt: new Date().toISOString(), counts: { documents: docs.length, movements: moves.length, categories: cats.length, locations: locations.length, chips: chips.length, migrationAudit: migrationAudit.length }, documents: docs.map(d => ({ id: d.id, docId: d.value.docId, title: d.value.title, type: d.value.type, originator: d.value.originator, category: d.value.category, priority: d.value.priority, dateCreated: d.value.dateCreated, referenceNo: d.value.referenceNo, notes: d.value.notes, status: d.value.status, currentHolder: d.value.currentHolder, allReferences: d.value.allReferences })), movements: moves.map(m => ({ id: m.id, movementId: m.value.movementId, documentId: m.value.documentId, dateTime: m.value.dateTime, date: m.value.date, otherParty: m.value.otherParty, from: m.value.from, to: m.value.to, actionTaken: m.value.actionTaken, handledBy: m.value.handledBy, statusAfterMove: m.value.statusAfterMove, isCorrection: m.value.isCorrection, isDeletion: m.value.isDeletion, correctedMovementId: m.value.correctedMovementId, sourceFileNumber: m.value.sourceFileNumber, direction: m.value.direction, remarks: m.value.remarks, senderOrRecipient: m.value.senderOrRecipient, sentTo: m.value.sentTo, purpose: m.value.purpose, expectedReturn: m.value.expectedReturn, returnedFrom: m.value.returnedFrom, previousHolderUnknown: m.value.previousHolderUnknown, circulationNotes: m.value.circulationNotes, isCreation: m.value.isCreation, documentDocId: docs.find(dd => dd.id === m.value.documentId)?.value.docId || "" })), categories: cats.map(c => c.value), locations: locations.map(l => l.value), chips: chips.map(c => c.value), migrationAudit: migrationAudit.map(a => a.value) }; downloadJsonFile(`cco-v3-backup-${new Date().toISOString().slice(0, 10)}.json`, backup); setDownloadedBeforeImport(true); setNotice("Current v3 backup downloaded. Keep this file before importing."); }
  function handleSampleV2() { const sample = buildSampleV2(); setPreview(parseBackup(sample)); setPreviewFileName("sample-v2-backup.json"); setPreviewError(null); setImportResult(null); setImportError(null); setDuplicateChoices({}); setMergeChoices({}); setMigrationMode("safe"); setReplaceAll(false); setShowDownloadPrompt(false); setShowReplaceModal(false); downloadJsonFile("sample-v2-backup.json", sample); setNotice("Sample v2 file (2.4.1) downloaded and loaded below as a preview. 5 records -> 5 documents, no merges, reference numbers unchanged."); }
  function handleBackupFile(e: React.ChangeEvent<HTMLInputElement>) { const file = e.target.files?.[0]; if (!file) return; setPreviewError(null); setImportResult(null); setImportError(null); setDuplicateChoices({}); setDownloadedBeforeImport(false); setShowDownloadPrompt(false); const reader = new FileReader(); reader.onload = () => { try { const parsed = JSON.parse(String(reader.result || "")); const p = parseBackup(parsed); if (p.groups.length === 0) { setPreview(null); setPreviewError("No documents found in this file. Expected a v2 backup (incoming / outgoing) or a v3 backup (documents + movements)."); return; } setPreview(p); setPreviewFileName(file.name); setMergeChoices({}); setMigrationMode("safe"); } catch (err) { setPreview(null); setPreviewError(err instanceof Error ? err.message : "This file is not valid JSON. Choose a JSON backup file."); } }; reader.onerror = () => setPreviewError("Could not read this file. Try again."); reader.readAsText(file); }
  function findExistingForGroup(g: PreviewGroup) { const fileNumber = g.fileNumber || g.reference; if (!fileNumber) return null; return docs.find(d => d.value.referenceNo === fileNumber || d.value.docId === fileNumber) || null; }
  const duplicateGroups = preview ? preview.groups.filter(g => !!findExistingForGroup(g)) : [];
  const titleGroups = preview && preview.format === "v2" ? buildTitleGroups(preview.groups) : [];
  const mergedSelectedGroups = migrationMode === "group" ? titleGroups.filter(g => !!mergeChoices[g.key]) : [];
  const mergedSelectedInstances = mergedSelectedGroups.reduce((n, g) => n + g.count, 0);
  const documentsAfterMerge = preview && preview.format === "v2" ? preview.groups.length - mergedSelectedInstances + mergedSelectedGroups.length : (preview ? preview.groups.length : 0);
  const keptSeparateCount = preview && preview.format === "v2" ? preview.groups.length - mergedSelectedInstances : 0;

  async function doImport() {
    if (!preview) return; setImportBusy(true); setImportError(null); setImportResult(null);
    let imported = 0; let merged = 0; let skipped = 0; let auditImported = 0; const beforeDocs = docs.length;
    try {
      if (replaceAll) { for (const m of [...moves]) await api("records.delete", { collection: "movements", id: m.id }); for (const d of [...docs]) await api("records.delete", { collection: "documents", id: d.id }); for (const a of [...migrationAudit]) await api("records.delete", { collection: "migration_audit", id: a.id }); if (preview.format === "v3") { for (const c of [...cats]) await api("records.delete", { collection: "categories", id: c.id }); for (const l of [...locations]) await api("records.delete", { collection: "locations", id: l.id }); for (const c of [...chips]) await api("records.delete", { collection: "action_chips", id: c.id }); } }
      const existingCatNames = replaceAll ? [] : [...categoryNames]; let categoriesAdded = 0;
      for (let i = 0; i < preview.categories.length; i++) { const name = preview.categories[i]; if (!existingCatNames.some(n => n.toLowerCase() === name.toLowerCase())) { await createRow("categories", { name, color: CAT_COLORS[i % CAT_COLORS.length], isDefault: false }); existingCatNames.push(name); categoriesAdded++; } }
      const existingLocNames = replaceAll ? [] : locationNames; for (const name of preview.locations) { if (name === "New") continue; if (!existingLocNames.some(n => n.toLowerCase() === name.toLowerCase())) { await createRow("locations", { name, isDefault: false }); existingLocNames.push(name); } }
      const existingChipTexts = replaceAll ? [] : chipTexts; let chipOrder = replaceAll ? 0 : (chips.length ? Math.max(...chips.map(c => c.value.order ?? 0)) + 1 : 0); for (const text of preview.chips) { if (!existingChipTexts.some(t => t.toLowerCase() === text.toLowerCase())) { await createRow("action_chips", { text, order: chipOrder++, isDefault: false }); existingChipTexts.push(text); } }
      let maxNum = 0; if (!replaceAll) { for (const d of docs) { const p = parseRef(d.value.docId); if (p) maxNum = Math.max(maxNum, p.num); } }
      const useGroupMode = preview.format === "v2" && migrationMode === "group"; const mergedKeys = new Set(useGroupMode ? mergedSelectedGroups.map(g => g.key) : []); const handledKeys = new Set<string>();
      type ImportUnit = { kind: "single"; group: PreviewGroup } | { kind: "merged"; group: TitleGroup };
      const units: ImportUnit[] = []; if (useGroupMode) { for (const tg of titleGroups) { if (mergedKeys.has(tg.key)) { units.push({ kind: "merged", group: tg }); tg.instances.forEach(g => handledKeys.add(g.key)); } } } for (const g of preview.groups) { if (!handledKeys.has(g.key)) units.push({ kind: "single", group: g }); }
      for (const unit of units) {
        if (unit.kind === "single") {
          const g = unit.group; const existing = replaceAll ? null : findExistingForGroup(g);
          if (existing && (duplicateChoices[g.key] || "skip") === "skip") { skipped++; continue; }
          if (existing) { for (const m of moves.filter(mm => mm.value.documentId === existing.id)) await api("records.delete", { collection: "movements", id: m.id }); await api("records.delete", { collection: "documents", id: existing.id }); }
          let docId = ""; if (preview.format === "v2" && g.fileNumber) docId = g.fileNumber; else if (preview.format === "v3" && g.originalDocId) docId = g.originalDocId; else { maxNum++; const year = (g.dateCreated || new Date().toISOString()).slice(0, 4) || "2026"; docId = `CCO/${year}/${String(maxNum).padStart(4, "0")}`; }
          const sortedEvents = [...g.events].sort((a, b) => a.dateTime.localeCompare(b.dateTime) || (a.createdAt || "").localeCompare(b.createdAt || "")); const first = sortedEvents[0]; const last = sortedEvents[sortedEvents.length - 1] || first;
          const docValue: DocValue = { docId, title: (g.title || "Untitled document").trim(), type: (first?.sourceType === "Outgoing" ? "Outgoing" : "Incoming") as DocValue["type"], originator: g.originator || first?.senderOrRecipient || "", category: g.category || "Correspondence", priority: g.priority || "Normal", dateCreated: g.dateCreated || normDateOnly(first?.dateTime || ""), referenceNo: g.reference, notes: g.remarks || "", status: last?.statusAfterMove || "Active", currentHolder: last?.to || g.initialRecipient || "", allReferences: g.reference ? [g.reference] : [] };
          const createdDoc = await createRow("documents", docValue);
          for (const ev of sortedEvents) { await createRow("movements", { movementId: uid("MVT"), documentId: createdDoc.id, dateTime: ev.dateTime, date: g.dateCreated || normDateOnly(ev.dateTime), otherParty: g.originator, from: ev.from, to: ev.to, senderOrRecipient: g.originator, actionTaken: ev.actionTaken, handledBy: ev.handledBy || CLERK_NAME, statusAfterMove: ev.statusAfterMove, isCorrection: false, isDeletion: false, sourceFileNumber: g.fileNumber || g.reference, direction: g.direction || ev.sourceType || "", remarks: g.remarks || "" }); }
          imported++; if (preview.format === "v2" && g.isPair) merged++;
        } else {
          const tg = unit.group; const toImport: PreviewGroup[] = [];
          for (const inst of tg.instances) { const ex = replaceAll ? null : findExistingForGroup(inst); if (ex && (duplicateChoices[inst.key] || "skip") === "skip") { skipped++; continue; } if (ex) { for (const m of moves.filter(mm => mm.value.documentId === ex.id)) await api("records.delete", { collection: "movements", id: m.id }); await api("records.delete", { collection: "documents", id: ex.id }); } toImport.push(inst); }
          if (toImport.length === 0) continue;
          const sorted = [...toImport].sort((a, b) => (a.dateCreated || "").localeCompare(b.dateCreated || "") || (a.events[0]?.createdAt || "").localeCompare(b.events[0]?.createdAt || "")); const firstInst = sorted[0]; const lastInst = sorted[sorted.length - 1];
          const catCountMap = new Map<string, number>(); sorted.forEach(inst => catCountMap.set(inst.category || "Correspondence", (catCountMap.get(inst.category || "Correspondence") || 0) + 1)); let bestCat = firstInst.category || "Correspondence"; let bestN = 0; catCountMap.forEach((n, c) => { if (n > bestN) { bestN = n; bestCat = c; } });
          const longestTitle = [...sorted].sort((a, b) => (b.title || "").trim().length - (a.title || "").trim().length)[0].title.trim() || "Untitled document"; let mergedDocId = firstInst.fileNumber || firstInst.reference; if (!mergedDocId) { maxNum++; const year = (firstInst.dateCreated || new Date().toISOString()).slice(0, 4) || "2026"; mergedDocId = `CCO/${year}/${String(maxNum).padStart(4, "0")}`; }
          const docValue: DocValue = { docId: mergedDocId, title: longestTitle, type: (firstInst.events[0]?.sourceType === "Outgoing" ? "Outgoing" : "Incoming") as DocValue["type"], originator: firstInst.originator || firstInst.events[0]?.senderOrRecipient || "", category: bestCat, priority: firstInst.priority || "Normal", dateCreated: firstInst.dateCreated || normDateOnly(firstInst.events[0]?.dateTime || ""), referenceNo: firstInst.fileNumber || firstInst.reference, notes: firstInst.remarks || "", status: lastInst.events[lastInst.events.length - 1]?.statusAfterMove || lastInst.events[0]?.statusAfterMove || "Active", currentHolder: lastInst.events[lastInst.events.length - 1]?.to || lastInst.events[0]?.to || "", allReferences: sorted.map(inst => inst.fileNumber || inst.reference).filter(Boolean) };
          const createdDoc = await createRow("documents", docValue);
          for (const inst of sorted) { const ev = inst.events[0]; if (!ev) continue; await createRow("movements", { movementId: uid("MVT"), documentId: createdDoc.id, dateTime: ev?.dateTime || toISOFrom(inst.dateCreated || ""), date: inst.dateCreated || normDateOnly(ev?.dateTime || ""), otherParty: inst.originator, from: ev?.from || resolveFromTo(inst.direction || "", inst.originator).from, to: ev?.to || resolveFromTo(inst.direction || "", inst.originator).to, senderOrRecipient: inst.originator, actionTaken: ev?.actionTaken || "", handledBy: ev?.handledBy || CLERK_NAME, statusAfterMove: ev?.statusAfterMove || "Active", isCorrection: false, isDeletion: false, sourceFileNumber: inst.fileNumber || inst.reference, direction: inst.direction || ev?.sourceType || "", remarks: inst.remarks || "" }); }
          imported++; merged++;
        }
      }
      const existingAuditIds = new Set(migrationAudit.map(a => a.value.originalId)); const allFileNumbers = [...new Set([...preview.groups.map(g => g.fileNumber || g.reference).filter(Boolean), ...docs.map(d => d.value.referenceNo).filter(Boolean)])];
      for (const a of preview.audit || []) { const key = a.id || `${a.timestamp}-${a.action}-${a.details}`; if (existingAuditIds.has(key) || existingAuditIds.has(a.id)) continue; const matched = allFileNumbers.find(fn => fn && a.details.includes(fn)) || ""; await createRow("migration_audit", { originalId: key, timestamp: a.timestamp, action: a.action, details: a.details, officerName: a.officerName, fileNumber: matched, source: preview.format === "v2" ? "v2.4.1" : "v3" }); existingAuditIds.add(key); auditImported++; }
      await reloadRecords();
      const afterList: any = await api("records.list", { collection: "documents", limit: 100 }).catch(() => ({ records: [] })); const afterTotal = (afterList.records || []).length;
      setImportResult({ imported, merged, skipped, beforeV2: preview.totalOld, afterTotal, beforeDocs, auditImported, officersIgnored: preview.officersIgnored || 0, categoriesAdded, duplicatesInFile: preview.duplicatesInFile || 0 });
      setNotice(`Import complete: ${imported} document${imported === 1 ? "" : "s"} imported, ${skipped} duplicate${skipped === 1 ? "" : "s"} skipped (already imported), Duplicate in file - skipped ${preview.duplicatesInFile || 0}, ${auditImported} audit entr${auditImported === 1 ? "y" : "ies"} preserved. Officers ignored: ${preview.officersIgnored || 0}.`);
      setShowReplaceModal(false); setShowDownloadPrompt(false); setReplaceText("");
    } catch (err) { setImportError(err instanceof Error ? err.message : String(err)); try { await reloadRecords(); } catch {} } finally { setImportBusy(false); }
  }
  function handleImportClick() { if (!preview) { setImportError("Choose a backup file or try the sample first."); return; } setImportError(null); if (docs.length > 0 && !downloadedBeforeImport && !showDownloadPrompt) { setShowDownloadPrompt(true); return; } if (replaceAll) { setShowReplaceModal(true); return; } void doImport(); }
  const goHome = () => { setView("list"); setSelectedId(null); setShowCreate(false); setShowMoveForm(false); };
  useEffect(() => { if (!authenticated) return; const onKey = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (showCreate) { e.preventDefault(); setShowCreate(false); } }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [authenticated, showCreate]);
  const heading = view === "manage" ? "Manage lists" : "Register";

  return (
    <div data-safe-area-inset-root style={{ boxSizing: "border-box", paddingTop: "var(--safe-area-inset-top)", height: "auto", minHeight: "100vh", display: "block", overflow: "visible", background: "#FFFFFF" }} className="overflow-x-clip">
      {!authenticated ? (
        <>
          <header className="border-b border-[#0F2340] bg-[#0F2340]">
            <div className="bg-[#0F2340]"><div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6"><p className="text-[22px] font-extrabold tracking-tight text-white">GHANA <span className="text-[#FCD116]">POST</span></p><p className="text-[clamp(1.5rem,4vw,2rem)] font-extrabold leading-tight text-white">CCO File Register</p><p className="mt-1 text-sm font-semibold text-[#FCD116]">Registry Clerk · v3.0</p></div><div className="h-[3px] bg-[#FCD116]" /></div>
          </header>
          <main className="mx-auto w-full max-w-[520px] px-4 py-10 sm:px-6">
            <div className="card p-5 sm:p-7">
              <div className="flex h-12 w-12 items-center justify-center rounded-[6px] bg-[var(--navy)] text-white"><Lock className="h-6 w-6" /></div>
              <h1 className="mt-4 text-[clamp(1.4rem,4vw,1.9rem)] font-extrabold leading-tight text-[var(--ink)] [overflow-wrap:anywhere]">Registry Clerk — Enter Clerk PIN to continue</h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">Single Entry Officer: Registry Clerk. Only the Registry Clerk creates documents and records movements. Other people appear as holders in the flow, they do not log in.</p>
              {apiError && <p className="mt-3 rounded-[6px] bg-amber-50 p-3 text-sm text-amber-900">Records service is unavailable right now. The demo PIN still works for this session.</p>}
              <p className="mt-2 text-sm text-[var(--muted)]">{storedPin === DEFAULT_PIN ? <>Starting PIN is <span className="mono font-semibold text-[var(--ink)]">3333</span> until you change it. </> : <>Use the PIN saved in Settings. 3333 no longer works. </>}Records stay in this browser.</p><form onSubmit={handleLogin} className="mt-5 space-y-3"><div><label className="label" htmlFor="clerk-pin">Clerk PIN</label><input id="clerk-pin" type="password" inputMode="numeric" autoComplete="current-password" className="field" value={pinInput} onChange={e => setPinInput(e.target.value)} placeholder="Enter Clerk PIN" autoFocus disabled={loading} /></div>{pinError && <p className="rounded-[6px] bg-[var(--red-bg)] p-3 text-sm font-medium text-[var(--red)]">{pinError}</p>}<button type="button" onClick={() => handleLogin()} disabled={loading} className="btn-primary w-full px-4 py-3 text-sm">{loading ? "Checking saved PIN…" : "Continue as Registry Clerk"}</button></form>
              <p className="mt-4 text-xs text-[var(--muted)]">{storedPin === DEFAULT_PIN ? "Starting PIN: 3333. Change it after login in Manage Lists → Settings." : "3333 is no longer accepted. Log in with the PIN you saved."}</p>
            </div>
          </main>
        </>
      ) : (
        <>
          <header ref={headerRef} data-safe-area-sticky-top style={{ top: "var(--safe-area-inset-top)" }} className="sticky top-0 z-50 w-full bg-[#0F2340]">
            <div className="mx-auto flex min-h-[68px] max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
              <p className="text-lg font-extrabold tracking-tight text-white">CCO File Register</p>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => setShowCreate(true)} className="flex items-center gap-1.5 rounded-[6px] bg-[#F97316] px-3 py-2 text-sm font-bold text-white hover:bg-[#EA580C]"><Plus className="h-4 w-4" /> New</button>
                <button onClick={() => { setView("manage"); setManageTab("categories"); }} className="rounded-[6px] border border-white/40 px-2.5 py-2 text-xs font-bold text-white hover:bg-white/10">Lists</button>
                <button onClick={handleLogout} className="rounded-[6px] border border-white/40 px-2.5 py-2 text-xs font-bold text-white hover:bg-white/10">Logout</button>
              </div>
            </div>
            <div className="h-[3px] bg-[#FCD116]" />
          </header>

          <main className="mx-auto w-full max-w-[1400px] px-4 py-3 sm:px-6">
            {view === "manage" && <div className="mb-3 shrink-0 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[clamp(1.5rem,4vw,2rem)] font-extrabold leading-tight tracking-tight text-[var(--ink)] [overflow-wrap:anywhere]">{heading}</h1></div></div>}
            {apiError && <div className="mb-3 shrink-0 flex items-start gap-2 rounded-[6px] border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>Records service is unavailable right now ({apiError}). You can still view this page, but changes will not be saved until the service returns.</span></div>}
            {notice && <div className="mb-3 shrink-0 rounded-[6px] bg-[var(--green-bg)] p-3 text-sm font-medium text-[var(--green)]"><div className="flex items-start justify-between gap-3"><span className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{notice}</span><button aria-label="Dismiss notice" onClick={() => setNotice(null)}><X className="h-4 w-4" /></button></div></div>}
            {errorMsg && <div className="mb-3 shrink-0 flex items-start gap-2 rounded-[6px] bg-[var(--red-bg)] p-3 text-sm font-medium text-[var(--red)]"><AlertTriangle className="h-4 w-4 shrink-0" />{errorMsg}</div>}

            {view === "manage" && (
              <div className="space-y-4 pr-1 pb-6">

                <div className="flex flex-wrap gap-2"><button onClick={goHome} className="btn-secondary flex items-center gap-1 px-3 py-2 text-sm"><ArrowLeft className="h-4 w-4" /> Back to Register</button></div>
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Manage lists">
                  {(["categories", "locations", "chips", "settings", "migration"] as const).map(t => (<button key={t} role="tab" aria-selected={manageTab === t} onClick={() => setManageTab(t)} className={`tab capitalize ${manageTab === t ? "active" : ""}`}>{t === "chips" ? "Action Chips" : t === "locations" ? "People & Locations" : t === "settings" ? "Settings" : t === "migration" ? "Import / Migrate" : t}</button>))}
                </div>

                {manageTab === "migration" && (
                  <div className="space-y-4">
                    <section className="card p-4 sm:p-5">
                      <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--ink)]"><Database className="h-5 w-5" /> Migrate from v2 / Import Backup</h2>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">Import a JSON backup in exact v2 format 2.4.1 (officers, incoming, outgoing, audit, categories, version, date). Each v2 record becomes ONE v3 document — never merged by title in Safe mode. One document = one fileNumber, preserved as Reference exactly. v3 backups (documents + movements) restore directly. Preview first — nothing is imported until you choose Import. Default is Merge / Add only.</p>
                      <p className="mt-2 rounded-[6px] bg-[#F7F9FC] p-3 text-sm font-semibold text-[var(--navy)]">Only Registry legs are tracked, sorted by assigned date ASC then createdAt. Current Location is derived from the last leg.</p>
                      <div className="mt-4 flex flex-wrap gap-2"><button onClick={handleExportV3} className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"><Download className="h-4 w-4" /> Export v3 Backup</button><button onClick={handleSampleV2} className="btn-secondary flex items-center gap-2 px-4 py-2.5 text-sm"><FileJson className="h-4 w-4" /> Try with Sample v2 File</button><button onClick={handleExportV3} className="btn-secondary flex items-center gap-2 px-4 py-2.5 text-sm"><Download className="h-4 w-4" /> Download current data before import</button></div>
                      <p className="mt-2 text-xs text-[var(--muted)]">Export includes version 3.0, timestamp, counts, documents + movements + categories + people / locations + chips + migration audit. The sample has 3 incoming + 2 outgoing = 5 documents, no merges.</p>
                      <div className="mt-4 rounded-[6px] bg-[#F7F9FC] p-3"><label className="label" htmlFor="backup-file">Choose JSON backup file</label><input key={fileInputKey} id="backup-file" type="file" accept=".json,application/json" onChange={handleBackupFile} className="w-full text-sm" /><p className="mt-1 text-xs text-[var(--muted)]">Accepted: v2 backup JSON or v3 backup JSON. {previewFileName ? `Loaded: ${previewFileName}` : "No file chosen yet."}</p></div>
                      {previewError && <p className="mt-3 rounded-[6px] bg-[var(--red-bg)] p-3 text-sm font-medium text-[var(--red)]">{previewError}</p>}
                      {preview && (
                        <div className="mt-4 space-y-4">
                          <p className="inline-flex rounded-[6px] bg-[var(--navy)] px-3 py-1 text-sm font-bold text-white">Detected: {preview.format === "v2" ? "v2 Backup (2.4.1)" : "v3 Backup"}</p>
                          {preview.format === "v2" && (
                            <div className="space-y-3 rounded-[6px] border border-[var(--line)] bg-white p-3 sm:p-4">
                              <fieldset><legend className="text-sm font-bold text-[var(--navy)]">Migration mode</legend><div className="mt-2 space-y-2"><label className="flex cursor-pointer items-start gap-2 rounded-[6px] border border-[var(--line)] p-3 text-sm"><input type="radio" name="migration-mode" checked={migrationMode === "safe"} onChange={() => setMigrationMode("safe")} className="mt-0.5" /><span><strong>Keep separate (Safe)</strong> — default. Each v2 record = one v3 document, keyed by fileNumber.</span></label><label className="flex cursor-pointer items-start gap-2 rounded-[6px] border border-[var(--line)] p-3 text-sm"><input type="radio" name="migration-mode" checked={migrationMode === "group"} onChange={() => setMigrationMode("group")} className="mt-0.5" /><span><strong>Group repeating titles into movements (Review each group)</strong> — opt-in. Tick only the groups you confirm below.</span></label></div></fieldset>
                              <p className="rounded-[6px] bg-amber-50 p-3 text-sm font-semibold text-amber-900">Only merge a group if you are sure all instances are the SAME physical document moving between people. If they are separate copies / separate requests with the same generic title, keep separate.</p>
                              {migrationMode === "safe" && <p className="text-sm text-[var(--muted)]">Safe mode: {preview.groups.length} record{preview.groups.length === 1 ? "" : "s"} → {preview.groups.length} document{preview.groups.length === 1 ? "" : "s"}. No titles are grouped.</p>}
                              {migrationMode === "group" && (
                                <div className="space-y-3"><p className="text-sm font-bold text-[var(--navy)]">{mergedSelectedGroups.length} groups merged, {documentsAfterMerge} documents after merge, {keptSeparateCount} kept separate</p><p className="text-sm text-[var(--muted)]">Grouping key = normalized title: trim, collapse whitespace / newlines / tabs, lowercase, collapse multiple spaces, remove trailing punctuation. Meaningful words are not stripped.</p>
                                  {titleGroups.length === 0 ? <p className="text-sm text-[var(--muted)]">No repeating titles found in this file. Every title appears once, so nothing can be grouped.</p> : (<ul className="space-y-3">{titleGroups.map(tg => (<li key={tg.key} className="rounded-[6px] border border-[var(--line)] p-3"><label className="flex cursor-pointer items-start gap-2 text-sm font-bold text-[var(--navy)]"><input type="checkbox" checked={!!mergeChoices[tg.key]} onChange={e => setMergeChoices(s => ({ ...s, [tg.key]: e.target.checked }))} className="mt-0.5" /><span>Merge this group — default OFF. Un-ticked groups stay as separate documents.</span></label><p className="mt-2 font-bold [overflow-wrap:anywhere]">{tg.displayTitle}</p><p className="mt-1 text-sm text-[var(--muted)]">Count: {tg.count} · Date range: {tg.dateRange} · Normalized: “{tg.normalizedTitle}”</p><p className="mt-2 text-sm"><strong>Original titles in group:</strong> <span className="[overflow-wrap:anywhere]">{tg.originalTitles.join(" | ")}</span></p><p className="mt-1 text-sm [overflow-wrap:anywhere]"><strong>All fileNumbers in order:</strong> {tg.fileNumbers.join(", ")}</p><p className="mt-1 text-sm [overflow-wrap:anywhere]"><strong>All senderOrRecipient values in order:</strong> {tg.senders.join(" | ") || "(empty)"}</p><p className="mt-1 text-sm font-semibold [overflow-wrap:anywhere]"><strong>Flow (From → To) in date order:</strong> {tg.instances.map(inst => `${inst.events[0]?.from || "—"} → ${inst.events[0]?.to || "—"}`).join("  ·  ")}</p><div className="mt-1 text-sm"><strong>All actionTaken values in order:</strong><ol className="mt-1 list-decimal space-y-1 pl-5">{tg.actions.map((a, i) => <li key={i} className="[overflow-wrap:anywhere] whitespace-pre-wrap">{a || "(empty)"} <span className="text-[var(--muted)]">— {tg.fileNumbers[i] || ""}</span></li>)}</ol></div><p className="mt-2 text-xs text-[var(--muted)]">If merged: one document, title = longest title, main Reference = earliest fileNumber ({tg.fileNumbers[0] || "—"}), all fileNumbers kept in “All References / Linked fileNumbers”, one movement per instance in date order.</p><button type="button" onClick={() => setExpandedGroups(s => ({ ...s, [tg.key]: !s[tg.key] }))} className="btn-secondary mt-3 px-3 py-1.5 text-xs">{expandedGroups[tg.key] ? "Hide movements" : `Show ${tg.count} movement${tg.count === 1 ? "" : "s"} in this document`}</button>{expandedGroups[tg.key] && (<ol className="mt-3 space-y-2">{tg.instances.map((inst, ii) => { const ev = inst.events[0]; const curDir = ev?.sourceType || inst.direction || ""; return (<li key={inst.key} className="rounded-[6px] bg-[#F7F9FC] p-2 text-sm"><p className="font-bold">Step {ii + 1} · {fmtDate(ev?.dateTime || inst.dateCreated)} · <span className="badge bg-[#EEF2F7] text-[var(--navy)]">{curDir === "Outgoing" ? "OUT · Left CCO Registry" : "IN · Arrived at CCO Registry"}</span> · {ev?.from || "—"} → {ev?.to || "—"}</p><p className="mt-1 text-xs text-[var(--muted)]">Other Party: {inst.originator || "(Unknown)"}</p><p className="mt-1 [overflow-wrap:anywhere]">{ev?.actionTaken || "(empty)"}</p><p className="mt-1 text-xs text-[var(--muted)]">Status: {ev?.statusAfterMove || "—"} · Source fileNumber: <span className="mono">{inst.fileNumber || inst.reference || "—"}</span></p></li>); })}</ol>)}</li>))}</ul>)}
                                </div>)}
                            </div>)}
                          {preview.format === "v2" && <p className="rounded-[6px] bg-amber-50 p-3 text-sm font-semibold text-amber-900">Officers ignored: {preview.officersIgnored} (v3 uses single Clerk login, PINs not carried over)</p>}
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Incoming count", preview.format === "v2" ? preview.incomingCount : preview.incomingOnly], ["Outgoing count", preview.format === "v2" ? preview.outgoingCount : preview.outgoingOnly], ["Total documents to create", preview.groups.length], ["Duplicates to skip", preview.groups.filter(g => !!findExistingForGroup(g)).length], ["Categories to add", preview.categories.filter(c => !categoryNames.some(n => n.toLowerCase() === c.toLowerCase())).length], ["Duplicate in file", preview.duplicatesInFile || 0], ["Audit entries to preserve", preview.auditTotal], ["Officers ignored", preview.officersIgnored], ["Categories found", preview.categories.length]].map(([label, val]) => (<div key={String(label)} className="rounded-[6px] border border-[var(--line)] bg-white p-3"><p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">{label}</p><p className="mt-1 text-2xl font-extrabold text-[var(--navy)]">{val}</p></div>))}</div>
                          {preview.categories.length > 0 && <p className="text-sm text-[var(--muted)]"><strong className="text-[var(--navy)]">Categories:</strong> {preview.categories.join(", ")}{preview.statuses.length > 0 ? ` · Statuses in file: ${preview.statuses.join(", ")}` : ""}</p>}
                          {preview.locations.length > 0 && <p className="text-sm text-[var(--muted)]"><strong className="text-[var(--navy)]">Locations:</strong> {preview.locations.slice(0, 12).join(", ")}{preview.locations.length > 12 ? ` +${preview.locations.length - 12} more` : ""}</p>}
                          {migrationMode !== "group" && (<div><h3 className="font-bold text-[var(--navy)]">Preview — first 10 records</h3><p className="mt-1 text-sm text-[var(--muted)]">Each row becomes one v3 document with exactly one movement. Old fileNumber → new Reference are identical. No merging by title. In group mode, merged groups are shown as one document row in the group list above — this raw list is hidden there.</p><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left text-sm"><thead><tr className="border-b border-[var(--line)] text-xs uppercase tracking-wide text-[var(--muted)]"><th className="px-3 py-2">Old fileNumber → New Reference</th><th className="px-3 py-2">Title</th><th className="px-3 py-2">Direction</th><th className="px-3 py-2">From → To</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Action Taken (preserved)</th></tr></thead><tbody>{[...preview.groups].sort((a, b) => (a.dateCreated || "").localeCompare(b.dateCreated || "") || (a.events[0]?.createdAt || "").localeCompare(b.events[0]?.createdAt || "")).slice(0, 10).map(g => (<tr key={g.key} className="border-b border-[var(--line-2)]"><td className="px-3 py-2 font-semibold [overflow-wrap:anywhere]">{g.reference || "—"} → {g.reference || "—"}</td><td className="px-3 py-2 [overflow-wrap:anywhere]">{g.title || "Untitled document"}</td><td className="px-3 py-2">{g.direction || g.events[0]?.sourceType || "—"}</td><td className="px-3 py-2 font-semibold [overflow-wrap:anywhere]">{g.events[0]?.from || "—"} → {g.events[0]?.to || "—"}<span className="block text-xs font-normal text-[var(--muted)]">Other Party: {g.originator || "(Unknown)"} · Date: {g.dateCreated || "—"}</span></td><td className="px-3 py-2">{g.category}</td><td className="px-3 py-2 [overflow-wrap:anywhere] whitespace-pre-wrap">{g.events[0]?.actionTaken || "(empty)"}</td></tr>))}</tbody></table></div><p className="mt-1 text-xs text-[var(--muted)]">Reference numbers are preserved exactly and never re-sequenced. actionTaken, senderOrRecipient and remarks are preserved verbatim as the first flow event.</p></div>)}
                          {preview.warnings.length > 0 && (<div className="rounded-[6px] border border-amber-300 bg-amber-50 p-3"><h3 className="font-bold text-amber-900">Warnings</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">{preview.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>)}
                          {duplicateGroups.length > 0 && (<div className="rounded-[6px] border border-amber-300 bg-amber-50 p-3"><h3 className="font-bold text-amber-900">Duplicates found ({duplicateGroups.length}) — Already imported</h3><p className="mt-1 text-sm text-amber-900">Duplicate = same fileNumber already in v3 (exact match). Default is Skip. Choose Replace only for the ones you want to overwrite.</p><ul className="mt-3 space-y-2">{duplicateGroups.map(g => { const ex = findExistingForGroup(g); const choice = duplicateChoices[g.key] || "skip"; return (<li key={g.key} className="flex flex-wrap items-center gap-3 rounded-[6px] bg-white p-2 text-sm"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><strong>{g.reference || g.title || "Untitled"}</strong> — already in v3 as {ex?.value.docId}</span><label className="flex items-center gap-1 font-semibold"><input type="radio" name={`dup-${g.key}`} checked={choice === "skip"} onChange={() => setDuplicateChoices(s => ({ ...s, [g.key]: "skip" }))} /> Skip</label><label className="flex items-center gap-1 font-semibold"><input type="radio" name={`dup-${g.key}`} checked={choice === "replace"} onChange={() => setDuplicateChoices(s => ({ ...s, [g.key]: "replace" }))} /> Replace</label></li>); })}</ul></div>)}
                          <label className="flex items-start gap-2 rounded-[6px] border border-[var(--red)] bg-[var(--red-bg)] p-3 text-sm font-semibold text-[var(--red)]"><input type="checkbox" checked={replaceAll} onChange={e => { setReplaceAll(e.target.checked); setReplaceText(""); }} className="mt-0.5" /><span>Replace all current data — this deletes existing v3 documents and movements before import. You will be asked to type REPLACE to confirm. Leave unchecked for Merge / Add only.</span></label>
                          {showDownloadPrompt && (<div className="rounded-[6px] border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><p className="font-bold">Download current data before import?</p><p className="mt-1">Download a v3 backup of what is already in the register, then continue.</p><div className="mt-2 flex flex-wrap gap-2"><button onClick={handleExportV3} className="rounded-[6px] bg-[var(--navy)] px-3 py-2 text-sm font-bold text-white">Download current backup</button><button onClick={() => { setShowDownloadPrompt(false); if (replaceAll) setShowReplaceModal(true); else void doImport(); }} className="rounded-[6px] border bg-white px-3 py-2 text-sm font-bold">Continue import</button><button onClick={() => setShowDownloadPrompt(false)} className="rounded-[6px] border bg-white px-3 py-2 text-sm font-semibold">Cancel</button></div></div>)}
                          {importError && <p className="rounded-[6px] bg-[var(--red-bg)] p-3 text-sm font-medium text-[var(--red)]">{importError}</p>}
                          <div className="flex flex-wrap gap-2"><button disabled={importBusy} onClick={handleImportClick} className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"><Upload className="h-4 w-4" /> {importBusy ? "Importing…" : "Import"}</button><button onClick={() => { setPreview(null); setPreviewFileName(""); setFileInputKey(k => k + 1); }} className="btn-secondary px-4 py-2.5 text-sm">Clear preview</button></div>
                        </div>)}
                      {importResult && (<div className="mt-4 rounded-[6px] bg-[var(--green-bg)] p-4 text-sm text-[var(--green)]"><p className="font-bold">Import summary</p><p className="mt-1">Imported {importResult.imported} documents, Skipped {importResult.skipped} duplicates (already imported), Duplicate in file - skipped {importResult.duplicatesInFile}, {importResult.auditImported} audit entries preserved, {importResult.categoriesAdded} categories added, Officers ignored: {importResult.officersIgnored}.</p><p className="mt-2 font-bold">Verify</p><p className="mt-1">Before: {importResult.beforeV2} records in v2. After: {importResult.afterTotal} documents in v3. No merges by title in safe mode — each record became one document with exactly one movement, so imported + skipped + Duplicate in file - skipped should equal the records in the file. {importResult.beforeDocs} document{importResult.beforeDocs === 1 ? " was" : "s were"} already in v3 before this import.</p><div className="mt-3 flex flex-wrap gap-2"><button onClick={handleExportV3} className="rounded-[6px] bg-[var(--navy)] px-3 py-2 text-sm font-bold text-white">Export v3 backup</button><button onClick={goHome} className="btn-secondary px-3 py-2 text-sm">Back to Register</button></div></div>)}
                    </section>
                    <section className="card p-4 sm:p-5"><h2 className="text-lg font-extrabold text-[var(--ink)]">Migration Audit — global list (read-only)</h2><p className="mt-1 text-sm text-[var(--muted)]">Audit entries from v2 are preserved here, never as document movements. Entries whose details contain a fileNumber are also shown on that document.</p>{migrationAudit.length === 0 ? <p className="mt-3 text-sm text-[var(--muted)]">No migration audit entries yet. Import a v2 backup to preserve its audit.</p> : (<ul className="mt-3 divide-y divide-[var(--line-2)]">{[...migrationAudit].sort((a, b) => (b.value.timestamp || "").localeCompare(a.value.timestamp || "")).slice(0, 50).map(a => (<li key={a.id} className="py-2 text-sm"><p className="font-semibold [overflow-wrap:anywhere]">{a.value.action} — {a.value.details}</p><p className="text-xs text-[var(--muted)]">{fmtDateTime(a.value.timestamp)} · {a.value.officerName}{a.value.fileNumber ? ` · ${a.value.fileNumber}` : " · Global"}</p></li>))}</ul>)}</section>
                    {showReplaceModal && (<div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 pt-[max(1rem,var(--safe-area-inset-top))] pb-6" role="dialog" aria-modal="true" aria-label="Confirm replace all data"><div className="min-h-full flex items-center justify-center px-3"><div className="w-full max-w-md rounded-[6px] bg-white p-5 shadow-2xl"><h3 className="text-lg font-extrabold text-[var(--red)]">Replace all current data?</h3><p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">This deletes all existing v3 documents and movements before import. This cannot be undone unless you have a backup. Type <strong>REPLACE</strong> exactly to confirm.</p><label className="label mt-4" htmlFor="replace-confirm">Type REPLACE</label><input id="replace-confirm" className="field" value={replaceText} onChange={e => setReplaceText(e.target.value)} placeholder="REPLACE" /><div className="mt-4 flex flex-wrap gap-2"><button disabled={replaceText !== "REPLACE" || importBusy} onClick={() => void doImport()} className="rounded-[6px] bg-[var(--red)] px-4 py-2.5 text-sm font-bold text-white">Confirm replace + import</button><button onClick={() => { setShowReplaceModal(false); setReplaceText(""); }} className="btn-secondary px-4 py-2.5 text-sm">Cancel</button></div></div></div></div>)}
                  </div>)}
                {manageTab === "settings" && (<section className="card p-4 sm:p-5"><h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--ink)]"><KeyRound className="h-5 w-5" /> Clerk PIN &amp; Settings</h2><p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">Single Entry Officer: Registry Clerk. This is the only login. Change the Clerk PIN here. You must enter the current PIN first. All fields are masked.</p><div className="mt-4 rounded-[6px] bg-[#F7F9FC] p-3 text-sm"><strong>Logged in as:</strong> Registry Clerk</div><form onSubmit={handleChangePin} className="mt-4 grid gap-3 sm:grid-cols-3"><div><label className="label" htmlFor="old-pin">Old PIN *</label><input id="old-pin" type="password" autoComplete="current-password" className="field" value={oldPin} onChange={e => setOldPin(e.target.value)} placeholder="Current PIN" /></div><div><label className="label" htmlFor="new-pin">New PIN *</label><input id="new-pin" type="password" autoComplete="new-password" className="field" value={newPin} onChange={e => setNewPin(e.target.value)} placeholder="At least 4 characters" /></div><div><label className="label" htmlFor="confirm-pin">Confirm new PIN *</label><input id="confirm-pin" type="password" autoComplete="new-password" className="field" value={confirmPin} onChange={e => setConfirmPin(e.target.value)} placeholder="Repeat new PIN" /></div><div className="sm:col-span-3 flex flex-wrap gap-2"><button disabled={busy} className="btn-primary px-4 py-2.5 text-sm">Change PIN</button><button type="button" onClick={handleLogout} className="btn-secondary flex items-center gap-2 px-4 py-2.5 text-sm"><LogOut className="h-4 w-4" /> Logout</button></div></form><div className="mt-5 rounded-[6px] border border-[var(--line)] bg-[#F7F9FC] p-4"><h3 className="flex items-center gap-2 font-bold text-[var(--navy)]"><Database className="h-4 w-4" /> Migrate from v2 / Import Backup</h3><p className="mt-1 text-sm text-[var(--muted)]">Import a v2 backup, preview the merge, or export the current v3 backup.</p><div className="mt-3 flex flex-wrap gap-2"><button onClick={() => setManageTab("migration")} className="rounded-[6px] bg-[var(--navy)] px-4 py-2.5 text-sm font-bold text-white">Open Import / Migrate</button><button onClick={handleExportV3} className="btn-secondary flex items-center gap-2 px-4 py-2.5 text-sm"><Download className="h-4 w-4" /> Export v3 Backup</button></div></div></section>)}
                {manageTab === "categories" && (<><section className="card p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold text-[var(--ink)]">Manage categories</h2><p className="mt-1 text-sm text-[var(--muted)]">Categories are saved with the register and appear in New Document and filters. Renaming updates documents automatically. Deleting a used category requires a replacement.</p></div><button disabled={busy} onClick={handleRestoreDefaults} className="btn-secondary flex items-center gap-2 px-3 py-2 text-sm"><RotateCcw className="h-4 w-4" /> Restore defaults</button></div><form onSubmit={handleAddCategory} className="mt-4 flex flex-wrap items-end gap-3 rounded-[6px] bg-[#F7F9FC] p-3"><div className="min-w-[200px] flex-1"><label className="label" htmlFor="new-cat">New category name</label><input id="new-cat" className="field" value={newCatName} onChange={e => setNewCatName(e.target.value)} placeholder="e.g. Petitions" /></div><div><label className="label" htmlFor="new-cat-color">Label color</label><div className="flex items-center gap-2"><input id="new-cat-color" type="color" value={newCatColor} onChange={e => setNewCatColor(e.target.value)} className="h-10 w-12 cursor-pointer rounded border border-[var(--line)] bg-white p-1" /><select aria-label="Preset color" value={newCatColor} onChange={e => setNewCatColor(e.target.value)} className="field !w-auto !py-2 text-sm">{CAT_COLORS.map(c => <option key={c} value={c}>{c}</option>)}</select></div></div><button disabled={busy} className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"><Plus className="h-4 w-4" /> Add category</button></form></section><section className="card p-4 sm:p-5"><h3 className="font-bold text-[var(--navy)]">All categories ({cats.length})</h3>{loading ? <p className="mt-3 text-sm text-[var(--muted)]">Loading categories…</p> : cats.length === 0 ? (<p className="mt-3 text-sm text-[var(--muted)]">No categories yet. Add one or restore defaults.</p>) : (<ul className="mt-3 divide-y divide-[var(--line-2)]">{[...cats].sort((a, b) => a.value.name.localeCompare(b.value.name)).map(cat => { const count = catCounts.get(cat.value.name) || 0; const isEditing = editingCatId === cat.id; const isDeleting = deletingCatId === cat.id; return (<li key={cat.id} className="py-3">{isEditing ? (<div className="space-y-3 rounded-[6px] bg-[#F7F9FC] p-3"><div className="flex flex-wrap items-end gap-3"><div className="min-w-[200px] flex-1"><label className="label" htmlFor={`edit-${cat.id}`}>Category name</label><input id={`edit-${cat.id}`} className="field" value={editCatName} onChange={e => setEditCatName(e.target.value)} /></div><div><label className="label">Color</label><input type="color" value={editCatColor} onChange={e => setEditCatColor(e.target.value)} className="h-10 w-12 cursor-pointer rounded border border-[var(--line)] bg-white p-1" /></div></div><p className="text-xs text-[var(--muted)]">Renaming will update {count} document{count === 1 ? "" : "s"} using "{cat.value.name}".</p><div className="flex gap-2"><button disabled={busy} onClick={() => handleRenameCategory(cat)} className="rounded-[6px] bg-[var(--navy)] px-3 py-2 text-sm font-bold text-white">Save rename</button><button onClick={() => setEditingCatId(null)} className="btn-secondary px-3 py-2 text-sm">Cancel</button></div></div>) : isDeleting ? (<div className="space-y-3 rounded-[6px] bg-[var(--red-bg)] p-3"><p className="text-sm font-semibold text-[var(--red)]">Delete "{cat.value.name}"?</p>{count > 0 ? (<><p className="text-sm">{count} document{count === 1 ? " uses" : "s use"} this category. Choose a replacement to move {count === 1 ? "it" : "them"} to — documents will never be orphaned.</p><div><label className="label" htmlFor={`replace-${cat.id}`}>Replacement category</label><select id={`replace-${cat.id}`} className="field" value={replacementCat} onChange={e => setReplacementCat(e.target.value)}><option value="">Select replacement…</option>{cats.filter(c => c.id !== cat.id).map(c => <option key={c.id} value={c.value.name}>{c.value.name}</option>)}</select></div></>) : <p className="text-sm">No documents use this category. It can be deleted safely.</p>}<div className="flex flex-wrap gap-2"><button disabled={busy || (count > 0 && !replacementCat)} onClick={() => handleDeleteCategory(cat)} className="rounded-[6px] bg-[var(--red)] px-3 py-2 text-sm font-bold text-white">Delete category</button><button onClick={() => { setDeletingCatId(null); setReplacementCat(""); }} className="btn-secondary px-3 py-2 text-sm">Keep it</button></div></div>) : (<div className="flex flex-wrap items-center gap-3"><span className="h-3 w-3 shrink-0 rounded-full border border-black/10" style={{ background: cat.value.color || "#0B1F4A" }} /><div className="min-w-0 flex-1"><p className="font-semibold [overflow-wrap:anywhere]">{cat.value.name} {cat.value.isDefault && <span className="ml-1 rounded-[4px] bg-[#EEF2F7] px-2 py-0.5 text-[11px] font-bold text-[var(--muted)]">Default</span>}</p><p className="text-xs text-[var(--muted)]">{count} document{count === 1 ? "" : "s"}</p></div><div className="flex gap-2"><button onClick={() => { setEditingCatId(cat.id); setEditCatName(cat.value.name); setEditCatColor(cat.value.color || CAT_COLORS[0]); setDeletingCatId(null); }} className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-xs"><Pencil className="h-3.5 w-3.5" /> Rename</button><button onClick={() => { setDeletingCatId(cat.id); setReplacementCat(""); setEditingCatId(null); }} className="flex items-center gap-1 rounded-[6px] border px-3 py-1.5 text-xs font-bold text-[var(--red)]"><Trash2 className="h-3.5 w-3.5" /> Delete</button></div></div>)}</li>); })}</ul>)}</section></>)}
                {manageTab === "locations" && (<><section className="card p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold text-[var(--ink)]">Manage People &amp; Locations</h2><p className="mt-1 text-sm text-[var(--muted)]">This is the single roster for routing. Entries feed the Other Party field. Renaming updates every movement and document that uses it — history is kept, not duplicated or deleted. Deleting a used entry requires a replacement so nothing is orphaned.</p></div><button disabled={busy} onClick={handleRestoreDefaultLocations} className="btn-secondary flex items-center gap-2 px-3 py-2 text-sm"><RotateCcw className="h-4 w-4" /> Restore defaults</button></div><form onSubmit={handleAddLocation} className="mt-4 flex flex-wrap items-end gap-3 rounded-[6px] bg-[#F7F9FC] p-3"><div className="min-w-[200px] flex-1"><label className="label" htmlFor="new-loc">New person / location</label><input id="new-loc" className="field" value={newLocName} onChange={e => setNewLocName(e.target.value)} placeholder="e.g. Registry Desk" /></div><button disabled={busy} className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"><Plus className="h-4 w-4" /> Add person / location</button></form></section><section className="card p-4 sm:p-5"><h3 className="font-bold text-[var(--navy)]">All people &amp; locations ({locations.length})</h3>{loading ? <p className="mt-3 text-sm text-[var(--muted)]">Loading people &amp; locations…</p> : locations.length === 0 ? (<p className="mt-3 text-sm text-[var(--muted)]">No people or locations yet. Add one or restore defaults.</p>) : (<ul className="mt-3 divide-y divide-[var(--line-2)]">{[...locations].sort((a, b) => a.value.name.localeCompare(b.value.name)).map(loc => { const count = locCounts.get(loc.value.name) || 0; const isEditing = editingLocId === loc.id; const isDeleting = deletingLocId === loc.id; return (<li key={loc.id} className="py-3">{isEditing ? (<div className="space-y-3 rounded-[6px] bg-[#F7F9FC] p-3"><div className="min-w-[200px] flex-1"><label className="label" htmlFor={`edit-loc-${loc.id}`}>Person / location name</label><input id={`edit-loc-${loc.id}`} className="field" value={editLocName} onChange={e => setEditLocName(e.target.value)} /></div><p className="text-xs text-[var(--muted)]">Renaming will update {count} movement reference{count === 1 ? "" : "s"} and matching document values.</p><div className="flex gap-2"><button disabled={busy} onClick={() => handleRenameLocation(loc)} className="rounded-[6px] bg-[var(--navy)] px-3 py-2 text-sm font-bold text-white">Save rename</button><button onClick={() => setEditingLocId(null)} className="btn-secondary px-3 py-2 text-sm">Cancel</button></div></div>) : isDeleting ? (<div className="space-y-3 rounded-[6px] bg-[var(--red-bg)] p-3"><p className="text-sm font-semibold text-[var(--red)]">Delete "{loc.value.name}"?</p>{count > 0 ? (<><p className="text-sm">{count} movement reference{count === 1 ? "" : "s"} use this person / location as From or To. Choose a replacement to remap {count === 1 ? "it" : "them"} to.</p><div><label className="label" htmlFor={`replace-loc-${loc.id}`}>Replacement person / location</label><select id={`replace-loc-${loc.id}`} className="field" value={replacementLoc} onChange={e => setReplacementLoc(e.target.value)}><option value="">Select replacement…</option>{locations.filter(c => c.id !== loc.id).map(c => <option key={c.id} value={c.value.name}>{c.value.name}</option>)}</select></div></>) : <p className="text-sm">No movements use this person / location. It can be deleted safely.</p>}<div className="flex flex-wrap gap-2"><button disabled={busy || (count > 0 && !replacementLoc)} onClick={() => handleDeleteLocation(loc)} className="rounded-[6px] bg-[var(--red)] px-3 py-2 text-sm font-bold text-white">Delete person / location</button><button onClick={() => { setDeletingLocId(null); setReplacementLoc(""); }} className="btn-secondary px-3 py-2 text-sm">Keep it</button></div></div>) : (<div className="flex flex-wrap items-center gap-3"><MapPin className="h-4 w-4 shrink-0 text-[var(--gold-dark)]" /><div className="min-w-0 flex-1"><p className="font-semibold [overflow-wrap:anywhere]">{loc.value.name} {loc.value.isDefault && <span className="ml-1 rounded-[4px] bg-[#EEF2F7] px-2 py-0.5 text-[11px] font-bold text-[var(--muted)]">Default</span>}</p><p className="text-xs text-[var(--muted)]">{count} movement reference{count === 1 ? "" : "s"} (From or To)</p></div><div className="flex gap-2"><button onClick={() => { setEditingLocId(loc.id); setEditLocName(loc.value.name); setDeletingLocId(null); }} className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-xs"><Pencil className="h-3.5 w-3.5" /> Rename</button><button onClick={() => { setDeletingLocId(loc.id); setReplacementLoc(""); setEditingLocId(null); }} className="flex items-center gap-1 rounded-[6px] border px-3 py-1.5 text-xs font-bold text-[var(--red)]"><Trash2 className="h-3.5 w-3.5" /> Delete</button></div></div>)}</li>); })}</ul>)}</section></>)}
                {manageTab === "chips" && (<><section className="card p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold text-[var(--ink)]">Manage Action Taken quick chips</h2><p className="mt-1 text-sm text-[var(--muted)]">Chips appear under Action Taken in the movement form. Clicking a chip inserts its text. Renaming only changes the future label — past actions stay as written. Deleting only removes it from future suggestions.</p></div><button disabled={busy} onClick={handleRestoreDefaultChips} className="btn-secondary flex items-center gap-2 px-3 py-2 text-sm"><RotateCcw className="h-4 w-4" /> Restore defaults</button></div><form onSubmit={handleAddChip} className="mt-4 flex flex-wrap items-end gap-3 rounded-[6px] bg-[#F7F9FC] p-3"><div className="min-w-[200px] flex-1"><label className="label" htmlFor="new-chip">New quick chip text</label><input id="new-chip" className="field" value={newChipText} onChange={e => setNewChipText(e.target.value)} placeholder="e.g. Referred to Director" /></div><button disabled={busy} className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"><Plus className="h-4 w-4" /> Add chip</button></form></section><section className="card p-4 sm:p-5"><h3 className="font-bold text-[var(--navy)]">All quick chips ({sortedChips.length}) — in display order</h3>{loading ? <p className="mt-3 text-sm text-[var(--muted)]">Loading chips…</p> : sortedChips.length === 0 ? (<p className="mt-3 text-sm text-[var(--muted)]">No chips yet. Add one or restore defaults.</p>) : (<ul className="mt-3 divide-y divide-[var(--line-2)]">{sortedChips.map((chip, idx) => { const count = chipCounts.get(chip.value.text) || 0; const isEditing = editingChipId === chip.id; const isDeleting = deletingChipId === chip.id; return (<li key={chip.id} className="py-3">{isEditing ? (<div className="space-y-3 rounded-[6px] bg-[#F7F9FC] p-3"><div className="min-w-[200px] flex-1"><label className="label" htmlFor={`edit-chip-${chip.id}`}>Chip text</label><input id={`edit-chip-${chip.id}`} className="field" value={editChipText} onChange={e => setEditChipText(e.target.value)} /></div><p className="text-xs text-[var(--muted)]">Past actions stay as written for audit. Only future chips will use the new label.</p><div className="flex gap-2"><button disabled={busy} onClick={() => handleRenameChip(chip)} className="rounded-[6px] bg-[var(--navy)] px-3 py-2 text-sm font-bold text-white">Save rename</button><button onClick={() => setEditingChipId(null)} className="btn-secondary px-3 py-2 text-sm">Cancel</button></div></div>) : isDeleting ? (<div className="space-y-3 rounded-[6px] bg-[var(--red-bg)] p-3"><p className="text-sm font-semibold text-[var(--red)]">Remove chip "{chip.value.text}"?</p><p className="text-sm">This only removes it from future suggestions. Past movements are not deleted or changed.</p><div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => handleDeleteChip(chip)} className="rounded-[6px] bg-[var(--red)] px-3 py-2 text-sm font-bold text-white">Remove chip</button><button onClick={() => setDeletingChipId(null)} className="btn-secondary px-3 py-2 text-sm">Keep it</button></div></div>) : (<div className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1"><p className="font-semibold [overflow-wrap:anywhere]">{chip.value.text} {chip.value.isDefault && <span className="ml-1 rounded-[4px] bg-[#EEF2F7] px-2 py-0.5 text-[11px] font-bold text-[var(--muted)]">Default</span>}</p><p className="text-xs text-[var(--muted)]">Used in {count} movement{count === 1 ? "" : "s"} · Position {idx + 1}</p></div><div className="flex flex-wrap gap-1"><button aria-label={`Move ${chip.value.text} up`} disabled={busy || idx === 0} onClick={() => moveChip(chip, -1)} className="rounded-[6px] border p-2"><ArrowUp className="h-4 w-4" /></button><button aria-label={`Move ${chip.value.text} down`} disabled={busy || idx === sortedChips.length - 1} onClick={() => moveChip(chip, 1)} className="rounded-[6px] border p-2"><ArrowDown className="h-4 w-4" /></button><button onClick={() => { setEditingChipId(chip.id); setEditChipText(chip.value.text); setDeletingChipId(null); }} className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-xs"><Pencil className="h-3.5 w-3.5" /> Rename</button><button onClick={() => { setDeletingChipId(chip.id); setEditingChipId(null); }} className="flex items-center gap-1 rounded-[6px] border px-3 py-1.5 text-xs font-bold text-[var(--red)]"><Trash2 className="h-3.5 w-3.5" /> Delete</button></div></div>)}</li>); })}</ul>)}</section></>)}
              </div>)}

            {view === "list" && (
              <>
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                  <section ref={listRef} aria-label="File register list" className={`${selectedId ? "hidden lg:flex" : "flex"} w-full flex-col rounded-[6px] border border-[var(--line)] bg-[#F1F5F9] lg:w-[380px] lg:shrink-0 lg:self-start`}>
                    <div data-sticky-search style={{ top: stickyTop }} className="sticky z-20 w-full shrink-0 border-b border-[var(--line)] bg-white px-4 pb-3 pt-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[17px] font-extrabold text-[#0F2340]">File Register</h2>
                        <span className="rounded-full bg-[#EEF2F7] px-2.5 py-1 text-xs font-bold text-[#0F2340]">{enriched.length} files</span>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] border border-[var(--line)] bg-white px-3 py-2"><Search className="h-4 w-4 shrink-0 text-[var(--muted)]" /><input aria-label="Search by Ref, title or party" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by Ref, title or party..." className="w-full min-w-0 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--muted)]" /></label>
                        <button aria-label="Filters" aria-expanded={showFilters} onClick={() => setShowFilters(v => !v)} className={`relative shrink-0 rounded-[6px] border p-2 ${(fCat !== "All" || fPriority !== "All" || locFilter !== "All") ? "border-[#0F2340] bg-[#0F2340] text-white" : "border-[var(--line)] bg-white text-[#0F2340]"}`}><Filter className="h-4 w-4" /></button>
                      </div>
                      {showFilters && (
                        <div className="mt-3 space-y-3 rounded-[6px] border border-[var(--line)] bg-[#F7F9FC] p-3">
                          <div>
                            <label className="label" htmlFor="filter-category">Category</label>
                            <select id="filter-category" className="field" value={fCat} onChange={e => setFCat(e.target.value)}>
                              <option value="All">All categories</option>
                              {categoryOptions.map(name => <option key={name} value={name}>{name}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="label" htmlFor="filter-urgency">Urgency</label>
                            <select id="filter-urgency" className="field" value={fPriority} onChange={e => setFPriority(e.target.value)}>
                              <option value="All">All</option>
                              {PRIORITIES.map(name => <option key={name} value={name}>{name}</option>)}
                            </select>
                          </div>
                          <div>
                            <p className="label">Where it is</p>
                            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Location filter">
                              {(["All", "In Office", "With Counterparty"] as const).map(f => (
                                <button key={f} type="button" onClick={() => setLocFilter(f)} aria-pressed={locFilter === f} className={`rounded-full px-3 py-1.5 text-xs font-bold border ${locFilter === f ? "border-[#0F2340] bg-[#0F2340] text-white" : "border-[var(--line)] bg-white text-[#0F2340]"}`}>{f}</button>
                              ))}
                            </div>
                          </div>
                          {(fCat !== "All" || fPriority !== "All" || locFilter !== "All") && (
                            <button type="button" onClick={() => { setFCat("All"); setFPriority("All"); setLocFilter("All"); }} className="text-xs font-bold text-[#0F2340] underline">Clear filters</button>
                          )}
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <label className="ml-auto flex items-center gap-1 text-xs font-bold text-[#0F2340]"><span className="sr-only">Sort by movement</span><select aria-label="Sort by movement" value={listSort} onChange={e => setListSort(e.target.value as "latest" | "earliest")} className="rounded-[6px] border border-[var(--line)] bg-white px-2 py-1.5 text-xs font-bold text-[#0F2340]"><option value="latest">Latest movement</option><option value="earliest">Earliest movement</option></select></label>
                      </div>
                    </div>
                    {loading ? <p className="p-4 text-sm text-[var(--muted)]">Loading register…</p> : filtered.length === 0 ? (<div className="m-3 rounded-[6px] bg-white p-6 text-center"><FileText className="mx-auto h-8 w-8 text-[var(--line)]" /><p className="mt-2 font-semibold">No entries match.</p><button onClick={() => setShowCreate(true)} className="btn-primary mt-3 px-4 py-2 text-sm">New Document</button></div>) : (
                      <div><ul className="divide-y divide-[var(--line-2)]">
                        {filtered.map(e => { const atHub = e.holder === HUB; const isSel = selectedId === e.rec.id; return (
                          <li key={e.rec.id}>
                            <button onClick={() => { setSelectedId(e.rec.id); setView("list"); if (typeof window !== "undefined" && window.innerWidth < 1024) { setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); } }} aria-current={isSel ? "true" : undefined} className={`relative w-full px-4 py-3 text-left ${isSel ? "bg-[#E8EEF6]" : "bg-white hover:bg-[#F7F9FC]"}`} style={{ borderLeft: `4px solid ${isSel ? "#FCD116" : atHub ? "#16A34A" : "#F97316"}` }}>
                              <span className="flex items-start gap-2">
                                <span className="min-w-0 flex-1">
                                  <span className="mono block text-[13px] font-bold text-[#0F2340] [overflow-wrap:anywhere]">{e.v.docId}</span>
                                  <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-[#1F2937] [overflow-wrap:anywhere]">{e.v.title}</span>
                                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="text-xs text-[var(--muted)] [overflow-wrap:anywhere]">{e.v.originator || e.holder || "—"} • {e.count > 0 ? `Moved ${fmtDate(e.lastDate)}` : `Opened ${fmtDate(e.v.dateCreated)}`}</span>
                                    <span className="badge ml-auto shrink-0" style={atHub ? { background: "#DCFCE7", color: "#166534" } : { background: "#FFEDD5", color: "#C2410C" }}>{atHub ? "IN OFFICE" : `WITH ${e.holder}`}</span>
                                  </span>
                                </span>
                                {isSel && <ChevronRight className="mt-4 h-4 w-4 shrink-0 text-[#0F2340]" />}
                              </span>
                            </button>
                          </li>); })}
                      </ul></div>)}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--line)] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--muted)]">
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#16A34A]" />{inOfficeCount} In Office</span>
                      <span aria-hidden="true">•</span>
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#F97316]" />{withCounterpartyCount} With Counterparty</span>
                      <span className="ml-auto">Showing {filtered.length} of {enriched.length}</span>
                    </div>
                  </section>

                  <div ref={detailsRef} className="flex min-w-0 flex-1 flex-col lg:sticky lg:top-[calc(var(--safe-area-inset-top)+var(--header-h,68px)+12px)] lg:self-start lg:shrink-0 lg:max-h-[calc(100dvh-var(--safe-area-inset-top)-var(--header-h,68px)-24px)] lg:overflow-y-auto" style={{ "--header-h": `${stickyOffset || 68}px`, overscrollBehavior: "contain" } as React.CSSProperties}>
                    <section aria-label="Details" className="flex flex-col rounded-[6px] border border-[var(--line)] bg-white">
                      <div className="border-b border-[var(--line)] bg-white px-4 py-3 sm:px-6 lg:sticky lg:top-0 lg:z-10">
                        <button onClick={() => { setSelectedId(null); listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="btn-secondary mb-2 flex items-center gap-1 px-3 py-1.5 text-xs lg:hidden"><ArrowLeft className="h-3.5 w-3.5" /> Back to entries</button>
                        {!selected ? (
                          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h1 className="text-[clamp(1.5rem,3vw,1.9rem)] font-extrabold leading-tight text-[#0F2340]">Overview</h1>
                              <p className="mt-0.5 text-sm text-[var(--muted)]">CCO Registry Summary</p>
                            </div>
                            <span className="badge bg-[#EEF2F7] text-[#0F2340]">NO ENTRY SELECTED</span>
                          </div>
                        ) : (
                          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#B99700]">Ref</p>
                              <p className="mono mt-1 text-[clamp(1.4rem,3vw,1.8rem)] font-extrabold leading-tight text-[#0F2340] [overflow-wrap:anywhere]">{selected.v.docId}</p>
                              <h1 className="mt-1 text-[clamp(1.25rem,3vw,1.65rem)] font-extrabold leading-tight text-[#0F2340] [overflow-wrap:anywhere]">{selected.v.title}</h1>
                              <span className="mt-2 block h-[3px] w-14 rounded bg-[#FCD116]" aria-hidden="true" />
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-2">
                              <span className="badge max-w-full whitespace-normal text-right" style={isAtHub ? { background: "#DCFCE7", color: "#166534" } : { background: "#FFEDD5", color: "#C2410C" }}>{isAtHub ? "In Office — CCO Registry" : `With Counterparty - ${selected.holder}`}</span>
                              {!showMoveForm && (
                                <button onClick={() => { setShowMoveForm(true); setMForm(f => ({ ...f, otherParty: isAtHub ? "" : selected.holder === "(Unknown recipient)" ? "(Unknown)" : selected.holder, date: new Date().toISOString().slice(0, 10), actionTaken: "", remarks: "" })); }} className="flex items-center gap-2 rounded-[6px] bg-[#F97316] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#EA580C]">{isAtHub ? <><Upload className="h-4 w-4" /> Send Out</> : <><Download className="h-4 w-4" /> Receive Back</>}</button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="px-4 py-4 sm:px-5">
                        {!selected ? (
                          <div className="space-y-4">
                            <div className="grid grid-cols-3 gap-2">
                              <div className="rounded-[6px] border border-[var(--line)] p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">Total Files</p><p className="mt-1 text-2xl font-extrabold text-[var(--ink)]">{enriched.length}</p></div>
                              <div className="rounded-[6px] border border-[var(--line)] p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">In Office</p><p className="mt-1 text-2xl font-extrabold text-[var(--green)]">{inOfficeCount}</p></div>
                              <div className="rounded-[6px] border border-[var(--line)] p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">With Counterparty</p><p className="mt-1 text-2xl font-extrabold text-[#C2410C]">{withCounterpartyCount}</p></div>
                            </div>
                            <div>
                              <h2 className="text-sm font-extrabold text-[var(--ink)]">Recent Movements</h2>
                              {recentMovements.length === 0 ? <p className="mt-2 text-sm text-[var(--muted)]">No movements yet.</p> : (
                                <div className="mt-2 overflow-x-auto rounded-[6px] border border-[var(--line)]">
                                  <table className="w-full min-w-[520px] text-left text-sm">
                                    <thead><tr className="bg-[#F7F9FC] text-xs uppercase tracking-wide text-[var(--muted)]"><th className="px-3 py-2">Date</th><th className="px-3 py-2">From → To</th><th className="px-3 py-2">Action Taken</th></tr></thead>
                                    <tbody>{recentMovements.map(({ rec, from, to }) => (
                                      <tr key={rec.id} className="border-t border-[var(--line-2)] cursor-pointer hover:bg-[#F7F9FC]" onClick={() => { setSelectedId(rec.value.documentId); setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }}><td className="px-3 py-2 whitespace-nowrap">{fmtDate(rec.value.date || rec.value.dateTime)}</td><td className="px-3 py-2 [overflow-wrap:anywhere]">{from} → {to}</td><td className="px-3 py-2 [overflow-wrap:anywhere]">{rec.value.actionTaken}</td></tr>
                                    ))}</tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                            <div>
                              <h2 className="text-sm font-extrabold text-[var(--ink)]">Quick Actions</h2>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 rounded-[6px] px-5 py-3 text-sm font-bold text-white" style={{ background: "var(--navy)", border: "1px solid var(--navy)" }}><Plus className="h-4 w-4" /> New Document</button>
                                <button onClick={() => { setView("manage"); setManageTab("migration"); }} className="btn-secondary flex items-center gap-2 px-5 py-3 text-sm"><Upload className="h-4 w-4" /> Import</button>
                              </div>
                            </div>
                            <p className="rounded-[6px] border border-[var(--line)] bg-[#F7F9FC] px-3 py-2 text-sm text-[var(--muted)]">Select an entry on the left to view full details, actions and history.</p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <div className="grid grid-cols-2 overflow-hidden rounded-[6px] border border-[var(--line)] sm:grid-cols-3">
                              {([["Ref", selected.v.docId], ["Title", selected.v.title], ["Category", selected.v.category], ["Date", fmtDate(selected.v.dateCreated)], ["Other Party", selected.v.originator || "—"]] as const).map(([l, v]) => (<div key={l} className="border-b border-r border-[var(--line-2)] p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">{l}</p><p className="mt-1 text-sm font-bold text-[#0F2340] [overflow-wrap:anywhere]">{v}</p></div>))}
                              <div className="border-b border-[var(--line-2)] p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">Current Location</p><p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm font-bold text-[#0F2340] [overflow-wrap:anywhere]"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: isAtHub ? "#16A34A" : "#F97316" }} />{isAtHub ? "In Office — CCO Registry" : `With Counterparty — ${selected.holder}`}</p></div>
                            </div>
                        {showMoveForm && (
                          <section className="card !rounded-[6px] p-4">
                            <h3 className="text-base font-extrabold text-[var(--ink)]">{isAtHub ? "Send Out" : "Receive Back"}</h3>
                            <p className="mt-1 text-sm text-[var(--muted)]">{isAtHub ? "Result: CCO Registry → Other Party." : "Result: Other Party → CCO Registry."} Recorded by Registry Clerk.</p>
                            <form onSubmit={handleAddMovement} className="mt-4 space-y-3">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div><label className="label" htmlFor="m-other">{isAtHub ? "To [Other Party] *" : "From [Other Party] *"}</label><input id="m-other" list="locations-other" className="field" value={mForm.otherParty} onChange={e => setMForm({ ...mForm, otherParty: e.target.value })} placeholder={isAtHub ? "Where it is going" : "Where it is coming from"} /><datalist id="locations-other">{locationOptions.map(h => <option key={h} value={h} />)}</datalist></div>
                                <div><label className="label" htmlFor="m-date">Date *</label><input id="m-date" type="date" className="field" value={mForm.date} onChange={e => setMForm({ ...mForm, date: e.target.value })} /></div>
                              </div>
                              <label className="flex items-center gap-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={saveNewLocMove} onChange={e => setSaveNewLocMove(e.target.checked)} /> Save new Other Party to People &amp; Locations</label>
                              <div><label className="label" htmlFor="m-action">Action Taken *</label><textarea id="m-action" rows={3} className="field" value={mForm.actionTaken} onChange={e => setMForm({ ...mForm, actionTaken: e.target.value })} placeholder="What was done with the document?" /></div>
                              <div className="flex flex-wrap gap-2" aria-label="Quick actions">{chipTexts.map(c => <button key={c} type="button" onClick={() => setMForm(f => ({ ...f, actionTaken: f.actionTaken ? f.actionTaken + " " + c : c }))} className="chip">{c}</button>)}</div>
                              <div><label className="label" htmlFor="m-remarks">Remarks (optional)</label><input id="m-remarks" className="field" value={mForm.remarks} onChange={e => setMForm({ ...mForm, remarks: e.target.value })} placeholder="Optional" /></div>
                              <div className="flex flex-wrap gap-2"><button disabled={busy} className="btn-primary px-4 py-2.5 text-sm">{busy ? "Saving…" : isAtHub ? "Send Out" : "Receive Back"}</button><button type="button" onClick={() => setShowMoveForm(false)} className="btn-secondary px-4 py-2.5 text-sm">Cancel</button></div>
                            </form>
                          </section>
                        )}
                        <section className="overflow-hidden rounded-[6px] border border-[var(--line)]">
                          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] px-4 py-3"><History className="h-4 w-4 text-[#0F2340]" /><h2 className="text-sm font-extrabold text-[#0F2340]">Movement History</h2><span className="text-xs text-[var(--muted)]">{visibleMoves.length} entries • Oldest first</span><ArrowDownWideNarrow className="ml-auto h-4 w-4 text-[var(--muted)]" /></div>
                          {visibleMoves.length === 0 ? <p className="p-4 text-sm text-[var(--muted)]">No movements yet.</p> : (
                            <div className="overflow-x-auto">
                              <table className="w-full min-w-[680px] text-left text-sm">
                                <thead><tr className="bg-[#F7F9FC] text-[11px] uppercase tracking-wide text-[var(--muted)]"><th className="px-3 py-2">Date</th><th className="px-3 py-2">From</th><th className="px-2 py-2">→</th><th className="px-3 py-2">To</th><th className="px-3 py-2">Action Taken</th><th className="px-3 py-2">Remarks</th><th className="px-3 py-2">Actions</th></tr></thead>
                                <tbody>{visibleMoves.map(m => { const leg = displayLeg(m.value, selected.v.originator); const act = (m.value.actionTaken || "").toLowerCase(); const pill = act.includes("return") ? { bg: "#DCFCE7", fg: "#166534" } : act.includes("sent") || act.includes("dispatch") || act.includes("forward") ? { bg: "#FFEDD5", fg: "#C2410C" } : { bg: "#DBEAFE", fg: "#1D4ED8" }; return (
                                  <tr key={m.id} className="border-t border-[var(--line-2)] align-top">
                                    <td className="px-3 py-2 whitespace-nowrap">{fmtDate(m.value.date || m.value.dateTime)}</td>
                                    <td className="px-3 py-2 [overflow-wrap:anywhere]">{leg.from}</td><td className="px-2 py-2 text-[var(--muted)]">→</td><td className="px-3 py-2 [overflow-wrap:anywhere]">{leg.to}</td>
                                    <td className="px-3 py-2"><span className="badge whitespace-normal" style={{ background: pill.bg, color: pill.fg }}>{m.value.actionTaken}</span></td>
                                    <td className="px-3 py-2 [overflow-wrap:anywhere]">{m.value.remarks || "—"}</td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                      {correcting === m.id ? (
                                        <span className="flex flex-col gap-1"><input className="field !py-1 text-xs" value={correctionText} onChange={e => setCorrectionText(e.target.value)} placeholder="Corrected action" /><span className="flex gap-1"><button disabled={busy} onClick={() => handleCorrection(m)} className="rounded bg-[var(--navy)] px-2 py-1 text-xs font-bold text-white">Save</button><button onClick={() => { setCorrecting(null); setCorrectionText(""); }} className="rounded border px-2 py-1 text-xs">Cancel</button></span></span>
                                      ) : confirmDelete === m.id ? (
                                        <span className="flex flex-col gap-1 text-xs"><span className="font-semibold text-[var(--red)]">Delete + log?</span><span className="flex gap-1"><button disabled={busy} onClick={() => handleDeleteMovement(m)} className="rounded bg-[var(--red)] px-2 py-1 text-xs font-bold text-white">Delete</button><button onClick={() => setConfirmDelete(null)} className="rounded border px-2 py-1 text-xs">Keep</button></span></span>
                                      ) : (
                                        <span className="flex gap-1"><button onClick={() => { setCorrecting(m.id); setCorrectionText(""); setConfirmDelete(null); }} className="rounded border px-2 py-1 text-xs font-semibold">Correct</button><button onClick={() => { setConfirmDelete(m.id); setCorrecting(null); }} className="rounded border px-2 py-1 text-xs font-bold text-[var(--red)]">Delete</button></span>
                                      )}
                                    </td>
                                  </tr>); })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </section>

                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                </div>
              </>
            )}
          </main>

          {showCreate && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 pt-[max(1rem,var(--safe-area-inset-top))] pb-6" role="dialog" aria-modal="true" aria-label="New document">
              <div className="min-h-full flex items-center justify-center px-3"><div className="w-full max-w-2xl rounded-[6px] bg-white shadow-2xl">
                <div className="flex items-start justify-between gap-3 border-b p-4 sm:p-5"><div><h2 className="text-xl font-extrabold text-[var(--ink)]">New Document</h2><p className="mt-1 text-sm text-[var(--muted)]">An ID is assigned automatically and never reused. Both starts end at CCO Registry. After creation, one-button logic applies.</p><p className="mt-2 text-sm">Auto ref: <span className="mono font-bold" style={{ background: "var(--gold)", padding: "2px 8px", borderRadius: 4 }}>{previewRef}</span> <span className="text-[var(--muted)]">— assigned on save, not editable after creation.</span></p></div><button aria-label="Close new document" onClick={() => setShowCreate(false)} className="rounded-[6px] border p-2"><X className="h-4 w-4" /></button></div>
                <form onSubmit={handleCreateDoc} className="space-y-4 p-4 sm:p-5">
                  <fieldset><legend className="text-sm font-bold text-[var(--ink)]">How did this document start?</legend><div className="mt-2 space-y-2"><label className="flex cursor-pointer items-start gap-2 rounded-[6px] border border-[var(--line)] p-3 text-sm"><input type="radio" name="start" checked={form.start === "received"} onChange={() => setForm({ ...form, start: "received" })} className="mt-0.5" /><span><strong>Received from:</strong> creates first leg Other Party → CCO Registry.</span></label><label className="flex cursor-pointer items-start gap-2 rounded-[6px] border border-[var(--line)] p-3 text-sm"><input type="radio" name="start" checked={form.start === "created"} onChange={() => setForm({ ...form, start: "created" })} className="mt-0.5" /><span><strong>Created in CCO&apos;s office:</strong> creates marker “Created at CCO Registry”, no IN leg.</span></label></div></fieldset>
                  <div><label className="label" htmlFor="title">Title / subject *</label><input id="title" required className="field" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Letter re staff transfer" /></div>
                  {form.start === "received" && (<div><label className="label" htmlFor="other-party">Received from [Other Party] *</label><input id="other-party" required list="create-locations-from" className="field" value={form.otherParty} onChange={e => setForm({ ...form, otherParty: e.target.value })} placeholder="Where it came from" /><datalist id="create-locations-from">{locationOptions.map(h => <option key={h} value={h} />)}</datalist></div>)}
                  <div className="grid gap-3 sm:grid-cols-2"><div><label className="label" htmlFor="category">Category</label><select id="category" className="field" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{categoryOptions.map(t => <option key={t}>{t}</option>)}</select></div><div><label className="label" htmlFor="priority">Priority</label><select id="priority" className="field" value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>{PRIORITIES.map(t => <option key={t}>{t}</option>)}</select></div><div><label className="label" htmlFor="date">Date</label><input id="date" type="date" className="field" value={form.dateCreated} onChange={e => setForm({ ...form, dateCreated: e.target.value })} /></div><div><label className="label" htmlFor="first-action">First action</label><input id="first-action" className="field" value={form.firstAction} onChange={e => setForm({ ...form, firstAction: e.target.value })} placeholder={form.start === "received" ? "Received and logged" : "Created at CCO Registry"} /></div></div>
                  <label className="flex items-center gap-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={saveNewLocCreate} onChange={e => setSaveNewLocCreate(e.target.checked)} /> Save new Other Party to the People &amp; Locations roster</label>
                  <div><label className="label" htmlFor="notes">Notes</label><textarea id="notes" rows={3} className="field" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Optional context for the file" /></div>
                  {errorMsg && <p className="rounded-[6px] bg-[var(--red-bg)] p-3 text-sm text-[var(--red)]">{errorMsg}</p>}
                  <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { setShowCreate(false); goHome(); }} className="btn-secondary flex items-center gap-1 px-4 py-2.5 text-sm"><ArrowLeft className="h-4 w-4" /> Back to Register</button><button type="button" onClick={() => setShowCreate(false)} className="btn-secondary px-4 py-2.5 text-sm">Cancel</button><button disabled={busy} className="btn-primary px-4 py-2.5 text-sm">{busy ? "Saving…" : "Create document"}</button></div>
                </form>
              </div></div>
            </div>)}
        </>
      )}
    </div>
  );
}
