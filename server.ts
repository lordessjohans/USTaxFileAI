import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Initialize Express
const app = express();
const PORT = 3000;

// Increase payload limit to support base64 receipt uploads
app.use(express.json({ limit: "20mb" }));

// Helper to initialize Gemini Client with lazy/safe validation
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not set. Please add it via Settings -> Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// ----------------------------------------------------
// API ENDPOINTS
// ----------------------------------------------------

/**
 * 1. AI Tax Assistant Chat
 * Utilizes Gemini Search Grounding to look up actual IRC guidelines
 * and references current user tax data.
 */
app.post("/api/tax-chat", async (req, res) => {
  try {
    const { messages, taxData } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid or missing messages array." });
    }

    const ai = getGeminiClient();

    // Contextualize the model with user's tax profile
    const profileSummary = taxData
      ? `
USER TAX PROFILE:
- Tax Year: ${taxData.taxYear || "2025"}
- Filing Status: ${taxData.filingStatus || "Single"}
- State of Residence: ${taxData.state || "Not Specified"}
- Dependents: ${taxData.dependents || 0}
- W-2 Wage Income: $${taxData.incomeW2 || 0}
- 1099/Self-Employment Income: $${taxData.income1099 || 0}
- Investment/Other Income: $${taxData.incomeOther || 0}
- Business/Schedule C Expenses: $${taxData.expensesBusiness || 0}
- Itemized Deductions (Charitable, Mortgage, etc.): $${taxData.deductionsItemized || 0}
- Standard vs Itemized: ${taxData.deductionMethod || "Standard"}
- HSA/Retirement Contributions: $${taxData.contributionsPretax || 0}
`
      : "No user tax profile has been created yet.";

    const systemInstruction = `You are an elite, certified US Tax Accountant, IRS Enrolled Agent, and Compliance Advisor.
Your job is to guide the user through completing their US tax return (Form 1040, Schedule C, Schedule SE, etc.), maximizing their deductions legally, and maintaining perfect compliance with the IRS.

When answering, reference the actual Internal Revenue Code (IRC) or IRS Publications where possible. Use the search tool to verify tax regulations, phase-out limits, standard deduction rates, or tax bracket changes for the target tax year.

Current User Context:
${profileSummary}

Keep your tone helpful, professional, precise, and highly reassuring. Address the user's query directly. If they need to provide more data to maximize a deduction, clearly explain what info is needed. Always format numeric values as currency.`;

    // Format chat contents according to SDK standards
    const contents = messages.map((m: any) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    // Call Gemini with Google Search Grounding enabled
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });

    const replyText = response.text || "I was unable to formulate a response. Please try again.";

    // Extract search grounding metadata sources
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = groundingChunks
      .map((chunk: any) => {
        if (chunk.web) {
          return {
            title: chunk.web.title,
            url: chunk.web.uri,
          };
        }
        return null;
      })
      .filter((s: any) => s !== null);

    res.json({
      role: "assistant",
      content: replyText,
      sources,
    });
  } catch (err: any) {
    console.error("Error in /api/tax-chat:", err);
    res.status(500).json({ error: err.message || "An unexpected error occurred in AI chat." });
  }
});

/**
 * 2. OCR Receipt/Document Parser
 * Analyzes uploaded image (base64) and maps it to tax categories & compliance reasons.
 */
