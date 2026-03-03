import type { Teacher, MonthlySalaryRecord, AppConfig } from '../types';
import { InsuredIdentity, DisabilityLevel } from '../types';

// --- START OF CONFIGURATION ---
// 請在此處貼上你從 Google Apps Script 部署後取得的網頁應用程式網址
// FIX: Explicitly type WEB_APP_URL as string to allow comparison with a placeholder string.
const WEB_APP_URL: string = 'https://script.google.com/macros/s/AKfycbw67YMIG8-V97a5w_6Fhea_QLevBXtwEQMVe73o7epk5d33a2FgZcBs0Nf6repSWmKHHw/exec'; 
// --- END OF CONFIGURATION ---

const DEFAULT_CONFIG: AppConfig = {
    ORDINARY_INSURANCE_RATE: 0.115, EMPLOYMENT_INSURANCE_RATE: 0.01,
    EMPLOYEE_BURDEN_RATIO: 0.20, EMPLOYER_BURDEN_RATIO: 0.70,
    NHI_RATE: 0.0517, NHI_SUPPLEMENTARY_RATE: 0.0211,
    NHI_THRESHOLD: 29500, PENSION_EMPLOYER_CONTRIBUTION_RATE: 0.06,
    AVERAGE_DEPENDENTS: 0.56,
    projectOptions: [
        '1.65專案',
        '課稅配套',
        '嘉義縣國教輔導團',
        '中央團',
        '國際教育',
        '推動數位學習精進',
        '雙語',
        '閱讀推動',
        '普特融合'
    ],
    laborInsuranceBrackets: [
        { level: 11100 }, { level: 12540 }, { level: 13500 }, { level: 15840 },
        { level: 16500 }, { level: 17280 }, { level: 17880 }, { level: 19047 },
        { level: 20008 }, { level: 21009 }, { level: 22000 }, { level: 23100 },
        { level: 24000 }, { level: 25250 }, { level: 26400 }, { level: 27600 },
        { level: 28590 }, { level: 28800 }, { level: 30300 }, { level: 31800 },
        { level: 33300 }, { level: 34800 }, { level: 36300 }, { level: 38200 },
        { level: 40100 }, { level: 42000 }, { level: 43900 }, { level: 45800 },
    ].map(item => ({ ...item, employeeMonthlyFee: 0 })),
    // 115年1月1日起適用，資料來源：健保局「全民健康保險保險費負擔金額表（三）」
    // 公、民營事業、機構及有一定雇主之受僱者適用
    // employeeMonthlyFee = 本人負擔金額（30%），employerMonthlyFee = 投保單位負擔金額（60%）
    healthInsuranceBrackets: [
        { level:  29500, employeeMonthlyFee:  458, employerMonthlyFee:  1428 },
        { level:  30300, employeeMonthlyFee:  470, employerMonthlyFee:  1466 },
        { level:  31800, employeeMonthlyFee:  493, employerMonthlyFee:  1539 },
        { level:  33300, employeeMonthlyFee:  516, employerMonthlyFee:  1611 },
        { level:  34800, employeeMonthlyFee:  540, employerMonthlyFee:  1684 },
        { level:  36300, employeeMonthlyFee:  563, employerMonthlyFee:  1757 },
        { level:  38200, employeeMonthlyFee:  592, employerMonthlyFee:  1849 },
        { level:  40100, employeeMonthlyFee:  622, employerMonthlyFee:  1940 },
        { level:  42000, employeeMonthlyFee:  651, employerMonthlyFee:  2032 },
        { level:  43900, employeeMonthlyFee:  681, employerMonthlyFee:  2124 },
        { level:  45800, employeeMonthlyFee:  710, employerMonthlyFee:  2216 },
        { level:  48200, employeeMonthlyFee:  748, employerMonthlyFee:  2332 },
        { level:  50600, employeeMonthlyFee:  785, employerMonthlyFee:  2449 },
        { level:  53000, employeeMonthlyFee:  822, employerMonthlyFee:  2565 },
        { level:  55400, employeeMonthlyFee:  859, employerMonthlyFee:  2681 },
        { level:  57800, employeeMonthlyFee:  896, employerMonthlyFee:  2797 },
        { level:  60800, employeeMonthlyFee:  943, employerMonthlyFee:  2942 },
        { level:  63800, employeeMonthlyFee:  990, employerMonthlyFee:  3087 },
        { level:  66800, employeeMonthlyFee: 1036, employerMonthlyFee:  3233 },
        { level:  69800, employeeMonthlyFee: 1083, employerMonthlyFee:  3378 },
        { level:  72800, employeeMonthlyFee: 1129, employerMonthlyFee:  3523 },
        { level:  76500, employeeMonthlyFee: 1187, employerMonthlyFee:  3702 },
        { level:  80200, employeeMonthlyFee: 1244, employerMonthlyFee:  3881 },
        { level:  83900, employeeMonthlyFee: 1301, employerMonthlyFee:  4060 },
        { level:  87600, employeeMonthlyFee: 1359, employerMonthlyFee:  4239 },
        { level:  92100, employeeMonthlyFee: 1428, employerMonthlyFee:  4457 },
        { level:  96600, employeeMonthlyFee: 1498, employerMonthlyFee:  4675 },
        { level: 101100, employeeMonthlyFee: 1568, employerMonthlyFee:  4892 },
        { level: 105600, employeeMonthlyFee: 1638, employerMonthlyFee:  5110 },
        { level: 110100, employeeMonthlyFee: 1708, employerMonthlyFee:  5328 },
        { level: 115500, employeeMonthlyFee: 1791, employerMonthlyFee:  5589 },
        { level: 120900, employeeMonthlyFee: 1875, employerMonthlyFee:  5850 },
        { level: 126300, employeeMonthlyFee: 1959, employerMonthlyFee:  6112 },
        { level: 131700, employeeMonthlyFee: 2043, employerMonthlyFee:  6373 },
        { level: 137100, employeeMonthlyFee: 2126, employerMonthlyFee:  6634 },
        { level: 142500, employeeMonthlyFee: 2210, employerMonthlyFee:  6896 },
        { level: 147900, employeeMonthlyFee: 2294, employerMonthlyFee:  7157 },
        { level: 150000, employeeMonthlyFee: 2327, employerMonthlyFee:  7259 },
        { level: 156400, employeeMonthlyFee: 2426, employerMonthlyFee:  7568 },
        { level: 162800, employeeMonthlyFee: 2525, employerMonthlyFee:  7878 },
        { level: 169200, employeeMonthlyFee: 2624, employerMonthlyFee:  8188 },
        { level: 175600, employeeMonthlyFee: 2724, employerMonthlyFee:  8497 },
        { level: 182000, employeeMonthlyFee: 2823, employerMonthlyFee:  8807 },
        { level: 189500, employeeMonthlyFee: 2939, employerMonthlyFee:  9170 },
        { level: 197000, employeeMonthlyFee: 3055, employerMonthlyFee:  9533 },
        { level: 204500, employeeMonthlyFee: 3172, employerMonthlyFee:  9896 },
        { level: 212000, employeeMonthlyFee: 3288, employerMonthlyFee: 10259 },
        { level: 219500, employeeMonthlyFee: 3404, employerMonthlyFee: 10622 },
        { level: 228200, employeeMonthlyFee: 3539, employerMonthlyFee: 11043 },
        { level: 236900, employeeMonthlyFee: 3674, employerMonthlyFee: 11464 },
        { level: 245600, employeeMonthlyFee: 3809, employerMonthlyFee: 11885 },
        { level: 254300, employeeMonthlyFee: 3944, employerMonthlyFee: 12306 },
        { level: 263000, employeeMonthlyFee: 4079, employerMonthlyFee: 12727 },
        { level: 273000, employeeMonthlyFee: 4234, employerMonthlyFee: 13211 },
        { level: 283000, employeeMonthlyFee: 4389, employerMonthlyFee: 13695 },
        { level: 293000, employeeMonthlyFee: 4544, employerMonthlyFee: 14179 },
        { level: 303000, employeeMonthlyFee: 4700, employerMonthlyFee: 14663 },
        { level: 313000, employeeMonthlyFee: 4855, employerMonthlyFee: 15146 },
    ],
    pensionBrackets: [
        { level: 1500 }, { level: 3000 }, { level: 4500 }, { level: 6000 }, { level: 7500 }, 
        { level: 8700 }, { level: 9900 }, { level: 11100 }, { level: 12540 }, { level: 13500 }, 
        { level: 15840 }, { level: 16500 }, { level: 17280 }, { level: 17880 }, { level: 19047 }, 
        { level: 20008 }, { level: 21009 }, { level: 22000 }, { level: 23100 }, { level: 24000 }, 
        { level: 25250 }, { level: 26400 }, { level: 27600 }, { level: 28590 }, { level: 28800 }, 
    ].map(item => ({ ...item, employeeMonthlyFee: 0 })),
};


