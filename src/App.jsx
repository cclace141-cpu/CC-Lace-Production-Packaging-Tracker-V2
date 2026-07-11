import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase.js';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend
} from 'recharts';
import {
  Factory, Package, TrendingUp, Clock, AlertTriangle, Plus, Trash2, Download,
  BarChart3, Users, Layers, Building2, Truck, PackageCheck,
  ClipboardList, Search, Printer, LayoutDashboard,
  ArrowDownToLine, ArrowUpFromLine, Boxes, Gauge, Pencil, History as HistoryIcon,
  X, Eye, EyeOff, ChevronUp, ChevronDown, SlidersHorizontal, Menu,
  CheckCircle2, XCircle, Info, TrendingDown
} from 'lucide-react';

/* ---------------------------------------------------------------------- */
/* Tokens                                                                  */
/* ---------------------------------------------------------------------- */
const C = {
  ink: '#1B2430', inkSoft: '#26313F', inkFaint: '#37455A',
  paper: '#EEF1F3', card: '#FFFFFF', border: '#DBE1E6', borderSoft: '#E8ECEF',
  amber: '#E8A33D', amberDeep: '#B9791C', amberBg: '#FCF1DD',
  teal: '#2F6F6B', tealDeep: '#1F4F4C', tealBg: '#E3EFEE',
  red: '#C0503C', redBg: '#F7E7E3',
  textDark: '#1B2430', textMuted: '#64707C', textFaint: '#8B96A1',
};

