import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { INDONESIAN_FOODS } from '../data/foods';
import type {
  CloudMealRecord,
  CloudUserProfile,
  CloudWeightRecord,
  DailyHydrationMap,
} from '../types';
import {
  downloadTakarXlsx,
  downloadTextFile,
  generateTakarCodeGs,
  generateTakarIndexHtml,
} from '../utils/adminExportKit';
import {
  loadAdminGasWebAppUrl,
  loadAdminGoogleSheetUrl,
  saveAdminGasWebAppUrl,
  saveAdminGoogleSheetUrl,
} from '../utils/storage';
import { flushSyncQueueSilently } from '../utils/sync';

interface AdminExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: CloudUserProfile[];
  allMeals: CloudMealRecord[];
  allWeights: CloudWeightRecord[];
  hydrationMap: DailyHydrationMap;
  activeUserName: string;
  activeUserEmail: string;
  onOpenUnifiedTable: () => void;
  onNotify: (message: string) => void;
}

type ExportTab = 'excel' | 'code_gs' | 'index_html';

export function AdminExportModal({
  isOpen,
  onClose,
  users,
  allMeals,
  allWeights,
  hydrationMap,
  activeUserName,
  activeUserEmail,
  onOpenUnifiedTable,
  onNotify,
}: AdminExportModalProps) {
  const [activeTab, setActiveTab] = useState<ExportTab>('excel');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [gasUrlInput, setGasUrlInput] = useState<string>(() => loadAdminGasWebAppUrl());
  const [savedGasUrl, setSavedGasUrl] = useState<string>(() => loadAdminGasWebAppUrl());
  const [sheetUrlInput, setSheetUrlInput] = useState<string>(() => loadAdminGoogleSheetUrl());
  const [savedSheetUrl, setSavedSheetUrl] = useState<string>(() => loadAdminGoogleSheetUrl());
  const [isFlushing, setIsFlushing] = useState(false);

  const codeGsContent = useMemo(() => generateTakarCodeGs(), []);
  const indexHtmlContent = useMemo(() => generateTakarIndexHtml(), []);

  if (!isOpen) return null;

  const handleCopy = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`${label} berhasil disalin ke clipboard`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan sorot dan salin manual dari kotak kode.');
    }
  };

  const handleDownloadExcel = (includeLiveData: boolean) => {
    const filename = downloadTakarXlsx({
      users,
      meals: allMeals,
      weights: allWeights,
      hydrationMap,
      activeUserName,
      activeUserEmail,
      includeLiveData,
    });
    onNotify(`File ${filename} mulai diunduh`);
  };

  const handleDownloadGs = () => {
    downloadTextFile('Code.gs', codeGsContent, 'text/plain;charset=utf-8');
    onNotify('File Code.gs berhasil diunduh');
  };

  const handleDownloadHtml = () => {
    downloadTextFile('Index.html', indexHtmlContent, 'text/html;charset=utf-8');
    onNotify('File Index.html berhasil diunduh');
  };

  const handleSaveGasUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = gasUrlInput.trim();
    if (trimmed && !trimmed.startsWith('https://') && !trimmed.startsWith('http://')) {
      onNotify('URL Web App Apps Script harus diawali https://');
      return;
    }
    saveAdminGasWebAppUrl(trimmed);
    setSavedGasUrl(trimmed);
    if (trimmed) {
      setIsFlushing(true);
      try {
        await flushSyncQueueSilently();
      } finally {
        setIsFlushing(false);
      }
      onNotify('URL Google Apps Script disimpan. Auto-sync real-time aktif!');
    } else {
      onNotify('URL Google Apps Script dihapus.');
    }
  };

  const handleClearGasUrl = () => {
    setGasUrlInput('');
    setSavedGasUrl('');
    saveAdminGasWebAppUrl('');
    onNotify('URL Apps Script Web App dibersihkan');
  };

  const handleSaveSheetUrl = () => {
    const trimmed = sheetUrlInput.trim();
    if (trimmed && !trimmed.startsWith('https://') && !trimmed.startsWith('http://')) {
      onNotify('URL Google Sheets harus diawali https://');
      return;
    }
    saveAdminGoogleSheetUrl(trimmed);
    setSavedSheetUrl(trimmed);
    onNotify(trimmed ? 'Tautan Google Sheets disimpan' : 'Tautan Google Sheets dikembalikan ke default');
  };

  const googleSheetsHref =
    savedSheetUrl && (savedSheetUrl.startsWith('https://') || savedSheetUrl.startsWith('http://'))
      ? savedSheetUrl
      : 'https://sheets.google.com';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin dan Database Khusus Super Admin"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
    >
      {/* Frosted Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/35 backdrop-blur-md transition-opacity"
      />

      {/* Light iOS Frosted Glass Modal */}
      <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-[28px] bg-white/88 backdrop-blur-2xl border border-white/95 shadow-2xl shadow-slate-900/20 text-slate-800 overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 flex items-start justify-between gap-3 border-b border-slate-900/8">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
              Admin &amp; Database — Export Apps Script &amp; Excel
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Unduh file Excel multi-sheet (<span className="font-mono-num font-semibold text-slate-800">.xlsx</span>), atur auto-sync Google Sheets, serta salin kode{' '}
              <span className="font-mono-num font-semibold text-slate-800">Code.gs</span> +{' '}
              <span className="font-mono-num font-semibold text-slate-800">Index.html</span> siap pasang.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela Admin dan Database"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-500 hover:text-slate-900 shrink-0 active:scale-95 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Tab Segmented Switcher */}
        <div className="px-5 sm:px-6 pt-4 shrink-0">
          <div
            role="tablist"
            aria-label="Pilih tab Admin dan Database"
            className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-slate-200/65 border border-white/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'excel'}
              onClick={() => setActiveTab('excel')}
              className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ios-transition active:scale-[0.98] ${
                activeTab === 'excel'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">Database &amp; Excel</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'code_gs'}
              onClick={() => setActiveTab('code_gs')}
              className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ios-transition active:scale-[0.98] ${
                activeTab === 'code_gs'
                  ? 'bg-white text-sky-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCode2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="truncate">Kode Code.gs</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'index_html'}
              onClick={() => setActiveTab('index_html')}
              className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ios-transition active:scale-[0.98] ${
                activeTab === 'index_html'
                  ? 'bg-white text-amber-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Code2 className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="truncate">Kode Index.html</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="px-5 sm:px-6 py-4 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'excel' && (
            <div className="space-y-4">
              {/* SheetJS Multi-sheet Excel Card */}
              <div className="rounded-2xl bg-white/85 border border-white p-4 space-y-3.5 shadow-xs">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Workbook Excel Multi-Sheet (.xlsx · SheetJS)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Berisi 6 sheet terstruktur:{' '}
                    <span className="font-mono-num text-slate-800">Log_Kalori</span>,{' '}
                    <span className="font-mono-num text-slate-800">Log_Hidrasi</span>,{' '}
                    <span className="font-mono-num text-slate-800">Profil_Target</span>,{' '}
                    <span className="font-mono-num text-slate-800">Berat_Badan</span>,{' '}
                    <span className="font-mono-num text-slate-800">Ringkasan_Admin</span>, dan{' '}
                    <span className="font-mono-num text-slate-800">Referensi_Menu</span> ({INDONESIAN_FOODS.length} menu).
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl bg-slate-50/95 border border-slate-200/70 p-2.5">
                    <div className="font-mono-num text-lg font-bold text-slate-900">
                      {users.length}
                    </div>
                    <div className="text-[11px] text-slate-500">Pengguna</div>
                  </div>
                  <div className="rounded-xl bg-slate-50/95 border border-slate-200/70 p-2.5">
                    <div className="font-mono-num text-lg font-bold text-slate-900">
                      {allMeals.length}
                    </div>
                    <div className="text-[11px] text-slate-500">Log Kalori</div>
                  </div>
                  <div className="rounded-xl bg-slate-50/95 border border-slate-200/70 p-2.5">
                    <div className="font-mono-num text-lg font-bold text-slate-900">
                      {allWeights.length}
                    </div>
                    <div className="text-[11px] text-slate-500">Berat Badan</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDownloadExcel(true)}
                    className="min-h-[46px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
                  >
                    <Download className="w-4 h-4" />
                    Unduh Database Real-Time (.xlsx)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadExcel(false)}
                    className="min-h-[46px] px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    Unduh Template Kosong (.xlsx)
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <a
                    href={googleSheetsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Buka Google Sheets
                  </a>

                  <button
                    type="button"
                    onClick={onOpenUnifiedTable}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
                  >
                    <Database className="w-4 h-4 text-sky-300" />
                    Lihat Tabel Data Terpadu
                  </button>
                </div>
              </div>

              {/* Google Apps Script Web App Auto-Sync URL Configuration */}
              <form
                onSubmit={(e) => void handleSaveGasUrl(e)}
                className="rounded-2xl bg-white/85 border border-white p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-sky-600" />
                      URL Google Apps Script Web App (Auto-Sync)
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Otomatis mengirim setiap perubahan makanan, hidrasi, dan target kalori ke sheet{' '}
                      <span className="font-mono-num text-slate-800">Log_Kalori</span>,{' '}
                      <span className="font-mono-num text-slate-800">Log_Hidrasi</span>, dan{' '}
                      <span className="font-mono-num text-slate-800">Profil_Target</span>.
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      savedGasUrl ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {savedGasUrl ? 'Auto-Sync Aktif' : 'Belum Diatur'}
                  </span>
                </div>

                <input
                  type="url"
                  value={gasUrlInput}
                  onChange={(e) => setGasUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  aria-label="URL Google Apps Script Web App"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={isFlushing}
                    className="min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isFlushing ? 'animate-spin' : ''}`} />
                    {isFlushing ? 'Menyinkronkan...' : 'Simpan URL & Aktifkan Auto-Sync'}
                  </button>

                  {savedGasUrl && (
                    <button
                      type="button"
                      onClick={handleClearGasUrl}
                      className="min-h-[42px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>

                {/* Optional Direct Google Sheet Link */}
                <div className="pt-3 border-t border-slate-200/75 space-y-2">
                  <label
                    htmlFor="admin-sheet-url"
                    className="block text-[11px] font-semibold text-slate-600"
                  >
                    Tautan Langsung Google Sheets Anda (Opsional untuk tombol Buka Google Sheets)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="admin-sheet-url"
                      type="url"
                      value={sheetUrlInput}
                      onChange={(e) => setSheetUrlInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="flex-1 h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                    />
                    <button
                      type="button"
                      onClick={handleSaveSheetUrl}
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 active:scale-95 transition-all"
                    >
                      Simpan
                    </button>
                  </div>
                </div>
              </form>

              {/* Deployment Steps */}
              <div className="rounded-2xl bg-slate-900 text-slate-100 p-4 space-y-2 text-xs leading-relaxed">
                <p className="font-semibold text-sky-300">
                  Panduan Pasang ke Google Sheets &amp; Apps Script:
                </p>
                <ol className="list-decimal list-inside space-y-1 text-slate-200">
                  <li>
                    Unduh file <span className="font-mono-num text-white">.xlsx</span> di atas lalu upload ke Google Drive dan buka sebagai Google Sheets.
                  </li>
                  <li>
                    Klik <strong className="text-white">Ekstensi &gt; Apps Script</strong>, lalu tempel kode dari tab{' '}
                    <span className="font-mono-num text-sky-300">Kode Code.gs</span>.
                  </li>
                  <li>
                    Tambahkan file HTML <span className="font-mono-num text-amber-300">Index</span> dan tempel kode dari tab{' '}
                    <span className="font-mono-num text-amber-300">Kode Index.html</span>.
                  </li>
                  <li>
                    Klik <strong className="text-white">Terapkan &gt; Deployment baru &gt; Aplikasi web</strong>, atur{' '}
                    <strong className="text-sky-300">Jalankan sebagai: Saya</strong> dan{' '}
                    <strong className="text-emerald-300">Yang memiliki akses: Siapa saja</strong> agar semua perangkat &amp; pengguna (bukan hanya admin) dapat langsung sinkron real-time.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {activeTab === 'code_gs' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  File Backend Google Apps Script (
                  <span className="font-mono-num text-sky-700">Code.gs</span>)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy('code_gs', codeGsContent, 'Kode Code.gs')}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all ${
                      copiedKey === 'code_gs'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-600 hover:bg-sky-700 text-white'
                    }`}
                  >
                    {copiedKey === 'code_gs' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Salin Code.gs
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadGs}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    Unduh .gs
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0B1526] border border-slate-800 shadow-inner overflow-hidden">
                <pre className="p-4 text-[11.5px] leading-relaxed font-mono-num text-slate-100 overflow-auto max-h-[50vh] whitespace-pre">
                  {codeGsContent}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'index_html' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  File Frontend Web App (
                  <span className="font-mono-num text-amber-700">Index.html</span>)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy('index_html', indexHtmlContent, 'Kode Index.html')
                    }
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all ${
                      copiedKey === 'index_html'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-600 hover:bg-sky-700 text-white'
                    }`}
                  >
                    {copiedKey === 'index_html' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Salin Index.html
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadHtml}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    Unduh .html
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0B1526] border border-slate-800 shadow-inner overflow-hidden">
                <pre className="p-4 text-[11.5px] leading-relaxed font-mono-num text-slate-100 overflow-auto max-h-[50vh] whitespace-pre">
                  {indexHtmlContent}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
