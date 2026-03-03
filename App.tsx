
import React, { useState, useEffect, useCallback } from 'react';
import { SalaryForm } from './components/SalaryForm';
import { ReportView } from './components/ReportView';
import { TeacherManager } from './components/TeacherManager';
import { getTeachers, getConfig, saveConfig } from './services/storageService';
import type { Teacher, ViewMode, AppConfig } from './types';

export default function App() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<ViewMode>('form');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadInitialData = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const [loadedTeachers, loadedConfig] = await Promise.all([
                getTeachers(),
                getConfig()
            ]);
            
            setTeachers(loadedTeachers);
            setConfig(loadedConfig);

            if (loadedTeachers.length > 0) {
              setSelectedTeacherId(loadedTeachers[0].id);
            }
        } catch (e: any) {
            setError(`初始化資料失敗，請檢查網路連線或 Google Sheet 設定。詳細錯誤：${e.message}`);
            console.error(e);
        } finally {
            setIsLoading(false);
        }
    };
    loadInitialData();
  }, []);

  const handleTeachersUpdate = useCallback((updatedTeachers: Teacher[]) => {
    setTeachers(updatedTeachers);
    if (!updatedTeachers.some(t => t.id === selectedTeacherId) && updatedTeachers.length > 0) {
      setSelectedTeacherId(updatedTeachers[0].id);
    } else if (updatedTeachers.length === 0) {
      setSelectedTeacherId('');
    }
  }, [selectedTeacherId]);

  const handleConfigUpdate = useCallback((updatedConfig: AppConfig) => {
    setConfig(updatedConfig);
  }, []);

  const handleProjectOptionsUpdate = useCallback(async (newOptions: string[]) => {
      if (!config) return;
      const updatedConfig = { ...config, projectOptions: newOptions };
      setConfig(updatedConfig);
      await saveConfig(updatedConfig);
  }, [config]);


  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const [year, month] = e.target.value.split('-').map(Number);
    setCurrentDate(new Date(year, month - 1));
  };
  
  const selectedTeacher = teachers.find(t => t.id === selectedTeacherId);

  const renderContent = () => {
    if (isLoading) {
        return (
            <div className="text-center text-slate-500 p-8">
                <i className="fa-solid fa-spinner fa-spin text-4xl mb-4"></i>
                <p>正在從 Google Sheet 載入資料與系統設定...</p>
            </div>
        );
    }
    
    if (error) {
        return (
            <div className="text-center text-red-500 p-8 bg-red-50 rounded-lg border border-red-200">
                <i className="fa-solid fa-circle-exclamation text-4xl mb-4"></i>
                <p className="font-semibold text-lg">應用程式載入失敗</p>
                <p className="text-sm mt-2">{error}</p>
                <p className="text-xs mt-4 text-slate-500">提示：此問題通常源於後端 Google Apps Script 腳本未正確部署或缺少必要功能 (例如 'getConfig')。</p>
            </div>
        );
    }
    
    if (!config) {
        return (
            <div className="text-center text-slate-500 p-8">
                <p>系統設定載入失敗，無法繼續操作。</p>
            </div>
        );
    }

    if (view === 'form') {
      return selectedTeacher ? (
        <SalaryForm
          key={selectedTeacher.id}
          teacher={selectedTeacher}
          year={currentDate.getFullYear()}
          month={currentDate.getMonth() + 1}
          config={config}
          onSave={() => { /* Could add a notification here */ }}
          onProjectOptionsUpdate={handleProjectOptionsUpdate}
        />
      ) : (
        <div className="text-center text-slate-500 p-8 bg-white rounded-2xl shadow-lg">
          <h2 className="text-2xl font-semibold mb-4">請先新增教師</h2>
          <p>請至「資料管理」頁面新增第一位教師以開始使用。</p>
        </div>
      );
    }
    if (view === 'report') {
      return <ReportView year={currentDate.getFullYear()} month={currentDate.getMonth() + 1} teachers={teachers} config={config} />;
    }
    if (view === 'teachers') {
      return <TeacherManager teachers={teachers} onTeachersUpdate={handleTeachersUpdate} config={config} onConfigUpdate={handleConfigUpdate} />;
    }
    return null;
  };

  return (
    <div className="min-h-screen flex flex-col font-sans">
      <header className="bg-white shadow-md print:hidden">
        <div className="container mx-auto px-6 py-4 flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <i className="fa-solid fa-calculator text-3xl text-indigo-600"></i>
            <h1 className="text-2xl font-bold text-slate-800">大同國小長期鐘點代課教師薪資核算系統</h1>
          </div>
          <nav className="flex items-center space-x-2 bg-slate-100 p-1 rounded-lg">
            <NavButton icon="fa-solid fa-pen-to-square" label="薪資填報" isActive={view === 'form'} onClick={() => setView('form')} />
            <NavButton icon="fa-solid fa-chart-pie" label="月報表" isActive={view === 'report'} onClick={() => setView('report')} />
            <NavButton icon="fa-solid fa-users-cog" label="資料管理" isActive={view === 'teachers'} onClick={() => setView('teachers')} />
          </nav>
        </div>
      </header>
      
      {view !== 'teachers' && (
        <div className="bg-slate-50 border-b border-slate-200 py-4 print:hidden">
          <div className="container mx-auto px-6 flex flex-col md:flex-row items-center gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="month-picker" className="font-semibold text-slate-700">選擇月份:</label>
                <input
                  type="month"
                  id="month-picker"
                  value={`${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`}
                  onChange={handleDateChange}
                  className="border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
              {view === 'form' && teachers.length > 0 && (
                 <div className="flex items-center gap-2">
                  <label htmlFor="teacher-select" className="font-semibold text-slate-700">選擇教師:</label>
                  <select
                    id="teacher-select"
                    value={selectedTeacherId}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    className="border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 pl-3 pr-8 py-2"
                  >
                    {teachers.map(teacher => (
                      <option key={teacher.id} value={teacher.id}>{teacher.name}</option>
                    ))}
                  </select>
                </div>
              )}
          </div>
        </div>
      )}

      <main className="flex-grow container mx-auto p-6">
        {renderContent()}
      </main>

      <footer className="text-center py-4 text-slate-500 text-sm print:hidden">
        <p>&copy; 2025 大同國小長期鐘點代課教師薪資核算系統. All rights reserved.</p>
      </footer>
    </div>
  );
}

interface NavButtonProps {
    icon: string;
    label: string;
    isActive: boolean;
    onClick: () => void;
}
const NavButton: React.FC<NavButtonProps> = ({ icon, label, isActive, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors duration-200 flex items-center gap-2 ${
            isActive
                ? 'bg-white text-indigo-600 shadow'
                : 'text-slate-600 hover:bg-slate-200'
        }`}
    >
        <i className={icon}></i>
        <span>{label}</span>
    </button>
);