app.post("/api/parse-receipt", async (req, res) => {
  try {
    const { fileBase64, mimeType } = req.body;

    if (!fileBase64 || !mimeType) {
      return res.status(400).json({ error: "Missing receipt image data (fileBase64 or mimeType)." });
    }

    const ai = getGeminiClient();

    const imagePart = {
      inlineData: {
        mimeType,
        data: fileBase64,
      },
    };

    const promptPart = {
      text: "Analyze this financial record, receipt, or document and extract tax-relevant information. Suggest the corresponding IRS Schedule C/Form 1040 expense category and provide an audit-defensible IRS compliance explanation of why it is deductible and any limits that apply.",
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: { parts: [imagePart, promptPart] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            vendor: { type: Type.STRING, description: "Merchant or issuer of the receipt" },
            date: { type: Type.STRING, description: "Transaction date in YYYY-MM-DD format" },
            amount: { type: Type.NUMBER, description: "Total amount on the receipt in USD" },
            category: { type: Type.STRING, description: "Suggested IRS Schedule C category (e.g. Office Expenses, Travel, Meals, Rent, Supplies, Utilities, Other)" },
            confidence: { type: Type.NUMBER, description: "Confidence score from 0.0 to 1.0" },
            deductionExplanation: { type: Type.STRING, description: "Clear, audit-friendly explanation of why/how this is tax deductible, citing IRS guidelines if possible." },
          },
          required: ["vendor", "date", "amount", "category", "confidence", "deductionExplanation"],
        },
      },
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("No response text returned from receipt analysis.");
    }

    const parsedData = JSON.parse(resultText.trim());
    res.json(parsedData);
  } catch (err: any) {
    console.error("Error in /api/parse-receipt:", err);
    res.status(500).json({ error: err.message || "Failed to parse receipt." });
  }
});

/**
 * 3. Tax Return Compliance Audit
 * Runs deep checking of the entered return numbers for audits, flags, and missing credits.
 */
app.post("/api/tax-audit", async (req, res) => {
  try {
    const { taxData } = req.body;

    if (!taxData) {
      return res.status(400).json({ error: "Missing tax data payload for compliance audit." });
    }

    const ai = getGeminiClient();

    const prompt = `Perform a US federal income tax compliance audit and optimization review for the following data:
- Tax Year: ${taxData.taxYear || "2025"}
- Filing Status: ${taxData.filingStatus || "Single"}
- Dependents: ${taxData.dependents || 0}
- State: ${taxData.state || "Not Specified"}
- W-2 Wages: $${taxData.incomeW2 || 0}
- 1099/Self-Employment: $${taxData.income1099 || 0}
- Business Expenses: $${taxData.expensesBusiness || 0}
- Pre-tax Contributions: $${taxData.contributionsPretax || 0}
- Deduction Method: ${taxData.deductionMethod || "Standard"}
- Itemized Deductions Total: $${taxData.deductionsItemized || 0}

Identify:
1. Risk Level (Low/Medium/High) of receiving an IRS audit letter based on standard red flags.
2. Risk Score (0-100).
3. Exact IRS red flags (e.g. high Schedule C expenses relative to gross, self-employment tax obligations, standard vs itemized advice, potential home office deduction triggers).
4. Unclaimed or potentially high-value credits/deductions (e.g. Educator Expenses, Child Tax Credit, Earned Income Tax Credit, Lifetime Learning, Saver's Credit, QBI deduction for 1099).
5. At least 4 specific step-by-step compliance rules checks (e.g., verifying if standard deduction is larger than itemized, checking if Schedule SE is required for 1099 income above $400, retirement contribution phase-out limits, dependent qualifications).`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            riskLevel: { type: Type.STRING, description: "Low, Medium, or High" },
            riskScore: { type: Type.NUMBER, description: "Numerical risk score from 0 to 100" },
            redFlags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Bullet points detailing exact elements that look risky or need receipts"
            },
            suggestedDeductions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING, description: "Name of tax credit or deduction" },
                  amountEstimate: { type: Type.NUMBER, description: "Estimated USD benefit or formula" },
                  description: { type: Type.STRING, description: "How to qualify and claim this benefit" }
                },
                required: ["name", "description"]
              }
            },
            complianceChecks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  field: { type: Type.STRING, description: "Section checked" },
                  passed: { type: Type.BOOLEAN, description: "True if compliant" },
                  message: { type: Type.STRING, description: "Reasoning or corrective action required" }
                },
                required: ["field", "passed", "message"]
              }
            }
          },
          required: ["riskLevel", "riskScore", "redFlags", "suggestedDeductions", "complianceChecks"]
        }
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("No response text returned from audit engine.");
    }

    res.json(JSON.parse(resultText.trim()));
  } catch (err: any) {
    console.error("Error in /api/tax-audit:", err);
    res.status(500).json({ error: err.message || "Failed to generate compliance audit." });
  }
});

