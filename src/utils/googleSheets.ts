import { INDONESIAN_FOODS, FOOD_CATEGORIES } from '../data/foods';
import type { SheetSyncRow } from '../types';

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

const JOURNAL_HEADERS = [
  'Timestamp',
  'Nama_User',
  'Tanggal',
  'Sesi_Makan',
  'Nama_Menu',
  'Kategori',
  'Porsi',
  'Kalori',
  'Protein',
  'Karbohidrat',
  'Lemak',
];

async function handleApiResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('AUTH_EXPIRED');
    }
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

/**
 * Lists Google Sheets spreadsheets accessible in the user's Google Drive.
 */
export async function listDriveSpreadsheets(
  accessToken: string
): Promise<DriveSpreadsheetFile[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=modifiedTime desc&pageSize=20`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await handleApiResponse<{ files?: DriveSpreadsheetFile[] }>(res);
  return data.files ?? [];
}

/**
 * Fetches actual sheet tab names from spreadsheet metadata (never hardcodes "Sheet1").
 */
export async function getSpreadsheetTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetTabInfo[]> {
  const fields = encodeURIComponent('sheets.properties(sheetId,title)');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=${fields}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await handleApiResponse<{
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  }>(res);

  return (data.sheets ?? [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? '',
    }))
    .filter((s) => s.title.length > 0);
}

/**
 * Reads top rows of a selected sheet tab for visual verification.
 */
export async function readSheetRows(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<string[][]> {
  const range = encodeURIComponent(`'${sheetTitle.replace(/'/g, "''")}'!A1:K50`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await handleApiResponse<{ values?: string[][] }>(res);
  return data.values ?? [];
}

/**
 * Creates a brand-new "Takar — Jurnal Kalori" Google Spreadsheet in Google Drive
 * complete with Jurnal_Kalori, Ringkasan_Owner, and Referensi_Menu tabs.
 */
export async function createTakarSpreadsheet(
  accessToken: string,
  ownerName: string
): Promise<DriveSpreadsheetFile> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: `Takar — Jurnal Kalori (${ownerName})`,
      },
      sheets: [
        { properties: { title: 'Jurnal_Kalori', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'Ringkasan_Owner', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'Referensi_Menu', gridProperties: { frozenRowCount: 1 } } },
      ],
    }),
  });

  const created = await handleApiResponse<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
  }>(createRes);

  const spreadsheetId = created.spreadsheetId;

  const refRows = [
    ['Kategori', 'Nama_Menu', 'Porsi', 'Kalori', 'Protein', 'Karbohidrat', 'Lemak'],
    ...INDONESIAN_FOODS.map((f) => [
      FOOD_CATEGORIES.find((c) => c.id === f.category)?.label ?? f.category,
      f.name,
      f.portion,
      f.calories,
      f.protein,
      f.carbs,
      f.fat,
    ]),
  ];

  const summaryRows = [
    ['Metrik Ringkasan', 'Nilai', 'Keterangan'],
    ['Total Catatan Masuk', '=COUNTA(Jurnal_Kalori!E2:E10000)', 'Jumlah item menu tercatat'],
    ['Total Kalori (kkal)', '=SUM(Jurnal_Kalori!H2:H10000)', 'Akumulasi seluruh kalori'],
    ['Total Protein (g)', '=SUM(Jurnal_Kalori!I2:I10000)', 'Akumulasi gram protein'],
    ['Total Karbohidrat (g)', '=SUM(Jurnal_Kalori!J2:J10000)', 'Akumulasi gram karbohidrat'],
    ['Total Lemak (g)', '=SUM(Jurnal_Kalori!K2:K10000)', 'Akumulasi gram lemak'],
    ['Rata-rata Kalori / Item', '=IFERROR(AVERAGE(Jurnal_Kalori!H2:H10000),0)', 'Rata-rata kkal per catatan'],
  ];

  // Populate headers, summary formulas, and menu reference via batchUpdate
  const batchRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: 'Jurnal_Kalori!A1:K1', values: [JOURNAL_HEADERS] },
          { range: 'Ringkasan_Owner!A1:C7', values: summaryRows },
          { range: `Referensi_Menu!A1:G${refRows.length}`, values: refRows },
        ],
      }),
    }
  );
  await handleApiResponse(batchRes);

  return {
    id: spreadsheetId,
    name: created.properties?.title ?? `Takar — Jurnal Kalori (${ownerName})`,
    webViewLink: created.spreadsheetUrl,
    modifiedTime: new Date().toISOString(),
  };
}

/**
 * Appends calorie journal rows into the selected sheet tab.
 * Automatically adds the header row first if the target tab is empty.
 */
export async function appendRowsToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: SheetSyncRow[]
): Promise<number> {
  if (rows.length === 0) return 0;

  const existing = await readSheetRows(accessToken, spreadsheetId, sheetTitle);
  const valuesToAppend: (string | number)[][] = [];

  if (existing.length === 0) {
    valuesToAppend.push(JOURNAL_HEADERS);
  }

  for (const r of rows) {
    valuesToAppend.push([
      r.Timestamp,
      r.Nama_User,
      r.Tanggal,
      r.Sesi_Makan,
      r.Nama_Menu,
      r.Kategori,
      r.Porsi,
      r.Kalori,
      r.Protein,
      r.Karbohidrat,
      r.Lemak,
    ]);
  }

  const range = encodeURIComponent(`'${sheetTitle.replace(/'/g, "''")}'!A1`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: valuesToAppend }),
  });

  await handleApiResponse(res);
  return rows.length;
}
