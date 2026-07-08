export type FilingStatus = "Single" | "Married Filing Jointly" | "Married Filing Separately" | "Head of Household";
export type DeductionMethod = "Standard" | "Itemized";

export interface TaxData {
  taxYear: string;
  filingStatus: FilingStatus;
  state: string;
  dependents: number;
  incomeW2: number;
  income1099: number;
  incomeOther: number;
  expensesBusiness: number;
  deductionsItemized: number;
  deductionMethod: DeductionMethod;
  contributionsPretax: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  sources?: { title: string; url: string }[];
}

export interface Receipt {
  id: string;
  name: string;
  vendor: string;
  date: string;
  amount: number;
  category: string;
  deductionExplanation: string;
  confidence: number;
  status: "pending" | "applied";
  base64Data: string;
  mimeType: string;
}

export interface TaxDeductionSuggestion {
  name: string;
  amountEstimate?: number;
  description: string;
}

export interface ComplianceCheck {
  field: string;
  passed: boolean;
  message: string;
}

export interface AuditReport {
  riskLevel: "Low" | "Medium" | "High";
  riskScore: number;
  redFlags: string[];
  suggestedDeductions: TaxDeductionSuggestion[];
  complianceChecks: ComplianceCheck[];
}

export interface EFileReceipt {
  status: "Accepted" | "Rejected";
  submissionId: string;
  timestamp: string;
  validationErrors: string[];
  xmlPayload: string | null;
  financials?: {
    totalGross: number;
    adjustedGrossIncome: number;
    taxableIncome: number;
    taxLiability: number;
    withholding: number;
    balanceType: "REFUND" | "OWED";
    balanceAmount: number;
  };
  message: string;
}