/**
 * 4. IRS Modernized e-File (MeF) Simulator
 * Generates official XML components, performs IRS transmission handshakes,
 * and signs electronically.
 */
app.post("/api/efile-submit", (req, res) => {
  try {
    const { taxData, signaturePin, ssnLastFour } = req.body;

    if (!taxData) {
      return res.status(400).json({ error: "Missing tax return dataset to e-file." });
    }

    if (!signaturePin || signaturePin.length !== 5 || isNaN(Number(signaturePin))) {
      return res.status(400).json({ error: "IRS requires a 5-digit self-select electronic signature PIN." });
    }

    if (!ssnLastFour || ssnLastFour.length !== 4 || isNaN(Number(ssnLastFour))) {
      return res.status(400).json({ error: "Last 4 digits of SSN are required for identity validation." });
    }

    // 1. Compile tax metrics
    const incomeW2 = Number(taxData.incomeW2 || 0);
    const income1099 = Number(taxData.income1099 || 0);
    const incomeOther = Number(taxData.incomeOther || 0);
    const totalGross = incomeW2 + income1099 + incomeOther;

    const expenses = Number(taxData.expensesBusiness || 0);
    const pretax = Number(taxData.contributionsPretax || 0);

    // Standard deduction rates (Simulated for current tax calculations)
    let standardDeduction = 15000; // default Single 2025 approximate
    if (taxData.filingStatus === "Married Filing Jointly") standardDeduction = 30000;
    if (taxData.filingStatus === "Head of Household") standardDeduction = 22500;
    if (taxData.filingStatus === "Married Filing Separately") standardDeduction = 15000;

    const selectedDeductions = taxData.deductionMethod === "Itemized" 
      ? Number(taxData.deductionsItemized || 0) 
      : standardDeduction;

    const adjustedGrossIncome = Math.max(0, totalGross - expenses - pretax);
    const taxableIncome = Math.max(0, adjustedGrossIncome - selectedDeductions);

    // Simulated Tax Calculation (roughly progressive brackets)
    let computedTax = taxableIncome * 0.12; // Flat average estimate for visualization
    if (taxableIncome > 100000) {
      computedTax = 12000 + (taxableIncome - 100000) * 0.22;
    }

    const selfEmploymentTax = income1099 > 400 ? (income1099 - expenses) * 0.153 * 0.9235 : 0;
    const totalTaxLiability = Math.round((computedTax + selfEmploymentTax) * 100) / 100;

    // Simulated withholding
    const totalPayments = Math.round((incomeW2 * 0.10) * 100) / 100; // assume 10% withheld
    const refundOrOwed = totalPayments - totalTaxLiability;

    // 2. Perform IRS business rule checks
    const schemaErrors: string[] = [];
    if (totalGross === 0) {
      schemaErrors.push("IRS-1040-001: Gross Income cannot be exactly $0 for active e-filing.");
    }
    if (taxData.dependents < 0) {
      schemaErrors.push("IRS-1040-004: Number of dependents cannot be negative.");
    }
    if (income1099 > 0 && expenses > income1099) {
      schemaErrors.push("IRS-SCHC-010: Schedule C expenses exceed 100% of Schedule C gross. Verification flag raised.");
    }

    if (schemaErrors.length > 0) {
      return res.status(200).json({
        status: "Rejected",
        submissionId: `MEF-REJ-${Date.now()}`,
        timestamp: new Date().toISOString(),
        validationErrors: schemaErrors,
        xmlPayload: null,
        message: "The IRS Modernized e-File (MeF) gateway rejected the return due to schema validation failures."
      });
    }

    // 3. Construct MeF-Compliant Return XML Payload
    const returnXml = `<?xml version="1.0" encoding="UTF-8"?>
<IRS1040Return xmlns="http://www.irs.gov/efile" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <ReturnHeader>
    <TaxYear>${taxData.taxYear || "2025"}</TaxYear>
    <Timestamp>${new Date().toISOString()}</Timestamp>
    <Filer>
      <PrimarySSN>XXX-XX-${ssnLastFour}</PrimarySSN>
      <FilingStatus>${taxData.filingStatus}</FilingStatus>
      <StateCode>${taxData.state || "US"}</StateCode>
    </Filer>
    <Signature>
      <SelfSelectPIN>${signaturePin}</SelfSelectPIN>
      <SignatureDate>${new Date().toISOString().split("T")[0]}</SignatureDate>
    </Signature>
  </ReturnHeader>
  <ReturnData>
    <Form1040>
      <WagesW2Amt>${incomeW2}</WagesW2Amt>
      <SelfEmploymentGrossAmt>${income1099}</SelfEmploymentGrossAmt>
      <OtherIncomeAmt>${incomeOther}</OtherIncomeAmt>
      <TotalGrossIncomeAmt>${totalGross}</TotalGrossIncomeAmt>
      <AdjustedGrossIncomeAmt>${adjustedGrossIncome}</AdjustedGrossIncomeAmt>
      <DeductionMethod>${taxData.deductionMethod}</DeductionMethod>
      <DeductionAmt>${selectedDeductions}</DeductionAmt>
      <TaxableIncomeAmt>${taxableIncome}</TaxableIncomeAmt>
      <TaxLiabilityAmt>${totalTaxLiability}</TaxLiabilityAmt>
      <TotalPaymentsAmt>${totalPayments}</TotalPaymentsAmt>
      ${refundOrOwed >= 0 
        ? `<OverpaymentAmt>${refundOrOwed}</OverpaymentAmt><RefundAmt>${refundOrOwed}</RefundAmt>` 
        : `<TaxOwedAmt>${Math.abs(refundOrOwed)}</TaxOwedAmt>`
      }
    </Form1040>
    ${income1099 > 0 ? `
    <ScheduleC>
      <GrossReceiptsAmt>${income1099}</GrossReceiptsAmt>
      <TotalExpensesAmt>${expenses}</TotalExpensesAmt>
      <NetProfitLossAmt>${income1099 - expenses}</NetProfitLossAmt>
    </ScheduleC>` : ""}
  </ReturnData>
</IRS1040Return>`;

    // 4. Return successful submission status
    const submissionId = `US-IRS-MEF-${taxData.taxYear}-${Math.floor(100000 + Math.random() * 900000)}`;
    res.json({
      status: "Accepted",
      submissionId,
      timestamp: new Date().toISOString(),
      validationErrors: [],
      xmlPayload: returnXml,
      financials: {
        totalGross,
        adjustedGrossIncome,
        taxableIncome,
        taxLiability: totalTaxLiability,
        withholding: totalPayments,
        balanceType: refundOrOwed >= 0 ? "REFUND" : "OWED",
        balanceAmount: Math.abs(refundOrOwed)
      },
      message: `IRS MeF gateway has successfully validated and ACCEPTED your simulated US federal tax return. Confirmation ID: ${submissionId}. Keep this receipt for your records.`
    });
  } catch (err: any) {
    console.error("Error in /api/efile-submit:", err);
    res.status(500).json({ error: err.message || "IRS transmission gateway failed to connect." });
  }
});


// ----------------------------------------------------
// STATIC AND VITE MIDDLEWARE SETUP
// ----------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // Integrate Vite in development mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[FULLSTACK SERVER] Running on port ${PORT}`);
  });
}

startServer();