const FONT_IMPORT = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
* { box-sizing: border-box; font-family: 'Inter', sans-serif; }
.ppms-display { font-family: 'Space Grotesk', sans-serif; }
.ppms-mono { font-family: 'IBM Plex Mono', monospace; }
.ppms-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
.ppms-scroll::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 4px; }
.ppms-ticket { position: relative; border: 1px dashed ${C.amberDeep}; background: ${C.amberBg}; }
input, select, textarea { outline: none; }
input:focus, select:focus, textarea:focus { border-color: ${C.teal} !important; box-shadow: 0 0 0 3px ${C.tealBg}; }
thead.ppms-sticky th { position: sticky; top: 0; background: #fff; z-index: 2; }
@keyframes ppms-toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
.ppms-toast { animation: ppms-toast-in 0.18s ease-out; }
@media (max-width: 860px) {
  .ppms-sidebar { display: none !important; }
  .ppms-mobile-nav { display: flex !important; }
  .ppms-main { padding: 14px !important; }
}
`;

/* ---------------------------------------------------------------------- */
/* Helpers                                                                  */
/* ---------------------------------------------------------------------- */
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const todayStr = () => new Date().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();
const fmtDate = (d) => {
  if (!d) return '-';
  const dt = new Date(d + 'T00:00:00');
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
const fmtDateTime = (iso) => {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (isNaN(dt)) return iso;
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' +
    dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
};
const num = (v) => { const n = Number(v); return isNaN(n) ? 0 : n; };
const sum = (arr, fn) => arr.reduce((a, x) => a + num(fn(x)), 0);
const daysBetween = (d1, d2) => {
  if (!d1 || !d2) return 0;
  const a = new Date(d1 + 'T00:00:00'), b = new Date(d2 + 'T00:00:00');
  return Math.round((b - a) / 86400000);
};
const inRange = (dateStr, from, to) => {
  if (!dateStr) return false;
  if (from && dateStr < from) return false;
  if (to && dateStr > to) return false;
  return true;
};
const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);

function csvDownload(filename, rows) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.join(','), ...rows.map(r => headers.map(h => esc(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* Date presets ------------------------------------------------------------ */
const iso = (d) => d.toISOString().slice(0, 10);
const startOfMonth = (y, m) => new Date(y, m, 1);
const endOfMonth = (y, m) => new Date(y, m + 1, 0);
function presetRange(preset) {
  const today = new Date();
  switch (preset) {
    case 'today': return { from: iso(today), to: iso(today) };
    case 'yesterday': { const d = new Date(today); d.setDate(d.getDate() - 1); return { from: iso(d), to: iso(d) }; }
    case 'last7': { const d = new Date(today); d.setDate(d.getDate() - 6); return { from: iso(d), to: iso(today) }; }
    case 'last15': { const d = new Date(today); d.setDate(d.getDate() - 14); return { from: iso(d), to: iso(today) }; }
    case 'thisMonth': return { from: iso(startOfMonth(today.getFullYear(), today.getMonth())), to: iso(today) };
    case 'lastMonth': { const m = today.getMonth() - 1; const y = today.getFullYear() + (m < 0 ? -1 : 0); const mm = (m + 12) % 12; return { from: iso(startOfMonth(y, mm)), to: iso(endOfMonth(y, mm)) }; }
    case 'thisQuarter': { const q = Math.floor(today.getMonth() / 3); return { from: iso(startOfMonth(today.getFullYear(), q * 3)), to: iso(today) }; }
    case 'lastQuarter': { const q = Math.floor(today.getMonth() / 3) - 1; const y = today.getFullYear() + (q < 0 ? -1 : 0); const qq = (q + 4) % 4; return { from: iso(startOfMonth(y, qq * 3)), to: iso(endOfMonth(y, qq * 3 + 2)) }; }
    case 'thisYear': return { from: `${today.getFullYear()}-01-01`, to: iso(today) };
    default: return { from: '', to: '' };
  }
}
const PRESETS = [
  { id: 'today', label: 'Today' }, { id: 'yesterday', label: 'Yesterday' },
  { id: 'last7', label: 'Last 7 Days' }, { id: 'last15', label: 'Last 15 Days' },
  { id: 'thisMonth', label: 'This Month' }, { id: 'lastMonth', label: 'Last Month' },
  { id: 'thisQuarter', label: 'This Quarter' }, { id: 'lastQuarter', label: 'Last Quarter' },
  { id: 'thisYear', label: 'This Year' },
];

function groupBy(rows, keyFn, labelFn) {
  const map = {};
  rows.forEach((r) => {
    const k = keyFn(r) ?? 'unknown';
    if (!map[k]) map[k] = { key: k, label: labelFn(r), rows: [] };
    map[k].rows.push(r);
  });
  return Object.values(map);
}

/* ---------------------------------------------------------------------- */
/* Storage (Firestore, shared + live) & local (per-browser) prefs           */
/* ---------------------------------------------------------------------- */
const KEYS = { masters: 'masters', production: 'production', dispatch: 'dispatch', receive: 'receive', prodColumns: 'prodColumns' };
const DEFAULT_MASTERS = { machines: [], karigars: [], designs: [], companies: [] };

function subscribeKey(key, fallback, onChange) {
  const ref = doc(db, 'ppms', key);
  return onSnapshot(ref, (snap) => {
    onChange(snap.exists() && snap.data() && snap.data().value !== undefined ? snap.data().value : fallback);
  }, (err) => { console.error('subscribe failed', key, err); onChange(fallback); });
}
async function saveKey(key, value) {
  try { await setDoc(doc(db, 'ppms', key), { value, updatedAt: Date.now() }); return true; }
  catch (e) { console.error('save failed', key, e); return false; }
}
function loadLocal(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
}
function saveLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
}

/* History tracking on records ---------------------------------------------- */
function withHistory(prevRecord, patch) {
  const snapshot = { ...prevRecord };
  delete snapshot.history;
  const history = [...(prevRecord.history || []), { at: nowIso(), ...snapshot }].slice(-20);
  return { ...prevRecord, ...patch, history, updatedAt: nowIso() };
}

/* ---------------------------------------------------------------------- */
/* Toasts                                                                   */
/* ---------------------------------------------------------------------- */
function ToastHost({ toasts, dismiss }) {
  return (
    <div style={{ position: 'fixed', bottom: 18, right: 18, zIndex: 200, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 320 }}>
      {toasts.map((t) => (
        <div key={t.id} className="ppms-toast" style={{
          background: C.ink, color: '#fff', borderRadius: 9, padding: '10px 14px',
          display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
        }}>
          {t.type === 'error' ? <XCircle size={15} color={C.red} /> : t.type === 'info' ? <Info size={15} color={C.amber} /> : <CheckCircle2 size={15} color={C.teal} />}
          <span style={{ flex: 1 }}>{t.msg}</span>
          <button onClick={() => dismiss(t.id)} style={{ background: 'transparent', border: 'none', color: C.textFaint, cursor: 'pointer' }}><X size={13} /></button>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Small UI atoms                                                          */
/* ---------------------------------------------------------------------- */
function Card({ children, style, ...rest }) {
  return <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, ...style }} {...rest}>{children}</div>;
}

function StatCard({ icon: Icon, label, value, sub, accent }) {
  return (
    <Card style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: C.textMuted, letterSpacing: 0.3, textTransform: 'uppercase' }}>{label}</span>
        <div style={{ width: 26, height: 26, borderRadius: 7, background: accent ? accent + '22' : C.tealBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon size={14} color={accent || C.teal} />
        </div>
      </div>
      <div className="ppms-display" style={{ fontSize: 24, fontWeight: 700, color: C.textDark, lineHeight: 1 }}>{value}</div>
      {sub ? <div style={{ fontSize: 11.5, color: C.textFaint }}>{sub}</div> : null}
    </Card>
  );
}

function SectionHead({ title, subtitle, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
      <div>
        <h2 className="ppms-display" style={{ fontSize: 20, fontWeight: 700, color: C.textDark, margin: 0 }}>{title}</h2>
        {subtitle ? <div style={{ fontSize: 12.5, color: C.textMuted, marginTop: 3 }}>{subtitle}</div> : null}
      </div>
      {right}
    </div>
  );
}

function Btn({ children, onClick, variant = 'primary', icon: Icon, size = 'md', disabled, style }) {
  const palettes = {
    primary: { bg: C.teal, fg: '#fff', border: C.teal },
    amber: { bg: C.amber, fg: '#fff', border: C.amber },
    ghost: { bg: 'transparent', fg: C.textDark, border: C.border },
    danger: { bg: 'transparent', fg: C.red, border: C.redBg },
  };
  const p = palettes[variant] || palettes.primary;
  const pad = size === 'sm' ? '7px 11px' : size === 'lg' ? '12px 20px' : '10px 16px';
  const fontSize = size === 'lg' ? 13.5 : 12.5;
  return (
    <button onClick={disabled ? undefined : onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, background: p.bg, color: p.fg,
      border: `1px solid ${p.border}`, borderRadius: 8, padding: pad, fontSize, fontWeight: 600,
      cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1, whiteSpace: 'nowrap', ...style,
    }}
      onMouseEnter={(e) => !disabled && (e.currentTarget.style.filter = 'brightness(0.94)')}
      onMouseLeave={(e) => (e.currentTarget.style.filter = 'none')}>
      {Icon ? <Icon size={14} /> : null}{children}
    </button>
  );
}

function IconBtn({ icon: Icon, onClick, title, color }) {
  return (
    <button onClick={onClick} title={title} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: color || C.textFaint, padding: 5, borderRadius: 6, display: 'inline-flex' }}
      onMouseEnter={(e) => (e.currentTarget.style.background = C.paper)} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
      <Icon size={14} />
    </button>
  );
}

function Field({ label, children, span }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 5, gridColumn: span ? `span ${span}` : undefined }}>
    <label style={{ fontSize: 11.5, fontWeight: 600, color: C.textMuted }}>{label}</label>{children}
  </div>;
}
const inputStyle = { border: `1px solid ${C.border}`, borderRadius: 7, padding: '9px 11px', fontSize: 13, color: C.textDark, background: '#fff', width: '100%' };
function TIn(props) { return <input style={inputStyle} {...props} />; }
function TSelect({ children, ...props }) { return <select style={{ ...inputStyle, cursor: 'pointer' }} {...props}>{children}</select>; }

function Pill({ children, tone = 'muted' }) {
  const tones = { muted: { bg: C.borderSoft, fg: C.textMuted }, teal: { bg: C.tealBg, fg: C.tealDeep }, amber: { bg: C.amberBg, fg: C.amberDeep }, red: { bg: C.redBg, fg: C.red } };
  const t = tones[tone];
  return <span style={{ background: t.bg, color: t.fg, fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, whiteSpace: 'nowrap' }}>{children}</span>;
}
function Ticket({ chalanNo }) {
  return <span className="ppms-ticket ppms-mono" style={{ padding: '3px 9px', borderRadius: 5, fontSize: 11.5, fontWeight: 600, color: C.amberDeep, display: 'inline-block' }}>#{chalanNo || '—'}</span>;
}
function EmptyState({ icon: Icon, text }) {
  return <div style={{ padding: '40px 20px', textAlign: 'center', color: C.textFaint }}>
    <Icon size={28} style={{ marginBottom: 10, opacity: 0.45 }} /><div style={{ fontSize: 13 }}>{text}</div>
  </div>;
}
function DeleteBtn({ onConfirm }) {
  const [confirming, setConfirming] = useState(false);
  if (confirming) return (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      <button onClick={() => { onConfirm(); setConfirming(false); }} style={{ fontSize: 11, fontWeight: 700, color: C.red, background: C.redBg, border: 'none', borderRadius: 5, padding: '4px 7px', cursor: 'pointer' }}>Confirm</button>
      <button onClick={() => setConfirming(false)} style={{ fontSize: 11, color: C.textMuted, background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px 6px' }}>Cancel</button>
    </span>
  );
  return <IconBtn icon={Trash2} title="Delete" onClick={() => setConfirming(true)} />;
}

function Modal({ title, onClose, children, width = 560 }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(27,36,48,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 18 }} onClick={onClose}>
      <div className="ppms-scroll" style={{ background: '#fff', borderRadius: 12, padding: 20, width, maxWidth: '94vw', maxHeight: '86vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div className="ppms-display" style={{ fontWeight: 700, fontSize: 16 }}>{title}</div>
          <IconBtn icon={X} onClick={onClose} title="Close" />
        </div>
        {children}
      </div>
    </div>
  );
}

function Table({ columns, rows, emptyIcon, emptyText, sticky, maxHeight }) {
  if (!rows.length) return <EmptyState icon={emptyIcon || ClipboardList} text={emptyText || 'No records yet.'} />;
  return (
    <div className="ppms-scroll" style={{ overflowX: 'auto', maxHeight: maxHeight || undefined, overflowY: maxHeight ? 'auto' : undefined }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
        <thead className={sticky ? 'ppms-sticky' : undefined}>
          <tr>{columns.map((c) => (
            <th key={c.key} style={{ textAlign: c.align || 'left', padding: '9px 10px', color: C.textMuted, fontWeight: 600, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.3, borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' }}>{c.label}</th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id || i} style={{ borderBottom: `1px solid ${C.borderSoft}` }}>
              {columns.map((c) => (
                <td key={c.key} style={{ padding: '10px 10px', color: C.textDark, textAlign: c.align || 'left', whiteSpace: 'nowrap' }}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* Row actions cluster (edit / history / delete) */
function RowActions({ onEdit, onHistory, onDelete, hasHistory }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      <IconBtn icon={Pencil} title="Edit" onClick={onEdit} />
      {hasHistory ? <IconBtn icon={HistoryIcon} title="View history" onClick={onHistory} /> : null}
      <DeleteBtn onConfirm={onDelete} />
    </span>
  );
}

function HistoryModal({ record, onClose, fields }) {
  const versions = [...(record.history || [])].reverse();
  return (
    <Modal title="Edit history" onClose={onClose} width={620}>
      {versions.length === 0 ? <EmptyState icon={HistoryIcon} text="No edits yet — this is the original entry." /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {versions.map((v, i) => (
            <Card key={i} style={{ padding: 12 }}>
              <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 6 }}>Before edit on {fmtDateTime(v.at)}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 6 }}>
                {fields.map((f) => (
                  <div key={f.key}>
                    <div style={{ fontSize: 10.5, color: C.textMuted, fontWeight: 600 }}>{f.label}</div>
                    <div style={{ fontSize: 12.5 }}>{f.render ? f.render(v) : (v[f.key] ?? '—')}</div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* Date preset + filter bar -------------------------------------------------- */
function DatePresets({ filters, setFilters }) {
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {PRESETS.map((p) => (
        <button key={p.id} onClick={() => setFilters((f) => ({ ...f, ...presetRange(p.id), preset: p.id }))}
          style={{
            padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
            border: `1px solid ${filters.preset === p.id ? C.teal : C.border}`,
            background: filters.preset === p.id ? C.tealBg : '#fff',
            color: filters.preset === p.id ? C.tealDeep : C.textMuted,
          }}>{p.label}</button>
      ))}
    </div>
  );
}

function FilterBar({ filters, setFilters, masters, showCompany = true, showMachine = true, showKarigar = true, showSearch = false, searchPlaceholder }) {
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v, preset: k === 'from' || k === 'to' ? 'custom' : f.preset }));
  return (
    <Card style={{ padding: 14, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <DatePresets filters={filters} setFilters={setFilters} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <Field label="From"><TIn type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} /></Field>
        <Field label="To"><TIn type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} /></Field>
        {showMachine && <Field label="Machine"><TSelect value={filters.machineId} onChange={(e) => set('machineId', e.target.value)}>
          <option value="">All machines</option>{masters.machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </TSelect></Field>}
        {showKarigar && <Field label="Karigar"><TSelect value={filters.karigarId} onChange={(e) => set('karigarId', e.target.value)}>
          <option value="">All karigars</option>{masters.karigars.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
        </TSelect></Field>}
        <Field label="Design"><TSelect value={filters.designId} onChange={(e) => set('designId', e.target.value)}>
          <option value="">All designs</option>{masters.designs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </TSelect></Field>
        {showCompany && <Field label="Company"><TSelect value={filters.companyId} onChange={(e) => set('companyId', e.target.value)}>
          <option value="">All companies</option>{masters.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </TSelect></Field>}
        {showSearch && <Field label="Search"><div style={{ position: 'relative' }}>
          <Search size={13} style={{ position: 'absolute', left: 9, top: 11, color: C.textFaint }} />
          <TIn placeholder={searchPlaceholder || 'Search…'} value={filters.q || ''} onChange={(e) => set('q', e.target.value)} style={{ paddingLeft: 28 }} />
        </div></Field>}
        <Btn variant="ghost" size="sm" onClick={() => setFilters({ from: '', to: '', machineId: '', karigarId: '', designId: '', companyId: '', q: '', preset: '' })}>Clear</Btn>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------------- */
/* Sidebar / mobile nav                                                     */
/* ---------------------------------------------------------------------- */
const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'production', label: 'Production Entry', icon: Factory },
  { id: 'dispatch', label: 'Packing Dispatch', icon: ArrowUpFromLine },
  { id: 'receive', label: 'Packing Receive', icon: ArrowDownToLine },
  { id: 'pending', label: 'Pending Tracker', icon: Clock },
  { id: 'masters', label: 'Masters', icon: Boxes },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

function Sidebar({ active, setActive, counts }) {
  return (
    <div className="ppms-sidebar" style={{ width: 224, flexShrink: 0, background: C.ink, minHeight: '100%', display: 'flex', flexDirection: 'column', padding: '18px 12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '4px 8px 20px' }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: C.amber, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Gauge size={16} color={C.ink} /></div>
        <div><div className="ppms-display" style={{ color: '#fff', fontWeight: 700, fontSize: 13.5, lineHeight: 1.1 }}>Karkhana</div>
          <div style={{ color: C.textFaint, fontSize: 10, letterSpacing: 0.4 }}>PRODUCTION &amp; PACKING</div></div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {NAV.map((n) => {
          const isActive = active === n.id; const Icon = n.icon; const badge = counts && counts[n.id];
          return (
            <button key={n.id} onClick={() => setActive(n.id)} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '10px 10px', borderRadius: 8, border: 'none', cursor: 'pointer', textAlign: 'left',
              background: isActive ? C.inkFaint : 'transparent', color: isActive ? '#fff' : C.textFaint, fontSize: 13, fontWeight: 500,
            }}>
              <Icon size={15} color={isActive ? C.amber : C.textFaint} /><span style={{ flex: 1 }}>{n.label}</span>
              {badge ? <span style={{ background: isActive ? C.amber : C.inkSoft, color: isActive ? C.ink : C.textFaint, fontSize: 10.5, fontWeight: 700, padding: '1px 6px', borderRadius: 999 }}>{badge}</span> : null}
            </button>
          );
        })}
      </div>
      <div style={{ marginTop: 16, padding: '10px 8px', borderTop: `1px solid ${C.inkSoft}` }}>
        <div style={{ fontSize: 10.5, color: C.textFaint, lineHeight: 1.5 }}>Shared workspace — live for everyone on this link.</div>
      </div>
    </div>
  );
}

function MobileNav({ active, setActive }) {
  const [open, setOpen] = useState(false);
  const current = NAV.find((n) => n.id === active);
  return (
    <div className="ppms-mobile-nav" style={{ display: 'none', flexDirection: 'column', background: C.ink, position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Gauge size={16} color={C.amber} />
          <span className="ppms-display" style={{ color: '#fff', fontWeight: 700, fontSize: 13.5 }}>{current?.label}</span>
        </div>
        <IconBtn icon={Menu} title="Menu" color="#fff" onClick={() => setOpen((o) => !o)} />
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: `1px solid ${C.inkSoft}` }}>
          {NAV.map((n) => (
            <button key={n.id} onClick={() => { setActive(n.id); setOpen(false); }} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', border: 'none', cursor: 'pointer', textAlign: 'left',
              background: active === n.id ? C.inkFaint : 'transparent', color: active === n.id ? '#fff' : C.textFaint, fontSize: 13.5,
            }}><n.icon size={15} color={active === n.id ? C.amber : C.textFaint} />{n.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Masters Panel                                                           */
/* ---------------------------------------------------------------------- */
function MasterList({ title, icon: Icon, items, onAdd, onDelete, extraField, companies }) {
  const [name, setName] = useState(''); const [companyId, setCompanyId] = useState('');
  const submit = () => { if (!name.trim()) return; onAdd({ name: name.trim(), companyId: companyId || null }); setName(''); setCompanyId(''); };
  return (
    <Card style={{ padding: 16, flex: '1 1 280px', minWidth: 260 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Icon size={16} color={C.teal} /><span className="ppms-display" style={{ fontWeight: 700, fontSize: 14 }}>{title}</span><Pill>{items.length}</Pill>
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <TIn placeholder={`New ${title.slice(0, -1).toLowerCase()} name`} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !extraField && submit()} />
        {extraField ? <TSelect value={companyId} onChange={(e) => setCompanyId(e.target.value)} style={{ maxWidth: 140 }}>
          <option value="">Company (opt.)</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </TSelect> : null}
        <Btn icon={Plus} onClick={submit} size="sm">Add</Btn>
      </div>
      <div className="ppms-scroll" style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {items.length === 0 ? <div style={{ fontSize: 12, color: C.textFaint, padding: '8px 2px' }}>None added yet.</div> : null}
        {items.map((it) => (
          <div key={it.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 6, background: C.paper }}>
            <div style={{ fontSize: 12.5, color: C.textDark }}>{it.name}{extraField && it.companyId ? <span style={{ color: C.textFaint }}> · {companies.find(c => c.id === it.companyId)?.name || ''}</span> : null}</div>
            <DeleteBtn onConfirm={() => onDelete(it.id)} />
          </div>
        ))}
      </div>
    </Card>
  );
}

function MastersPanel({ masters, api }) {
  return (
    <div>
      <SectionHead title="Master Data" subtitle="Set these up once — machines, karigars, designs and companies feed every form in the system." />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        <MasterList title="Machines" icon={Factory} items={masters.machines} onAdd={(v) => api.addMaster('machines', v)} onDelete={(id) => api.deleteMaster('machines', id)} companies={masters.companies} />
        <MasterList title="Karigars" icon={Users} items={masters.karigars} onAdd={(v) => api.addMaster('karigars', v)} onDelete={(id) => api.deleteMaster('karigars', id)} companies={masters.companies} />
        <MasterList title="Companies" icon={Building2} items={masters.companies} onAdd={(v) => api.addMaster('companies', v)} onDelete={(id) => api.deleteMaster('companies', id)} companies={masters.companies} />
        <MasterList title="Designs" icon={Layers} items={masters.designs} extraField onAdd={(v) => api.addMaster('designs', v)} onDelete={(id) => api.deleteMaster('designs', id)} companies={masters.companies} />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Column customization (Production table)                                  */
/* ---------------------------------------------------------------------- */
const BASE_PROD_COLUMNS = [
  { key: 'date', label: 'Date', builtin: true },
  { key: 'machine', label: 'Machine', builtin: true },
  { key: 'karigar', label: 'Karigar', builtin: true },
  { key: 'company', label: 'Company', builtin: true },
  { key: 'design', label: 'Design', builtin: true },
  { key: 'katai', label: 'Katai', builtin: true },
  { key: 'pcs', label: 'PCS', builtin: true },
  { key: 'remarks', label: 'Remarks', builtin: true },
];
const PROD_COL_PREF_KEY = 'ppms:prodColumnPrefs:v1';

function ColumnCustomizer({ customCols, onAddCustomCol, onDeleteCustomCol, order, hidden, setOrder, setHidden, onClose }) {
  const [newLabel, setNewLabel] = useState(''); const [newType, setNewType] = useState('text');
  const allCols = [...BASE_PROD_COLUMNS, ...customCols.map((c) => ({ key: c.id, label: c.label, builtin: false, type: c.type }))];
  const ordered = order.length ? order.map((k) => allCols.find((c) => c.key === k)).filter(Boolean).concat(allCols.filter((c) => !order.includes(c.key))) : allCols;

  const move = (key, dir) => {
    const keys = ordered.map((c) => c.key);
    const i = keys.indexOf(key); const j = i + dir;
    if (j < 0 || j >= keys.length) return;
    [keys[i], keys[j]] = [keys[j], keys[i]];
    setOrder(keys);
  };
  const toggleHidden = (key) => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]);

  return (
    <Modal title="Customize Production Columns" onClose={onClose} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
        {ordered.map((c, i) => (
          <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 9px', borderRadius: 7, background: C.paper }}>
            <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: hidden.includes(c.key) ? C.textFaint : C.textDark }}>{c.label}{!c.builtin ? <Pill tone="amber">custom</Pill> : null}</span>
            <IconBtn icon={ChevronUp} title="Move up" onClick={() => move(c.key, -1)} />
            <IconBtn icon={ChevronDown} title="Move down" onClick={() => move(c.key, 1)} />
            <IconBtn icon={hidden.includes(c.key) ? EyeOff : Eye} title={hidden.includes(c.key) ? 'Hidden — click to show' : 'Visible — click to hide'} onClick={() => toggleHidden(c.key)} />
            {!c.builtin ? <IconBtn icon={Trash2} title="Remove column" color={C.red} onClick={() => onDeleteCustomCol(c.key)} /> : null}
          </div>
        ))}
      </div>
      <div style={{ borderTop: `1px solid ${C.borderSoft}`, paddingTop: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Add a new column</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <TIn placeholder="Column name" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
          <TSelect value={newType} onChange={(e) => setNewType(e.target.value)} style={{ maxWidth: 110 }}>
            <option value="text">Text</option><option value="number">Number</option>
          </TSelect>
          <Btn icon={Plus} size="sm" onClick={() => { if (!newLabel.trim()) return; onAddCustomCol({ id: uid(), label: newLabel.trim(), type: newType }); setNewLabel(''); }}>Add</Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* Production Panel                                                        */
/* ---------------------------------------------------------------------- */
const emptyProdForm = { date: todayStr(), machineId: '', karigarId: '', companyId: '', designId: '', katai: '', pcs: '', remarks: '', custom: {} };

function ProductionForm({ masters, customCols, initial, onCancel, onSubmit, submitLabel }) {
  const [form, setForm] = useState(initial || emptyProdForm);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setCustom = (id, v) => setForm((f) => ({ ...f, custom: { ...f.custom, [id]: v } }));
  const designPick = (designId) => {
    const d = masters.designs.find((x) => x.id === designId);
    setForm((f) => ({ ...f, designId, companyId: f.companyId || d?.companyId || '' }));
  };
  const submit = () => {
    if (!form.machineId || !form.karigarId || !form.designId || !form.companyId || form.katai === '' || num(form.katai) <= 0) return;
    onSubmit({ ...form, katai: num(form.katai), pcs: num(form.pcs) });
  };
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        <Field label="Date"><TIn type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></Field>
        <Field label="Machine"><TSelect value={form.machineId} onChange={(e) => set('machineId', e.target.value)}>
          <option value="">Select machine</option>{masters.machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</TSelect></Field>
        <Field label="Karigar"><TSelect value={form.karigarId} onChange={(e) => set('karigarId', e.target.value)}>
          <option value="">Select karigar</option>{masters.karigars.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</TSelect></Field>
        <Field label="Design"><TSelect value={form.designId} onChange={(e) => designPick(e.target.value)}>
          <option value="">Select design</option>{masters.designs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</TSelect></Field>
        <Field label="Company"><TSelect value={form.companyId} onChange={(e) => set('companyId', e.target.value)}>
          <option value="">Select company</option>{masters.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</TSelect></Field>
        <Field label="Katai"><TIn type="number" min="0" placeholder="0" value={form.katai} onChange={(e) => set('katai', e.target.value)} /></Field>
        <Field label="PCS"><TIn type="number" min="0" placeholder="0" value={form.pcs} onChange={(e) => set('pcs', e.target.value)} /></Field>
        <Field label="Remarks" span={2}><TIn placeholder="Optional" value={form.remarks} onChange={(e) => set('remarks', e.target.value)} /></Field>
        {customCols.map((c) => (
          <Field key={c.id} label={c.label}>
            <TIn type={c.type === 'number' ? 'number' : 'text'} value={form.custom?.[c.id] ?? ''} onChange={(e) => setCustom(c.id, e.target.value)} />
          </Field>
        ))}
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
        <Btn icon={Plus} onClick={submit}>{submitLabel || 'Add production entry'}</Btn>
        {onCancel ? <Btn variant="ghost" onClick={onCancel}>Cancel</Btn> : null}
      </div>
    </div>
  );
}

function ProductionPanel({ masters, production, prodColumns, api }) {
  const [filters, setFilters] = useState({ from: '', to: '', machineId: '', karigarId: '', designId: '', companyId: '', preset: '' });
  const [editing, setEditing] = useState(null);
  const [historyRow, setHistoryRow] = useState(null);
  const [customizing, setCustomizing] = useState(false);
  const [order, setOrderState] = useState(() => loadLocal(PROD_COL_PREF_KEY, {}).order || []);
  const [hidden, setHiddenState] = useState(() => loadLocal(PROD_COL_PREF_KEY, {}).hidden || []);
  const setOrder = (o) => { setOrderState(o); saveLocal(PROD_COL_PREF_KEY, { order: o, hidden }); };
  const setHidden = (h) => { setHiddenState(h); saveLocal(PROD_COL_PREF_KEY, { order, hidden: h }); };

  const machineName = (id) => masters.machines.find((m) => m.id === id)?.name || '—';
  const karigarName = (id) => masters.karigars.find((k) => k.id === id)?.name || '—';
  const designName = (id) => masters.designs.find((d) => d.id === id)?.name || '—';
  const companyName = (id) => masters.companies.find((c) => c.id === id)?.name || '—';

  const filtered = useMemo(() => production
    .filter((p) => (!filters.from && !filters.to) || inRange(p.date, filters.from, filters.to))
    .filter((p) => !filters.machineId || p.machineId === filters.machineId)
    .filter((p) => !filters.karigarId || p.karigarId === filters.karigarId)
    .filter((p) => !filters.designId || p.designId === filters.designId)
    .filter((p) => !filters.companyId || p.companyId === filters.companyId)
    .sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))), [production, filters]);

  const totalKatai = sum(filtered, (r) => r.katai);
  const totalPcs = sum(filtered, (r) => r.pcs);
  const canSubmit = masters.machines.length && masters.karigars.length && masters.designs.length && masters.companies.length;

  const allColDefs = [...BASE_PROD_COLUMNS, ...prodColumns.map((c) => ({ key: c.id, label: c.label, builtin: false, type: c.type }))];
  const orderedCols = order.length ? order.map((k) => allColDefs.find((c) => c.key === k)).filter(Boolean).concat(allColDefs.filter((c) => !order.includes(c.key))) : allColDefs;
  const visibleCols = orderedCols.filter((c) => !hidden.includes(c.key));

  const renderCell = (col, r) => {
    switch (col.key) {
      case 'date': return fmtDate(r.date);
      case 'machine': return machineName(r.machineId);
      case 'karigar': return karigarName(r.karigarId);
      case 'company': return companyName(r.companyId);
      case 'design': return designName(r.designId);
      case 'katai': return <span className="ppms-mono" style={{ fontWeight: 600 }}>{r.katai}</span>;
      case 'pcs': return <span className="ppms-mono">{r.pcs}</span>;
      case 'remarks': return r.remarks || <span style={{ color: C.textFaint }}>—</span>;
      default: return r.custom?.[col.key] ?? <span style={{ color: C.textFaint }}>—</span>;
    }
  };
  const tableCols = [
    ...visibleCols.map((c) => ({ key: c.key, label: c.label, align: (c.key === 'katai' || c.key === 'pcs') ? 'right' : 'left', render: (r) => renderCell(c, r) })),
    { key: 'actions', label: '', render: (r) => <RowActions hasHistory={(r.history || []).length > 0} onEdit={() => setEditing(r)} onHistory={() => setHistoryRow(r)} onDelete={() => api.deleteProduction(r.id)} /> },
  ];

  const historyFields = [
    { key: 'date', label: 'Date', render: (v) => fmtDate(v.date) }, { key: 'machineId', label: 'Machine', render: (v) => machineName(v.machineId) },
    { key: 'karigarId', label: 'Karigar', render: (v) => karigarName(v.karigarId) }, { key: 'companyId', label: 'Company', render: (v) => companyName(v.companyId) },
    { key: 'designId', label: 'Design', render: (v) => designName(v.designId) }, { key: 'katai', label: 'Katai' }, { key: 'pcs', label: 'PCS' }, { key: 'remarks', label: 'Remarks' },
  ];

  return (
    <div>
      <SectionHead title="Daily Production Entry" subtitle="Record what each machine and karigar produced today."
        right={<Btn variant="ghost" icon={SlidersHorizontal} size="sm" onClick={() => setCustomizing(true)}>Customize columns</Btn>} />

      {!canSubmit ? <Card style={{ padding: 14, marginBottom: 14, background: C.amberBg, border: `1px solid ${C.amber}55` }}>
        <div style={{ fontSize: 12.5, color: C.amberDeep, fontWeight: 600 }}>Add at least one machine, karigar, company and design in Masters before logging production.</div>
      </Card> : null}

      <Card style={{ padding: 18, marginBottom: 18 }}>
        <ProductionForm masters={masters} customCols={prodColumns} onSubmit={(v) => api.addProduction(v)} />
      </Card>

      <FilterBar filters={filters} setFilters={setFilters} masters={masters} />

      <div style={{ display: 'flex', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <StatCard icon={Factory} label="Entries" value={filtered.length} />
        <StatCard icon={Layers} label="Total Katai" value={totalKatai} accent={C.teal} />
        <StatCard icon={Package} label="Total PCS" value={totalPcs} accent={C.teal} />
        <StatCard icon={TrendingUp} label="Avg Katai / Entry" value={filtered.length ? (totalKatai / filtered.length).toFixed(1) : '0'} />
      </div>

      <Card style={{ padding: 4 }}>
        <Table sticky maxHeight={520} emptyIcon={Factory} emptyText="No production entries match these filters." columns={tableCols} rows={filtered} />
      </Card>

      {editing ? (
        <Modal title="Edit production entry" onClose={() => setEditing(null)} width={640}>
          <ProductionForm masters={masters} customCols={prodColumns} initial={editing} submitLabel="Save changes" onCancel={() => setEditing(null)}
            onSubmit={(v) => { api.updateProduction(editing.id, v); setEditing(null); }} />
        </Modal>
      ) : null}
      {historyRow ? <HistoryModal record={historyRow} fields={historyFields} onClose={() => setHistoryRow(null)} /> : null}
      {customizing ? (
        <ColumnCustomizer customCols={prodColumns} onAddCustomCol={(c) => api.addProdColumn(c)} onDeleteCustomCol={(id) => api.deleteProdColumn(id)}
          order={order} hidden={hidden} setOrder={setOrder} setHidden={setHidden} onClose={() => setCustomizing(false)} />
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Packing Dispatch Panel                                                   */
/* ---------------------------------------------------------------------- */
const emptyDispatchForm = { date: todayStr(), chalanNo: '', companyId: '', designId: '', katai: '', pcs: '', weight: '', goon: '', remarks: '' };

function DispatchForm({ masters, initial, onCancel, onSubmit, submitLabel }) {
  const [form, setForm] = useState(initial || emptyDispatchForm);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = () => {
    if (!form.chalanNo.trim() || !form.companyId || !form.designId) return;
    onSubmit({ ...form, katai: num(form.katai), pcs: num(form.pcs), weight: num(form.weight), goon: num(form.goon) });
  };
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        <Field label="Dispatch Date"><TIn type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></Field>
        <Field label="Chalan Number"><TIn placeholder="e.g. CH-1042" value={form.chalanNo} onChange={(e) => set('chalanNo', e.target.value)} /></Field>
        <Field label="Company"><TSelect value={form.companyId} onChange={(e) => set('companyId', e.target.value)}>
          <option value="">Select company</option>{masters.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</TSelect></Field>
        <Field label="Design"><TSelect value={form.designId} onChange={(e) => set('designId', e.target.value)}>
          <option value="">Select design</option>{masters.designs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</TSelect></Field>
        <Field label="Katai"><TIn type="number" min="0" value={form.katai} onChange={(e) => set('katai', e.target.value)} /></Field>
        <Field label="PCS"><TIn type="number" min="0" value={form.pcs} onChange={(e) => set('pcs', e.target.value)} /></Field>
        <Field label="Weight (kg)"><TIn type="number" min="0" step="0.01" value={form.weight} onChange={(e) => set('weight', e.target.value)} /></Field>
        <Field label="Goon (Thelas)"><TIn type="number" min="0" value={form.goon} onChange={(e) => set('goon', e.target.value)} /></Field>
        <Field label="Remarks" span={2}><TIn placeholder="Optional" value={form.remarks} onChange={(e) => set('remarks', e.target.value)} /></Field>
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
        <Btn icon={Plus} variant="amber" onClick={submit}>{submitLabel || 'Log dispatch'}</Btn>
        {onCancel ? <Btn variant="ghost" onClick={onCancel}>Cancel</Btn> : null}
      </div>
    </div>
  );
}

function DispatchPanel({ masters, dispatch, api }) {
  const [filters, setFilters] = useState({ from: '', to: '', designId: '', companyId: '', q: '', preset: '' });
  const [editing, setEditing] = useState(null); const [historyRow, setHistoryRow] = useState(null);
  const companyName = (id) => masters.companies.find((c) => c.id === id)?.name || '—';
  const designName = (id) => masters.designs.find((d) => d.id === id)?.name || '—';
  const canSubmit = masters.companies.length && masters.designs.length;

  const q = (filters.q || '').toLowerCase().trim();
  const filtered = useMemo(() => dispatch
    .filter((d) => (!filters.from && !filters.to) || inRange(d.date, filters.from, filters.to))
    .filter((d) => !filters.designId || d.designId === filters.designId)
    .filter((d) => !filters.companyId || d.companyId === filters.companyId)
    .filter((d) => !q || [companyName(d.companyId), designName(d.designId), d.chalanNo, d.remarks, d.date].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))), [dispatch, filters, masters]);

  const historyFields = [
    { key: 'date', label: 'Date', render: (v) => fmtDate(v.date) }, { key: 'chalanNo', label: 'Chalan' }, { key: 'companyId', label: 'Company', render: (v) => companyName(v.companyId) },
    { key: 'designId', label: 'Design', render: (v) => designName(v.designId) }, { key: 'katai', label: 'Katai' }, { key: 'pcs', label: 'PCS' }, { key: 'weight', label: 'Weight' }, { key: 'goon', label: 'Goon' },
  ];

  return (
    <div>
      <SectionHead title="Packing Dispatch Entry" subtitle="Log katai leaving production for the packing unit." />
      {!canSubmit ? <Card style={{ padding: 14, marginBottom: 14, background: C.amberBg, border: `1px solid ${C.amber}55` }}>
        <div style={{ fontSize: 12.5, color: C.amberDeep, fontWeight: 600 }}>Add at least one company and design in Masters first.</div></Card> : null}
      <Card style={{ padding: 18, marginBottom: 18 }}><DispatchForm masters={masters} onSubmit={(v) => api.addDispatch(v)} /></Card>

      <FilterBar filters={filters} setFilters={setFilters} masters={masters} showMachine={false} showKarigar={false} showSearch searchPlaceholder="Search company, design, chalan…" />

      <Card style={{ padding: 4 }}>
        <Table sticky maxHeight={520} emptyIcon={ArrowUpFromLine} emptyText="No dispatch entries match these filters." columns={[
          { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) },
          { key: 'chalan', label: 'Chalan', render: (r) => <Ticket chalanNo={r.chalanNo} /> },
          { key: 'company', label: 'Company', render: (r) => companyName(r.companyId) },
          { key: 'design', label: 'Design', render: (r) => designName(r.designId) },
          { key: 'katai', label: 'Katai', align: 'right', render: (r) => <span className="ppms-mono" style={{ fontWeight: 600 }}>{r.katai}</span> },
          { key: 'pcs', label: 'PCS', align: 'right', render: (r) => <span className="ppms-mono">{r.pcs}</span> },
          { key: 'weight', label: 'Weight (kg)', align: 'right', render: (r) => <span className="ppms-mono">{r.weight}</span> },
          { key: 'goon', label: 'Goon', align: 'right', render: (r) => <span className="ppms-mono">{r.goon}</span> },
          { key: 'actions', label: '', render: (r) => <RowActions hasHistory={(r.history || []).length > 0} onEdit={() => setEditing(r)} onHistory={() => setHistoryRow(r)} onDelete={() => api.deleteDispatch(r.id)} /> },
        ]} rows={filtered} />
      </Card>

      {editing ? <Modal title="Edit dispatch entry" onClose={() => setEditing(null)} width={640}>
        <DispatchForm masters={masters} initial={editing} submitLabel="Save changes" onCancel={() => setEditing(null)} onSubmit={(v) => { api.updateDispatch(editing.id, v); setEditing(null); }} />
      </Modal> : null}
      {historyRow ? <HistoryModal record={historyRow} fields={historyFields} onClose={() => setHistoryRow(null)} /> : null}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Packing Receive Panel                                                    */
/* ---------------------------------------------------------------------- */
const emptyReceiveForm = { date: todayStr(), companyId: '', designId: '', katai: '', pcsSent: '', pcsReceived: '', weightReceived: '', goon: '', remarks: '' };

function ReceiveForm({ masters, initial, onCancel, onSubmit, submitLabel }) {
  const [form, setForm] = useState(initial || emptyReceiveForm);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const wastage = Math.max(0, num(form.pcsSent) - num(form.pcsReceived));
  const wastagePct = pct(wastage, num(form.pcsSent));
  const submit = () => {
    if (!form.companyId || !form.designId) return;
    onSubmit({
      ...form, katai: num(form.katai), pcsSent: num(form.pcsSent), pcsReceived: num(form.pcsReceived),
      weightReceived: num(form.weightReceived), goon: num(form.goon), wastagePcs: wastage,
    });
  };
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        <Field label="Receive Date"><TIn type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></Field>
        <Field label="Company"><TSelect value={form.companyId} onChange={(e) => set('companyId', e.target.value)}>
          <option value="">Select company</option>{masters.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</TSelect></Field>
        <Field label="Design"><TSelect value={form.designId} onChange={(e) => set('designId', e.target.value)}>
          <option value="">Select design</option>{masters.designs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</TSelect></Field>
        <Field label="Katai"><TIn type="number" min="0" value={form.katai} onChange={(e) => set('katai', e.target.value)} /></Field>
        <Field label="PCS Sent (per chalan slip)"><TIn type="number" min="0" value={form.pcsSent} onChange={(e) => set('pcsSent', e.target.value)} /></Field>
        <Field label="PCS Received"><TIn type="number" min="0" value={form.pcsReceived} onChange={(e) => set('pcsReceived', e.target.value)} /></Field>
        <Field label="Weight Received (kg)"><TIn type="number" min="0" step="0.01" value={form.weightReceived} onChange={(e) => set('weightReceived', e.target.value)} /></Field>
        <Field label="Goon (Received Thelas)"><TIn type="number" min="0" value={form.goon} onChange={(e) => set('goon', e.target.value)} /></Field>
        <Field label="Wastage (PCS) — auto"><TIn disabled value={`${wastage} (${wastagePct.toFixed(1)}%)`} style={{ background: C.paper, color: C.textMuted }} /></Field>
        <Field label="Remarks" span={2}><TIn placeholder="Optional" value={form.remarks} onChange={(e) => set('remarks', e.target.value)} /></Field>
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
        <Btn icon={Plus} onClick={submit}>{submitLabel || 'Log receipt'}</Btn>
        {onCancel ? <Btn variant="ghost" onClick={onCancel}>Cancel</Btn> : null}
      </div>
    </div>
  );
}

function ReceivePanel({ masters, receive, api }) {
  const [filters, setFilters] = useState({ from: '', to: '', designId: '', companyId: '', q: '', preset: '' });
  const [editing, setEditing] = useState(null); const [historyRow, setHistoryRow] = useState(null);
  const companyName = (id) => masters.companies.find((c) => c.id === id)?.name || '—';
  const designName = (id) => masters.designs.find((d) => d.id === id)?.name || '—';
  const canSubmit = masters.companies.length && masters.designs.length;

  const q = (filters.q || '').toLowerCase().trim();
  const filtered = useMemo(() => receive
    .filter((r) => (!filters.from && !filters.to) || inRange(r.date, filters.from, filters.to))
    .filter((r) => !filters.designId || r.designId === filters.designId)
    .filter((r) => !filters.companyId || r.companyId === filters.companyId)
    .filter((r) => !q || [companyName(r.companyId), designName(r.designId), r.remarks, r.date].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))), [receive, filters, masters]);

  const historyFields = [
    { key: 'date', label: 'Date', render: (v) => fmtDate(v.date) }, { key: 'companyId', label: 'Company', render: (v) => companyName(v.companyId) },
    { key: 'designId', label: 'Design', render: (v) => designName(v.designId) }, { key: 'katai', label: 'Katai' }, { key: 'pcsSent', label: 'PCS Sent' },
    { key: 'pcsReceived', label: 'PCS Received' }, { key: 'weightReceived', label: 'Weight' }, { key: 'goon', label: 'Goon' }, { key: 'wastagePcs', label: 'Wastage' },
  ];

  return (
    <div>
      <SectionHead title="Packing Receive Entry" subtitle="Log packed goods coming back from the packing unit." />
      {!canSubmit ? <Card style={{ padding: 14, marginBottom: 14, background: C.amberBg, border: `1px solid ${C.amber}55` }}>
        <div style={{ fontSize: 12.5, color: C.amberDeep, fontWeight: 600 }}>Add at least one company and design in Masters first.</div></Card> : null}
      <Card style={{ padding: 18, marginBottom: 18 }}><ReceiveForm masters={masters} onSubmit={(v) => api.addReceive(v)} /></Card>

      <FilterBar filters={filters} setFilters={setFilters} masters={masters} showMachine={false} showKarigar={false} showSearch searchPlaceholder="Search company, design…" />

      <Card style={{ padding: 4 }}>
        <Table sticky maxHeight={520} emptyIcon={ArrowDownToLine} emptyText="No receiving entries match these filters." columns={[
          { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) },
          { key: 'company', label: 'Company', render: (r) => companyName(r.companyId) },
          { key: 'design', label: 'Design', render: (r) => designName(r.designId) },
          { key: 'katai', label: 'Katai', align: 'right', render: (r) => <span className="ppms-mono" style={{ fontWeight: 600 }}>{r.katai}</span> },
          { key: 'pcsSent', label: 'PCS Sent', align: 'right', render: (r) => <span className="ppms-mono">{r.pcsSent}</span> },
          { key: 'pcsReceived', label: 'PCS Recv', align: 'right', render: (r) => <span className="ppms-mono">{r.pcsReceived}</span> },
          { key: 'weightReceived', label: 'Weight (kg)', align: 'right', render: (r) => <span className="ppms-mono">{r.weightReceived}</span> },
          { key: 'goon', label: 'Goon', align: 'right', render: (r) => <span className="ppms-mono">{r.goon}</span> },
          { key: 'wastagePcs', label: 'Wastage (PCS)', align: 'right', render: (r) => <span className="ppms-mono" style={{ fontWeight: 700, color: r.wastagePcs > 0 ? C.red : C.teal }}>{r.wastagePcs}</span> },
          { key: 'actions', label: '', render: (r) => <RowActions hasHistory={(r.history || []).length > 0} onEdit={() => setEditing(r)} onHistory={() => setHistoryRow(r)} onDelete={() => api.deleteReceive(r.id)} /> },
        ]} rows={filtered} />
      </Card>

      {editing ? <Modal title="Edit receive entry" onClose={() => setEditing(null)} width={680}>
        <ReceiveForm masters={masters} initial={editing} submitLabel="Save changes" onCancel={() => setEditing(null)} onSubmit={(v) => { api.updateReceive(editing.id, v); setEditing(null); }} />
      </Modal> : null}
      {historyRow ? <HistoryModal record={historyRow} fields={historyFields} onClose={() => setHistoryRow(null)} /> : null}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Pending & Wastage analytics (Company + Design aggregate model)           */
/* ---------------------------------------------------------------------- */
const OVERDUE_DAYS = 7;

function usePackingAnalytics(masters, dispatch, receive) {
  return useMemo(() => {
    const companyName = (id) => masters.companies.find((c) => c.id === id)?.name || 'Unknown';
    const designName = (id) => masters.designs.find((d) => d.id === id)?.name || 'Unknown';
    const today = todayStr();

    const groups = {};
    const ensure = (companyId, designId) => {
      const k = `${companyId}|${designId}`;
      if (!groups[k]) groups[k] = {
        key: k, companyId, designId, companyLabel: companyName(companyId), designLabel: designName(designId),
        dKatai: 0, dPcs: 0, dWeight: 0, dGoon: 0, lastDispatchDate: null,
        rKatai: 0, rPcsReceived: 0, rPcsSent: 0, rWeight: 0, rGoon: 0, wastage: 0,
      };
      return groups[k];
    };
    dispatch.forEach((d) => {
      const g = ensure(d.companyId, d.designId);
      g.dKatai += num(d.katai); g.dPcs += num(d.pcs); g.dWeight += num(d.weight); g.dGoon += num(d.goon);
      if (!g.lastDispatchDate || d.date > g.lastDispatchDate) g.lastDispatchDate = d.date;
    });
    receive.forEach((r) => {
      const g = ensure(r.companyId, r.designId);
      g.rKatai += num(r.katai); g.rPcsReceived += num(r.pcsReceived); g.rPcsSent += num(r.pcsSent);
      g.rWeight += num(r.weightReceived); g.rGoon += num(r.goon);
      g.wastage += Math.max(0, num(r.pcsSent) - num(r.pcsReceived));
    });

    const rows = Object.values(groups).map((g) => {
      const pendingKatai = Math.max(0, g.dKatai - g.rKatai);
      const pendingPcs = Math.max(0, g.dPcs - g.rPcsReceived);
      const pendingWeight = Math.max(0, g.dWeight - g.rWeight);
      const pendingGoon = Math.max(0, g.dGoon - g.rGoon);
      const pendingDays = g.lastDispatchDate ? daysBetween(g.lastDispatchDate, today) : 0;
      let status = 'Received';
      if (pendingPcs > 0 || pendingKatai > 0) status = pendingDays > OVERDUE_DAYS ? 'Overdue' : 'Pending';
      const wastagePct = pct(g.wastage, g.rPcsSent);
      return { ...g, pendingKatai, pendingPcs, pendingWeight, pendingGoon, pendingDays, status, wastagePct };
    });

    const pendingRows = rows.filter((r) => r.status !== 'Received').sort((a, b) => b.pendingDays - a.pendingDays);
    const wastageRows = rows.filter((r) => r.rPcsSent > 0).sort((a, b) => b.wastage - a.wastage);

    const totals = {
      pendingGroups: pendingRows.length,
      pendingKatai: sum(pendingRows, (r) => r.pendingKatai),
      pendingPcs: sum(pendingRows, (r) => r.pendingPcs),
      pendingWeight: sum(pendingRows, (r) => r.pendingWeight),
      pendingGoon: sum(pendingRows, (r) => r.pendingGoon),
      totalWastage: sum(wastageRows, (r) => r.wastage),
      totalPcsSent: sum(wastageRows, (r) => r.rPcsSent),
    };
    totals.wastagePct = pct(totals.totalWastage, totals.totalPcsSent);

    const highest = wastageRows.length ? wastageRows.reduce((a, b) => (b.wastagePct > a.wastagePct ? b : a)) : null;
    const lowest = wastageRows.length ? wastageRows.reduce((a, b) => (b.wastagePct < a.wastagePct ? b : a)) : null;

    return { rows, pendingRows, wastageRows, totals, highest, lowest };
  }, [masters, dispatch, receive]);
}

function StatusPill({ status }) {
  const tone = status === 'Received' ? 'teal' : status === 'Overdue' ? 'red' : 'amber';
  return <Pill tone={tone}>{status}</Pill>;
}

function PendingPanel({ masters, dispatch, receive }) {
  const { pendingRows, wastageRows, totals, highest, lowest } = usePackingAnalytics(masters, dispatch, receive);

  return (
    <div>
      <SectionHead title="Pending Packing Tracker" subtitle="Live view of everything currently sitting with the packing unit — matched by company + design." />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
        <StatCard icon={Layers} label="Pending Katai" value={totals.pendingKatai} accent={C.amber} />
        <StatCard icon={Package} label="Pending PCS" value={totals.pendingPcs} accent={C.amber} />
        <StatCard icon={Gauge} label="Pending Weight (kg)" value={totals.pendingWeight.toFixed(1)} accent={C.amber} />
        <StatCard icon={Truck} label="Pending Goon" value={totals.pendingGoon} accent={C.amber} />
        <StatCard icon={AlertTriangle} label="Total Wastage (PCS)" value={totals.totalWastage} accent={C.red} />
        <StatCard icon={TrendingDown} label="Wastage %" value={`${totals.wastagePct.toFixed(1)}%`} accent={C.red} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div className="ppms-display" style={{ fontWeight: 700, fontSize: 14.5 }}>Pending by Design</div>
      </div>
      <Card style={{ padding: 4, marginBottom: 22 }}>
        <Table sticky maxHeight={420} emptyIcon={ClipboardList} emptyText="Nothing pending — everything dispatched has come back." columns={[
          { key: 'designLabel', label: 'Design' }, { key: 'companyLabel', label: 'Company' },
          { key: 'lastDispatchDate', label: 'Last Dispatch', render: (r) => fmtDate(r.lastDispatchDate) },
          { key: 'pendingKatai', label: 'Pending Katai', align: 'right' },
          { key: 'pendingPcs', label: 'Pending PCS', align: 'right', render: (r) => <span className="ppms-mono" style={{ fontWeight: 700, color: C.amberDeep }}>{r.pendingPcs}</span> },
          { key: 'pendingWeight', label: 'Pending Wt (kg)', align: 'right', render: (r) => r.pendingWeight.toFixed(1) },
          { key: 'pendingGoon', label: 'Pending Goon', align: 'right' },
          { key: 'pendingDays', label: 'Pending Days', align: 'right', render: (r) => <span style={{ fontWeight: 700, color: r.pendingDays > OVERDUE_DAYS ? C.red : C.textDark }}>{r.pendingDays}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
        ]} rows={pendingRows} />
      </Card>

      <div className="ppms-display" style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 10 }}>Wastage</div>
      <div style={{ display: 'flex', gap: 14, marginBottom: 14, flexWrap: 'wrap' }}>
        <Card style={{ padding: 14, flex: '1 1 220px' }}>
          <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600 }}>HIGHEST WASTAGE</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>{highest ? `${highest.designLabel} · ${highest.companyLabel} — ${highest.wastagePct.toFixed(1)}%` : '—'}</div>
        </Card>
        <Card style={{ padding: 14, flex: '1 1 220px' }}>
          <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600 }}>LOWEST WASTAGE</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>{lowest ? `${lowest.designLabel} · ${lowest.companyLabel} — ${lowest.wastagePct.toFixed(1)}%` : '—'}</div>
        </Card>
      </div>
      <Card style={{ padding: 4 }}>
        <Table sticky maxHeight={420} emptyIcon={AlertTriangle} emptyText="No reconciled receiving data yet to calculate wastage." columns={[
          { key: 'designLabel', label: 'Design' }, { key: 'companyLabel', label: 'Company' },
          { key: 'rPcsSent', label: 'PCS Sent', align: 'right' }, { key: 'rPcsReceived', label: 'PCS Received', align: 'right' },
          { key: 'wastage', label: 'Wastage', align: 'right', render: (r) => <span className="ppms-mono" style={{ fontWeight: 700 }}>{r.wastage}</span> },
          {
            key: 'wastagePct', label: 'Wastage %', align: 'right', render: (r) => (
              <Pill tone={r.wastagePct > 8 ? 'red' : r.wastagePct > 3 ? 'amber' : 'teal'}>{r.wastagePct.toFixed(1)}%</Pill>
            )
          },
        ]} rows={wastageRows} />
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Dashboard Panel                                                          */
/* ---------------------------------------------------------------------- */
function daysAgoStr(n) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); }

function DashboardPanel({ masters, production, dispatch, receive }) {
  const { totals } = usePackingAnalytics(masters, dispatch, receive);
  const today = todayStr();
  const machineName = (id) => masters.machines.find((m) => m.id === id)?.name || '—';
  const karigarName = (id) => masters.karigars.find((k) => k.id === id)?.name || '—';
  const designName = (id) => masters.designs.find((d) => d.id === id)?.name || '—';
  const companyName = (id) => masters.companies.find((c) => c.id === id)?.name || '—';

  const todayProdKatai = sum(production.filter((p) => p.date === today), (p) => p.katai);
  const todayDispatchPcs = sum(dispatch.filter((d) => d.date === today), (d) => d.pcs);
  const todayReceivePcs = sum(receive.filter((r) => r.date === today), (r) => r.pcsReceived);
  const totalProdKatai = sum(production, (p) => p.katai);
  const totalProdPcs = sum(production, (p) => p.pcs);
  const totalPackedPcs = sum(receive, (r) => r.pcsReceived);

  const topBy = (arr, keyFn, nameFn) => {
    const map = {}; arr.forEach((x) => { map[keyFn(x)] = (map[keyFn(x)] || 0) + num(x.katai); });
    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    return entries.length ? { name: nameFn(entries[0][0]), val: entries[0][1] } : null;
  };
  const topMachine = useMemo(() => topBy(production, (p) => p.machineId, machineName), [production, masters]);
  const topKarigar = useMemo(() => topBy(production, (p) => p.karigarId, karigarName), [production, masters]);
  const topDesign = useMemo(() => topBy(production, (p) => p.designId, designName), [production, masters]);

  const trend14 = useMemo(() => Array.from({ length: 14 }, (_, i) => daysAgoStr(13 - i)).map((d) => ({
    day: fmtDate(d).slice(0, 6),
    Katai: sum(production.filter((p) => p.date === d), (p) => p.katai),
    Dispatch: sum(dispatch.filter((x) => x.date === d), (x) => x.pcs),
    Received: sum(receive.filter((x) => x.date === d), (x) => x.pcsReceived),
  })), [production, dispatch, receive]);

  const byCompanyProd = useMemo(() => {
    const map = {};
    production.forEach((p) => { const label = companyName(p.companyId); map[p.companyId] = map[p.companyId] || { name: label, katai: 0 }; map[p.companyId].katai += num(p.katai); });
    return Object.values(map).sort((a, b) => b.katai - a.katai).slice(0, 8);
  }, [production, masters]);

  const recentActivity = useMemo(() => {
    const acts = [
      ...production.map((p) => ({ type: 'Production', date: p.date, createdAt: p.createdAt, text: `${machineName(p.machineId)} · ${karigarName(p.karigarId)} · ${designName(p.designId)} — ${p.katai} katai, ${p.pcs} pcs` })),
      ...dispatch.map((d) => ({ type: 'Dispatch', date: d.date, createdAt: d.createdAt, text: `Chalan #${d.chalanNo} to packing — ${d.pcs} pcs (${companyName(d.companyId)})` })),
      ...receive.map((r) => ({ type: 'Receive', date: r.date, createdAt: r.createdAt, text: `Received — ${r.pcsReceived} pcs (${companyName(r.companyId)})` })),
    ];
    return acts.sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))).slice(0, 8);
  }, [production, dispatch, receive, masters]);

  return (
    <div>
      <SectionHead title="Executive Dashboard" subtitle={`Live overview as of ${fmtDate(today)}.`} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 14 }}>
        <StatCard icon={Factory} label="Today's Production" value={`${todayProdKatai} katai`} accent={C.teal} />
        <StatCard icon={ArrowUpFromLine} label="Today's Dispatch" value={`${todayDispatchPcs} pcs`} accent={C.amber} />
        <StatCard icon={ArrowDownToLine} label="Today's Receive" value={`${todayReceivePcs} pcs`} accent={C.teal} />
        <StatCard icon={Clock} label="Pending PCS" value={totals.pendingPcs} accent={C.red} />
        <StatCard icon={Truck} label="Pending Goon" value={totals.pendingGoon} accent={C.red} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 18 }}>
        <StatCard icon={Layers} label="Total Production (Katai)" value={totalProdKatai} />
        <StatCard icon={Package} label="Total PCS Produced" value={totalProdPcs} />
        <StatCard icon={PackageCheck} label="Total Packed (PCS)" value={totalPackedPcs} />
        <StatCard icon={AlertTriangle} label="Total Wastage" value={`${totals.totalWastage} pcs`} accent={C.red} />
        <StatCard icon={TrendingDown} label="Wastage %" value={`${totals.wastagePct.toFixed(1)}%`} accent={C.red} />
      </div>

      <div style={{ display: 'flex', gap: 14, marginBottom: 18, flexWrap: 'wrap' }}>
        <Card style={{ padding: 16, flex: '2 1 480px', minWidth: 320 }}>
          <div className="ppms-display" style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 12 }}>14-Day Production &amp; Packing Trend</div>
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={trend14} margin={{ left: -18, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.borderSoft} />
              <XAxis dataKey="day" tick={{ fontSize: 10.5, fill: C.textMuted }} />
              <YAxis tick={{ fontSize: 10.5, fill: C.textMuted }} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${C.border}` }} />
              <Legend wrapperStyle={{ fontSize: 11.5 }} />
              <Line type="monotone" dataKey="Katai" stroke={C.teal} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="Dispatch" stroke={C.amber} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="Received" stroke={C.tealDeep} strokeWidth={2} strokeDasharray="4 3" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card style={{ padding: 16, flex: '1 1 280px', minWidth: 260 }}>
          <div className="ppms-display" style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 12 }}>Top Performers</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div><div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600 }}>TOP MACHINE</div><div style={{ fontSize: 14, fontWeight: 700 }}>{topMachine ? `${topMachine.name} — ${topMachine.val} katai` : '—'}</div></div>
            <div><div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600 }}>TOP KARIGAR</div><div style={{ fontSize: 14, fontWeight: 700 }}>{topKarigar ? `${topKarigar.name} — ${topKarigar.val} katai` : '—'}</div></div>
            <div><div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600 }}>MOST PRODUCED DESIGN</div><div style={{ fontSize: 14, fontWeight: 700 }}>{topDesign ? `${topDesign.name} — ${topDesign.val} katai` : '—'}</div></div>
          </div>
        </Card>
      </div>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        <Card style={{ padding: 16, flex: '1 1 380px', minWidth: 300 }}>
          <div className="ppms-display" style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 12 }}>Company-wise Production</div>
          {byCompanyProd.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byCompanyProd} margin={{ left: -18, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.borderSoft} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: C.textMuted }} interval={0} angle={-20} textAnchor="end" height={50} />
                <YAxis tick={{ fontSize: 10.5, fill: C.textMuted }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${C.border}` }} />
                <Bar dataKey="katai" fill={C.teal} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyState icon={Building2} text="No production logged yet." />}
        </Card>
        <Card style={{ padding: 16, flex: '1 1 320px', minWidth: 280 }}>
          <div className="ppms-display" style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 12 }}>Recent Activity</div>
          <div className="ppms-scroll" style={{ maxHeight: 230, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recentActivity.length === 0 ? <EmptyState icon={ClipboardList} text="No activity yet." /> : recentActivity.map((a, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <Pill tone={a.type === 'Production' ? 'teal' : a.type === 'Dispatch' ? 'amber' : 'muted'}>{a.type}</Pill>
                <div style={{ fontSize: 12, color: C.textDark, flex: 1 }}>{a.text}<div style={{ fontSize: 10.5, color: C.textFaint }}>{fmtDate(a.date)}</div></div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Reports Panel                                                            */
/* ---------------------------------------------------------------------- */
const REPORT_TYPES = [
  { id: 'production', label: 'Production (raw)' },
  { id: 'machineWise', label: 'Machine-wise' },
  { id: 'karigarWise', label: 'Karigar-wise' },
  { id: 'designWise', label: 'Design-wise' },
  { id: 'companyWise', label: 'Company-wise' },
  { id: 'dispatchSummary', label: 'Dispatch Summary' },
  { id: 'receiveSummary', label: 'Receive Summary' },
  { id: 'pendingSummary', label: 'Pending Summary' },
  { id: 'wastageSummary', label: 'Wastage Summary' },
  { id: 'comparison', label: 'Comparison' },
];

function ReportsPanel({ masters, production, dispatch, receive }) {
  const [reportType, setReportType] = useState('production');
  const [compareDim, setCompareDim] = useState('company');
  const [filters, setFilters] = useState({ from: '', to: '', machineId: '', karigarId: '', designId: '', companyId: '', preset: '' });
  const { pendingRows, wastageRows, totals } = usePackingAnalytics(masters, dispatch, receive);

  const machineName = (id) => masters.machines.find((m) => m.id === id)?.name || '—';
  const karigarName = (id) => masters.karigars.find((k) => k.id === id)?.name || '—';
  const designName = (id) => masters.designs.find((d) => d.id === id)?.name || '—';
  const companyName = (id) => masters.companies.find((c) => c.id === id)?.name || '—';
  const dateOk = (d) => (!filters.from && !filters.to) || inRange(d, filters.from, filters.to);

  const prodRows = useMemo(() => production
    .filter((p) => dateOk(p.date))
    .filter((p) => !filters.machineId || p.machineId === filters.machineId)
    .filter((p) => !filters.karigarId || p.karigarId === filters.karigarId)
    .filter((p) => !filters.designId || p.designId === filters.designId)
    .filter((p) => !filters.companyId || p.companyId === filters.companyId)
    .sort((a, b) => b.date.localeCompare(a.date)), [production, filters]);

  const dispatchRows = useMemo(() => dispatch.filter((d) => dateOk(d.date))
    .filter((d) => !filters.designId || d.designId === filters.designId)
    .filter((d) => !filters.companyId || d.companyId === filters.companyId)
    .sort((a, b) => b.date.localeCompare(a.date)), [dispatch, filters]);

  const receiveRows = useMemo(() => receive.filter((r) => dateOk(r.date))
    .filter((r) => !filters.designId || r.designId === filters.designId)
    .filter((r) => !filters.companyId || r.companyId === filters.companyId)
    .sort((a, b) => b.date.localeCompare(a.date)), [receive, filters]);

  const grouped = (keyFn, labelFn) => groupBy(prodRows, keyFn, labelFn).map((g) => ({
    label: g.label, entries: g.rows.length, katai: sum(g.rows, (r) => r.katai), pcs: sum(g.rows, (r) => r.pcs),
  })).sort((a, b) => b.katai - a.katai);

  const machineWise = useMemo(() => grouped((r) => r.machineId, (r) => machineName(r.machineId)), [prodRows, masters]);
  const karigarWise = useMemo(() => grouped((r) => r.karigarId, (r) => karigarName(r.karigarId)), [prodRows, masters]);
  const designWise = useMemo(() => grouped((r) => r.designId, (r) => designName(r.designId)), [prodRows, masters]);
  const companyWise = useMemo(() => grouped((r) => r.companyId, (r) => companyName(r.companyId)), [prodRows, masters]);

  const comparisonData = useMemo(() => {
    const map = { company: companyWise, machine: machineWise, karigar: karigarWise, design: designWise };
    return map[compareDim] || [];
  }, [compareDim, companyWise, machineWise, karigarWise, designWise]);

  const exportCsv = () => {
    const map = {
      production: () => csvDownload('production-report.csv', prodRows.map((r) => ({ Date: r.date, Machine: machineName(r.machineId), Karigar: karigarName(r.karigarId), Company: companyName(r.companyId), Design: designName(r.designId), Katai: r.katai, PCS: r.pcs, Remarks: r.remarks }))),
      machineWise: () => csvDownload('machine-wise-report.csv', machineWise.map((g) => ({ Machine: g.label, Entries: g.entries, Katai: g.katai, PCS: g.pcs }))),
      karigarWise: () => csvDownload('karigar-wise-report.csv', karigarWise.map((g) => ({ Karigar: g.label, Entries: g.entries, Katai: g.katai, PCS: g.pcs }))),
      designWise: () => csvDownload('design-wise-report.csv', designWise.map((g) => ({ Design: g.label, Entries: g.entries, Katai: g.katai, PCS: g.pcs }))),
      companyWise: () => csvDownload('company-wise-report.csv', companyWise.map((g) => ({ Company: g.label, Entries: g.entries, Katai: g.katai, PCS: g.pcs }))),
      dispatchSummary: () => csvDownload('dispatch-summary.csv', dispatchRows.map((r) => ({ Date: r.date, Chalan: r.chalanNo, Company: companyName(r.companyId), Design: designName(r.designId), Katai: r.katai, PCS: r.pcs, Weight: r.weight, Goon: r.goon }))),
      receiveSummary: () => csvDownload('receive-summary.csv', receiveRows.map((r) => ({ Date: r.date, Company: companyName(r.companyId), Design: designName(r.designId), Katai: r.katai, PCSSent: r.pcsSent, PCSReceived: r.pcsReceived, Weight: r.weightReceived, Goon: r.goon, Wastage: r.wastagePcs }))),
      pendingSummary: () => csvDownload('pending-summary.csv', pendingRows.map((r) => ({ Design: r.designLabel, Company: r.companyLabel, PendingKatai: r.pendingKatai, PendingPCS: r.pendingPcs, PendingWeight: r.pendingWeight.toFixed(1), PendingGoon: r.pendingGoon, PendingDays: r.pendingDays, Status: r.status }))),
      wastageSummary: () => csvDownload('wastage-summary.csv', wastageRows.map((r) => ({ Design: r.designLabel, Company: r.companyLabel, PCSSent: r.rPcsSent, PCSReceived: r.rPcsReceived, Wastage: r.wastage, WastagePct: r.wastagePct.toFixed(1) }))),
      comparison: () => csvDownload(`comparison-${compareDim}.csv`, comparisonData.map((g) => ({ [compareDim]: g.label, Entries: g.entries, Katai: g.katai, PCS: g.pcs }))),
    };
    (map[reportType] || (() => { }))();
  };

  const groupedCols = [{ key: 'label', label: 'Name' }, { key: 'entries', label: 'Entries', align: 'right' }, { key: 'katai', label: 'Katai', align: 'right' }, { key: 'pcs', label: 'PCS', align: 'right' }];

  return (
    <div>
      <SectionHead title="Reports &amp; Analysis" subtitle="Filter, print, or export any slice of the data to Excel."
        right={<div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="ghost" icon={Printer} size="sm" onClick={() => window.print()}>Print / PDF</Btn>
          <Btn icon={Download} size="sm" onClick={exportCsv}>Export CSV</Btn>
        </div>} />

      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        {REPORT_TYPES.map((t) => (
          <button key={t.id} onClick={() => setReportType(t.id)} style={{
            padding: '7px 13px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer',
            border: `1px solid ${reportType === t.id ? C.teal : C.border}`, background: reportType === t.id ? C.tealBg : '#fff', color: reportType === t.id ? C.tealDeep : C.textMuted,
          }}>{t.label}</button>
        ))}
      </div>

      {['production', 'machineWise', 'karigarWise', 'designWise', 'companyWise', 'dispatchSummary', 'receiveSummary'].includes(reportType) && (
        <FilterBar filters={filters} setFilters={setFilters} masters={masters}
          showMachine={['production', 'machineWise'].includes(reportType)} showKarigar={['production', 'karigarWise'].includes(reportType)} />
      )}

      <Card style={{ padding: 4 }}>
        {reportType === 'production' && <Table sticky maxHeight={520} emptyText="No production rows match these filters." columns={[
          { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'machine', label: 'Machine', render: (r) => machineName(r.machineId) },
          { key: 'karigar', label: 'Karigar', render: (r) => karigarName(r.karigarId) }, { key: 'company', label: 'Company', render: (r) => companyName(r.companyId) },
          { key: 'design', label: 'Design', render: (r) => designName(r.designId) }, { key: 'katai', label: 'Katai', align: 'right' }, { key: 'pcs', label: 'PCS', align: 'right' },
        ]} rows={prodRows} />}
        {reportType === 'machineWise' && <Table sticky maxHeight={520} emptyText="No data." columns={[{ ...groupedCols[0], label: 'Machine' }, ...groupedCols.slice(1)]} rows={machineWise} />}
        {reportType === 'karigarWise' && <Table sticky maxHeight={520} emptyText="No data." columns={[{ ...groupedCols[0], label: 'Karigar' }, ...groupedCols.slice(1)]} rows={karigarWise} />}
        {reportType === 'designWise' && <Table sticky maxHeight={520} emptyText="No data." columns={[{ ...groupedCols[0], label: 'Design' }, ...groupedCols.slice(1)]} rows={designWise} />}
        {reportType === 'companyWise' && <Table sticky maxHeight={520} emptyText="No data." columns={[{ ...groupedCols[0], label: 'Company' }, ...groupedCols.slice(1)]} rows={companyWise} />}
        {reportType === 'dispatchSummary' && <Table sticky maxHeight={520} emptyText="No dispatch rows match these filters." columns={[
          { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'chalan', label: 'Chalan', render: (r) => <Ticket chalanNo={r.chalanNo} /> },
          { key: 'company', label: 'Company', render: (r) => companyName(r.companyId) }, { key: 'design', label: 'Design', render: (r) => designName(r.designId) },
          { key: 'katai', label: 'Katai', align: 'right' }, { key: 'pcs', label: 'PCS', align: 'right' }, { key: 'weight', label: 'Weight (kg)', align: 'right' }, { key: 'goon', label: 'Goon', align: 'right' },
        ]} rows={dispatchRows} />}
        {reportType === 'receiveSummary' && <Table sticky maxHeight={520} emptyText="No receive rows match these filters." columns={[
          { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'company', label: 'Company', render: (r) => companyName(r.companyId) }, { key: 'design', label: 'Design', render: (r) => designName(r.designId) },
          { key: 'katai', label: 'Katai', align: 'right' }, { key: 'pcsSent', label: 'PCS Sent', align: 'right' }, { key: 'pcsReceived', label: 'PCS Recv', align: 'right' },
          { key: 'weightReceived', label: 'Weight (kg)', align: 'right' }, { key: 'goon', label: 'Goon', align: 'right' }, { key: 'wastagePcs', label: 'Wastage', align: 'right' },
        ]} rows={receiveRows} />}
        {reportType === 'pendingSummary' && <Table sticky maxHeight={520} emptyText="Nothing pending." columns={[
          { key: 'designLabel', label: 'Design' }, { key: 'companyLabel', label: 'Company' }, { key: 'pendingKatai', label: 'Pending Katai', align: 'right' },
          { key: 'pendingPcs', label: 'Pending PCS', align: 'right' }, { key: 'pendingWeight', label: 'Pending Wt (kg)', align: 'right', render: (r) => r.pendingWeight.toFixed(1) },
          { key: 'pendingGoon', label: 'Pending Goon', align: 'right' }, { key: 'pendingDays', label: 'Days', align: 'right' }, { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
        ]} rows={pendingRows} />}
        {reportType === 'wastageSummary' && <Table sticky maxHeight={520} emptyText="No wastage data yet." columns={[
          { key: 'designLabel', label: 'Design' }, { key: 'companyLabel', label: 'Company' }, { key: 'rPcsSent', label: 'PCS Sent', align: 'right' },
          { key: 'rPcsReceived', label: 'PCS Received', align: 'right' }, { key: 'wastage', label: 'Wastage', align: 'right' },
          { key: 'wastagePct', label: 'Wastage %', align: 'right', render: (r) => `${r.wastagePct.toFixed(1)}%` },
        ]} rows={wastageRows} />}
        {reportType === 'comparison' && (
          <div style={{ padding: 16 }}>
            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              {[{ id: 'company', label: 'Company' }, { id: 'machine', label: 'Machine' }, { id: 'karigar', label: 'Karigar' }, { id: 'design', label: 'Design' }].map((d) => (
                <button key={d.id} onClick={() => setCompareDim(d.id)} style={{
                  padding: '6px 12px', borderRadius: 999, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
                  border: `1px solid ${compareDim === d.id ? C.teal : C.border}`, background: compareDim === d.id ? C.tealBg : '#fff', color: compareDim === d.id ? C.tealDeep : C.textMuted,
                }}>{d.label} Comparison</button>
              ))}
            </div>
            {comparisonData.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={comparisonData} margin={{ left: -18, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.borderSoft} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: C.textMuted }} interval={0} angle={-20} textAnchor="end" height={55} />
                  <YAxis tick={{ fontSize: 10.5, fill: C.textMuted }} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${C.border}` }} />
                  <Bar dataKey="katai" fill={C.teal} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState icon={BarChart3} text="No production data yet for this comparison." />}
            <div style={{ marginTop: 14 }}>
              <Table columns={groupedCols} rows={comparisonData} emptyText="No data." />
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* App Shell                                                                */
/* ---------------------------------------------------------------------- */
export default function App() {
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState('dashboard');
  const [masters, setMasters] = useState(DEFAULT_MASTERS);
  const [production, setProduction] = useState([]);
  const [dispatch, setDispatch] = useState([]);
  const [receive, setReceive] = useState([]);
  const [prodColumns, setProdColumns] = useState([]);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((msg, type = 'success') => {
    const id = uid();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  const dismissToast = (id) => setToasts((t) => t.filter((x) => x.id !== id));

  useEffect(() => {
    const loaded = { masters: false, production: false, dispatch: false, receive: false, prodColumns: false };
    const check = () => { if (Object.values(loaded).every(Boolean)) setLoading(false); };
    const unsubs = [
      subscribeKey(KEYS.masters, DEFAULT_MASTERS, (v) => { setMasters({ ...DEFAULT_MASTERS, ...v }); loaded.masters = true; check(); }),
      subscribeKey(KEYS.production, [], (v) => { setProduction(v); loaded.production = true; check(); }),
      subscribeKey(KEYS.dispatch, [], (v) => { setDispatch(v); loaded.dispatch = true; check(); }),
      subscribeKey(KEYS.receive, [], (v) => { setReceive(v); loaded.receive = true; check(); }),
      subscribeKey(KEYS.prodColumns, [], (v) => { setProdColumns(v); loaded.prodColumns = true; check(); }),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const persist = useCallback(async (key, value, okMsg, failMsg) => {
    const ok = await saveKey(key, value);
    if (!ok) notify(failMsg || 'Could not sync — check your connection.', 'error');
    return ok;
  }, [notify]);

  const api = useMemo(() => ({
    addMaster: (type, item) => { const next = { ...masters, [type]: [...masters[type], { id: uid(), ...item }] }; setMasters(next); persist(KEYS.masters, next); notify('Added.'); },
    deleteMaster: (type, id) => { const next = { ...masters, [type]: masters[type].filter((x) => x.id !== id) }; setMasters(next); persist(KEYS.masters, next); notify('Removed.'); },

    addProduction: (entry) => { const next = [...production, { id: uid(), createdAt: nowIso(), history: [], ...entry }]; setProduction(next); persist(KEYS.production, next); notify('Production entry added.'); },
    updateProduction: (id, patch) => { const next = production.map((x) => (x.id === id ? withHistory(x, patch) : x)); setProduction(next); persist(KEYS.production, next); notify('Production entry updated.'); },
    deleteProduction: (id) => { const next = production.filter((x) => x.id !== id); setProduction(next); persist(KEYS.production, next); notify('Production entry deleted.'); },

    addDispatch: (entry) => { const next = [...dispatch, { id: uid(), createdAt: nowIso(), history: [], ...entry }]; setDispatch(next); persist(KEYS.dispatch, next); notify('Dispatch logged.'); },
    updateDispatch: (id, patch) => { const next = dispatch.map((x) => (x.id === id ? withHistory(x, patch) : x)); setDispatch(next); persist(KEYS.dispatch, next); notify('Dispatch entry updated.'); },
    deleteDispatch: (id) => { const next = dispatch.filter((x) => x.id !== id); setDispatch(next); persist(KEYS.dispatch, next); notify('Dispatch entry deleted.'); },

    addReceive: (entry) => { const next = [...receive, { id: uid(), createdAt: nowIso(), history: [], ...entry }]; setReceive(next); persist(KEYS.receive, next); notify('Receipt logged.'); },
    updateReceive: (id, patch) => { const next = receive.map((x) => (x.id === id ? withHistory(x, patch) : x)); setReceive(next); persist(KEYS.receive, next); notify('Receive entry updated.'); },
    deleteReceive: (id) => { const next = receive.filter((x) => x.id !== id); setReceive(next); persist(KEYS.receive, next); notify('Receive entry deleted.'); },

    addProdColumn: (col) => { const next = [...prodColumns, col]; setProdColumns(next); persist(KEYS.prodColumns, next); notify('Column added.'); },
    deleteProdColumn: (id) => { const next = prodColumns.filter((c) => c.id !== id); setProdColumns(next); persist(KEYS.prodColumns, next); notify('Column removed.'); },
  }), [masters, production, dispatch, receive, prodColumns, persist, notify]);

  const { totals } = usePackingAnalytics(masters, dispatch, receive);
  const counts = { pending: totals.pendingGroups || undefined };

  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.paper }}>
      <style>{FONT_IMPORT}</style><div style={{ color: C.textMuted, fontSize: 13 }}>Loading workspace…</div>
    </div>
  );

  const PanelMap = {
    dashboard: <DashboardPanel masters={masters} production={production} dispatch={dispatch} receive={receive} />,
    production: <ProductionPanel masters={masters} production={production} prodColumns={prodColumns} api={api} />,
    dispatch: <DispatchPanel masters={masters} dispatch={dispatch} api={api} />,
    receive: <ReceivePanel masters={masters} receive={receive} api={api} />,
    pending: <PendingPanel masters={masters} dispatch={dispatch} receive={receive} />,
    masters: <MastersPanel masters={masters} api={api} />,
    reports: <ReportsPanel masters={masters} production={production} dispatch={dispatch} receive={receive} />,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: C.paper }}>
      <style>{FONT_IMPORT}</style>
      <MobileNav active={active} setActive={setActive} />
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <Sidebar active={active} setActive={setActive} counts={counts} />
        <div className="ppms-main" style={{ flex: 1, minWidth: 0, padding: '22px 26px', overflowY: 'auto' }}>
          {PanelMap[active]}
        </div>
      </div>
      <ToastHost toasts={toasts} dismiss={dismissToast} />
    </div>
  );
}
