
import React, { useState, useEffect, useCallback } from 'react';
import type { Teacher, MonthlySalaryRecord, HealthInsuranceDependent, AppConfig } from '../types';
import { InsuredIdentity, DisabilityLevel, LaborInsuranceType } from '../types';
import { getAllRecordsForMonth, saveSalaryRecord } from '../services/storageService';
import { 
    calculateEmployerPension,
    calculateEmployeeLaborInsurance,
    calculateEmployerLaborInsurance,
    calculateSupplementaryHealthPremium,
    calculateEmployerHealthInsurance,
    calculateEmployeeHealthInsurance,
    calculateEmployerSupplementaryPremium,
    calculateEmployeePension,
} from '../services/calculationService';

interface SalaryFormProps {
  teacher: Teacher;
  year: number;
  month: number;
  config: AppConfig;
  onSave: () => void;
  onProjectOptionsUpdate: (newOptions: string[]) => Promise<void>;
}

// A new type to define which expenses are subject to penny difference adjustments.
type SharedExpenseField = 'laborInsurance' | 'employerLaborInsurance' | 'healthInsurance' | 'employerHealthInsurance' | 'employeePension' | 'employerPension';

const createEmptyRecord = (teacher: Teacher, year: number, month: number, project: string): MonthlySalaryRecord => ({
  teacherId: teacher.id,
  year,
  month,
  project: project,
  notes: '',
  identity: teacher.identity,
  disabilityLevel: teacher.disabilityLevel,
  hourlyRate: teacher.defaultHourlyRate,
  classesTaught: 0,
  laborInsuranceType: LaborInsuranceType.Full,
  laborInsuranceLevel: 0,
  laborInsuranceDays: 30,
  occupationalHazardRate: 0.13,
  healthInsuranceLevel: 0,
  healthInsuranceDays: 30,
  healthInsuranceDependents: [],
  pensionLevel: 0,
  pensionDays: 30,
  pensionVoluntaryContributionRate: 0,
  laborInsurance: 0,
  employerLaborInsurance: 0,
  healthInsurance: 0,
  employerHealthInsurance: 0,
  supplementaryHealthPremium: 0,
  employerSupplementaryPremium: 0,
  employeePension: 0,
  employerPension: 0,
  taxDeduction: 0,
  otherDeductions: 0,
  totalIncome: 0,
  totalDeductions: 0,
  finalPay: 0,
});

const SummaryRow: React.FC<{ label: string; amount: number }> = ({ label, amount }) => (
    <div className="flex justify-between items-center text-sm py-1 border-b border-slate-200 last:border-b-0">
        <span className="text-slate-600">{label}:</span>
        <span className="font-bold text-slate-800">{Math.round(amount).toLocaleString()} NT$</span>
    </div>
);

