
import React, { useState, useEffect, useCallback } from 'react';
import type { Teacher, AppConfig } from '../types';
import { InsuredIdentity, DisabilityLevel } from '../types';
import { saveTeachers, saveConfig } from '../services/storageService';
import { parsePdfForConfig } from '../services/calculationService';

interface DataManagerProps {
  teachers: Teacher[];
  onTeachersUpdate: (teachers: Teacher[]) => void;
  config: AppConfig;
  onConfigUpdate: (config: AppConfig) => void;
}

export const TeacherManager: React.FC<DataManagerProps> = ({ teachers, onTeachersUpdate, config, onConfigUpdate }) => {
  const [activeTab, setActiveTab] = useState<'teachers' | 'settings'>('teachers');
  
  return (
    <div className="bg-white p-8 rounded-2xl shadow-lg w-full max-w-5xl mx-auto animate-fade-in">
      <div className="mb-6 border-b border-slate-200">
        <div className="flex space-x-1">
          <TabButton
            label="教師資料管理"
            icon="fa-users"
            isActive={activeTab === 'teachers'}
            onClick={() => setActiveTab('teachers')}
          />
          <TabButton
            label="系統參數設定"
            icon="fa-cogs"
            isActive={activeTab === 'settings'}
            onClick={() => setActiveTab('settings')}
          />
        </div>
      </div>
      
      {activeTab === 'teachers' && <TeacherEditor teachers={teachers} onTeachersUpdate={onTeachersUpdate} />}
      {activeTab === 'settings' && <SettingsPanel currentConfig={config} onConfigUpdate={onConfigUpdate} />}
    </div>
  );
};

