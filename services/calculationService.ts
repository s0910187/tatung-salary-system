import { InsuredIdentity, DisabilityLevel, LaborInsuranceType } from '../types';
import type { AppConfig, HealthInsuranceDependent, Bracket } from '../types';

// Let TypeScript know about the pdf.js library from the CDN, which is attached to the window object.
declare global {
  interface Window {
    pdfjsLib: any;
  }
}

let pdfjsWorkerInitialized = false;

// --- Brackets getters are removed. Config will be passed as a prop. ---


// --- PDF Parsing Logic ---

const loadPdfJsDynamically = (): Promise<any> => {
  return new Promise((resolve, reject) => {
    if (window.pdfjsLib) {
      return resolve(window.pdfjsLib);
    }
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.onload = () => resolve(window.pdfjsLib);
    script.onerror = () => reject(new Error('Failed to load pdf.js script from CDN.'));
    document.head.appendChild(script);
  });
};

const waitForPdfJs = async (): Promise<any> => {
    try {
      if (!navigator.onLine) {
        throw new Error('網路連線中斷，無法載入 PDF 解析函式庫。');
      }
      return await loadPdfJsDynamically();
    } catch (error) {
      console.error('PDF.js load failed:', error);
      throw new Error('PDF 解析函式庫 (pdf.js) 載入失敗，請確認網路連線是否正常。');
    }
};

const extractRateFromText = (text: string, keyword: string): number | null => {
  const regex = new RegExp(`${keyword}[^\\d]*(\\d{1,2}(?:\\.\\d{1,2})?)%`, 'i');
  const match = text.match(regex);
  if (match && match[1]) {
    const rate = parseFloat(match[1]);
    return isNaN(rate) ? null : rate / 100;
  }
  return null;
};

const parseLaborInsurancePdf = (fullText: string): Partial<AppConfig> => {
    const newConfig: Partial<AppConfig> = {};

    const ordinaryRate = extractRateFromText(fullText, '普通事故保險費率');
    if (ordinaryRate) newConfig.ORDINARY_INSURANCE_RATE = ordinaryRate;
    
    const employmentRate = extractRateFromText(fullText, '就業保險費率');
    if (employmentRate) newConfig.EMPLOYMENT_INSURANCE_RATE = employmentRate;

    const regex = /\b(?:\d{1,3},)?\d{3}\b/g;
    const matches = fullText.match(regex) || [];
    const numbers = matches.map(s => parseInt(s.replace(/,/g, ''), 10));
    const plausibleLevels = numbers.filter(n => n >= 10000 && n < 100000);
    const brackets = [...new Set(plausibleLevels)].sort((a, b) => a - b);

    if (brackets.length > 5) {
        newConfig.laborInsuranceBrackets = brackets.map(level => ({ level, employeeMonthlyFee: 0 }));
    }
    
    return newConfig;
};

