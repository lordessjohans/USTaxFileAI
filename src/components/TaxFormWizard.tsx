import React, { useState } from "react";
import { TaxData, FilingStatus, DeductionMethod } from "../types";
import { TAX_YEARS, US_STATES } from "../data";
import { ClipboardList, Landmark, Receipt, Sparkles, AlertCircle } from "lucide-react";

interface TaxFormWizardProps {
  taxData: TaxData;
  setTaxData: React.Dispatch<React.SetStateAction<TaxData>>;
  onRunAudit: () => void;
}

export default function TaxFormWizard({ taxData, setTaxData, onRunAudit }: TaxFormWizardProps) {
  const [activeSubTab, setActiveSubTab] = useState<"filing" | "income" | "expenses">("filing");

  // Approximate standard deduction rates for 2025
  const getStandardDeduction = (status: FilingStatus): number => {
    switch (status) {
      case "Married Filing Jointly":
        return 30000;
      case "Head of Household":
        return 22500;
      case "Married Filing Separately":
        return 15000;
      case "Single":
      default:
        return 15000;
    }
  };

  const standardDeductionVal = getStandardDeduction(taxData.filingStatus);
  const itemizedDeductionVal = taxData.deductionsItemized;
  const isStandardBetter = standardDeductionVal >= itemizedDeductionVal;

  const handleInputChange = (field: keyof TaxData, value: any) => {
    setTaxData((prev) => {
      const updated = { ...prev, [field]: value };
      // Auto-toggle method recommendation to help user
      if (field === "deductionsItemized" || field === "filingStatus") {
        const std = getStandardDeduction(field === "filingStatus" ? value : prev.filingStatus);
        const itemVal = field === "deductionsItemized" ? Number(value) : prev.deductionsItemized;
        updated.deductionMethod = itemVal > std ? "Itemized" : "Standard";
      }
      return updated;
    });
  };

  return (
    <div id="tax-form-wizard" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-6">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 tracking-tight flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-600" />
            Tax Year Profile Builder
          </h2>
          <p className="text-sm text-gray-500">Provide your income and expenses to evaluate tax liability</p>
        </div>
        <span className="bg-emerald-50 text-emerald-700 text-xs font-semibold px-2.5 py-1 rounded-full border border-emerald-100">
          Form 1040 & Schedule C
        </span>
      </div>

      {/* Sub tabs navigation */}
      <div className="flex gap-1 bg-gray-50 p-1.5 rounded-xl mb-6">
        <button
          id="btn-subtab-filing"
          onClick={() => setActiveSubTab("filing")}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-sm font-medium rounded-lg transition-all duration-150 ${
            activeSubTab === "filing"
              ? "bg-white text-gray-900 shadow-xs"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100/50"
          }`}
        >
          <Landmark className="w-4 h-4 text-emerald-600" />
          Filing Status
        </button>
        <button
          id="btn-subtab-income"
          onClick={() => setActiveSubTab("income")}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-sm font-medium rounded-lg transition-all duration-150 ${
            activeSubTab === "income"
              ? "bg-white text-gray-900 shadow-xs"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100/50"
          }`}
        >
          <Landmark className="w-4 h-4 text-amber-600" />
          Income Sources
        </button>
        <button
          id="btn-subtab-expenses"
          onClick={() => setActiveSubTab("expenses")}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-sm font-medium rounded-lg transition-all duration-150 ${
            activeSubTab === "expenses"
              ? "bg-white text-gray-900 shadow-xs"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100/50"
          }`}
        >
          <Receipt className="w-4 h-4 text-blue-600" />
          Deductions & expenses
        </button>
      </div>

      {/* Sub Tab: FILING INFORMATION */}
      {activeSubTab === "filing" && (
        <div className="space-y-5 animate-fade-in">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="select-tax-year" className="block text-xs font-semibold text-gray-600 uppercase mb-2">Tax Filing Year</label>
              <select
                id="select-tax-year"
                value={taxData.taxYear}
                onChange={(e) => handleInputChange("taxYear", e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
              >
                {TAX_YEARS.map((yr) => (
                  <option key={yr} value={yr}>{yr} Tax Year</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="select-state" className="block text-xs font-semibold text-gray-600 uppercase mb-2">Residence State</label>
              <select
                id="select-state"
                value={taxData.state}
                onChange={(e) => handleInputChange("state", e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
              >
                {US_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase mb-3">Filing Status</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(["Single", "Married Filing Jointly", "Married Filing Separately", "Head of Household"] as FilingStatus[]).map((status) => (
                <button
                  key={status}
                  id={`btn-status-${status.replace(/\s+/g, "-").toLowerCase()}`}
                  type="button"
                  onClick={() => handleInputChange("filingStatus", status)}
                  className={`border text-left p-4 rounded-xl transition-all duration-150 ${
                    taxData.filingStatus === status
                      ? "border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/15"
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <p className="text-sm font-semibold text-gray-900">{status}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Standard Deduction: ${getStandardDeduction(status).toLocaleString()}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="input-dependents" className="block text-xs font-semibold text-gray-600 uppercase mb-2">Number of Dependents</label>
            <input
              id="input-dependents"
              type="number"
              min="0"
              value={taxData.dependents}
              onChange={(e) => handleInputChange("dependents", Math.max(0, parseInt(e.target.value) || 0))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
              placeholder="e.g. 0"
            />
            <p className="text-xs text-gray-400 mt-1.5">Qualifying children or relatives under IRC § 152</p>
          </div>
        </div>
      )}

      {/* Sub Tab: INCOME SOURCES */}
      {activeSubTab === "income" && (
        <div className="space-y-5 animate-fade-in">
          <div>
            <label htmlFor="input-w2" className="block text-xs font-semibold text-gray-600 uppercase mb-1">W-2 Wages (Box 1 Total)</label>
            <p className="text-xs text-gray-400 mb-2">Income reported on traditional employment W-2 forms.</p>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-sm">$</span>
              <input
                id="input-w2"
                type="number"
                min="0"
                value={taxData.incomeW2 || ""}
                onChange={(e) => handleInputChange("incomeW2", Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
                placeholder="0.00"
              />
            </div>
          </div>

          <div>
            <label htmlFor="input-1099" className="block text-xs font-semibold text-gray-600 uppercase mb-1">1099 Self-Employment Gross Income</label>
            <p className="text-xs text-gray-400 mb-2">Form 1099-NEC, 1099-K, or contractor cash receipts.</p>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-sm">$</span>
              <input
                id="input-1099"
                type="number"
                min="0"
                value={taxData.income1099 || ""}
                onChange={(e) => handleInputChange("income1099", Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
                placeholder="0.00"
              />
            </div>
          </div>

          <div>
            <label htmlFor="input-income-other" className="block text-xs font-semibold text-gray-600 uppercase mb-1">Investment & Other Miscellaneous Income</label>
            <p className="text-xs text-gray-400 mb-2">Dividends, capital gains, interest, or Schedule E rental assets.</p>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-sm">$</span>
              <input
                id="input-income-other"
                type="number"
                min="0"
                value={taxData.incomeOther || ""}
                onChange={(e) => handleInputChange("incomeOther", Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
                placeholder="0.00"
              />
            </div>
          </div>
        </div>
      )}

      {/* Sub Tab: EXPENSES & DEDUCTIONS */}
      {activeSubTab === "expenses" && (
        <div className="space-y-5 animate-fade-in">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="input-expenses-business" className="block text-xs font-semibold text-gray-600 uppercase">Schedule C Business Expenses</label>
              <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">OCR Receipt Synced</span>
            </div>
            <p className="text-xs text-gray-400 mb-2">Ordinary & necessary business expenses to offset 1099 income (IRC § 162).</p>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-sm">$</span>
              <input
                id="input-expenses-business"
                type="number"
                min="0"
                value={taxData.expensesBusiness || ""}
                onChange={(e) => handleInputChange("expensesBusiness", Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
                placeholder="0.00"
              />
            </div>
          </div>

          <div>
            <label htmlFor="input-pretax" className="block text-xs font-semibold text-gray-600 uppercase mb-1">HSA & Traditional IRA Contributions</label>
            <p className="text-xs text-gray-400 mb-2">Pre-tax deductions reducing Adjusted Gross Income (AGI).</p>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-sm">$</span>
              <input
                id="input-pretax"
                type="number"
                min="0"
                value={taxData.contributionsPretax || ""}
                onChange={(e) => handleInputChange("contributionsPretax", Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="border-t border-gray-100 pt-5 mt-5">
            <h3 className="text-sm font-semibold text-gray-800 mb-3">Deduction Method Selection</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="input-itemized" className="block text-xs font-semibold text-gray-500 mb-2">Itemized Deductions Total (Schedule A)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-sm">$</span>
                  <input
                    id="input-itemized"
                    type="number"
                    min="0"
                    value={taxData.deductionsItemized || ""}
                    onChange={(e) => handleInputChange("deductionsItemized", Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-800 font-medium"
                    placeholder="Charity, State taxes, Mortgage interest..."
                  />
                </div>
              </div>

              <div className="flex flex-col justify-end">
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 flex items-start gap-2.5">
                  <Sparkles className="w-4.5 h-4.5 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">Recommendation:</h4>
                    <p className="text-[11px] text-slate-600 mt-1">
                      {isStandardBetter ? (
                        <>
                          Use the <strong>Standard Deduction (${standardDeductionVal.toLocaleString()})</strong>. It saves you <strong>${(standardDeductionVal - itemizedDeductionVal).toLocaleString()}</strong> more than itemizing.
                        </>
                      ) : (
                        <>
                          Use <strong>Itemized Deductions (${itemizedDeductionVal.toLocaleString()})</strong>. It beats the Standard Deduction by <strong>${(itemizedDeductionVal - standardDeductionVal).toLocaleString()}</strong>.
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-4 mt-4">
              <label className="flex-1 flex items-center gap-3 bg-gray-50 border border-gray-200 p-3 rounded-xl cursor-pointer hover:border-gray-300 transition-all">
                <input
                  id="radio-deduction-standard"
                  type="radio"
                  name="deductionMethod"
                  value="Standard"
                  checked={taxData.deductionMethod === "Standard"}
                  onChange={() => handleInputChange("deductionMethod", "Standard")}
                  className="w-4 h-4 text-emerald-600 border-gray-300 focus:ring-emerald-500"
                />
                <div>
                  <span className="block text-sm font-semibold text-gray-800">Standard Deduction</span>
                  <span className="text-xs text-gray-500">${standardDeductionVal.toLocaleString()}</span>
                </div>
              </label>

              <label className="flex-1 flex items-center gap-3 bg-gray-50 border border-gray-200 p-3 rounded-xl cursor-pointer hover:border-gray-300 transition-all">
                <input
                  id="radio-deduction-itemized"
                  type="radio"
                  name="deductionMethod"
                  value="Itemized"
                  checked={taxData.deductionMethod === "Itemized"}
                  onChange={() => handleInputChange("deductionMethod", "Itemized")}
                  className="w-4 h-4 text-emerald-600 border-gray-300 focus:ring-emerald-500"
                />
                <div>
                  <span className="block text-sm font-semibold text-gray-800">Itemized Deductions</span>
                  <span className="text-xs text-gray-500">${itemizedDeductionVal.toLocaleString()}</span>
                </div>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Run Audit / Optimize action bar */}
      <div className="border-t border-gray-100 pt-5 mt-6 flex justify-between items-center">
        <div className="flex items-center gap-1.5 text-xs text-amber-600 font-medium">
          <AlertCircle className="w-4 h-4" />
          <span>Values autosaved locally</span>
        </div>
        <button
          id="btn-run-compliance-audit"
          type="button"
          onClick={onRunAudit}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-2.5 px-5 rounded-xl shadow-xs hover:shadow-md transition-all duration-150"
        >
          <Sparkles className="w-4 h-4" />
          Run Compliance Audit
        </button>
      </div>
    </div>
  );
}
