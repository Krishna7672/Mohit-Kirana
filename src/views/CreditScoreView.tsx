import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { Customer, UdharEntry, StoreSettings } from '../types';
import { formatINR, formatDate, getDaysAgo } from '../utils/formatters';
import type { ActiveTab } from '../components/Navigation';
import {
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Award,
  Sparkles,
  Users,
  Search,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sliders,
  Share2,
  MessageCircle,
  HelpCircle,
  Zap,
  Lock,
  ChevronRight,
  Filter,
  DollarSign,
  Info,
  Layers,
  ThumbsUp,
  AlertCircle
} from 'lucide-react';

interface Props {
  settings: StoreSettings;
  setActiveTab?: (tab: ActiveTab) => void;
  preselectedCustomerId?: number | null;
}

export interface CreditScoreResult {
  score: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
  tierLabel: string;
  badgeBg: string;
  badgeText: string;
  gaugeColor: string;
  riskLevel: 'very_low' | 'low' | 'moderate' | 'high' | 'severe';
  recommendedLimit: number;
  repaymentRate: number; // percentage 0-100
  positiveFactors: string[];
  riskFactors: string[];
  recommendation: string;
}

/**
 * Kirana Credit Scoring Engine (300 to 900 scale)
 * Evaluates repayment behavior, visit frequency, lifetime spend, debt-to-spend ratio, and recency.
 */
