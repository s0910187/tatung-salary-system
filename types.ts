
export enum InsuredIdentity {
  General = 'general',
  Disabled = 'disabled',
  LowIncome = 'low_income',
}

export enum DisabilityLevel {
  None = 'none',
  Mild = 'mild',
  Moderate = 'moderate',
  Severe = 'severe',
}

export enum LaborInsuranceType {
    Full = 'full',
    OccupationalHazardOnly = 'occupational_hazard_only',
}

export interface HealthInsuranceDependent {
  id: string;
  disabilityLevel: DisabilityLevel;
}

export interface Teacher {
  id: string;
  name: string;
  defaultHourlyRate: number;
  identity: InsuredIdentity;
  disabilityLevel: DisabilityLevel;
}

export interface MonthlySalaryRecord {
  teacherId: string;
  year: number;
  month: number;
  project: string; // e.g., '1.65專案'
  notes: string; // e.g., '本單位投保'
  identity: InsuredIdentity;
  disabilityLevel: DisabilityLevel;
  hourlyRate: number;
  classesTaught: number;
  laborInsuranceType: LaborInsuranceType;
  laborInsuranceLevel: number;
  laborInsuranceDays: number;
  occupationalHazardRate: number;
  healthInsuranceLevel: number;
  healthInsuranceDays: number;
  healthInsuranceDependents: HealthInsuranceDependent[];
  pensionLevel: number;
  pensionDays: number;
  pensionVoluntaryContributionRate: number;
  laborInsurance: number;
  employerLaborInsurance: number;
  healthInsurance: number;
  employerHealthInsurance: number;
  supplementaryHealthPremium: number;
  employerSupplementaryPremium: number;
  employeePension: number;
  employerPension: number;
  taxDeduction: number;
  otherDeductions: number;
  totalIncome: number;
  totalDeductions: number;
  finalPay: number;
}

export interface Bracket {
  level: number;
  employeeMonthlyFee: number;
  employerMonthlyFee?: number; // 投保單位負擔金額（查表值，僅 healthInsuranceBrackets 使用）
}

export interface AppConfig {
    ORDINARY_INSURANCE_RATE: number;
    EMPLOYMENT_INSURANCE_RATE: number;
    EMPLOYEE_BURDEN_RATIO: number;
    EMPLOYER_BURDEN_RATIO: number;
    NHI_RATE: number;
    NHI_SUPPLEMENTARY_RATE: number;
    NHI_THRESHOLD: number;
    PENSION_EMPLOYER_CONTRIBUTION_RATE: number;
    AVERAGE_DEPENDENTS: number;
    laborInsuranceBrackets: Bracket[];
    healthInsuranceBrackets: Bracket[];
    pensionBrackets: Bracket[];
    projectOptions: string[];
}

export type ViewMode = 'form' | 'report' | 'teachers';