const TabButton: React.FC<{label: string, icon: string, isActive: boolean, onClick: () => void}> = ({ label, icon, isActive, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center gap-2 py-3 px-5 font-semibold border-b-2 transition-colors duration-200 ${
      isActive
        ? 'border-indigo-600 text-indigo-600'
        : 'border-transparent text-slate-500 hover:text-slate-800'
    }`}
  >
    <i className={`fa-solid ${icon}`}></i>
    {label}
  </button>
);

interface TeacherEditorProps {
    teachers: Teacher[];
    onTeachersUpdate: (teachers: Teacher[]) => void;
}

const TeacherEditor: React.FC<TeacherEditorProps> = ({ teachers, onTeachersUpdate }) => {
  const [name, setName] = useState('');
  const [rate, setRate] = useState(336);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [teacherToDelete, setTeacherToDelete] = useState<Teacher | null>(null);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isAddSuccessModalOpen, setIsAddSuccessModalOpen] = useState(false);
  const [addedTeacherName, setAddedTeacherName] = useState('');


  const resetForm = useCallback(() => {
    setName('');
    setRate(336);
    setEditingTeacher(null);
  }, []);

  const handleAddOrUpdateTeacher = async () => {
    if (!name.trim() || rate <= 0) {
      alert('請輸入有效的教師姓名和鐘點費！');
      return;
    }

    const teacherData = { 
      name, 
      defaultHourlyRate: rate, 
      identity: InsuredIdentity.General,
      disabilityLevel: DisabilityLevel.None,
    };
    
    const isEditing = !!editingTeacher;

    let updatedTeachers = isEditing
      ? teachers.map(t => t.id === editingTeacher.id ? { ...t, ...teacherData } : t)
      : [...teachers, { id: `t${Date.now()}`, ...teacherData }];
    
    await saveTeachers(updatedTeachers);
    onTeachersUpdate(updatedTeachers);

    if (!isEditing) {
        setAddedTeacherName(name);
        setIsAddSuccessModalOpen(true);
    }

    resetForm();
  };

  const handleEdit = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setName(teacher.name);
    setRate(teacher.defaultHourlyRate);
  };

  const handleDeleteRequest = (teacher: Teacher) => {
    setTeacherToDelete(teacher);
    setIsConfirmDeleteOpen(true);
  };
  
  const handleCancelDelete = () => {
      setTeacherToDelete(null);
      setIsConfirmDeleteOpen(false);
  };

  const handleConfirmDelete = useCallback(async () => {
    if (!teacherToDelete) return;

    const updatedTeachers = teachers.filter(t => t.id !== teacherToDelete.id);
    await saveTeachers(updatedTeachers);
    onTeachersUpdate(updatedTeachers);

    if (editingTeacher?.id === teacherToDelete.id) {
      resetForm();
    }
    
    handleCancelDelete();

  }, [teachers, onTeachersUpdate, editingTeacher, resetForm, teacherToDelete]);

  return (
    <>
      {isAddSuccessModalOpen && (
        <div className="fixed inset-0 bg-slate-800 bg-opacity-75 flex items-center justify-center z-50 transition-opacity duration-300 animate-fade-in" aria-modal="true" role="dialog">
            <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-sm m-4 transform transition-all duration-300 text-center">
                <i className="fa-solid fa-circle-check text-5xl text-green-500 mb-4 animate-bounce"></i>
                <h3 className="text-2xl font-bold text-slate-800 mb-4">新增完成</h3>
                <p className="text-slate-600 mb-8">
                    教師「<span className="font-semibold">{addedTeacherName}</span>」已成功新增至系統。
                </p>
                <button
                    type="button"
                    onClick={() => setIsAddSuccessModalOpen(false)}
                    className="w-full px-6 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                    autoFocus
                >
                    確認
                </button>
            </div>
        </div>
      )}

      {isConfirmDeleteOpen && teacherToDelete && (
        <div className="fixed inset-0 bg-slate-800 bg-opacity-75 flex items-center justify-center z-50 transition-opacity duration-300 animate-fade-in" aria-modal="true" role="dialog">
            <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md m-4 transform transition-all duration-300">
                <h3 className="text-2xl font-bold text-slate-800 mb-4 flex items-center">
                    <i className="fa-solid fa-triangle-exclamation text-red-500 mr-3"></i>
                    確認刪除教師
                </h3>
                <p className="text-slate-600 mb-8">
                    您確定要刪除「<span className="font-bold">{teacherToDelete.name}</span>」嗎？<br/>
                    此操作無法復原。
                </p>
                <div className="mt-8 flex justify-end space-x-4">
                    <button
                        type="button"
                        onClick={handleCancelDelete} 
                        className="px-6 py-2 rounded-lg bg-slate-200 text-slate-800 font-semibold hover:bg-slate-300 transition-colors"
                    >
                        取消
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirmDelete}
                        className="px-6 py-2 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors"
                        autoFocus
                    >
                        確認刪除
                    </button>
                </div>
            </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-4">
        <div className="bg-slate-50 p-6 rounded-lg">
          <h3 className="text-xl font-semibold text-slate-700 mb-4">{editingTeacher ? '編輯教師' : '新增教師'}</h3>
          <div className="space-y-4">
              <InputField label="教師姓名" type="text" value={name} onChange={e => setName(e.target.value)} placeholder="例如：陳老師" />
              <InputField label="預設鐘點費 (NT$)" type="number" value={rate} onChange={e => setRate(Number(e.target.value))} />
              <div className="flex items-center space-x-4 pt-2">
                <button type="button" onClick={handleAddOrUpdateTeacher} className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-lg hover:bg-indigo-700 transition-colors flex-grow">
                  {editingTeacher ? '更新資料' : '新增教師'}
                </button>
                {editingTeacher && (
                  <button type="button" onClick={resetForm} className="bg-slate-200 text-slate-700 font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 transition-colors">
                    取消
                  </button>
                )}
              </div>
          </div>
        </div>
        <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
           <h3 className="text-xl font-semibold text-slate-700 mb-4">現有教師列表</h3>
          {teachers.map(teacher => (
            <div key={teacher.id} className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
              <div>
                <p className="font-semibold text-slate-800">{teacher.name}</p>
                <p className="text-xs text-slate-500">預設鐘點費: ${teacher.defaultHourlyRate}</p>
              </div>
              <div className="space-x-2">
                <button type="button" onClick={() => handleEdit(teacher)} className="text-blue-500 hover:text-blue-700 transition-colors px-2 py-1">
                  <i className="fas fa-pencil-alt" style={{ pointerEvents: 'none' }}></i>
                </button>
                <button type="button" onClick={() => handleDeleteRequest(teacher)} className="text-red-500 hover:text-red-700 transition-colors px-2 py-1">
                  <i className="fas fa-trash-alt" style={{ pointerEvents: 'none' }}></i>
                </button>
              </div>
            </div>
          ))}
          {teachers.length === 0 && <p className="text-slate-500 text-center mt-4">尚未新增任何教師。</p>}
        </div>
      </div>
    </>
  );
};

interface SettingsPanelProps {
    currentConfig: AppConfig;
    onConfigUpdate: (config: AppConfig) => void;
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({ currentConfig, onConfigUpdate }) => {
    const [status, setStatus] = useState<{ labor: string, nhi: string, pension: string }>({ labor: 'idle', nhi: 'idle', pension: 'idle' });
    const [parsedConfig, setParsedConfig] = useState<Partial<AppConfig>>({});
    const [error, setError] = useState<{ labor: string, nhi: string, pension: string }>({ labor: '', nhi: '', pension: '' });
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [isApplying, setIsApplying] = useState(false);

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>, type: 'labor' | 'nhi' | 'pension') => {
        const file = event.target.files?.[0];
        if (!file) return;

        setStatus(prev => ({ ...prev, [type]: 'parsing' }));
        setError(prev => ({ ...prev, [type]: '' }));

        try {
            const result = await parsePdfForConfig(file);
            if (result.type !== type) {
                const typeMap: Record<string, string> = { labor: '勞保', nhi: '健保', pension: '勞退' };
                const detectedType = typeMap[result.type] || '未知';
                throw new Error(`上傳的檔案被識別為 ${detectedType} 檔案，請上傳正確的檔案類型。`);
            }
            if (Object.keys(result.config).length === 0) {
                throw new Error("無法從 PDF 中解析出任何有效的參數。請確認檔案是否為官方提供的正確分攤表。");
            }
            setParsedConfig(prev => ({ ...prev, ...result.config }));
            setStatus(prev => ({ ...prev, [type]: 'success' }));
        } catch (e: any) {
            setError(prev => ({ ...prev, [type]: e.message || 'PDF 解析失敗，請確認檔案格式是否正確。'}));
            setStatus(prev => ({ ...prev, [type]: 'error' }));
        }
    };
    
    const executeApplyChanges = async () => {
        if (Object.keys(parsedConfig).length === 0 || isApplying) return;

        setIsApplying(true);
        const updatedConfig = { ...currentConfig, ...parsedConfig };
        
        try {
            await saveConfig(updatedConfig);
            onConfigUpdate(updatedConfig); // Update parent state
            
            setTimeout(() => {
                setIsConfirmModalOpen(false);
                setIsApplying(false);
                setParsedConfig({}); // Clear parsed data after applying
                setStatus({ labor: 'idle', nhi: 'idle', pension: 'idle' });
            }, 1500);
        } catch (e) {
            alert('儲存設定失敗，請稍後再試。');
            setIsApplying(false);
            setIsConfirmModalOpen(false);
        }
    };

    const handleApplyChanges = () => {
        if (Object.keys(parsedConfig).length === 0) return;
        setIsApplying(false);
        setIsConfirmModalOpen(true);
    };
    
    const hasPendingChanges = Object.keys(parsedConfig).length > 0;

    return (
        <div className="space-y-8 mt-4">
            <div className="space-y-6">
                <PdfUploadSection
                    title="更新勞保參數"
                    description="請從勞保局官網下載最新的「勞工保險普通事故保險費及就業保險保險費合計之被保險人與投保單位分攤金額表」PDF 檔案，然後上傳以自動更新系統參數。"
                    onFileChange={(e) => handleFileChange(e, 'labor')}
                    status={status.labor}
                    error={error.labor}
                />
                 <PdfUploadSection
                    title="更新健保參數"
                    description="請從健保局官網下載最新的「全民健康保險保險費負擔金額表」PDF 檔案，然後上傳以自動更新系統參數。"
                    onFileChange={(e) => handleFileChange(e, 'nhi')}
                    status={status.nhi}
                    error={error.nhi}
                />
                <PdfUploadSection
                    title="更新勞工退休金參數"
                    description="請從勞保局官網下載最新的「勞工退休金月提繳分級表」PDF 檔案，然後上傳以自動更新系統參數。"
                    onFileChange={(e) => handleFileChange(e, 'pension')}
                    status={status.pension}
                    error={error.pension}
                />
            </div>

            {hasPendingChanges && (
                <div className="animate-fade-in">
                    <h3 className="text-xl font-semibold text-slate-700 mb-4">偵測到的變更</h3>
                    <div className="bg-green-50 p-6 rounded-lg border border-green-200 space-y-4">
                        <ChangePreview label="普通事故費率" oldValue={currentConfig.ORDINARY_INSURANCE_RATE} newValue={parsedConfig.ORDINARY_INSURANCE_RATE} format={v => `${(v * 100).toFixed(2)}%`} />
                        <ChangePreview label="就業保險費率" oldValue={currentConfig.EMPLOYMENT_INSURANCE_RATE} newValue={parsedConfig.EMPLOYMENT_INSURANCE_RATE} format={v => `${(v * 100).toFixed(2)}%`} />
                        <ChangePreview label="補充保費門檻" oldValue={currentConfig.NHI_THRESHOLD} newValue={parsedConfig.NHI_THRESHOLD} format={v => `NT$ ${v.toLocaleString()}`} />
                        <ChangePreview label="勞保投保級距" oldValue={`${currentConfig.laborInsuranceBrackets.length} 個級距`} newValue={parsedConfig.laborInsuranceBrackets ? `${parsedConfig.laborInsuranceBrackets.length} 個級距` : undefined} />
                        <ChangePreview label="健保投保級距" oldValue={`${currentConfig.healthInsuranceBrackets.length} 個級距`} newValue={parsedConfig.healthInsuranceBrackets ? `${parsedConfig.healthInsuranceBrackets.length} 個級距` : undefined} />
                        <ChangePreview label="勞退提繳級距" oldValue={`${currentConfig.pensionBrackets.length} 個級距`} newValue={parsedConfig.pensionBrackets ? `${parsedConfig.pensionBrackets.length} 個級距` : undefined} />

                        <div className="text-center pt-4">
                            <button type="button" onClick={handleApplyChanges} className="bg-green-600 text-white font-bold py-2 px-6 rounded-lg hover:bg-green-700 transition-colors">
                                <i className="fa-solid fa-check mr-2"></i>確認並套用更新
                            </button>
                        </div>
                    </div>
                </div>
            )}
            
            <div>
                <h3 className="text-xl font-semibold text-slate-700 mb-2">目前系統參數</h3>
                <div className="text-xs text-slate-500 mb-4">以下為目前用於計算的參數。您可以上傳新版 PDF 來更新它們。</div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                    <ConfigDisplay label="普通事故費率" value={`${(currentConfig.ORDINARY_INSURANCE_RATE * 100).toFixed(2)}%`} />
                    <ConfigDisplay label="就業保險費率" value={`${(currentConfig.EMPLOYMENT_INSURANCE_RATE * 100).toFixed(2)}%`} />
                    <ConfigDisplay label="補充保費門檻" value={`NT$ ${currentConfig.NHI_THRESHOLD.toLocaleString()}`} />
                    <ConfigDisplay label="勞保級距數量" value={`${currentConfig.laborInsuranceBrackets.length} 個`} />
                    <ConfigDisplay label="健保級距數量" value={`${currentConfig.healthInsuranceBrackets.length} 個`} />
                    <ConfigDisplay label="勞退級距數量" value={`${currentConfig.pensionBrackets.length} 個`} />
                </div>
            </div>
            
            {isConfirmModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 animate-fade-in" aria-modal="true" role="dialog" aria-labelledby="modal-title">
                    <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full m-4">
                        {!isApplying ? (
                            <>
                                <h3 id="modal-title" className="text-2xl font-bold text-slate-800 mb-4">確認更新</h3>
                                <p className="text-slate-600 mb-8">確定要套用偵測到的新參數嗎？套用後將立即生效，並儲存至雲端。</p>
                                <div className="flex justify-end space-x-4">
                                    <button
                                        type="button"
                                        onClick={() => setIsConfirmModalOpen(false)} 
                                        className="px-6 py-2 rounded-lg bg-slate-200 text-slate-800 font-semibold hover:bg-slate-300 transition-colors"
                                    >
                                        取消
                                    </button>
                                    <button
                                        type="button"
                                        onClick={executeApplyChanges}
                                        className="px-6 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition-colors"
                                    >
                                        確認套用
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div className="text-center">
                                <i className="fa-solid fa-circle-check text-5xl text-green-500 mb-4 animate-bounce"></i>
                                <h3 id="modal-title" className="text-2xl font-bold text-slate-800 mb-4">更新成功！</h3>
                                <p className="text-slate-600">系統參數已更新並儲存至雲端。</p>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

const PdfUploadSection: React.FC<{
    title: string,
    description: string,
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void,
    status: string,
    error: string
}> = ({ title, description, onFileChange, status, error }) => (
    <div>
        <h3 className="text-xl font-semibold text-slate-700 mb-4">{title}</h3>
        <div className="bg-slate-50 p-6 rounded-lg border border-slate-200">
            <p className="text-slate-600 mb-4 text-sm">{description}</p>
            <input type="file" accept=".pdf" onChange={onFileChange} className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100" />
            
            {status === 'parsing' && <p className="text-blue-600 mt-4 animate-pulse text-sm">正在解析 PDF...</p>}
            {status === 'error' && <p className="text-red-600 mt-4 text-sm">{error}</p>}
            {status === 'success' && <p className="text-green-600 mt-4 text-sm">✅ 解析成功，請在下方確認變更並套用。</p>}
        </div>
    </div>
);

const InputField: React.FC<{label: string, type: string, value: string | number, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void, placeholder?: string}> = ({label, type, value, onChange, placeholder}) => (
    <div>
        <label className="block text-sm font-medium text-slate-600">{label}</label>
        <input type={type} value={value} onChange={onChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500" placeholder={placeholder}/>
    </div>
);

const SelectField: React.FC<{label: string, value: string, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void, options: {value: string, label: string}[]}> = ({label, value, onChange, options}) => (
    <div>
        <label className="block text-sm font-medium text-slate-600">{label}</label>
        <select value={value} onChange={onChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500">
            {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
    </div>
);

const ConfigDisplay: React.FC<{label: string, value: string}> = ({label, value}) => (
    <div className="bg-slate-100 p-3 rounded-lg">
        <p className="text-slate-500">{label}</p>
        <p className="font-semibold text-slate-800 text-base mt-1">{value}</p>
    </div>
);

const ChangePreview: React.FC<{label: string, oldValue: any, newValue?: any, format?: (v: any) => string}> = ({label, oldValue, newValue, format = v => v}) => {
    if (newValue === undefined || String(oldValue) === String(newValue)) return null;

    return (
        <div className="flex items-center justify-between">
            <span className="text-slate-700">{label}:</span>
            <div className="flex items-center gap-2 font-mono">
                <span className="text-red-500 line-through">{format(oldValue)}</span>
                <i className="fa-solid fa-arrow-right text-slate-400"></i>
                <span className="font-bold text-green-700">{format(newValue)}</span>
            </div>
        </div>
    );
};