export function calculateKiranaCreditScore(
  customer: Customer,
  ledgerEntries: UdharEntry[]
): CreditScoreResult {
  let score = 600; // Base neutral score
  const positiveFactors: string[] = [];
  const riskFactors: string[] = [];

  const customerLedger = ledgerEntries.filter((e) => e.customerId === customer.id);
  const repayments = customerLedger.filter((e) => e.type === 'repayment');
  const creditSales = customerLedger.filter((e) => e.type === 'credit_sale');

  // 1. Repayment History (Up to +120 or -120)
  if (repayments.length > 0) {
    const repayBonus = Math.min(100, repayments.length * 25);
    score += repayBonus;
    positiveFactors.push(`${repayments.length} successful repayment record(s) on file`);
  }

  // Zero debt bonus
  if ((customer.outstandingUdhar || 0) === 0 && customer.purchaseCount > 0) {
    score += 50;
    positiveFactors.push('Zero active debt — clears dues promptly');
  } else if ((customer.outstandingUdhar || 0) > 0) {
    // Current outstanding penalty
    const udhar = customer.outstandingUdhar;
    const spend = customer.totalSpending || 1;
    const udharRatio = udhar / (spend + udhar);

    if (udhar > 5000) {
      score -= 60;
      riskFactors.push(`High pending credit: ${formatINR(udhar)}`);
    } else if (udhar > 2000) {
      score -= 30;
      riskFactors.push(`Moderate pending credit: ${formatINR(udhar)}`);
    } else {
      score -= 10;
    }

    if (udharRatio > 0.6) {
      score -= 50;
      riskFactors.push('Pending debt is very high compared to lifetime purchases');
    }
  }

  // 2. Loyalty & Purchase Frequency (Up to +110)
  if (customer.purchaseCount >= 20) {
    score += 110;
    positiveFactors.push(`Loyal regular: ${customer.purchaseCount} store purchases completed`);
  } else if (customer.purchaseCount >= 10) {
    score += 80;
    positiveFactors.push(`Frequent buyer: ${customer.purchaseCount} purchases`);
  } else if (customer.purchaseCount >= 5) {
    score += 50;
    positiveFactors.push(`Repeat customer: ${customer.purchaseCount} purchases`);
  } else if (customer.purchaseCount >= 2) {
    score += 25;
  } else if (customer.purchaseCount === 1) {
    score += 10;
  }

  // 3. Spend Volume (Up to +60)
  if (customer.totalSpending >= 20000) {
    score += 60;
    positiveFactors.push(`High lifetime purchase volume: ${formatINR(customer.totalSpending)}`);
  } else if (customer.totalSpending >= 10000) {
    score += 40;
    positiveFactors.push(`Strong spend volume: ${formatINR(customer.totalSpending)}`);
  } else if (customer.totalSpending >= 4000) {
    score += 25;
  }

  // 4. Visit Recency & Activity (Up to +30 or -70)
  const daysAgo = getDaysAgo(customer.lastPurchaseDate);
  if (daysAgo !== null) {
    if (daysAgo <= 10) {
      score += 30;
      positiveFactors.push('Active customer: visited within last 10 days');
    } else if (daysAgo <= 30) {
      score += 15;
    } else if (daysAgo >= 90) {
      if (customer.outstandingUdhar > 0) {
        score -= 70;
        riskFactors.push(`Inactive for ${daysAgo} days with pending udhar`);
      } else {
        score -= 20;
      }
    } else if (daysAgo >= 60) {
      score -= 15;
    }
  }

  // Bound score strictly between 300 and 900
  score = Math.max(300, Math.min(900, Math.round(score)));

  // Calculate repayment compliance rate
  const totalLedgerEvents = repayments.length + creditSales.length;
  const repaymentRate = totalLedgerEvents > 0
    ? Math.round((repayments.length / totalLedgerEvents) * 100)
    : customer.outstandingUdhar === 0 ? 100 : 50;

  // Grade & Recommended Credit Limit
  let grade: 'A+' | 'A' | 'B' | 'C' | 'D';
  let tierLabel: string;
  let badgeBg: string;
  let badgeText: string;
  let gaugeColor: string;
  let riskLevel: 'very_low' | 'low' | 'moderate' | 'high' | 'severe';
  let recommendedLimit: number;
  let recommendation: string;

  if (score >= 780) {
    grade = 'A+';
    tierLabel = 'Excellent Trust (अति उत्तम)';
    badgeBg = 'bg-emerald-100 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-800';
    badgeText = 'text-emerald-800 dark:text-emerald-300';
    gaugeColor = '#10b981';
    riskLevel = 'very_low';
    recommendedLimit = Math.max(5000, Math.round((customer.totalSpending || 2000) * 0.35 / 500) * 500);
    recommendation = 'Safe for high-value credit. Highly punctual payer and VIP store patron.';
  } else if (score >= 680) {
    grade = 'A';
    tierLabel = 'Good & Reliable (विश्वसनीय)';
    badgeBg = 'bg-blue-100 dark:bg-blue-950/70 border-blue-300 dark:border-blue-800';
    badgeText = 'text-blue-800 dark:text-blue-300';
    gaugeColor = '#3b82f6';
    riskLevel = 'low';
    recommendedLimit = Math.max(2500, Math.round((customer.totalSpending || 1500) * 0.25 / 250) * 250);
    recommendation = 'Reliable credit customer. Clears dues regularly with occasional normal delay.';
  } else if (score >= 580) {
    grade = 'B';
    tierLabel = 'Moderate / Watch (सावधानी)';
    badgeBg = 'bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-800';
    badgeText = 'text-amber-800 dark:text-amber-300';
    gaugeColor = '#f59e0b';
    riskLevel = 'moderate';
    recommendedLimit = Math.min(1500, Math.max(500, Math.round((customer.totalSpending || 1000) * 0.15 / 100) * 100));
    recommendation = 'Allow small credit only. Send regular polite payment reminders via WhatsApp.';
  } else if (score >= 460) {
    grade = 'C';
    tierLabel = 'High Risk (जोखिम)';
    badgeBg = 'bg-orange-100 dark:bg-orange-950/70 border-orange-300 dark:border-orange-800';
    badgeText = 'text-orange-800 dark:text-orange-300';
    gaugeColor = '#f97316';
    riskLevel = 'high';
    recommendedLimit = Math.min(500, customer.outstandingUdhar > 0 ? 0 : 300);
    recommendation = 'Avoid granting new credit. Insist on clearing existing dues first.';
  } else {
    grade = 'D';
    tierLabel = 'Severe Risk / Defaulter (अति जोखिम)';
    badgeBg = 'bg-rose-100 dark:bg-rose-950/70 border-rose-300 dark:border-rose-800';
    badgeText = 'text-rose-800 dark:text-rose-300';
    gaugeColor = '#ef4444';
    riskLevel = 'severe';
    recommendedLimit = 0;
    recommendation = 'Strictly CASH ONLY. High outstanding overdue balance with delayed visits.';
  }

  return {
    score,
    grade,
    tierLabel,
    badgeBg,
    badgeText,
    gaugeColor,
    riskLevel,
    recommendedLimit,
    repaymentRate,
    positiveFactors,
    riskFactors,
    recommendation,
  };
}