export const SalaryForm: React.FC<SalaryFormProps> = ({ teacher, year, month, config, onSave, onProjectOptionsUpdate }) => {
  // Main state holds all records for the teacher for the selected month for editing.
  const [allTeacherRecordsForMonth, setAllTeacherRecordsForMonth] = useState<MonthlySalaryRecord[]>([]);
  // This new state tracks which projects have been persisted to the backend.
  const [savedProjects, setSavedProjects] = useState<Set<string>>(new Set());

  const [selectedProject, setSelectedProject] = useState<string>(config.projectOptions[0] || '1.65專案');
  const [isSaving, setIsSaving] = useState(false);
  const [isSaveSuccessModalOpen, setIsSaveSuccessModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isAddingProject, setIsAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  // The currently displayed record is derived from the main state.
  const record = allTeacherRecordsForMonth.find(r => r.project === selectedProject) || null;

  /**
   * Calculates all financial figures for a single salary record.
   * This function does NOT perform penny difference adjustments.
   */
  const calculateSingleRecord = useCallback((currentRecord: MonthlySalaryRecord, skipSupplementaryPremium: boolean): MonthlySalaryRecord => {
    const totalIncome = currentRecord.hourlyRate * currentRecord.classesTaught;
    const laborInsurance = calculateEmployeeLaborInsurance(currentRecord.laborInsuranceLevel, currentRecord.laborInsuranceDays, currentRecord.identity, currentRecord.disabilityLevel, currentRecord.laborInsuranceType, config);
    const employerLaborInsurance = calculateEmployerLaborInsurance(currentRecord.laborInsuranceLevel, currentRecord.laborInsuranceDays, currentRecord.occupationalHazardRate, currentRecord.laborInsuranceType, config);
    const healthInsurance = calculateEmployeeHealthInsurance(currentRecord.healthInsuranceLevel, currentRecord.healthInsuranceDays, currentRecord.identity, currentRecord.disabilityLevel, currentRecord.healthInsuranceDependents, config);
    const employerHealthInsurance = calculateEmployerHealthInsurance(currentRecord.healthInsuranceLevel, currentRecord.healthInsuranceDays, config);
    const supplementaryHealthPremium = skipSupplementaryPremium ? 0 : calculateSupplementaryHealthPremium(totalIncome, config);
    const employerSupplementaryPremium = skipSupplementaryPremium ? 0 : calculateEmployerSupplementaryPremium(totalIncome, currentRecord.healthInsuranceLevel, config);
    const employerPension = calculateEmployerPension(currentRecord.pensionLevel, currentRecord.pensionDays, config);
    const employeePension = calculateEmployeePension(currentRecord.pensionLevel, currentRecord.pensionDays, currentRecord.pensionVoluntaryContributionRate);
    
    // Final totals will be recalculated after penny adjustments.
    const totalDeductions = laborInsurance + healthInsurance + supplementaryHealthPremium + employeePension + currentRecord.taxDeduction + currentRecord.otherDeductions;
    const finalPay = totalIncome - totalDeductions;
    
    return { 
      ...currentRecord, totalIncome, laborInsurance, employerLaborInsurance, healthInsurance, employerHealthInsurance, supplementaryHealthPremium,
      employerSupplementaryPremium, employeePension, employerPension, totalDeductions, finalPay 
    };
  }, [config]);

  /**
   * The core logic for penny difference adjustment. It adjusts a single type of expense (e.g., labor insurance)
   * across multiple records.
   */
  const adjustExpenseAcrossRecords = (
      records: MonthlySalaryRecord[],
      field: SharedExpenseField,
      daysField: keyof MonthlySalaryRecord,
      levelField: keyof MonthlySalaryRecord,
      calculator: (...args: any[]) => number,
      getCalcArgs: (record: MonthlySalaryRecord, days: number) => any[]
  ): void => {
      const groups = new Map<number, MonthlySalaryRecord[]>();
      records.forEach(r => {
          const level = r[levelField] as number;
          if (!groups.has(level)) groups.set(level, []);
          groups.get(level)!.push(r);
      });

      groups.forEach((group, level) => {
          if (level === 0 || group.length < 2) return;

          const totalDays = group.reduce((sum, r) => sum + (r[daysField] as number), 0);
          if (totalDays === 0) return;
          
          const correctTotal = calculator(...getCalcArgs(group[0], totalDays));
          const sumOfParts = group.reduce((sum, r) => sum + (r[field] as number), 0);
          let difference = correctTotal - sumOfParts;

          // Distribute the difference
          const sortedGroup = [...group].sort((a, b) => (b[field] as number) - (a[field] as number));
          let i = 0;
          while (difference !== 0) {
              const recordToAdjust = sortedGroup[i % sortedGroup.length];
              const adjustment = Math.sign(difference);
              (recordToAdjust[field] as number) += adjustment;
              difference -= adjustment;
              i++;
          }
      });
  };

  /**
   * Orchestrates the entire calculation and adjustment process for all records.
   */
  const runFullCalculation = useCallback((baseRecords: MonthlySalaryRecord[]) => {
      // Step 0: Determine if any project has *valid* full-month health insurance.
      const hasAnyFullMonthInsurance = baseRecords.some(r => r.healthInsuranceLevel > 0 && r.healthInsuranceDays >= 30);

      // Step 1: Calculate initial values for each record independently.
      let processedRecords = baseRecords.map(rec => {
        // A project is considered "actually full month" only if it has a valid level and 30+ days.
        const isThisProjectActuallyFullMonth = rec.healthInsuranceLevel > 0 && rec.healthInsuranceDays >= 30;
        
        // Skip supplementary premium if there's any full-month project elsewhere, AND this project is not one of them.
        const skipSupplementaryPremium = hasAnyFullMonthInsurance && !isThisProjectActuallyFullMonth;
        
        return calculateSingleRecord(rec, skipSupplementaryPremium);
      });
      
      // Step 2: Apply penny difference adjustments for LABOR INSURANCE ONLY if there are multiple records.
      if (processedRecords.length > 1) {
          adjustExpenseAcrossRecords(processedRecords, 'laborInsurance', 'laborInsuranceDays', 'laborInsuranceLevel', calculateEmployeeLaborInsurance, (r, days) => [r.laborInsuranceLevel, days, r.identity, r.disabilityLevel, r.laborInsuranceType, config]);
          adjustExpenseAcrossRecords(processedRecords, 'employerLaborInsurance', 'laborInsuranceDays', 'laborInsuranceLevel', calculateEmployerLaborInsurance, (r, days) => [r.laborInsuranceLevel, days, r.occupationalHazardRate, r.laborInsuranceType, config]);
      }
      
      // Step 3: Recalculate final totals for each record after adjustments.
      processedRecords = processedRecords.map(rec => {
          const totalDeductions = rec.laborInsurance + rec.healthInsurance + rec.supplementaryHealthPremium + rec.employeePension + rec.taxDeduction + rec.otherDeductions;
          const finalPay = rec.totalIncome - totalDeductions;
          return { ...rec, totalDeductions, finalPay };
      });

      // Step 4: Update the state.
      setAllTeacherRecordsForMonth(processedRecords);
  }, [calculateSingleRecord, config]);


  const loadRecordsForTeacher = useCallback(async () => {
    setIsLoading(true);
    const allMonthRecords = await getAllRecordsForMonth(year, month);
    const teacherRecords = allMonthRecords.filter(r => r.teacherId === teacher.id);
    
    // Data sanitization
    teacherRecords.forEach(rec => {
        if (rec.healthInsuranceDependents && typeof (rec.healthInsuranceDependents as any) === 'number') {
            const numDependents = (rec.healthInsuranceDependents as any) as number;
            rec.healthInsuranceDependents = Array.from({ length: numDependents }, (_, i) => ({ id: `dep-${Date.now()}-${i}`, disabilityLevel: DisabilityLevel.None }));
        } else if (!Array.isArray(rec.healthInsuranceDependents)) {
             rec.healthInsuranceDependents = [];
        }
        if (typeof rec.project === 'undefined') rec.project = config.projectOptions[0] || '1.65專案';
        if (typeof rec.notes === 'undefined') rec.notes = '';
    });
    
    // Set the state for persisted projects based on fetched data.
    // Filter to only include projects that have actual values (non-zero income or insurance).
    // This prevents "ghost" records (all zeros) from showing up as "Already Reported".
    const activeProjects = teacherRecords
        .filter(r => r.totalIncome > 0 || r.laborInsuranceLevel > 0 || r.healthInsuranceLevel > 0 || r.pensionLevel > 0)
        .map(r => r.project);
    setSavedProjects(new Set(activeProjects));
    
    let initialProject = selectedProject;
    
    // If the currently selected project isn't in the fetched records, check if we need to switch or create default
    // Using simple project string matching
    const projectNamesInRecords = new Set(teacherRecords.map(r => r.project));
    
    if (!projectNamesInRecords.has(initialProject)) {
       // If selected project has no record at all, try to switch to the first available record
       initialProject = teacherRecords.length > 0 ? teacherRecords[0].project : (config.projectOptions[0] || '1.65專案');
       setSelectedProject(initialProject);
    }
    
    if (teacherRecords.length === 0) {
        // If no records exist at all, create a default one for the selected project
        teacherRecords.push(createEmptyRecord(teacher, year, month, initialProject));
    } else if (!teacherRecords.some(r => r.project === initialProject)) {
        // If records exist but not for the selected project, create an empty one for it
        teacherRecords.push(createEmptyRecord(teacher, year, month, initialProject));
    }
    
    runFullCalculation(teacherRecords);
    setIsLoading(false);
  }, [teacher.id, year, month, config.projectOptions, runFullCalculation]);

  useEffect(() => {
    loadRecordsForTeacher();
  }, [loadRecordsForTeacher]);
  
  // This effect ensures calculations are re-run if the config changes.
  useEffect(() => {
    if (allTeacherRecordsForMonth.length > 0) {
        runFullCalculation(allTeacherRecordsForMonth);
    }
  }, [config, runFullCalculation]);

  const handleFieldChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!record) return;
    const { name, value } = e.target;
    const isNumericField = !['identity', 'disabilityLevel', 'laborInsuranceType', 'project', 'notes'].includes(name);
    const updatedValue = isNumericField ? Number(value) || 0 : value;

    const updatedRecords = allTeacherRecordsForMonth.map(r => 
        r.project === selectedProject ? { ...r, [name]: updatedValue } : r
    );
    
    runFullCalculation(updatedRecords);
  };
  
  const handleProjectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { value } = e.target;
    if (value === '--add-new--') {
        setIsAddingProject(true);
    } else {
        setSelectedProject(value);
        // If the selected project doesn't have a record yet in the working state, create one.
        if (!allTeacherRecordsForMonth.some(r => r.project === value)) {
            const newRecord = createEmptyRecord(teacher, year, month, value);
            runFullCalculation([...allTeacherRecordsForMonth, newRecord]);
        }
    }
  };

  const handleAddNewProject = async () => {
    if (!newProjectName.trim()) return;
    const trimmedProject = newProjectName.trim();
    if (!config.projectOptions.includes(trimmedProject)) {
        const newOptions = [...config.projectOptions, trimmedProject];
        await onProjectOptionsUpdate(newOptions);
    }
    
    if (!allTeacherRecordsForMonth.some(r => r.project === trimmedProject)) {
        const newRecord = createEmptyRecord(teacher, year, month, trimmedProject);
        runFullCalculation([...allTeacherRecordsForMonth, newRecord]);
    }

    setSelectedProject(trimmedProject);
    setIsAddingProject(false);
    setNewProjectName('');
  };

  const handleCancelAddProject = () => {
    setIsAddingProject(false);
    setNewProjectName('');
  };

  const updateDependents = (updateFn: (dependents: HealthInsuranceDependent[]) => HealthInsuranceDependent[]) => {
      if (!record) return;
      const updatedDependents = updateFn(record.healthInsuranceDependents);
      const updatedRecords = allTeacherRecordsForMonth.map(r =>
          r.project === selectedProject ? { ...r, healthInsuranceDependents: updatedDependents } : r
      );
      runFullCalculation(updatedRecords);
  };

  const handleAddDependent = () => {
    updateDependents(dependents => {
        if (dependents.length >= 3) return dependents;
        const newDependent: HealthInsuranceDependent = { id: `dep-${Date.now()}`, disabilityLevel: DisabilityLevel.None };
        return [...dependents, newDependent];
    });
  };

  const handleRemoveDependent = (id: string) => {
    updateDependents(dependents => dependents.filter(d => d.id !== id));
  };

  const handleDependentChange = (id: string, newDisabilityLevel: DisabilityLevel) => {
    updateDependents(dependents => dependents.map(d => 
      d.id === id ? { ...d, disabilityLevel: newDisabilityLevel } : d
    ));
  };

  const handleSave = async () => {
    if (allTeacherRecordsForMonth.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
        // Save all records for the current teacher and month.
        await Promise.all(allTeacherRecordsForMonth.map(rec => saveSalaryRecord(rec)));
        
        // After a successful save, update the savedProjects state based on non-zero records
        const activeProjects = allTeacherRecordsForMonth
            .filter(r => r.totalIncome > 0 || r.laborInsuranceLevel > 0 || r.healthInsuranceLevel > 0 || r.pensionLevel > 0)
            .map(r => r.project);
        setSavedProjects(new Set(activeProjects));

        onSave();
        setIsSaveSuccessModalOpen(true);
    } catch (error) {
        console.error("Save failed:", error);
        alert("資料儲存失敗，請檢查網路連線後再試一次。");
    } finally {
        setIsSaving(false);
    }
  };

  const handleClearRecord = async () => {
      if (!selectedProject) return;
      
      const confirmMsg = `您確定要清除「${selectedProject}」的資料嗎？\n\n這將會把該項目的所有金額歸零，並將其狀態恢復為「未填報」。`;
      if (!window.confirm(confirmMsg)) return;

      setIsSaving(true);
      try {
          // Create an empty record for the current project
          const emptyRecord = createEmptyRecord(teacher, year, month, selectedProject);
          
          // Save the empty record to backend (effectively zeroing it out)
          await saveSalaryRecord(emptyRecord);

          // Update local state: replace the current record with the empty one
          const updatedRecords = allTeacherRecordsForMonth.map(r => 
              r.project === selectedProject ? emptyRecord : r
          );
          runFullCalculation(updatedRecords);
          
          // Remove from savedProjects set
          const newSavedProjects = new Set(savedProjects);
          newSavedProjects.delete(selectedProject);
          setSavedProjects(newSavedProjects);

          alert(`已清除「${selectedProject}」的資料。`);
      } catch (error) {
          console.error("Clear failed:", error);
          alert("清除資料失敗，請檢查網路連線。");
      } finally {
          setIsSaving(false);
      }
  };

  const handleLoadPreviousMonth = async () => {
    setIsLoading(true);
    const prevDate = new Date(year, month - 2);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth() + 1;
    const allPrevMonthRecords = await getAllRecordsForMonth(prevYear, prevMonth);
    const previousRecord = allPrevMonthRecords.find(r => r.teacherId === teacher.id && r.project === selectedProject);
    
    if (previousRecord) {
      const loadedRecord = { ...previousRecord, year, month, classesTaught: 0, project: selectedProject };
      if (!Array.isArray(loadedRecord.healthInsuranceDependents)) {
          loadedRecord.healthInsuranceDependents = [];
      }
      
      const updatedRecords = allTeacherRecordsForMonth.map(r => 
        r.project === selectedProject ? loadedRecord : r
      );
      runFullCalculation(updatedRecords);

    } else {
      alert(`在 ${prevYear} 年 ${prevMonth} 月找不到項目為「${selectedProject}」的資料`);
    }
    
    setIsLoading(false);
  };

  const disabilityOptions = [
    { value: DisabilityLevel.None, label: '無' },
    { value: DisabilityLevel.Mild, label: '輕度 (補助 1/4)'},
    { value: DisabilityLevel.Moderate, label: '中度 (補助 1/2)'},
    { value: DisabilityLevel.Severe, label: '重度/極重度 (全額補助)'},
  ];

  if (isLoading || !record) {
      return (
          <div className="text-center text-slate-500 p-8">
              <i className="fa-solid fa-spinner fa-spin text-3xl mb-4"></i>
              <p>載入薪資資料...</p>
          </div>
      );
  }

  return (
    <>
      {isSaveSuccessModalOpen && (
        <div className="fixed inset-0 bg-slate-800 bg-opacity-75 flex items-center justify-center z-50 transition-opacity duration-300 animate-fade-in" aria-modal="true" role="dialog">
            <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-sm m-4 transform transition-all duration-300 text-center">
                <i className="fa-solid fa-circle-check text-5xl text-green-500 mb-4 animate-bounce"></i>
                <h3 className="text-2xl font-bold text-slate-800 mb-4">儲存完畢</h3>
                <p className="text-slate-600 mb-8">本月薪資資料已成功儲存至雲端。</p>
                <button
                    type="button"
                    onClick={() => setIsSaveSuccessModalOpen(false)}
                    className="w-full px-6 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                    autoFocus
                >
                    確認
                </button>
            </div>
        </div>
      )}

      {isAddingProject && (
        <div className="fixed inset-0 bg-slate-800 bg-opacity-75 flex items-center justify-center z-50 transition-opacity duration-300 animate-fade-in" aria-modal="true" role="dialog">
            <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md m-4 transform transition-all duration-300">
                <h3 className="text-2xl font-bold text-slate-800 mb-6">新增項目</h3>
                <div>
                    <label htmlFor="new-project-name" className="block text-sm font-medium text-slate-700 mb-1">項目名稱</label>
                    <input
                        id="new-project-name"
                        type="text"
                        value={newProjectName}
                        onChange={(e) => setNewProjectName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddNewProject()}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 transition"
                        placeholder="例如：科學探究專案"
                        autoFocus
                    />
                </div>
                <div className="mt-8 flex justify-end space-x-4">
                    <button
                        type="button"
                        onClick={handleCancelAddProject} 
                        className="px-6 py-2 rounded-lg bg-slate-200 text-slate-800 font-semibold hover:bg-slate-300 transition-colors"
                    >
                        取消
                    </button>
                    <button
                        type="button"
                        onClick={handleAddNewProject}
                        disabled={!newProjectName.trim()}
                        className="px-6 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition-colors disabled:bg-slate-400 disabled:cursor-not-allowed"
                    >
                        儲存項目
                    </button>
                </div>
            </div>
        </div>
      )}

      <div className="bg-white p-8 rounded-2xl shadow-lg w-full max-w-4xl mx-auto animate-fade-in">
        <div className="flex justify-between items-center mb-6 border-b pb-4 border-slate-200">
          <div>
            <h2 className="text-3xl font-bold text-slate-800">{teacher.name}</h2>
            <p className="text-slate-500 text-lg">{`${year} 年 ${month} 月 薪資明細`}</p>
          </div>
          <button
            type="button"
            onClick={handleLoadPreviousMonth}
            className="bg-slate-200 text-slate-700 hover:bg-slate-300 font-semibold py-2 px-4 rounded-lg transition-colors duration-200 flex items-center"
            disabled={isLoading}
            title={`載入 ${teacher.name} 上個月在「${selectedProject}」項目的資料`}
          >
            <i className="fa-solid fa-clock-rotate-left mr-2"></i>
            {isLoading ? '載入中...' : '載入上月同項目資料'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6">
          <div className="space-y-4">
            <h3 className="text-xl font-semibold text-blue-600 border-b-2 border-blue-200 pb-2">身分與收入</h3>
              <div>
                  <label htmlFor="project" className="block text-sm font-medium text-slate-700 mb-1">項目 (可切換或新增紀錄)</label>
                  <div className="flex gap-2">
                    <select
                        id="project"
                        name="project"
                        value={selectedProject}
                        onChange={handleProjectChange}
                        className="w-full pl-3 pr-8 py-2 border border-slate-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 transition bg-white"
                    >
                        {config.projectOptions?.map(opt => {
                            const hasRecord = savedProjects.has(opt);
                            return <option key={opt} value={opt}>{opt}{hasRecord ? ' (已填報)' : ''}</option>;
                        })}
                        <option value="--add-new--">＋ 新增其他項目...</option>
                    </select>
                    {savedProjects.has(selectedProject) && (
                        <button
                            type="button"
                            onClick={handleClearRecord}
                            className="flex-shrink-0 bg-red-100 text-red-600 hover:bg-red-200 hover:text-red-800 border border-red-200 rounded-lg px-3 py-2 transition-colors duration-200"
                            title={`清除「${selectedProject}」的資料 (回復未填報狀態)`}
                        >
                            <i className="fa-solid fa-trash-can"></i>
                        </button>
                    )}
                  </div>
              </div>
            <InputField label="鐘點費" name="hourlyRate" value={record.hourlyRate} onChange={handleFieldChange} />
            <InputField label="本月授課節數" name="classesTaught" value={record.classesTaught} onChange={handleFieldChange} unit="節" tooltip="輸入節數後將自動計算應發總額"/>

            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg text-center">
              <p className="text-slate-600 text-lg">
                  <span className="font-mono">{record.classesTaught}</span> 節 × <span className="font-mono">{record.hourlyRate}</span> 元/節 = 
                  <span className="ml-2 text-2xl font-bold text-blue-700 font-mono">{record.totalIncome.toLocaleString()}</span> 元
              </p>
              <p className="text-sm font-semibold text-slate-500 mt-1">應發總額 (鐘點費)</p>
            </div>

            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <h4 className="text-md font-semibold text-slate-700 text-center mb-2 pb-1 border-b">主要費用預覽</h4>
                <SummaryRow label="補充保費 (機關)" amount={record.employerSupplementaryPremium} />
                <SummaryRow label="健保自費 (個人)" amount={record.healthInsurance} />
                <SummaryRow label="健保補助 (機關)" amount={record.employerHealthInsurance} />
                <SummaryRow label="勞保自費 (個人)" amount={record.laborInsurance} />
                <SummaryRow label="勞保補助 (機關)" amount={record.employerLaborInsurance} />
                <SummaryRow label="勞退補助 (機關 6%)" amount={record.employerPension} />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-center border-b-2 border-red-200 pb-2">
                <h3 className="text-xl font-semibold text-red-600">保險、退休金與其他扣項</h3>
            </div>
            
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <h4 className="font-semibold text-slate-800">勞工保險</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <SelectField 
                        label="投保類型"
                        name="laborInsuranceType"
                        value={record.laborInsuranceType}
                        onChange={handleFieldChange}
                        options={[
                            { value: LaborInsuranceType.Full, label: '全額保險' },
                            { value: LaborInsuranceType.OccupationalHazardOnly, label: '僅職災保險' },
                        ]}
                    />
                    <SelectField 
                        label="投保級距"
                        name="laborInsuranceLevel"
                        value={record.laborInsuranceLevel}
                        onChange={handleFieldChange}
                        options={config.laborInsuranceBrackets.map(b => ({ value: b.level, label: `${b.level.toLocaleString()} 元` }))}
                    />
                    <InputField 
                        label="投保日數"
                        name="laborInsuranceDays"
                        value={record.laborInsuranceDays}
                        onChange={handleFieldChange}
                        unit="天"
                    />
                    <InputField 
                        label="職災保險費率"
                        name="occupationalHazardRate"
                        value={record.occupationalHazardRate}
                        onChange={handleFieldChange}
                        unit="%"
                        tooltip="用於計算機關負擔費用。費率依行業別不同，例如教育服務業為0.13%。"
                    />
                </div>
                <div className="pt-2 text-sm grid grid-cols-2 gap-2 border-t mt-2">
                    <div className="text-slate-600">
                        個人負擔: <span className="font-bold text-slate-800">{Math.round(record.laborInsurance)} NT$</span>
                    </div>
                    <div className="text-slate-600">
                        機關負擔: <span className="font-bold text-slate-800">{Math.round(record.employerLaborInsurance)} NT$</span>
                    </div>
                </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <h4 className="font-semibold text-slate-800">健康保險</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SelectField 
                      label="投保級距"
                      name="healthInsuranceLevel"
                      value={record.healthInsuranceLevel}
                      onChange={handleFieldChange}
                      options={config.healthInsuranceBrackets.map(b => ({ value: b.level, label: `${b.level.toLocaleString()} 元` }))}
                  />
                  <InputField 
                      label="投保日數"
                      name="healthInsuranceDays"
                      value={record.healthInsuranceDays}
                      onChange={handleFieldChange}
                      unit="天"
                      tooltip="必須先選擇投保級距，此處設定的天數才會被納入「全月投保」的判斷中。"
                      disabled={record.healthInsuranceLevel === 0}
                  />
                </div>
                <div className="space-y-2 pt-2">
                  <label className="block text-sm font-medium text-slate-700">加保眷屬 (最多3位)</label>
                  {record.healthInsuranceDependents.map((dep, index) => (
                    <div key={dep.id} className="flex items-center gap-2 p-2 bg-white rounded-md border">
                      <span className="text-sm text-slate-600 font-medium">眷屬 {index + 1}</span>
                      <select
                        value={dep.disabilityLevel}
                        onChange={(e) => handleDependentChange(dep.id, e.target.value as DisabilityLevel)}
                        className="flex-grow pl-2 pr-8 py-1 border border-slate-300 rounded-md text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      >
                        {disabilityOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                      </select>
                      <button type="button" onClick={() => handleRemoveDependent(dep.id)} className="text-red-500 hover:text-red-700 px-2 transition-colors">
                        <i className="fas fa-trash-alt text-xs"></i>
                      </button>
                    </div>
                  ))}
                  {record.healthInsuranceDependents.length < 3 && (
                    <button type="button" onClick={handleAddDependent} className="text-sm text-indigo-600 font-semibold hover:text-indigo-800 transition-colors w-full text-left mt-1 py-1">
                      <i className="fa-solid fa-plus-circle mr-1"></i> 新增眷屬
                    </button>
                  )}
                </div>
                <div className="pt-2 text-sm grid grid-cols-2 gap-2 border-t mt-2">
                    <div className="text-slate-600">
                        個人負擔: <span className="font-bold text-slate-800">{Math.round(record.healthInsurance)} NT$</span>
                    </div>
                    <div className="text-slate-600">
                        機關負擔: <span className="font-bold text-slate-800">{Math.round(record.employerHealthInsurance)} NT$</span>
                    </div>
                </div>
            </div>
            
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-800 flex items-center">
                  二代健保(個人)
                  <i className="fa-solid fa-circle-info text-slate-400 ml-2" title={`個人：總額超過 NT$${config.NHI_THRESHOLD.toLocaleString()} 時計收。若本月有任何有效的全月投保(級距>0且30日)，則僅對該全月投保的項目計收此費。`}></i>
                </h4>
                <span className="font-bold text-slate-800">{Math.round(record.supplementaryHealthPremium)} NT$</span>
              </div>
              <div className="flex items-center justify-between border-t pt-2">
                <h4 className="font-semibold text-slate-800 flex items-center">
                  二代健保(機關)
                  <i className="fa-solid fa-circle-info text-slate-400 ml-2" title={`機關：(薪資總額 - 投保薪資總額) × ${(config.NHI_SUPPLEMENTARY_RATE * 100).toFixed(2)}%。若本月有任何有效的全月投保(級距>0且30日)，則僅對該全月投保的項目計收此費。`}></i>
                </h4>
                <span className="font-bold text-slate-800">{Math.round(record.employerSupplementaryPremium)} NT$</span>
              </div>
            </div>
            
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <h4 className="font-semibold text-slate-800">勞工退休金</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <SelectField 
                        label="提繳級距"
                        name="pensionLevel"
                        value={record.pensionLevel}
                        onChange={handleFieldChange}
                        options={config.pensionBrackets.map(b => ({ value: b.level, label: `${b.level.toLocaleString()} 元` }))}
                    />
                    <InputField 
                        label="提繳日數"
                        name="pensionDays"
                        value={record.pensionDays}
                        onChange={handleFieldChange}
                        unit="天"
                    />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t mt-2">
                    <SelectField 
                        label="勞工自願提繳"
                        name="pensionVoluntaryContributionRate"
                        value={record.pensionVoluntaryContributionRate}
                        onChange={handleFieldChange}
                        options={[
                            { value: 0, label: '0 %' },
                            { value: 1, label: '1 %' },
                            { value: 2, label: '2 %' },
                            { value: 3, label: '3 %' },
                            { value: 4, label: '4 %' },
                            { value: 5, label: '5 %' },
                            { value: 6, label: '6 %' },
                        ]}
                    />
                </div>
                <div className="pt-2 text-sm grid grid-cols-2 gap-2 border-t mt-2">
                    <div className="text-slate-600">
                        個人負擔: <span className="font-bold text-slate-800">{Math.round(record.employeePension)} NT$</span>
                    </div>
                    <div className="text-slate-600">
                        機關負擔 (6%): <span className="font-bold text-slate-800">{Math.round(record.employerPension)} NT$</span>
                    </div>
                </div>
            </div>

            <InputField label="備註" name="notes" value={record.notes} onChange={handleFieldChange} type="text" />
          </div>
        </div>

        <div className="mt-8 pt-6 border-t-2 border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
          <TotalDisplay label="應發總額" amount={record.totalIncome} color="text-blue-600" />
          <TotalDisplay label="應扣總額" amount={record.totalDeductions} color="text-red-600" />
          <TotalDisplay label="實領金額" amount={record.finalPay} color="text-green-600" isLarge={true} />
        </div>

        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="bg-indigo-600 text-white font-bold py-3 px-8 rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 transition-all duration-300 text-lg shadow-md hover:shadow-lg w-full md:w-auto disabled:bg-slate-400 disabled:cursor-wait"
          >
            {isSaving ? (
              <><i className="fa-solid fa-spinner fa-spin mr-2"></i> 正在儲存...</>
            ) : (
              <><i className="fa-solid fa-save mr-2"></i> 儲存本月資料</>
            )}
          </button>
        </div>
      </div>
    </>
  );
};

const SelectField: React.FC<{
    label: string;
    name: string;
    value: number | string;
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
    options: { value: number | string; label: string }[];
}> = ({ label, name, value, onChange, options }) => (
    <div>
        <label htmlFor={name} className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
        <select
            id={name}
            name={name}
            value={value}
            onChange={onChange}
            className="w-full pl-3 pr-8 py-2 border border-slate-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 transition bg-white"
        >
            {name.includes('Level') && <option value="0">-- 請選擇 --</option>}
            {options.map(opt => <option key={String(opt.value)} value={opt.value}>{opt.label}</option>)}
        </select>
    </div>
);


interface InputFieldProps {
    label: string;
    name: string;
    value: number | string;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    tooltip?: string;
    unit?: string;
    type?: 'number' | 'text';
    disabled?: boolean;
}

const InputField: React.FC<InputFieldProps> = ({ label, name, value, onChange, tooltip, unit = 'NT$', type = 'number', disabled = false }) => (
    <div>
        <div className="flex items-center justify-between mb-1">
            <label htmlFor={name} className="block text-sm font-medium text-slate-700">{label}</label>
            {tooltip && <i className="fa-solid fa-circle-info text-slate-400" title={tooltip}></i>}
        </div>
      <div className="relative">
        {type === 'number' && unit !== '%' && <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">{unit}</span>}
        <input
            type={type}
            step={type === 'number' && unit === '%' ? "0.01" : "1"}
            id={name}
            name={name}
            value={value}
            onChange={onChange}
            disabled={disabled}
            className={`w-full ${type === 'number' ? (unit === '%' ? 'pl-3 pr-8' : 'pl-12 pr-4') : 'px-3'} py-2 border border-slate-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 transition ${disabled ? 'bg-slate-100 cursor-not-allowed' : ''}`}
            placeholder={type === 'number' ? "0" : ""}
        />
        {type === 'number' && unit === '%' && <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400">%</span>}
      </div>
    </div>
);

interface TotalDisplayProps {
    label: string;
    amount: number;
    color: string;
    isLarge?: boolean;
}

const TotalDisplay: React.FC<TotalDisplayProps> = ({ label, amount, color, isLarge = false }) => (
    <div className={`p-4 rounded-lg bg-slate-50`}>
        <p className="text-sm text-slate-500">{label}</p>
        <p className={`font-bold ${color} ${isLarge ? 'text-3xl' : 'text-2xl'} mt-1`}>
            {new Intl.NumberFormat('zh-TW').format(Math.round(amount))}
        </p>
    </div>
);
