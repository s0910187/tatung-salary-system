
import React, { useState, useEffect, useCallback } from 'react';
import type { MonthlySalaryRecord, Teacher, AppConfig } from '../types';
import { getAllRecordsForMonth, updateOnlineReport } from '../services/storageService';

interface ReportViewProps {
  year: number;
  month: number;
  teachers: Teacher[];
  config: AppConfig;
}

export const ReportView: React.FC<ReportViewProps> = ({ year, month, teachers, config }) => {
  const [records, setRecords] = useState<MonthlySalaryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<{message: string, type: 'success' | 'error' | 'info'} | null>(null);

  const getTeacherName = useCallback((teacherId: string) => {
    return teachers.find(t => t.id === teacherId)?.name || '未知教師';
  }, [teachers]);

  useEffect(() => {
    const fetchRecords = async () => {
        setIsLoading(true);
        const monthRecords = await getAllRecordsForMonth(year, month);
        
        // Data sanitization for older records
        monthRecords.forEach(rec => {
            if (!rec.project) {
                rec.project = '未分類項目';
            }
        });

        // Filter out "ghost" records where all money fields are zero
        const activeRecords = monthRecords.filter(r => 
            r.totalIncome > 0 || 
            r.laborInsurance > 0 || 
            r.employerLaborInsurance > 0 ||
            r.healthInsurance > 0 ||
            r.employerHealthInsurance > 0 ||
            r.employerPension > 0 || 
            r.employeePension > 0
        );

        // Sort records based on the order of projects in the configuration dropdown.
        activeRecords.sort((a, b) => {
          const projectOrder = config.projectOptions || [];
          const indexA = projectOrder.indexOf(a.project || '未分類項目');
          const indexB = projectOrder.indexOf(b.project || '未分類項目');
          
          // If a project is not in the list, push it to the end.
          const finalIndexA = indexA === -1 ? Infinity : indexA;
          const finalIndexB = indexB === -1 ? Infinity : indexB;

          return finalIndexA - finalIndexB;
        });

        setRecords(activeRecords);
        setIsLoading(false);
        setUpdateStatus(null);
    };

    // Ensure teachers list is loaded before fetching and sorting records
    if (teachers.length > 0) {
      fetchRecords();
    } else {
      // If there are no teachers, we might still want to fetch records 
      // in case of orphaned data, or just show empty. Let's fetch.
      fetchRecords();
    }
  }, [year, month, teachers, getTeacherName, config]);
  
  const handleUpdateSheet = async () => {
    setIsUpdating(true);
    setUpdateStatus(null);
    try {
        setUpdateStatus({ message: '正在產生報表...', type: 'info' });
        const result = await updateOnlineReport(year, month);
        
        if (result.status === 'success') {
            setUpdateStatus({ message: '線上報表更新成功！正在為您開啟 Google Sheet 分頁...', type: 'success' });
            if (result.sheetUrl) {
              window.open(result.sheetUrl, '_blank', 'noopener,noreferrer');
            }
        } else {
            throw new Error(result.message || '發生未知錯誤');
        }
    } catch (error: any) {
        let displayMessage = `更新失敗：${error.message}`;
        // Check for the specific backend error reported by the user and provide a more helpful message.
        if (error.message && error.message.includes('TEMPLATE_SHEET is not defined')) {
          displayMessage = '更新失敗：後端 Google Apps Script 指令碼發生錯誤。請檢查您的 code.gs 檔案，尋找並修正變數名稱的大小寫錯誤 (可能將「templateSheet」誤寫為「TEMPLATE_SHEET」)。';
        }
        setUpdateStatus({ message: displayMessage, type: 'error' });
    } finally {
        setIsUpdating(false);
    }
  };
  
  const formatCurrency = (amount: number | undefined) => {
    if (amount === undefined || amount === null || amount === 0) return "-";
    return new Intl.NumberFormat('zh-TW').format(Math.round(amount));
  };
  
  const calculateTotals = (records: MonthlySalaryRecord[]) => {
      const totals = records.reduce((acc, r) => {
        acc.classesTaught += r.classesTaught;
        acc.totalIncome += r.totalIncome;
        acc.employerHealthInsurance += r.employerHealthInsurance;
        acc.employerLaborInsurance += r.employerLaborInsurance;
        acc.employerPension += r.employerPension;
        acc.employerSupplementaryPremium += r.employerSupplementaryPremium;
        acc.healthInsurance += r.healthInsurance;
        acc.laborInsurance += r.laborInsurance;
        acc.employeePension += r.employeePension;
        acc.supplementaryHealthPremium += r.supplementaryHealthPremium;
        acc.finalPay += r.finalPay;
        return acc;
      }, { classesTaught: 0, totalIncome: 0, employerHealthInsurance: 0, employerLaborInsurance: 0, employerPension: 0, employerSupplementaryPremium: 0, healthInsurance: 0, laborInsurance: 0, employeePension: 0, supplementaryHealthPremium: 0, finalPay: 0 });

      const employerSubtotal = totals.employerHealthInsurance + totals.employerLaborInsurance + totals.employerPension + totals.employerSupplementaryPremium;
      const employeeSubtotal = totals.healthInsurance + totals.laborInsurance + totals.employeePension + totals.supplementaryHealthPremium;
      const totalClaim = totals.totalIncome + employerSubtotal;
      
      return { totals, employerSubtotal, employeeSubtotal, totalClaim };
  }

  const { totals, employerSubtotal, employeeSubtotal, totalClaim } = calculateTotals(records);

  return (
    <div className="bg-white p-4 sm:p-8 rounded-2xl shadow-lg w-full max-w-full mx-auto animate-fade-in">
      <div className="flex justify-between items-center mb-4 print:hidden">
        <h2 className="text-xl sm:text-3xl font-bold text-slate-800">{`${year} 年 ${month} 月 薪資總表`}</h2>
        <div className="flex items-center gap-4">
            <button
                type="button"
                onClick={handleUpdateSheet}
                className="bg-green-600 text-white font-semibold py-2 px-4 rounded-lg hover:bg-green-700 transition-colors duration-200 flex items-center disabled:bg-slate-400 disabled:cursor-not-allowed"
                disabled={isUpdating}
            >
                {isUpdating ? (
                    <><i className="fa-solid fa-spinner fa-spin mr-2"></i> 處理中...</>
                ) : (
                    <><i className="fa-solid fa-cloud-arrow-up mr-2"></i> 更新線上報表</>
                )}
            </button>
            <div className="text-sm text-slate-500 flex items-center gap-2 bg-slate-100 p-2 rounded-lg">
              <i className="fa-solid fa-print text-slate-600"></i>
              <span>使用 <kbd className="font-sans font-semibold">Ctrl+P</kbd> 或 <kbd className="font-sans font-semibold">Cmd+P</kbd> 列印報表</span>
            </div>
        </div>
      </div>
      
      {updateStatus && (
          <div className={`p-3 rounded-md text-center mb-4 text-sm font-semibold 
            ${updateStatus.type === 'success' ? 'bg-green-100 text-green-800' : 
              updateStatus.type === 'error' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
              {updateStatus.type === 'info' && <i className="fa-solid fa-wrench mr-2 animate-pulse"></i>}
              {updateStatus.message}
          </div>
      )}

      {isLoading ? (
        <div className="text-center py-12 text-slate-500">
            <i className="fa-solid fa-spinner fa-spin text-4xl mb-4"></i>
            <p className="text-lg">正在從 Google Sheet 載入報表資料...</p>
        </div>
      ) : records.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
            <i className="fa-solid fa-folder-open text-4xl mb-4"></i>
            <p className="text-lg">本月尚無任何薪資記錄。</p>
        </div>
      ) : (
        <div className="overflow-x-auto text-xs">
          <table className="min-w-full border-collapse border border-slate-400">
            <thead>
              <tr>
                <th colSpan={24} className="border border-slate-300 p-2 text-center text-base font-bold">
                   嘉義縣朴子市大同國民小學{year}年{month}月份1.65專案&課稅配套措施&輔導團&國際教育&數位學習&雙語&閱推等代課鐘點費
                </th>
              </tr>
              <tr>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">編號</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">項目</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">姓名</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">每節<br/>鐘點</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">上課<br/>節數</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">勞保<br/>投保<br/>日數</th>
                <th colSpan={4} className="border border-slate-300 p-1 text-center">現金給與</th>
                <th colSpan={5} className="border border-slate-300 p-1 text-center">補助保險費</th>
                <th colSpan={5} className="border border-slate-300 p-1 text-center">自付保險費</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">請領<br/>總額</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">實領<br/>金額</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom">簽章</th>
                <th rowSpan={2} className="border border-slate-300 p-1 align-bottom w-80">備註</th>
              </tr>
              <tr>
                <th className="border border-slate-300 p-1 align-bottom">鐘點費</th>
                <th className="border border-slate-300 p-1 align-bottom">健保<br/>投保金額</th>
                <th className="border border-slate-300 p-1 align-bottom">勞保<br/>投保金額</th>
                <th className="border border-slate-300 p-1 align-bottom">勞退<br/>投保金額</th>
                <th className="border border-slate-300 p-1 align-bottom">健保<br/>補助費</th>
                <th className="border border-slate-300 p-1 align-bottom">勞保<br/>補助費</th>
                <th className="border border-slate-300 p-1 align-bottom">勞退<br/>公提</th>
                <th className="border border-slate-300 p-1 align-bottom">機關補<br/>充保費</th>
                <th className="border border-slate-300 p-1 align-bottom">小計</th>
                <th className="border border-slate-300 p-1 align-bottom">健保<br/>自付費</th>
                <th className="border border-slate-300 p-1 align-bottom">勞保<br/>自付費</th>
                <th className="border border-slate-300 p-1 align-bottom">勞退<br/>自提</th>
                <th className="border border-slate-300 p-1 align-bottom">個人補<br/>充保費</th>
                <th className="border border-slate-300 p-1 align-bottom">小計</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {records.map((r, index) => {
                const employerSub = r.employerHealthInsurance + r.employerLaborInsurance + r.employerPension + r.employerSupplementaryPremium;
                const employeeSub = r.healthInsurance + r.laborInsurance + r.employeePension + r.supplementaryHealthPremium;
                const claimTotal = r.totalIncome + employerSub;
                return (
                  <tr key={`${r.teacherId}-${r.project}`} className="text-center hover:bg-slate-50 transition-colors duration-150">
                    <td className="border border-slate-300 p-1">{index + 1}</td>
                    <td className="border border-slate-300 p-1 whitespace-nowrap font-medium">{r.project}</td>
                    <td className="border border-slate-300 p-1">{getTeacherName(r.teacherId)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.hourlyRate)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.classesTaught)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.laborInsuranceDays)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.totalIncome)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.healthInsuranceLevel)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.laborInsuranceLevel)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.pensionLevel)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.employerHealthInsurance)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.employerLaborInsurance)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.employerPension)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.employerSupplementaryPremium)}</td>
                    <td className="border border-slate-300 p-1 text-right font-semibold">{formatCurrency(employerSub)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.healthInsurance)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.laborInsurance)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.employeePension)}</td>
                    <td className="border border-slate-300 p-1 text-right">{formatCurrency(r.supplementaryHealthPremium)}</td>
                    <td className="border border-slate-300 p-1 text-right font-semibold">{formatCurrency(employeeSub)}</td>
                    <td className="border border-slate-300 p-1 text-right font-bold">{formatCurrency(claimTotal)}</td>
                    <td className="border border-slate-300 p-1 text-right font-bold text-blue-700">{formatCurrency(r.finalPay)}</td>
                    <td className="border border-slate-300 p-1"></td>
                    <td className="border border-slate-300 p-1 text-left">{r.notes}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-bold text-center bg-slate-50">
                <td className="border border-slate-300 p-1" colSpan={4}>合計</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.classesTaught)}</td>
                <td className="border border-slate-300 p-1"></td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.totalIncome)}</td>
                <td className="border border-slate-300 p-1" colSpan={3}></td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.employerHealthInsurance)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.employerLaborInsurance)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.employerPension)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.employerSupplementaryPremium)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(employerSubtotal)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.healthInsurance)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.laborInsurance)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.employeePension)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.supplementaryHealthPremium)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(employeeSubtotal)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totalClaim)}</td>
                <td className="border border-slate-300 p-1 text-right">{formatCurrency(totals.finalPay)}</td>
                <td className="border border-slate-300 p-1" colSpan={2}></td>
              </tr>
              <tr>
                <td colSpan={24} className="p-4 text-left border-t-2 border-slate-400">
                  承辦人：&emsp;&emsp;&emsp;&emsp;出納：&emsp;&emsp;&emsp;&emsp;人事單位：&emsp;&emsp;&emsp;&emsp;主計單位：&emsp;&emsp;&emsp;&emsp;總務主任：&emsp;&emsp;&emsp;&emsp;校長：
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};