const parseHealthInsurancePdf = (fullText: string): Partial<AppConfig> => {
    const newConfig: Partial<AppConfig> = {};
    const brackets: { level: number; employeeMonthlyFee: number; employerMonthlyFee: number }[] = [];

    // 健保局 PDF 負擔金額表（三）每列格式：
    // 等級序號  月投保金額  本人負擔  本人+1  本人+2  本人+3  投保單位負擔  政府補助
    // 例：1  29,500  458  916  1,374  1,832  1,428  238
    // 正規表達式：等級序號(1~2碼數字) + 月投保金額(5位以上,含逗號) + 本人負擔(3~4位) + 任意欄 + 任意欄 + 任意欄 + 投保單位負擔(4~5位) + 政府補助(3~4位)
    const regex = /(?:^|\s)(\d{1,2})\s+([\d,]{5,})\s+([\d,]{3,4})\s+[\d,]+\s+[\d,]+\s+[\d,]+\s+([\d,]{4,5})\s+([\d,]{3,4})/gm;
    let match;
    while ((match = regex.exec(fullText)) !== null) {
        const level = parseInt(match[2].replace(/,/g, ''), 10);
        const employeeFee = parseInt(match[3].replace(/,/g, ''), 10);
        const employerFee = parseInt(match[4].replace(/,/g, ''), 10);

        if (level > 20000 && employeeFee > 400 && employerFee > 1000 && level > employeeFee) {
            brackets.push({ level, employeeMonthlyFee: employeeFee, employerMonthlyFee: employerFee });
        }
    }

    // 若嚴格格式抓不到（PDF 排版差異），退回只抓投保金額+本人負擔的舊模式
    if (brackets.length <= 10) {
        const fallbackRegex = /(?:\s|^)([\d,]{5,})\s+([\d,]{3,4})/g;
        const fallbackBrackets: { level: number; employeeMonthlyFee: number; employerMonthlyFee: number }[] = [];
        let m;
        while ((m = fallbackRegex.exec(fullText)) !== null) {
            const level = parseInt(m[1].replace(/,/g, ''), 10);
            const fee = parseInt(m[2].replace(/,/g, ''), 10);
            if (level > 20000 && fee > 400 && level > fee) {
                // 無法從 PDF 取得機關負擔，暫以公式估算（日後可手動更新）
                const estimated = Math.round(level * 0.0517 * 1.56 * 0.60);
                fallbackBrackets.push({ level, employeeMonthlyFee: fee, employerMonthlyFee: estimated });
            }
        }
        if (fallbackBrackets.length > 10) {
            const unique = Array.from(new Map(fallbackBrackets.map(item => [item.level, item])).values());
            const sorted = unique.sort((a, b) => a.level - b.level);
            newConfig.healthInsuranceBrackets = sorted;
            if (sorted.length > 0) newConfig.NHI_THRESHOLD = sorted[0].level;
            return newConfig;
        }
        throw new Error("無法從健保 PDF 中解析出有效的級距資料。請確認檔案是否為健保局提供之正確負擔金額表。");
    }

    const unique = Array.from(new Map(brackets.map(item => [item.level, item])).values());
    const sorted = unique.sort((a, b) => a.level - b.level);
    newConfig.healthInsuranceBrackets = sorted;
    if (sorted.length > 0) newConfig.NHI_THRESHOLD = sorted[0].level;

    return newConfig;
};

const parsePensionPdf = (fullText: string): Partial<AppConfig> => {
    const newConfig: Partial<AppConfig> = {};
    const regex = /\b(\d{1,3}(?:,\d{3})?)\s*元/g;
    let match;
    const levels = new Set<number>();
    
    while ((match = regex.exec(fullText)) !== null) {
        const level = parseInt(match[1].replace(/,/g, ''), 10);
        if (level >= 1500 && (level % 100 === 0 || [1500, 8700, 9900, 11100, 12540, 13500, 15840, 16500, 17280, 17880, 19047, 20008, 21009, 25250, 28590].includes(level))) {
            levels.add(level);
        }
    }

    if (levels.size > 20) {
        const sortedLevels = Array.from(levels).sort((a, b) => a - b);
        newConfig.pensionBrackets = sortedLevels.map(level => ({ level, employeeMonthlyFee: 0 }));
    } else {
        throw new Error("無法從勞退 PDF 中解析出有效的級距資料。請確認檔案是否為勞保局提供之正確月提繳分級表。");
    }
    
    return newConfig;
};


export const parsePdfForConfig = async (file: File): Promise<{ type: 'labor' | 'nhi' | 'pension' | 'unknown', config: Partial<AppConfig> }> => {
  const pdfjsLib = await waitForPdfJs();

  if (!pdfjsWorkerInitialized) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    pdfjsWorkerInitialized = true;
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
  let fullText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    fullText += textContent.items.map((item: any) => item.str).join(' ');
  }

  if (fullText.includes('勞工退休金')) {
    return { type: 'pension', config: parsePensionPdf(fullText) };
  } else if (fullText.includes('勞工保險')) {
    return { type: 'labor', config: parseLaborInsurancePdf(fullText) };
  } else if (fullText.includes('全民健康保險')) {
    return { type: 'nhi', config: parseHealthInsurancePdf(fullText) };
  } else {
    throw new Error("無法識別的 PDF 檔案類型。請上傳勞保局或健保局的官方分攤表。");
  }
};