export const CreditScoreView: React.FC<Props> = ({
  settings,
  setActiveTab,
  preselectedCustomerId,
}) => {
  const customers = useLiveQuery(() => db.customers.toArray()) || [];
  const ledgerEntries = useLiveQuery(() => db.udharLedger.toArray()) || [];

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<'all' | 'A+' | 'A' | 'B' | 'C' | 'D'>('all');
  const [activeCustomerDetailId, setActiveCustomerDetailId] = useState<number | null>(preselectedCustomerId || null);

  // Score Simulator State
  const [simVisits, setSimVisits] = useState(12);
  const [simSpend, setSimSpend] = useState(8500);
  const [simUdhar, setSimUdhar] = useState(600);
  const [simRepayStatus, setSimRepayStatus] = useState<'always_on_time' | 'slight_delay' | 'chronic_delay'>('always_on_time');

  // Feedback / Notify State
  const [notified, setNotified] = useState(false);

  // Calculate scores for all customers
  const customerScores = useMemo(() => {
    return customers.map((c) => ({
      customer: c,
      metrics: calculateKiranaCreditScore(c, ledgerEntries),
    }));
  }, [customers, ledgerEntries]);

  // Selected customer for detailed score analysis
  const activeDetail = useMemo(() => {
    if (activeCustomerDetailId) {
      const match = customerScores.find((cs) => cs.customer.id === activeCustomerDetailId);
      if (match) return match;
    }
    return customerScores[0] || null;
  }, [activeCustomerDetailId, customerScores]);

  // Filtered customer list
  const filteredCustomerScores = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return customerScores.filter(({ customer, metrics }) => {
      if (selectedGradeFilter !== 'all' && metrics.grade !== selectedGradeFilter) return false;
      if (q && !customer.name.toLowerCase().includes(q) && !customer.phone.includes(q)) return false;
      return true;
    }).sort((a, b) => b.metrics.score - a.metrics.score);
  }, [customerScores, searchQuery, selectedGradeFilter]);

  // Aggregate Portfolio Stats
  const portfolioStats = useMemo(() => {
    const total = customerScores.length;
    if (total === 0) {
      return {
        avgScore: 650,
        gradeACount: 0,
        gradeBCount: 0,
        gradeCCount: 0,
        gradeDCount: 0,
        safeCapacity: 50000,
        totalOutstandingUdhar: 0,
      };
    }

    const sumScore = customerScores.reduce((sum, cs) => sum + cs.metrics.score, 0);
    const avgScore = Math.round(sumScore / total);

    const gradeACount = customerScores.filter((cs) => cs.metrics.grade === 'A+' || cs.metrics.grade === 'A').length;
    const gradeBCount = customerScores.filter((cs) => cs.metrics.grade === 'B').length;
    const gradeCCount = customerScores.filter((cs) => cs.metrics.grade === 'C').length;
    const gradeDCount = customerScores.filter((cs) => cs.metrics.grade === 'D').length;

    const safeCapacity = customerScores.reduce((sum, cs) => sum + cs.metrics.recommendedLimit, 0);
    const totalOutstandingUdhar = customers.reduce((sum, c) => sum + (c.outstandingUdhar || 0), 0);

    return {
      avgScore,
      gradeACount,
      gradeBCount,
      gradeCCount,
      gradeDCount,
      safeCapacity,
      totalOutstandingUdhar,
    };
  }, [customerScores, customers]);

  // Simulator dynamic calculation
  const simResult = useMemo(() => {
    const mockCustomer: Customer = {
      name: 'Simulated Customer',
      phone: '9999999999',
      address: '',
      purchaseCount: simVisits,
      totalSpending: simSpend,
      outstandingUdhar: simUdhar,
      lastPurchaseDate: new Date().toISOString(),
      registrationDate: new Date().toISOString(),
      communicationConsent: true,
      updatedAt: new Date().toISOString(),
    };

    const mockLedger: UdharEntry[] = [];
    if (simRepayStatus === 'always_on_time') {
      mockLedger.push(
        { customerId: 0, customerName: '', customerPhone: '', invoiceNumber: '', type: 'credit_sale', amount: 1000, balanceAfter: 1000, date: '' },
        { customerId: 0, customerName: '', customerPhone: '', invoiceNumber: '', type: 'repayment', amount: 1000, balanceAfter: 0, date: '' },
        { customerId: 0, customerName: '', customerPhone: '', invoiceNumber: '', type: 'repayment', amount: 500, balanceAfter: 0, date: '' }
      );
    } else if (simRepayStatus === 'slight_delay') {
      mockLedger.push(
        { customerId: 0, customerName: '', customerPhone: '', invoiceNumber: '', type: 'credit_sale', amount: 1000, balanceAfter: 1000, date: '' },
        { customerId: 0, customerName: '', customerPhone: '', invoiceNumber: '', type: 'repayment', amount: 500, balanceAfter: 500, date: '' }
      );
    }

    return calculateKiranaCreditScore(mockCustomer, mockLedger);
  }, [simVisits, simSpend, simUdhar, simRepayStatus]);

  // Share score report on WhatsApp
  const handleShareWhatsAppScore = (cs: { customer: Customer; metrics: CreditScoreResult }) => {
    const text = `*Mohit Kirana Trust Score Report*\n\n` +
      `👤 Customer: *${cs.customer.name}*\n` +
      `🛡️ Kirana CIBIL Score: *${cs.metrics.score} / 900* (${cs.metrics.grade} - ${cs.metrics.tierLabel})\n` +
      `🛒 Lifetime Purchases: ${cs.customer.purchaseCount} visits\n` +
      `💳 Pending Udhar: ${formatINR(cs.customer.outstandingUdhar)}\n` +
      `✨ Recommended Safe Credit Limit: ${formatINR(cs.metrics.recommendedLimit)}\n\n` +
      `_धन्यवाद! समय पर भुगतान करने से आपका दुकान क्रेडिट स्कोर और सुविधा बढ़ती है।_`;

    const phoneClean = cs.customer.phone.replace(/[^0-9]/g, '');
    const phoneWithCode = phoneClean.length === 10 ? `91${phoneClean}` : phoneClean;
    const url = `https://api.whatsapp.com/send?phone=${phoneWithCode}&text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-10">
      {/* 1. UPCOMING FEATURE HERO BANNER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-emerald-950 p-6 md:p-8 text-white shadow-2xl border border-indigo-800/40">
        {/* Glowing background highlights */}
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-black text-emerald-300 ring-1 ring-emerald-400/30 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
              <span>NEW UPCOMING FEATURE • नया अपडेट जल्द आ रहा है (v2.4)</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight">
              Customer Credit History Based Credit Score
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 via-teal-200 to-cyan-300 text-xl sm:text-2xl mt-1">
                (किराना CIBIL स्कोर - सुरक्षित उधारी का सुरक्षा कवच)
              </span>
            </h1>

            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Never lose money to bad debts again. Our smart retail scoring algorithm calculates real-time
              trust scores (300 to 900) for every customer based on their past repayments, purchase frequency,
              and unpaid udhar history.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-950/60 px-3 py-1.5 rounded-xl border border-emerald-800/60">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Default Prevention</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs text-indigo-300 bg-indigo-950/60 px-3 py-1.5 rounded-xl border border-indigo-800/60">
                <TrendingUp className="w-4 h-4 text-indigo-400" />
                <span>Smart Credit Limits</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs text-amber-300 bg-amber-950/60 px-3 py-1.5 rounded-xl border border-amber-800/60">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Live POS Alerts (Coming Soon)</span>
              </span>
            </div>
          </div>

          {/* Quick Portfolio Trust Gauge Card */}
          <div className="bg-white/10 backdrop-blur-md p-5 rounded-2xl border border-white/15 flex flex-col items-center text-center shrink-0 w-full sm:w-auto min-w-[240px]">
            <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
              Store Credit Health Index
            </span>
            <div className="relative my-3 flex items-center justify-center">
              <div className="w-24 h-24 rounded-full border-4 border-slate-700/60 flex flex-col items-center justify-center bg-slate-900/80 shadow-inner">
                <span className="text-3xl font-black text-emerald-400">
                  {portfolioStats.avgScore}
                </span>
                <span className="text-[10px] text-slate-400 font-semibold">/ 900</span>
              </div>
            </div>
            <span className="text-xs font-extrabold text-white">
              {portfolioStats.avgScore >= 750
                ? '🟢 Excellent Overall Portfolio'
                : portfolioStats.avgScore >= 650
                ? '🔵 Reliable Healthy Portfolio'
                : '🟡 Moderate Risk Observed'}
            </span>
            <span className="text-[11px] text-slate-300 mt-1">
              Analyzed {customerScores.length} customers
            </span>
          </div>
        </div>
      </div>

      {/* 2. PORTFOLIO BREAKDOWN CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">High Trust (Grade A/A+)</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {portfolioStats.gradeACount}
          </p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
            Safe for instant udhar
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Moderate Watch (Grade B)</span>
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {portfolioStats.gradeBCount}
          </p>
          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
            Keep under ₹1,500 limit
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">High Risk (Grade C & D)</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          </div>
          <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-2">
            {portfolioStats.gradeCCount + portfolioStats.gradeDCount}
          </p>
          <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold mt-0.5">
            Strict cash only recommended
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Safe Udhar Capacity</span>
            <DollarSign className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-2">
            {formatINR(portfolioStats.safeCapacity)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Current Udhar: {formatINR(portfolioStats.totalOutstandingUdhar)}
          </p>
        </div>
      </div>

      {/* 3. MAIN SECTION: CUSTOMER SCORES EXPLORER & DETAIL SIDEBAR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Customer Explorer List (Cols 7) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-kirana-600" />
                <span>Customer Trust Score Directory</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any customer to inspect detailed score breakdown and recommendation.
              </p>
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl text-xs overflow-x-auto">
              {(['all', 'A+', 'A', 'B', 'C', 'D'] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setSelectedGradeFilter(g)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                    selectedGradeFilter === g
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                >
                  {g === 'all' ? 'All' : `Grade ${g}`}
                </button>
              ))}
            </div>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search customer by name or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-white"
            />
          </div>

          {/* Customer Score Cards List */}
          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
            {filteredCustomerScores.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No customers match your search criteria.
              </div>
            ) : (
              filteredCustomerScores.map(({ customer, metrics }) => {
                const isSelected = activeDetail?.customer.id === customer.id;
                return (
                  <div
                    key={customer.id}
                    onClick={() => setActiveCustomerDetailId(customer.id!)}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-600 shadow-sm ring-1 ring-indigo-400/40'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                            {customer.name}
                          </h3>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${metrics.badgeBg} ${metrics.badgeText}`}>
                            Grade {metrics.grade} • {metrics.tierLabel.split(' ')[0]}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          <span className="font-mono">{customer.phone}</span>
                          <span>•</span>
                          <span>{customer.purchaseCount} visits</span>
                          {customer.outstandingUdhar > 0 && (
                            <>
                              <span>•</span>
                              <span className="font-bold text-red-600 dark:text-red-400">
                                Udhar: {formatINR(customer.outstandingUdhar)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Score Badge Dial */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block font-medium">Kirana CIBIL</span>
                          <span
                            className="text-lg font-black"
                            style={{ color: metrics.gaugeColor }}
                          >
                            {metrics.score}
                          </span>
                        </div>
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center font-black text-xs text-white shadow-xs"
                          style={{ backgroundColor: metrics.gaugeColor }}
                        >
                          {metrics.grade}
                        </div>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-2.5 w-full bg-slate-100 dark:bg-slate-700/60 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${((metrics.score - 300) / 600) * 100}%`,
                          backgroundColor: metrics.gaugeColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Customer Detailed Profile & Advice (Cols 5) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between space-y-4">
          {activeDetail ? (
            <div className="space-y-4">
              <div className="border-b border-slate-100 dark:border-slate-700 pb-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Customer Credit Assessment
                    </span>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white">
                      {activeDetail.customer.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      Phone: {activeDetail.customer.phone}
                    </p>
                  </div>

                  <div className="text-right">
                    <span
                      className="text-3xl font-black block"
                      style={{ color: activeDetail.metrics.gaugeColor }}
                    >
                      {activeDetail.metrics.score}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">Score out of 900</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-black border ${activeDetail.metrics.badgeBg} ${activeDetail.metrics.badgeText}`}>
                    Trust Grade: {activeDetail.metrics.grade} ({activeDetail.metrics.tierLabel})
                  </span>
                </div>
              </div>

              {/* Recommendation Box */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  <Sparkles className="w-4 h-4 text-indigo-500" />
                  <span>AI / Algorithm Credit Advice:</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeDetail.metrics.recommendation}
                </p>
                <div className="pt-1 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Recommended Safe Udhar Limit:</span>
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {formatINR(activeDetail.metrics.recommendedLimit)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Current Outstanding Udhar:</span>
                  <span className={`font-bold ${activeDetail.customer.outstandingUdhar > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                    {formatINR(activeDetail.customer.outstandingUdhar)}
                  </span>
                </div>
              </div>

              {/* Positive Factors */}
              {activeDetail.metrics.positiveFactors.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Positive Trust Factors</span>
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pl-5 list-disc">
                    {activeDetail.metrics.positiveFactors.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Risk Factors */}
              {activeDetail.metrics.riskFactors.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Risk Factors to Note</span>
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pl-5 list-disc">
                    {activeDetail.metrics.riskFactors.map((rf, i) => (
                      <li key={i}>{rf}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Quick Actions for this customer */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 flex flex-col gap-2">
                <button
                  onClick={() => handleShareWhatsAppScore(activeDetail)}
                  className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send WhatsApp Score & Trust Report</span>
                </button>

                {setActiveTab && (
                  <button
                    onClick={() => setActiveTab('udhar')}
                    className="w-full py-2 px-3 bg-slate-100 dark:bg-slate-700/70 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
                  >
                    <span>View in Udhar Khata Ledger</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-20 text-center text-slate-400 text-xs">
              Select a customer from the left to view their credit score report.
            </div>
          )}
        </div>
      </div>

      {/* 4. INTERACTIVE KIRANA CREDIT SCORE SIMULATOR */}
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 p-6 rounded-3xl text-white shadow-xl border border-indigo-900/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold mb-1">
              <Sliders className="w-4 h-4" />
              <span>Interactive Simulator • स्कोर कैलकुलेटर सिमुलेटर</span>
            </div>
            <h3 className="text-xl font-extrabold">Test How Scores are Calculated</h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Adjust the sliders below to see how customer purchase habits and timely payments impact their Kirana CIBIL score.
            </p>
          </div>

          {/* Live Simulator Score Result Badge */}
          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 flex items-center gap-4 shrink-0">
            <div className="text-center">
              <span className="text-[10px] text-slate-300 uppercase tracking-wider block font-bold">Simulated Score</span>
              <span className="text-3xl font-black text-emerald-400">{simResult.score}</span>
              <span className="text-[10px] text-slate-300 block">/ 900</span>
            </div>
            <div className="border-l border-white/20 pl-4">
              <span className="text-xs font-black text-white block">
                Grade {simResult.grade}
              </span>
              <span className="text-[11px] text-emerald-300 block">
                {simResult.tierLabel}
              </span>
              <span className="text-[10px] text-slate-300 mt-0.5 block">
                Safe Limit: {formatINR(simResult.recommendedLimit)}
              </span>
            </div>
          </div>
        </div>

        {/* Sliders Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
          {/* 1. Visits Slider */}
          <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-2">
            <div className="flex justify-between font-bold">
              <span className="text-slate-300">Total Store Visits:</span>
              <span className="text-emerald-400 font-mono text-sm">{simVisits} visits</span>
            </div>
            <input
              type="range"
              min={1}
              max={50}
              value={simVisits}
              onChange={(e) => setSimVisits(Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <span className="text-[10px] text-slate-400 block">More visits build store relationship and trust</span>
          </div>

          {/* 2. Lifetime Spend Slider */}
          <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-2">
            <div className="flex justify-between font-bold">
              <span className="text-slate-300">Lifetime Spend:</span>
              <span className="text-blue-400 font-mono text-sm">{formatINR(simSpend)}</span>
            </div>
            <input
              type="range"
              min={500}
              max={50000}
              step={500}
              value={simSpend}
              onChange={(e) => setSimSpend(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
            <span className="text-[10px] text-slate-400 block">Higher purchase volume earns higher credit ceilings</span>
          </div>

          {/* 3. Outstanding Udhar Slider */}
          <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-2">
            <div className="flex justify-between font-bold">
              <span className="text-slate-300">Pending Udhar:</span>
              <span className="text-rose-400 font-mono text-sm">{formatINR(simUdhar)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={10000}
              step={200}
              value={simUdhar}
              onChange={(e) => setSimUdhar(Number(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer"
            />
            <span className="text-[10px] text-slate-400 block">High unpaid udhar severely lowers trust score</span>
          </div>

          {/* 4. Payment Timeliness Selector */}
          <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-2">
            <span className="text-slate-300 font-bold block">Payment Promptness:</span>
            <select
              value={simRepayStatus}
              onChange={(e) => setSimRepayStatus(e.target.value as any)}
              className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-semibold focus:ring-1 focus:ring-emerald-400"
            >
              <option value="always_on_time">Punctual (Always on time)</option>
              <option value="slight_delay">Occasional Delays (7-15 days)</option>
              <option value="chronic_delay">Chronic Delays / Default Risk</option>
            </select>
            <span className="text-[10px] text-slate-400 block">Fast repayment is the #1 score booster</span>
          </div>
        </div>
      </div>

      {/* 5. WHAT'S COMING IN THIS UPCOMING RELEASE (ROADMAP) */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500" />
              <span>What's Coming in this Update (आगामी फीचर्स)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Features currently in development to protect your grocery business profits.
            </p>
          </div>

          <button
            onClick={() => {
              setNotified(true);
              alert('Thank you! You will be prioritized when Kirana CIBIL v2.4 launches.');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              notified
                ? 'bg-emerald-600 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md active:scale-95'
            }`}
          >
            {notified ? '✓ Priority Beta Access Registered' : 'Get Notified on Launch'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400 flex items-center justify-center font-bold">
              1
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">POS Cashier Risk Pop-up</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              When creating a new bill in POS, selecting a customer with a low score (&lt;550) will instantly alert
              the cashier with their recommended limit before goods leave the store.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold">
              2
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Automated WhatsApp Trust Certificates</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Reward loyal customers with official trust certificates on WhatsApp, encouraging them to maintain their
              credit reputation and clear bills on time.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-400 flex items-center justify-center font-bold">
              3
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Local Merchant Protection Network</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Optional anonymous sharing of chronic defaulter flags among neighboring kirana stores so repeat defaulters
              cannot jump from shop to shop unpaid.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