// Helper function to handle fetch requests
async function apiRequest<T>(url: string, method: 'GET' | 'POST' = 'GET', body?: object): Promise<T> {
    if (!WEB_APP_URL || WEB_APP_URL === '請在這裡貼上你複製的網址') {
        alert("錯誤：尚未設定 Google Apps Script 的網頁應用程式網址！請修改 services/storageService.ts 檔案。");
        throw new Error("WEB_APP_URL is not configured.");
    }
    
    const options: RequestInit = {
        method,
        headers: {
            'Content-Type': 'text/plain;charset=utf-8', // Apps Script web apps need this header for POST
        },
    };

    if (method === 'POST' && body) {
        options.body = JSON.stringify(body);
        // This is a workaround for Google Apps Script redirects
        options.redirect = 'follow';
    }
    
    try {
        const response = await fetch(url, options);
        // Google Apps Script can return errors in the body with a 200 OK status, so we need to parse it first.
        const data = await response.json();

        if (!response.ok) {
            const errorText = typeof data === 'object' && data !== null ? JSON.stringify(data) : String(data);
            throw new Error(`伺服器錯誤: ${response.status} ${response.statusText} - ${errorText}`);
        }

        // Check for application-level errors within the JSON payload from the script
        if (data && (data.status === 'error' || data.error)) {
            throw new Error(`Google Apps Script 執行失敗: ${data.message || data.error}`);
        }

        return data;
    } catch (error) {
        console.error('API request failed:', error);
        // Avoid showing a generic alert if a more specific error was already thrown.
        if (!(error instanceof Error && error.message.startsWith('Google Apps Script'))) {
            alert('與 Google Sheet 的連線失敗，請檢查網路連線、Apps Script 網址是否正確，或開啟開發者工具(F12)查看詳細錯誤。');
        }
        throw error;
    }
}