// --- Helpers ---

const roundHalfUp = (value: number): number => {
    // 根據使用者提供的驗證，此捨入方法能精確匹配 Excel 計算結果，
    // 透過增加一個極小的 epsilon 值來處理浮點數精度問題。
    return Math.floor(value + 0.5 + 1e-9);
};

function calcComponentHalfUp(days: number, base: number, rate: number, burden: number): number {
    if (days <= 0 || base <= 0 || rate <= 0 || burden < 0) return 0;
    const raw = (days / 30) * (base * rate * burden);
    return roundHalfUp(raw);
}

// --- Calculation Logic (now requires config passed in) ---

const getHazardInsuranceLevel = (laborLevel: number, config: AppConfig): number => {
    if (laborLevel > 0 && laborLevel < config.NHI_THRESHOLD) {
        return config.NHI_THRESHOLD;
    }
    return laborLevel;
}

const applyLaborDisabilitySubsidy = (fee: number, disabilityLevel: DisabilityLevel): number => {
    switch (disabilityLevel) {
        case DisabilityLevel.Severe: return 0;
        case DisabilityLevel.Moderate: return roundHalfUp(fee / 2);
        case DisabilityLevel.Mild: return roundHalfUp(fee * 0.75);
        default: return fee;
    }
};

export const calculateEmployeeLaborInsurance = (
    level: number,
    days: number,
    identity: InsuredIdentity,
    disabilityLevel: DisabilityLevel,
    laborInsuranceType: LaborInsuranceType,
    config: AppConfig
): number => {
    if (laborInsuranceType === LaborInsuranceType.OccupationalHazardOnly || level === 0) {
        return 0;
    }
    const ordinaryFee = calcComponentHalfUp(days, level, config.ORDINARY_INSURANCE_RATE, config.EMPLOYEE_BURDEN_RATIO);
    const employmentFee = calcComponentHalfUp(days, level, config.EMPLOYMENT_INSURANCE_RATE, config.EMPLOYEE_BURDEN_RATIO);

    let total = ordinaryFee + employmentFee;
    if (identity === InsuredIdentity.Disabled) {
        total = applyLaborDisabilitySubsidy(total, disabilityLevel);
    }
    return total;
};

export const calculateEmployerLaborInsurance = (
    level: number,
    days: number,
    hazardRate: number,
    laborInsuranceType: LaborInsuranceType,
    config: AppConfig
): number => {
    if (level === 0) return 0;
    
    const hazardLevel = getHazardInsuranceLevel(level, config);
    const hazardRateDecimal = hazardRate / 100;
    const hazardFee = calcComponentHalfUp(days, hazardLevel, hazardRateDecimal, 1.0);

    if (laborInsuranceType === LaborInsuranceType.OccupationalHazardOnly) {
        return hazardFee;
    }

    const ordinaryFee = calcComponentHalfUp(days, level, config.ORDINARY_INSURANCE_RATE, config.EMPLOYER_BURDEN_RATIO);
    const employmentFee = calcComponentHalfUp(days, level, config.EMPLOYMENT_INSURANCE_RATE, config.EMPLOYER_BURDEN_RATIO);
    
    return ordinaryFee + employmentFee + hazardFee;
};

export const calculateSupplementaryHealthPremium = (totalIncome: number, config: AppConfig): number => {
    if (totalIncome >= config.NHI_THRESHOLD) {
        return Math.round(totalIncome * config.NHI_SUPPLEMENTARY_RATE);
    }
    return 0;
};

