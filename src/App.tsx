import React, { useState, useEffect, useRef } from "react";
import { 
  TaxData, 
  ChatMessage, 
  Receipt, 
  AuditReport, 
  EFileReceipt, 
  DeductionMethod, 
  FilingStatus 
} from "./types";
import { IRC_SECTIONS, SCHEDULE_C_CATEGORIES, TAX_YEARS, US_STATES } from "./data";
import TaxFormWizard from "./components/TaxFormWizard";
import { 
  Building, 
  Scale, 
  FileText, 
  Send, 
  Upload, 
  FileCheck, 
  AlertTriangle, 
  TrendingDown, 
  DollarSign, 
  CheckCircle, 
  RefreshCw, 
  ArrowRight, 
  ShieldAlert, 
  Plus, 
  Trash2, 
  Info, 
  Terminal, 
  HelpCircle,
  Clock,
  Sparkles
} from "lucide-react";

// Default empty tax profile
const INITIAL_TAX_DATA: TaxData = {
  taxYear: "2025",
  filingStatus: "Single",
  state: "CA",
  dependents: 0,
  incomeW2: 65000,
  income1099: 12000,
  incomeOther: 1500,
  expensesBusiness: 1800,
  deductionsItemized: 4500,
  deductionMethod: "Standard",
  contributionsPretax: 2500,
};

// Initial welcome message from AI
const INITIAL_CHAT_MESSAGE = (name: string): ChatMessage => ({
  id: "welcome-msg",
  role: "assistant",
  content: `Hello ${name}! I am your AI US Tax preparation assistant. I am linked directly to the Internal Revenue Code (IRC) and have access to the latest IRS regulations and tax forms.

I can help you:
1. **Walk through your Form 1040** to accurately capture all income and pretax contributions.
2. **Maximize your self-employment deductions** (Schedule C) by evaluating your receipts, home office, or vehicle usage.
3. **Audit your tax return** to identify IRS red flags and optimize credits (like the Saver's Credit, Child Tax Credit, or QBI deduction).
4. **Prepare and validate your Modernized e-File (MeF) XML packet** for secure electronic transmission.

What would you like to start with? You can also upload receipts in the **Document Vault** to auto-categorize and apply them to your return!`,
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
});