// == Teacher Management ==
export const getTeachers = async (): Promise<Teacher[]> => {
  try {
    const teachers = await apiRequest<Teacher[]>(`${WEB_APP_URL}?action=getTeachers`);
    // Provide sample data if sheet is empty
    if (!teachers || teachers.length === 0) {
        const sampleTeachers: Teacher[] = [
          { id: 't1', name: '王心怡', defaultHourlyRate: 336, identity: InsuredIdentity.General, disabilityLevel: DisabilityLevel.None },
          { id: 't2', name: '李俊傑', defaultHourlyRate: 336, identity: InsuredIdentity.General, disabilityLevel: DisabilityLevel.None },
        ];
        // Save the sample teachers to the sheet for the first time
        await saveTeachers(sampleTeachers);
        return sampleTeachers;
    }
    return teachers;
  } catch (e) {
      return []; // Return empty array on error
  }
};

export const saveTeachers = async (teachers: Teacher[]): Promise<void> => {
  await apiRequest(`${WEB_APP_URL}`, 'POST', {
      action: 'saveTeachers',
      payload: teachers
  });
};

// == Salary Record Management ==
export const getAllRecordsForMonth = async (year: number, month: number): Promise<MonthlySalaryRecord[]> => {
    try {
        const records = await apiRequest<MonthlySalaryRecord[]>(`${WEB_APP_URL}?action=getSalaryRecords&year=${year}&month=${month}`);
        return records;
    } catch(e) {
        return [];
    }
};

export const getSalaryRecord = async (teacherId: string, year: number, month: number): Promise<MonthlySalaryRecord | null> => {
    const records = await getAllRecordsForMonth(year, month);
    return records.find(r => r.teacherId === teacherId) || null;
}

export const saveSalaryRecord = async (record: MonthlySalaryRecord): Promise<void> => {
    await apiRequest(`${WEB_APP_URL}`, 'POST', {
        action: 'saveSalaryRecord',
        payload: record
    });
};

// == Report Generation ==
export const updateOnlineReport = async (year: number, month: number): Promise<{status: string, message: string, sheetUrl?: string}> => {
    return await apiRequest<{status: string, message: string, sheetUrl?: string}>(`${WEB_APP_URL}`, 'POST', {
        action: 'updateReport',
        payload: { year, month }
    });
};


// == App Configuration Management (Now in Google Sheet) ==
export const getConfig = async (): Promise<AppConfig> => {
  try {
    // The new backend returns data in the shape: { config: { ...the config object... } }
    const response = await apiRequest<{ config?: AppConfig } | {}>(`${WEB_APP_URL}?action=getConfig`);
    
    const config = 'config' in response && typeof response.config === 'object' && response.config !== null ? response.config : null;

    // If the config sheet is empty, doesn't exist, or data is malformed, save and return the default config
    if (!config || Object.keys(config).length === 0) {
        // Note: This saveConfig call will create the initial config on first run.
        await saveConfig(DEFAULT_CONFIG);
        return DEFAULT_CONFIG;
    }
    // Merge with default to ensure all keys are present, even if the saved config is outdated
    return { ...DEFAULT_CONFIG, ...config };
  } catch (e) {
      console.error("Failed to fetch config from sheet, re-throwing error.", e);
      // Re-throw the error so the main App component can catch it and display an error state.
      throw e;
  }
};

export const saveConfig = async (config: AppConfig): Promise<void> => {
  await apiRequest(`${WEB_APP_URL}`, 'POST', {
      action: 'saveConfig',
      payload: config
  });
};