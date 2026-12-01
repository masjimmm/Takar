import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SheetSyncRow } from '../types';
import { getGoogleAccessToken } from '../utils/googleAuth';
import {
  appendRowsToSpreadsheet,
  createTakarSpreadsheet,
  getSpreadsheetTabs,
  listDriveSpreadsheets,
  readSheetRows,
  type DriveSpreadsheetFile,
  type SheetTabInfo,
} from '../utils/googleSheets';

interface GoogleSheetsPanelProps {
  googleUser: User | null;
  hasGoogleToken: boolean;
  isSigningIn: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onTokenExpired: () => void;
  ownerLabel: string;
  primaryRows: SheetSyncRow[];
  primaryScopeLabel: string;
  secondaryRows: SheetSyncRow[];
  secondaryScopeLabel: string;
  onNotify: (message: string) => void;
}

type PendingAction =
  | { type: 'create_sheet' }
  | { type: 'sync_rows'; rows: SheetSyncRow[]; scopeLabel: string };

export function GoogleSignInButton({
  onClick,
  disabled,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="gsi-material-button w-full"
    >
      <div className="gsi-material-button-state" />
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l7.98-6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span className="gsi-material-button-contents">{label}</span>
        <span style={{ display: 'none' }}>{label}</span>
      </div>
    </button>
  );
}