export const calculateEmployerSupplementaryPremium = (
  monthlySalaryTotal: number, 
  insuredSalaryTotal: number,
  config: AppConfig
): number => {
  const difference = monthlySalaryTotal - insuredSalaryTotal;
  if (difference > 0) {
    return Math.round(difference * config.NHI_SUPPLEMENTARY_RATE);
  }
  return 0;
};


export const getFeeByLevel = (level: number, brackets: Bracket[]): number => {
    return brackets.find(b => b.level === level)?.employeeMonthlyFee || 0;
};

export const calculateEmployeeHealthInsurance = (
    level: number,
    days: number,
    employeeIdentity: InsuredIdentity,
    employeeDisabilityLevel: DisabilityLevel,
    dependents: HealthInsuranceDependent[],
    config: AppConfig
): number => {
    if (level <= 0 || days <= 0) return 0;
    const brackets = config.healthInsuranceBrackets;
    const noDepFee = getFeeByLevel(level, brackets);
    if (noDepFee === 0) return 0;

    const numDependents = dependents.length;
    const fullTotalMonthly = noDepFee * (1 + numDependents);

    let totalMonthlySubsidy = 0;

    if (employeeIdentity === InsuredIdentity.Disabled) {
        switch (employeeDisabilityLevel) {
            case DisabilityLevel.Severe: totalMonthlySubsidy += noDepFee * 1; break;
            case DisabilityLevel.Moderate: totalMonthlySubsidy += roundHalfUp(noDepFee * 0.5); break;
            case DisabilityLevel.Mild: totalMonthlySubsidy += roundHalfUp(noDepFee * 0.25); break;
        }
    }

    dependents.slice(0, 3).forEach(dependent => {
        if (dependent.disabilityLevel !== DisabilityLevel.None) {
            switch (dependent.disabilityLevel) {
                case DisabilityLevel.Severe: totalMonthlySubsidy += noDepFee * 1; break;
                case DisabilityLevel.Moderate: totalMonthlySubsidy += roundHalfUp(noDepFee * 0.5); break;
                case DisabilityLevel.Mild: totalMonthlySubsidy += roundHalfUp(noDepFee * 0.25); break;
            }
        }
    });

    const totalMonthlyPersonalFee = fullTotalMonthly - totalMonthlySubsidy;
    
    return roundHalfUp(totalMonthlyPersonalFee * (days / 30));
};


export const calculateEmployerHealthInsurance = (level: number, days: number, config: AppConfig): number => {
    if (level <= 0 || days <= 0) return 0;

    // 優先使用官方分攤表的查表值（employerMonthlyFee），避免浮點數捨入誤差
    const bracket = config.healthInsuranceBrackets.find(b => b.level === level);
    const monthlyFee = bracket?.employerMonthlyFee;

    if (monthlyFee && monthlyFee > 0) {
        // 直接用官方整數月費做日數比例，只有這一次捨入
        return roundHalfUp(monthlyFee * days / 30);
    }

    // 若查不到（舊版設定尚未更新），退回公式計算
    const employerBurdenRatio = 0.60;
    const totalPeople = 1 + config.AVERAGE_DEPENDENTS;
    const monthly = roundHalfUp(level * config.NHI_RATE * totalPeople * employerBurdenRatio);
    return roundHalfUp(monthly * days / 30);
};

export const calculateEmployerPension = (level: number, days: number, config: AppConfig): number => {
    if (level <= 0 || days <= 0) return 0;
    const dailyPension = level * config.PENSION_EMPLOYER_CONTRIBUTION_RATE / 30;
    return Math.round(dailyPension * days);
};

export const calculateEmployeePension = (level: number, days: number, voluntaryRate: number): number => {
    if (level <= 0 || days <= 0 || voluntaryRate <= 0) return 0;
    const rateDecimal = voluntaryRate / 100;
    const dailyPension = level * rateDecimal / 30;
    return Math.round(dailyPension * days);
};