export default function App() {
  // ----------------------------------------------------
  // STATES & REFS
  // ----------------------------------------------------
  const [taxData, setTaxData] = useState<TaxData>(() => {
    const saved = localStorage.getItem("tax_layer_profile");
    return saved ? JSON.parse(saved) : INITIAL_TAX_DATA;
  });

  const [activeTab, setActiveTab] = useState<"dashboard" | "regulations" | "vault" | "efile">("dashboard");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem("tax_layer_chat");
    return saved ? JSON.parse(saved) : [INITIAL_CHAT_MESSAGE("John")];
  });
  const [inputMessage, setInputMessage] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);

  // Document Vault states
  const [receipts, setReceipts] = useState<Receipt[]>(() => {
    const saved = localStorage.getItem("tax_layer_receipts");
    return saved ? JSON.parse(saved) : [];
  });
  const [isParsingReceipt, setIsParsingReceipt] = useState(false);
  const [receiptUploadError, setReceiptUploadError] = useState<string | null>(null);

  // Audit and E-file states
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [ssnLastFour, setSsnLastFour] = useState("4839");
  const [signaturePin, setSignaturePin] = useState("58291");
  const [eFileReceipt, setEFileReceipt] = useState<EFileReceipt | null>(null);
  const [isEfiling, setIsEfiling] = useState(false);
  const [efileProgress, setEfileProgress] = useState<string[]>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Save state updates to localStorage
  useEffect(() => {
    localStorage.setItem("tax_layer_profile", JSON.stringify(taxData));
  }, [taxData]);

  useEffect(() => {
    localStorage.setItem("tax_layer_chat", JSON.stringify(chatMessages));
  }, [chatMessages]);

  useEffect(() => {
    localStorage.setItem("tax_layer_receipts", JSON.stringify(receipts));
  }, [receipts]);

  // Scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isChatLoading]);

  // Run the tax compliance audit automatically when tax data changes or when requested
  useEffect(() => {
    if (activeTab === "dashboard" && !auditReport) {
      triggerAudit();
    }
  }, [activeTab]);

  // ----------------------------------------------------
  // CALCULATED TAX METRICS (FORM 1040 SIMULATOR)
  // ----------------------------------------------------
  const incomeW2 = Number(taxData.incomeW2 || 0);
  const income1099 = Number(taxData.income1099 || 0);
  const incomeOther = Number(taxData.incomeOther || 0);
  const totalGrossIncome = incomeW2 + income1099 + incomeOther;

  const expensesBusiness = Number(taxData.expensesBusiness || 0);
  const contributionsPretax = Number(taxData.contributionsPretax || 0);

  // Adjusted Gross Income (AGI)
  const adjustedGrossIncome = Math.max(0, totalGrossIncome - expensesBusiness - contributionsPretax);

  // Standard deduction amount
  const getStandardDeduction = (status: FilingStatus): number => {
    switch (status) {
      case "Married Filing Jointly": return 30000;
      case "Head of Household": return 22500;
      case "Married Filing Separately": return 15000;
      case "Single":
      default:
        return 15000;
    }
  };
  const standardDeduction = getStandardDeduction(taxData.filingStatus);
  const selectedDeductionAmount = taxData.deductionMethod === "Itemized" 
    ? Number(taxData.deductionsItemized || 0) 
    : standardDeduction;

  // Taxable Income
  const taxableIncome = Math.max(0, adjustedGrossIncome - selectedDeductionAmount);

  // Progressive Tax Bracket Approximation (Federal Single / Joint Rates)
  const calculateSimulatedTax = (taxable: number, status: FilingStatus): number => {
    // Basic approximate progressive brackets for simulation
    if (status === "Married Filing Jointly") {
      if (taxable <= 23000) return taxable * 0.10;
      if (taxable <= 94300) return 2300 + (taxable - 23000) * 0.12;
      if (taxable <= 201000) return 10856 + (taxable - 94300) * 0.22;
      return 34330 + (taxable - 201000) * 0.24;
    } else {
      if (taxable <= 11600) return taxable * 0.10;
      if (taxable <= 47150) return 1160 + (taxable - 11600) * 0.12;
      if (taxable <= 100525) return 5426 + (taxable - 47150) * 0.22;
      return 17168 + (taxable - 100525) * 0.24;
    }
  };

  const federalIncomeTax = Math.round(calculateSimulatedTax(taxableIncome, taxData.filingStatus));
  
  // Schedule SE Self-Employment Tax Approximation
  const selfEmploymentTax = income1099 > 400 
    ? Math.round((income1099 - expensesBusiness) * 0.9235 * 0.153) 
    : 0;

  const totalTaxLiability = federalIncomeTax + selfEmploymentTax;

  // Withholding & Tax Payments
  // W-2 assumes roughly 11% withheld for simulation, plus custom adjustments
  const federalWithholding = Math.round(incomeW2 * 0.105);
  
  // Refund or Balance Owed
  const netRefundOrBalance = federalWithholding - totalTaxLiability;

  // ----------------------------------------------------
  // HANDLERS & API CALLS
  // ----------------------------------------------------

  // 1. AI Chat Submission
  const handleSendChat = async (textToSend?: string) => {
    const text = textToSend || inputMessage;
    if (!text.trim() || isChatLoading) return;

    if (!textToSend) {
      setInputMessage("");
    }

    const newUserMessage: ChatMessage = {
      id: `chat-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setChatMessages((prev) => [...prev, newUserMessage]);
    setIsChatLoading(true);

    try {
      const response = await fetch("/api/tax-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...chatMessages, newUserMessage],
          taxData,
        }),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const botReply = await response.json();
      setChatMessages((prev) => [
        ...prev,
        {
          id: `chat-reply-${Date.now()}`,
          role: "assistant",
          content: botReply.content,
          sources: botReply.sources,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `chat-err-${Date.now()}`,
          role: "assistant",
          content: `⚠️ Failed to reach the tax compliance advisor: ${err.message || "Please verify your server and connection."}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // 2. Clear Chat History
  const clearChatHistory = () => {
    if (confirm("Are you sure you want to clear your chat history?")) {
      setChatMessages([INITIAL_CHAT_MESSAGE("John")]);
    }
  };

  // 3. Document/Receipt OCR Parser
  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processReceiptFile(file);
  };

  const processReceiptFile = async (file: File) => {
    setIsParsingReceipt(true);
    setReceiptUploadError(null);

    try {
      // Validate file size (limit base64 encoding to reasonable sizes)
      if (file.size > 8 * 1024 * 1024) {
        throw new Error("File exceeds 8MB size limit. Please upload a smaller receipt image.");
      }

      // Convert to base64
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const result = reader.result as string;
          // Extract base64 payload from dataURL
          const base64Str = result.split(",")[1];
          resolve(base64Str);
        };
        reader.onerror = () => reject(new Error("Failed to read binary receipt image file."));
      });
      reader.readAsDataURL(file);
      const fileBase64 = await base64Promise;

      const response = await fetch("/api/parse-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileBase64,
          mimeType: file.type || "image/jpeg",
        }),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const parsed = await response.json();

      const newReceipt: Receipt = {
        id: `rcpt-${Date.now()}`,
        name: file.name,
        vendor: parsed.vendor || "Unknown Merchant",
        date: parsed.date || new Date().toISOString().split("T")[0],
        amount: Number(parsed.amount || 0),
        category: parsed.category || "Supplies",
        deductionExplanation: parsed.deductionExplanation || "Scanned receipt deduction claim",
        confidence: Number(parsed.confidence || 0.9),
        status: "pending",
        base64Data: fileBase64,
        mimeType: file.type || "image/jpeg",
      };

      setReceipts((prev) => [newReceipt, ...prev]);

      // Inform chat about the receipt parsed
      const autoMsg = `I just analyzed your uploaded document "**${file.name}**" from **${newReceipt.vendor}** on **${newReceipt.date}** for **$${newReceipt.amount}**.
      
I've suggested the **Schedule C - ${newReceipt.category}** tax category. 
*IRS Deduction Rationale:* ${newReceipt.deductionExplanation}

You can apply this directly to your deductible expenses in the **Document Vault** tab.`;

      setChatMessages((prev) => [
        ...prev,
        {
          id: `chat-auto-${Date.now()}`,
          role: "assistant",
          content: autoMsg,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
      ]);

    } catch (err: any) {
      console.error(err);
      setReceiptUploadError(err.message || "An error occurred while parsing the receipt.");
    } finally {
      setIsParsingReceipt(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // 4. Apply receipt value directly to Schedule C expenses
  const applyReceiptToTaxData = (rcpt: Receipt) => {
    setTaxData((prev) => ({
      ...prev,
      expensesBusiness: Math.round((prev.expensesBusiness + rcpt.amount) * 100) / 100,
    }));
    setReceipts((prev) =>
      prev.map((r) => (r.id === rcpt.id ? { ...r, status: "applied" } : r))
    );
  };

  // 5. Delete receipt from vault
  const deleteReceipt = (id: string) => {
    setReceipts((prev) => prev.filter((r) => r.id !== id));
  };

  // 6. Compliance Audit Engine Trigger
  const triggerAudit = async () => {
    setIsAuditing(true);
    try {
      const response = await fetch("/api/tax-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taxData }),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const report = await response.json();
      setAuditReport(report);
    } catch (err) {
      console.error("Compliance audit trigger failed:", err);
    } finally {
      setIsAuditing(false);
    }
  };

  // 7. IRS e-Filing Modernized Gateway Submit
  const handleEfileSubmission = async () => {
    if (isEfiling) return;
    setIsEfiling(true);
    setEFileReceipt(null);
    setEfileProgress([
      "Initiating secure handshake to Modernized e-File (MeF) Internet Filing Gateway...",
    ]);

    const steps = [
      "Establishing mutual TLS authentication via IRS Certificate Authority...",
      "Validating digital signature and SSN matching parameters...",
      "Generating Form 1040 XML schema compliance tree...",
      "Transmitting self-select PIN and signature envelope...",
      "Awaiting synchronous IRS business rules evaluation engine response..."
    ];

    // Simulate real-time secure protocol handshakes to IRS gateway
    for (let i = 0; i < steps.length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      setEfileProgress((prev) => [...prev, steps[i]]);
    }

    try {
      const response = await fetch("/api/efile-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taxData,
          signaturePin,
          ssnLastFour,
        }),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const receipt: EFileReceipt = await response.json();
      setEFileReceipt(receipt);
      setEfileProgress((prev) => [
        ...prev,
        receipt.status === "Accepted"
          ? "✅ SUCCESS: Return officially accepted by IRS transmission gateway. Submission ID created."
          : "❌ REJECTED: IRS gateway returned validation faults. Schema errors found."
      ]);
    } catch (err: any) {
      setEfileProgress((prev) => [
        ...prev,
        `❌ TRANSMISSION FAILURE: Gateway disconnected unexpectedly. ${err.message || ""}`
      ]);
    } finally {
      setIsEfiling(false);
    }
  };

  return (
    <div className="h-full min-h-screen relative flex bg-slate-950 text-slate-100 font-sans selection:bg-blue-500/30 overflow-x-hidden">
      {/* Background Mesh Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-blue-600/15 blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-emerald-600/15 blur-[120px] pointer-events-none"></div>
      <div className="absolute top-[30%] right-[20%] w-[35%] h-[35%] rounded-full bg-indigo-500/10 blur-[100px] pointer-events-none"></div>

      {/* Main Container Wrapper - Responsive Layout */}
      <div className="flex flex-col lg:flex-row w-full max-w-[1600px] mx-auto relative z-10 p-2 sm:p-4 lg:p-6 gap-6 h-full min-h-screen">
        
        {/* SIDEBAR NAVIGATION - Frosted Glass Glassmorphism */}
        <aside className="w-full lg:w-72 shrink-0 border border-white/10 bg-white/5 backdrop-blur-xl rounded-2xl p-5 flex flex-col justify-between">
          <div>
            {/* Logo and App Brand Title */}
            <div className="flex items-center gap-3 pb-6 border-b border-white/10">
              <div className="w-10 h-10 bg-gradient-to-tr from-blue-600 to-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                <Scale className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-extrabold tracking-tight text-lg bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                  TaxLayer AI
                </h1>
                <p className="text-[10px] text-slate-400 font-mono">US TAX & AUDIT PORTAL</p>
              </div>
            </div>

            {/* Navigation Options */}
            <nav className="space-y-2.5 mt-6">
              <button
                id="sidebar-btn-dashboard"
                onClick={() => setActiveTab("dashboard")}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-sm font-medium ${
                  activeTab === "dashboard"
                    ? "bg-white/10 text-white border-white/20 shadow-xs"
                    : "text-slate-400 hover:text-white hover:bg-white/5 border-transparent"
                }`}
              >
                <Building className="w-4.5 h-4.5 text-blue-400" />
                <span>Form 1040 Builder</span>
              </button>

              <button
                id="sidebar-btn-regulations"
                onClick={() => setActiveTab("regulations")}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-sm font-medium ${
                  activeTab === "regulations"
                    ? "bg-white/10 text-white border-white/20 shadow-xs"
                    : "text-slate-400 hover:text-white hover:bg-white/5 border-transparent"
                }`}
              >
                <Scale className="w-4.5 h-4.5 text-emerald-400" />
                <span>IRC Regulations Library</span>
              </button>

              <button
                id="sidebar-btn-vault"
                onClick={() => setActiveTab("vault")}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-sm font-medium ${
                  activeTab === "vault"
                    ? "bg-white/10 text-white border-white/20 shadow-xs"
                    : "text-slate-400 hover:text-white hover:bg-white/5 border-transparent"
                }`}
              >
                <FileText className="w-4.5 h-4.5 text-amber-400" />
                <span>Document Vault</span>
                {receipts.filter(r => r.status === "pending").length > 0 && (
                  <span className="ml-auto bg-amber-500/20 text-amber-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-500/30 animate-pulse">
                    {receipts.filter(r => r.status === "pending").length} New
                  </span>
                )}
              </button>

              <button
                id="sidebar-btn-efile"
                onClick={() => setActiveTab("efile")}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-sm font-medium ${
                  activeTab === "efile"
                    ? "bg-white/10 text-white border-white/20 shadow-xs"
                    : "text-slate-400 hover:text-white hover:bg-white/5 border-transparent"
                }`}
              >
                <FileCheck className="w-4.5 h-4.5 text-indigo-400" />
                <span>IRS E-File Terminal</span>
              </button>
            </nav>
          </div>

          {/* Compliance Connection Indicator */}
          <div className="mt-8 pt-4 border-t border-white/10">
            <div className="bg-white/5 rounded-2xl p-4 border border-white/5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-bold tracking-wider uppercase">IRS MeF Handshake</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Connected securely using TLS 1.3 to IRS transmission node.
              </p>
              <div className="text-[9px] font-mono text-slate-500 bg-black/30 p-1.5 rounded-md break-all">
                IP: 168.12.4.99 (AES-256)
              </div>
            </div>
          </div>
        </aside>

        {/* WORKSPACE & SPLIT INTERACTION PANELS */}
        <main className="flex-1 flex flex-col gap-6 overflow-hidden min-w-0">
          
          {/* TOP SUMMARY STATS HUD BAR */}
          <section className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Adjusted Gross (AGI)</div>
              <div className="text-xl font-extrabold font-mono text-white mt-1">
                ${adjustedGrossIncome.toLocaleString()}
              </div>
            </div>
            
            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Deduction Method</div>
              <div className="text-sm font-extrabold text-blue-400 mt-1.5 flex items-center gap-1.5">
                <span>{taxData.deductionMethod}</span>
                <span className="text-[11px] text-slate-400 font-mono font-normal">
                  (${selectedDeductionAmount.toLocaleString()})
                </span>
              </div>
            </div>

            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Total Federal Liability</div>
              <div className="text-xl font-extrabold font-mono text-amber-400 mt-1">
                ${totalTaxLiability.toLocaleString()}
              </div>
            </div>

            <div className={`p-3 rounded-xl border ${
              netRefundOrBalance >= 0 
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300" 
                : "bg-red-500/10 border-red-500/20 text-red-300"
            }`}>
              <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                {netRefundOrBalance >= 0 ? "Est. IRS Refund" : "Total Tax Owed"}
              </div>
              <div className="text-xl font-extrabold font-mono mt-1">
                ${Math.abs(netRefundOrBalance).toLocaleString()}
              </div>
            </div>
          </section>

          {/* MAIN DYNAMIC CONTENT SWITCH */}
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-6 min-h-0 overflow-y-auto xl:overflow-hidden">
            
            {/* LEFT COLUMN: ACTIVE VIEW CONTROLS (8 of 12 columns on large screen) */}
            <div className="xl:col-span-7 flex flex-col gap-6 overflow-y-auto pr-1">
              
              {/* TAB 1: FORM 1040 & SCHEDULE C BUILDER */}
              {activeTab === "dashboard" && (
                <div className="space-y-6">
                  {/* Incorporating wizard in Frosted Glass Theme styling */}
                  <div className="text-white">
                    <TaxFormWizard 
                      taxData={taxData} 
                      setTaxData={setTaxData} 
                      onRunAudit={triggerAudit} 
                    />
                  </div>

                  {/* AUDIT & RISK REPORT WIDGET */}
                  <div className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-5 h-5 text-amber-400" />
                        <h3 className="text-md font-bold text-white">Compliance Audit & Audit Flag Review</h3>
                      </div>
                      {isAuditing && <RefreshCw className="w-4 h-4 text-emerald-400 animate-spin" />}
                    </div>

                    {auditReport ? (
                      <div className="space-y-4 animate-fade-in">
                        {/* Risk Indicator and Score bar */}
                        <div className="flex items-center justify-between bg-white/5 border border-white/5 rounded-xl p-4">
                          <div>
                            <span className="text-xs text-slate-400">IRS Audit Likelihood Score</span>
                            <div className="flex items-baseline gap-2 mt-1">
                              <span className="text-2xl font-black font-mono text-white">{auditReport.riskScore}</span>
                              <span className="text-xs text-slate-400">/ 100</span>
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-400">Risk Assessment Flag</span>
                            <div className="mt-1">
                              <span className={`inline-block px-3 py-1 text-xs font-extrabold rounded-lg border ${
                                auditReport.riskLevel === "Low" 
                                  ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                                  : auditReport.riskLevel === "Medium"
                                  ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                                  : "bg-red-500/10 border-red-500/20 text-red-400"
                              }`}>
                                {auditReport.riskLevel} Risk Return
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Red Flags warnings list */}
                        <div>
                          <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider mb-2">
                            Detected Audit Red Flags
                          </h4>
                          {auditReport.redFlags.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">No standard red flags triggered for this profile.</p>
                          ) : (
                            <ul className="space-y-2">
                              {auditReport.redFlags.map((flag, idx) => (
                                <li key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                  <span>{flag}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {/* Checklist items */}
                        <div>
                          <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider mb-2">
                            IRS Compliance Guidelines Checks
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {auditReport.complianceChecks.map((check, idx) => (
                              <div key={idx} className="bg-white/5 border border-white/5 rounded-xl p-3 flex items-start gap-2.5">
                                <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold ${
                                  check.passed 
                                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" 
                                    : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                }`}>
                                  {check.passed ? "✓" : "!"}
                                </span>
                                <div>
                                  <div className="text-xs font-bold text-white">{check.field}</div>
                                  <p className="text-[10px] text-slate-400 mt-0.5">{check.message}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                      </div>
                    ) : (
                      <div className="p-6 text-center text-slate-400 border border-dashed border-white/10 rounded-xl bg-white/5">
                        <AlertTriangle className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                        <p className="text-sm">No active tax compliance report loaded.</p>
                        <button
                          onClick={triggerAudit}
                          className="mt-3 text-xs bg-white/10 hover:bg-white/20 text-white font-semibold py-1.5 px-3 rounded-lg border border-white/15 transition-colors"
                        >
                          Evaluate IRS Risk Now
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: REGULATIONS & IRC CODES LIBRARY */}
              {activeTab === "regulations" && (
                <div className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-5 space-y-5 animate-fade-in">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <Scale className="w-5 h-5 text-emerald-400" />
                      Internal Revenue Code (IRC) Library
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Quick references to key tax laws affecting individual taxpayers and business expenses.
                    </p>
                  </div>

                  {/* Filter and Code List */}
                  <div className="space-y-4">
                    {IRC_SECTIONS.map((section) => (
                      <div 
                        key={section.code} 
                        className="bg-white/5 border border-white/5 rounded-xl p-4 hover:border-white/10 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono font-extrabold text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded border border-emerald-400/20">
                            {section.code}
                          </span>
                          <button
                            onClick={() => handleSendChat(`Can you explain ${section.code} (${section.title}) in detail for my tax return?`)}
                            className="text-[10px] bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/30 px-2.5 py-1 rounded-lg font-medium transition-colors"
                          >
                            Ask Copilot
                          </button>
                        </div>
                        <h3 className="text-sm font-bold text-white mt-2">{section.title}</h3>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {section.description}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* IRS Reference publications note */}
                  <div className="p-4 bg-emerald-500/10 rounded-xl border border-emerald-500/20 text-xs text-slate-300 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block text-white">Deduction Maximizer Notice:</span>
                      Under IRC § 162, contractor expenses are only deductible if they are both **ordinary** (common in your trade) and **necessary** (appropriate/helpful to generate business income). Keep receipts for all claimed amounts!
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: DOCUMENT VAULT & SECURE RECEIPT SCANNER */}
              {activeTab === "vault" && (
                <div className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-5 space-y-6 animate-fade-in">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <FileText className="w-5 h-5 text-amber-400" />
                      Document Vault & Receipt Scanner
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Upload receipts, W-2 statements, or 1099 contracts. Gemini AI extracts values, formats categories, and writes tax explanations automatically.
                    </p>
                  </div>

                  {/* Drag-and-drop file upload target */}
                  <div className="border border-dashed border-white/20 hover:border-white/45 bg-white/5 rounded-xl p-8 text-center relative transition-all duration-150">
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      onChange={handleReceiptFileChange}
                      accept="image/*,application/pdf"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                    <span className="block text-sm font-bold text-white mb-1">
                      Select Receipt Image to Upload & Scan
                    </span>
                    <span className="text-xs text-slate-400">
                      Supports JPG, PNG, WEBP (Max 8MB file size)
                    </span>

                    {isParsingReceipt && (
                      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md rounded-xl flex flex-col items-center justify-center space-y-3">
                        <RefreshCw className="w-8 h-8 text-amber-400 animate-spin" />
                        <p className="text-xs font-bold text-white">AI analyzing receipt format & compliance guidelines...</p>
                      </div>
                    )}
                  </div>

                  {receiptUploadError && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-300 text-xs p-3 rounded-xl flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                      <span>{receiptUploadError}</span>
                    </div>
                  )}

                  {/* Scanned files log table */}
                  <div>
                    <h3 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider mb-3">
                      Scanned Document History
                    </h3>

                    {receipts.length === 0 ? (
                      <div className="p-8 text-center text-slate-500 border border-dashed border-white/5 rounded-xl">
                        No receipts scanned yet. Use the upload block above to populate financial records.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {receipts.map((rcpt) => (
                          <div 
                            key={rcpt.id} 
                            className="bg-white/5 border border-white/5 hover:border-white/10 rounded-xl p-4 transition-all"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-xs font-mono font-semibold text-slate-400 bg-white/5 px-2 py-0.5 rounded">
                                  {rcpt.date}
                                </span>
                                <h4 className="text-sm font-bold text-white mt-1.5">{rcpt.vendor}</h4>
                              </div>
                              <div className="text-right">
                                <span className="text-sm font-extrabold font-mono text-white">
                                  ${rcpt.amount.toFixed(2)}
                                </span>
                                <div className="text-[10px] text-slate-400 mt-1">
                                  Confidence: {Math.round(rcpt.confidence * 100)}%
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 pt-3 border-t border-white/5">
                              <div>
                                <span className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">
                                  Schedule C Deductible Category
                                </span>
                                <div className="text-xs text-amber-300 font-semibold mt-0.5">
                                  {rcpt.category}
                                </div>
                              </div>

                              <div>
                                <span className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">
                                  IRS Defense/Audit Rationale
                                </span>
                                <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                                  {rcpt.deductionExplanation}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/5">
                              <button
                                onClick={() => deleteReceipt(rcpt.id)}
                                className="text-slate-400 hover:text-red-400 text-xs flex items-center gap-1 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove File
                              </button>

                              {rcpt.status === "applied" ? (
                                <span className="text-xs text-emerald-400 font-extrabold flex items-center gap-1.5">
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  Deducted on Form 1040
                                </span>
                              ) : (
                                <button
                                  onClick={() => applyReceiptToTaxData(rcpt)}
                                  className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Apply to Schedule C Expenses
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: IRS E-FILE TERMINAL */}
              {activeTab === "efile" && (
                <div className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-5 space-y-6 animate-fade-in">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <FileCheck className="w-5 h-5 text-indigo-400" />
                      IRS Modernized e-File (MeF) Gateway
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Direct XML transaction transmission simulator. Sign with your self-select electronic PIN and last 4 of SSN.
                    </p>
                  </div>

                  {/* Verification Credentials and pin signature */}
                  <div className="bg-white/5 border border-white/5 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="input-ssn" className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                        Primary SSN (Last 4)
                      </label>
                      <input 
                        id="input-ssn"
                        type="password" 
                        maxLength={4}
                        value={ssnLastFour}
                        onChange={(e) => setSsnLastFour(e.target.value.replace(/\D/g, ""))}
                        placeholder="XXXX"
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="input-pin" className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                        IRS Self-Select PIN (5 Digits)
                      </label>
                      <input 
                        id="input-pin"
                        type="password" 
                        maxLength={5}
                        value={signaturePin}
                        onChange={(e) => setSignaturePin(e.target.value.replace(/\D/g, ""))}
                        placeholder="YYYYY"
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-white"
                      />
                    </div>
                  </div>

                  {/* Action submission button */}
                  <div>
                    <button
                      id="btn-transmit-mef"
                      onClick={handleEfileSubmission}
                      disabled={isEfiling}
                      className="w-full py-4 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-extrabold rounded-xl text-sm shadow-xl shadow-indigo-500/10 flex items-center justify-center gap-2 transition-all"
                    >
                      {isEfiling ? (
                        <>
                          <RefreshCw className="w-5 h-5 animate-spin" />
                          <span>Transmitting Secure Packet...</span>
                        </>
                      ) : (
                        <>
                          <FileCheck className="w-5 h-5" />
                          <span>Sign & Transmit E-File Return to IRS</span>
                        </>
                      )}
                    </button>
                    <p className="text-[10px] text-center text-slate-500 mt-2.5 italic">
                      Encrypted with RSA-4096 and transmitted over standard IRS MeF HTTPS Protocol rules.
                    </p>
                  </div>

                  {/* Terminal Transmit Progress Logs */}
                  {efileProgress.length > 0 && (
                    <div className="bg-slate-950/80 border border-white/10 rounded-xl p-4 font-mono text-xs space-y-2">
                      <div className="flex items-center justify-between border-b border-white/10 pb-1.5 mb-2">
                        <span className="text-[10px] text-indigo-400 uppercase font-extrabold flex items-center gap-1">
                          <Terminal className="w-3.5 h-3.5" />
                          IRS Connection Protocol Logs
                        </span>
                        <span className="text-[10px] text-slate-500">TLS 1.3 SHAKE</span>
                      </div>
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {efileProgress.map((prog, idx) => (
                          <div key={idx} className="text-slate-300">
                            <span className="text-indigo-400/60 font-semibold mr-1.5">&gt;&gt;</span>
                            {prog}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Return Submission Receipt response */}
                  {eFileReceipt && (
                    <div className={`border rounded-xl p-5 space-y-4 animate-fade-in ${
                      eFileReceipt.status === "Accepted" 
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-100" 
                        : "bg-red-500/10 border-red-500/30 text-red-100"
                    }`}>
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-black uppercase flex items-center gap-2">
                          <CheckCircle className="w-5 h-5" />
                          IRS Status: {eFileReceipt.status}
                        </h4>
                        <span className="text-xs font-mono font-semibold bg-white/5 px-2 py-0.5 rounded">
                          {eFileReceipt.submissionId}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed">
                        {eFileReceipt.message}
                      </p>

                      {/* Display validation errors if rejected */}
                      {eFileReceipt.validationErrors.length > 0 && (
                        <div className="bg-black/30 p-3 rounded-lg space-y-1 border border-white/5 text-xs text-red-200">
                          <div className="font-extrabold mb-1 uppercase text-[10px] tracking-wider text-red-400">
                            IRS Gateway Rules Rejection Diagnostics:
                          </div>
                          {eFileReceipt.validationErrors.map((err, idx) => (
                            <div key={idx} className="flex items-start gap-1">
                              <span className="text-red-400">•</span>
                              <span>{err}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* XML Code preview fold */}
                      {eFileReceipt.xmlPayload && (
                        <div className="space-y-2">
                          <div className="text-[10px] uppercase font-extrabold text-slate-400">
                            Transmitted IRS modern XML payload (MeF Compliant):
                          </div>
                          <pre className="text-[10px] bg-black/60 p-3.5 rounded-lg border border-white/5 font-mono overflow-x-auto text-slate-300 max-h-56">
                            {eFileReceipt.xmlPayload}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* RIGHT COLUMN: AI ACCOUNTANT CHAT CO-PILOT (5 of 12 columns) */}
            <div className="xl:col-span-5 flex flex-col bg-white/5 rounded-2xl border border-white/10 backdrop-blur-xl h-[550px] xl:h-full overflow-hidden">
              {/* Chat Header */}
              <div className="p-4 border-b border-white/10 flex items-center justify-between bg-white/5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-3 h-3 bg-emerald-500 rounded-full animate-pulse"></div>
                  <div>
                    <h3 className="text-sm font-bold text-white">IRS Advisor Copilot</h3>
                    <p className="text-[10px] text-slate-400">Gemini Grounded Search Active</p>
                  </div>
                </div>
                
                <button
                  onClick={clearChatHistory}
                  className="text-xs text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 px-2 py-1 rounded-lg border border-white/10 transition-colors"
                >
                  Clear History
                </button>
              </div>

              {/* Chat Messages Scrolling Core */}
              <div className="flex-1 p-4 overflow-y-auto space-y-4">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
                  >
                    {/* Role Avatar */}
                    <div className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center text-xs font-bold ${
                      msg.role === "user" 
                        ? "bg-slate-700 text-slate-300 border border-white/10" 
                        : "bg-gradient-to-tr from-blue-600 to-emerald-500 text-white"
                    }`}>
                      {msg.role === "user" ? "YOU" : "AI"}
                    </div>

                    {/* Chat Bubble Body */}
                    <div className={`p-3.5 rounded-2xl max-w-[85%] border text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-blue-600/15 border-blue-500/30 rounded-tr-none text-white"
                        : "bg-white/5 border-white/5 rounded-tl-none text-slate-200"
                    }`}>
                      {/* Formatted body text supporting quick code lists */}
                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {/* Render cited sources if using Search Grounding */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-white/10">
                          <div className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider mb-1.5">
                            Grounded Search Citations:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.slice(0, 3).map((source, sIdx) => (
                              <a
                                key={sIdx}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 bg-white/5 hover:bg-white/10 border border-white/5 text-[10px] text-emerald-400 px-2 py-0.5 rounded transition-all truncate max-w-[150px]"
                                title={source.title}
                              >
                                <Info className="w-3 h-3 text-emerald-500" />
                                <span className="truncate">{source.title || "IRS Source"}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {isChatLoading && (
                  <div className="flex gap-3">
                    <div className="w-8 h-8 bg-gradient-to-tr from-blue-600 to-emerald-500 rounded-xl flex items-center justify-center text-xs font-bold text-white shrink-0">
                      AI
                    </div>
                    <div className="bg-white/5 border border-white/5 p-3.5 rounded-2xl rounded-tl-none max-w-[85%] flex items-center gap-2 text-xs text-slate-400">
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                      <span>Advisor is researching IRS publication rules...</span>
                    </div>
                  </div>
                )}
                
                <div ref={chatEndRef} />
              </div>

              {/* Chat Input form box */}
              <div className="p-3 bg-black/30 border-t border-white/10 shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChat();
                  }}
                  className="relative"
                >
                  <input
                    id="chat-input-field"
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder="Ask about child tax credits, business mileage, HSA phase-outs..."
                    className="w-full bg-white/10 border border-white/10 rounded-xl pl-4 pr-12 py-3.5 text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500/50 text-white placeholder-slate-400"
                  />
                  <button
                    id="chat-submit-btn"
                    type="submit"
                    disabled={isChatLoading || !inputMessage.trim()}
                    className="absolute right-2 top-2 p-1.5 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 rounded-lg transition-colors font-bold text-xs"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>

          </div>

        </main>
      </div>
    </div>
  );
}
