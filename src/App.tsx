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
 