export function GoogleSheetsPanel({
  googleUser,
  hasGoogleToken,
  isSigningIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onTokenExpired,
  ownerLabel,
  primaryRows,
  primaryScopeLabel,
  secondaryRows,
  secondaryScopeLabel,
  onNotify,
}: GoogleSheetsPanelProps) {
  const [files, setFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string>('');
  const [tabs, setTabs] = useState<SheetTabInfo[]>([]);
  const [selectedTab, setSelectedTab] = useState<string>('');
  const [previewRows, setPreviewRows] = useState<string[][]>([]);

  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const selectedFile = files.find((f) => f.id === selectedFileId) ?? null;

  const handleApiError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Gagal terhubung ke Google Sheets.';
      if (msg === 'AUTH_EXPIRED') {
        setErrorMsg('Sesi Google Sheets kedaluwarsa. Silakan hubungkan ulang Google.');
        onTokenExpired();
      } else {
        setErrorMsg(msg);
      }
    },
    [onTokenExpired]
  );

  const loadFiles = useCallback(async () => {
    const token = getGoogleAccessToken();
    if (!token) return;
    setIsLoadingFiles(true);
    setErrorMsg(null);
    try {
      const list = await listDriveSpreadsheets(token);
      setFiles(list);
      setSelectedFileId((prev) => {
        if (prev && list.some((f) => f.id === prev)) return prev;
        const takarSheet = list.find((f) => f.name.toLowerCase().includes('takar'));
        return takarSheet?.id ?? list[0]?.id ?? '';
      });
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsLoadingFiles(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    if (hasGoogleToken) {
      void loadFiles();
    } else {
      setFiles([]);
      setSelectedFileId('');
      setTabs([]);
      setSelectedTab('');
      setPreviewRows([]);
    }
  }, [hasGoogleToken, loadFiles]);

  useEffect(() => {
    const token = getGoogleAccessToken();
    if (!token || !selectedFileId) {
      setTabs([]);
      setSelectedTab('');
      setPreviewRows([]);
      return;
    }

    let cancelled = false;
    (async () => {
      setIsLoadingPreview(true);
      setErrorMsg(null);
      try {
        const fetchedTabs = await getSpreadsheetTabs(token, selectedFileId);
        if (cancelled) return;
        setTabs(fetchedTabs);
        const preferred =
          fetchedTabs.find((t) => t.title === 'Jurnal_Kalori') ?? fetchedTabs[0];
        setSelectedTab(preferred?.title ?? '');
      } catch (err) {
        if (!cancelled) handleApiError(err);
      } finally {
        if (!cancelled) setIsLoadingPreview(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedFileId, handleApiError]);

  const refreshPreview = useCallback(async () => {
    const token = getGoogleAccessToken();
    if (!token || !selectedFileId || !selectedTab) return;
    setIsLoadingPreview(true);
    try {
      const rows = await readSheetRows(token, selectedFileId, selectedTab);
      setPreviewRows(rows);
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsLoadingPreview(false);
    }
  }, [selectedFileId, selectedTab, handleApiError]);

  useEffect(() => {
    if (selectedFileId && selectedTab && hasGoogleToken) {
      void refreshPreview();
    }
  }, [selectedFileId, selectedTab, hasGoogleToken, refreshPreview]);

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    const token = getGoogleAccessToken();
    if (!token) {
      onTokenExpired();
      setPendingAction(null);
      return;
    }

    setIsExecuting(true);
    setErrorMsg(null);
    try {
      if (pendingAction.type === 'create_sheet') {
        const created = await createTakarSpreadsheet(token, ownerLabel);
        setFiles((prev) => [created, ...prev]);
        setSelectedFileId(created.id);
        onNotify(`Spreadsheet "${created.name}" berhasil dibuat di Google Drive`);
      } else {
        if (!selectedFileId || !selectedTab) {
          throw new Error('Pilih spreadsheet dan tab tujuan terlebih dahulu.');
        }
        const count = await appendRowsToSpreadsheet(
          token,
          selectedFileId,
          selectedTab,
          pendingAction.rows
        );
        await refreshPreview();
        onNotify(`${count} baris berhasil ditulis ke "${selectedFile?.name}" (${selectedTab})`);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsExecuting(false);
      setPendingAction(null);
    }
  };

  return (
    <>
      <section
        aria-label="Sinkronisasi Data Terpadu ke Google Sheets"
        className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-200/90 to-sky-200/90 border border-white/90 flex items-center justify-center shrink-0 shadow-xs">
              <FileSpreadsheet className="w-5 h-5 text-emerald-800" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span>Google Drive & Sheets (Khusus Admin)</span>
                {hasGoogleToken && googleUser && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-700">Siap Kirim</span>
                  </>
                )}
              </div>
              <h3 className="text-[15px] font-semibold text-slate-800 mt-0.5">
                Rekap Data Terpadu ke Google Sheets
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                {hasGoogleToken && googleUser
                  ? `Terhubung sebagai ${googleUser.email}. Kirim seluruh data pengguna terpadu ke satu Google Sheet (dapat dibuka atau diunduh ke Excel).`
                  : 'Otorisasi akses Google Drive & Sheets untuk mengirim seluruh data terpadu pengguna langsung ke spreadsheet milikmu.'}
              </p>
            </div>
          </div>

          {hasGoogleToken && (
            <button
              type="button"
              onClick={() => void onGoogleSignOut()}
              aria-label="Putuskan koneksi Google"
              className="min-h-[40px] px-3 rounded-xl bg-white/75 hover:bg-white border border-white/95 text-xs font-semibold text-slate-600 hover:text-rose-600 flex items-center gap-1.5 shrink-0 active:scale-95 transition-all"
            >
              <LogOut className="w-3.5 h-3.5" />
              Putus
            </button>
          )}
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="text-xs font-medium text-rose-600 bg-rose-50/90 border border-rose-200 rounded-xl px-3 py-2"
          >
            {errorMsg}
          </p>
        )}

        {!hasGoogleToken ? (
          <div className="pt-1 max-w-sm">
            <GoogleSignInButton
              onClick={() => void onGoogleSignIn()}
              disabled={isSigningIn}
              label={isSigningIn ? 'Menghubungkan Google...' : 'Hubungkan Google Sheets'}
            />
          </div>
        ) : (
          <div className="space-y-4 pt-2 border-t border-slate-900/8">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="drive-sheet-select"
                  className="text-xs font-semibold text-slate-700"
                >
                  Pilih Spreadsheet Tujuan di Google Drive
                </label>
                <button
                  type="button"
                  onClick={() => void loadFiles()}
                  disabled={isLoadingFiles}
                  className="min-h-[36px] px-2.5 rounded-xl bg-white/70 hover:bg-white border border-white text-xs font-semibold text-slate-600 flex items-center gap-1 active:scale-95 transition-all"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                  Muat Ulang
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  id="drive-sheet-select"
                  value={selectedFileId}
                  onChange={(e) => setSelectedFileId(e.target.value)}
                  disabled={isLoadingFiles || files.length === 0}
                  className="flex-1 h-11 px-3 rounded-2xl ios-glass-input text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                >
                  {files.length === 0 ? (
                    <option value="">
                      {isLoadingFiles ? 'Memuat file Drive...' : 'Belum ada Google Sheet'}
                    </option>
                  ) : (
                    files.map((file) => (
                      <option key={file.id} value={file.id}>
                        {file.name}
                      </option>
                    ))
                  )}
                </select>

                <button
                  type="button"
                  onClick={() => setPendingAction({ type: 'create_sheet' })}
                  className="min-h-[44px] px-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all"
                >
                  <FilePlus2 className="w-4 h-4" />
                  Buat Sheet Terpadu
                </button>
              </div>

              {tabs.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <label
                      htmlFor="sheet-tab-select"
                      className="text-xs font-medium text-slate-600 shrink-0"
                    >
                      Tab Sheet:
                    </label>
                    <select
                      id="sheet-tab-select"
                      value={selectedTab}
                      onChange={(e) => setSelectedTab(e.target.value)}
                      className="flex-1 h-10 px-3 rounded-xl ios-glass-input text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                    >
                      {tabs.map((t) => (
                        <option key={t.sheetId} value={t.title}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedFile?.webViewLink && (
                    <a
                      href={selectedFile.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 rounded-xl bg-white/75 hover:bg-white border border-white/95 text-xs font-semibold text-sky-700 flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-all"
                    >
                      Buka Sheet
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {selectedFile && selectedTab && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={primaryRows.length === 0 || isExecuting}
                  onClick={() =>
                    setPendingAction({
                      type: 'sync_rows',
                      rows: primaryRows,
                      scopeLabel: primaryScopeLabel,
                    })
                  }
                  className="min-h-[46px] px-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 disabled:opacity-45 disabled:pointer-events-none text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-sky-500/20 active:scale-95 transition-all"
                >
                  <UploadCloud className="w-4 h-4" />
                  Kirim {primaryScopeLabel} ({primaryRows.length})
                </button>

                <button
                  type="button"
                  disabled={secondaryRows.length === 0 || isExecuting}
                  onClick={() =>
                    setPendingAction({
                      type: 'sync_rows',
                      rows: secondaryRows,
                      scopeLabel: secondaryScopeLabel,
                    })
                  }
                  className="min-h-[46px] px-3.5 rounded-2xl bg-white/80 hover:bg-white disabled:opacity-45 disabled:pointer-events-none border border-white text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-all"
                >
                  <UploadCloud className="w-4 h-4 text-sky-600" />
                  Kirim {secondaryScopeLabel} ({secondaryRows.length})
                </button>
              </div>
            )}

            {selectedFile && selectedTab && (
              <div className="rounded-2xl bg-white/60 border border-white/90 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Pratinjau Tab "{selectedTab}" ({Math.max(previewRows.length - 1, 0)} baris)
                  </span>
                  {isLoadingPreview && <span className="text-slate-500">Memuat...</span>}
                </div>

                {previewRows.length <= 1 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Tab ini belum memiliki data. Ketuk tombol Kirim di atas untuk menyalin data
                    terpadu ke Google Sheets.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="border-b border-slate-900/10 text-slate-500">
                          <th className="py-1.5 pr-3 font-semibold">Tanggal</th>
                          <th className="py-1.5 pr-3 font-semibold">Pengguna</th>
                          <th className="py-1.5 pr-3 font-semibold">Sesi</th>
                          <th className="py-1.5 pr-3 font-semibold">Menu</th>
                          <th className="py-1.5 text-right font-semibold">Kalori</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/6 text-slate-700">
                        {previewRows
                          .slice(-5)
                          .reverse()
                          .map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-1.5 pr-3 font-mono-num whitespace-nowrap">
                                {row[2] || '—'}
                              </td>
                              <td className="py-1.5 pr-3 font-medium truncate max-w-[110px]">
                                {row[1] || '—'}
                              </td>
                              <td className="py-1.5 pr-3 whitespace-nowrap">{row[3] || '—'}</td>
                              <td className="py-1.5 pr-3 font-medium truncate max-w-[130px]">
                                {row[4] || row[0] || '—'}
                              </td>
                              <td className="py-1.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                                {row[7] ? `${row[7]} kkal` : '—'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Mandatory User Confirmation Dialog for All Google Drive / Sheets Mutations */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Perubahan Google Drive dan Sheets"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => !isExecuting && setPendingAction(null)}
            className="absolute inset-0 bg-slate-900/35 backdrop-blur-sm"
          />

          <div className="relative w-full max-w-md rounded-[28px] ios-glass-strong p-6 text-slate-800 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  {pendingAction.type === 'create_sheet'
                    ? 'Buat Spreadsheet Terpadu Baru?'
                    : 'Konfirmasi Tulis ke Google Sheets'}
                </h3>
              </div>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => setPendingAction(null)}
                aria-label="Tutup dialog konfirmasi"
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-slate-200/60 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingAction.type === 'create_sheet' ? (
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Aplikasi akan membuat file Google Sheets baru bernama{' '}
                <strong className="text-slate-900">
                  "Takar — Jurnal Kalori ({ownerLabel})"
                </strong>{' '}
                di Google Drive milikmu lengkap dengan tab{' '}
                <span className="font-mono-num">Jurnal_Kalori</span>,{' '}
                <span className="font-mono-num">Ringkasan_Owner</span>, dan{' '}
                <span className="font-mono-num">Referensi_Menu</span>.
              </p>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Tambahkan{' '}
                  <strong className="text-slate-900">
                    {pendingAction.rows.length} baris ({pendingAction.scopeLabel})
                  </strong>{' '}
                  ke spreadsheet{' '}
                  <strong className="text-slate-900">"{selectedFile?.name}"</strong> pada
                  tab <strong className="text-slate-900">{selectedTab}</strong>?
                </p>
                <div className="rounded-xl bg-white/70 border border-white p-2.5 max-h-36 overflow-y-auto divide-y divide-slate-900/6 text-xs">
                  {pendingAction.rows.slice(0, 6).map((r, i) => (
                    <div key={i} className="py-1 flex justify-between gap-2">
                      <span className="truncate text-slate-700">
                        <strong className="text-slate-900">{r.Nama_User}</strong> · {r.Nama_Menu}
                      </span>
                      <span className="font-mono-num font-semibold text-slate-900 shrink-0">
                        {r.Kalori} kkal
                      </span>
                    </div>
                  ))}
                  {pendingAction.rows.length > 6 && (
                    <div className="pt-1.5 text-[11px] text-slate-500">
                      +{pendingAction.rows.length - 6} baris lainnya
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => setPendingAction(null)}
                className="min-h-[46px] rounded-2xl bg-slate-200/80 hover:bg-slate-200 text-slate-700 text-xs font-semibold active:scale-95 transition-all"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void handleConfirmAction()}
                className="min-h-[46px] rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold active:scale-95 transition-all"
              >
                {isExecuting ? 'Memproses...' : 'Konfirmasi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
