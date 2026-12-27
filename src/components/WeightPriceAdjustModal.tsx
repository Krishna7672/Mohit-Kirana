import React, { useState, useEffect } from 'react';
import type { CartItem, Product, UnitType } from '../types';
import {
  formatINR,
  formatQuantityWithSubUnit,
} from '../utils/formatters';
import type { ProductQuickShortcut } from '../utils/posShortcuts';
import {
  X,
  Scale,
  IndianRupee,
  Zap,
  Trash2,
  Package,
  Lock,
  Unlock,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  item: CartItem | null;
  savedShortcuts?: ProductQuickShortcut[];
  onRemoveShortcut?: (productId: number, shortcutId: string) => void;
  onSave: (
    updatedItem: CartItem,
    options?: { rememberShortcut: boolean; updateCatalogPrice: boolean }
  ) => void;
}

const ALL_SALE_UNITS: { value: UnitType; label: string }[] = [
  { value: 'kg', label: 'kg (किलो)' },
  { value: 'g', label: 'gm (ग्राम)' },
  { value: 'litre', label: 'Litre (लीटर)' },
  { value: 'ml', label: 'ml (मिली)' },
  { value: 'packet', label: 'Packet (पैकेट)' },
  { value: 'piece', label: 'Piece (नग)' },
  { value: 'dozen', label: 'Dozen (दर्जन)' },
  { value: 'patti', label: 'Patti (लड़ी)' },
  { value: 'pack4', label: 'Pack of 4' },
  { value: 'box', label: 'Box (डिब्बा)' },
  { value: 'bottle', label: 'Bottle (बोतल)' },
  { value: 'carton', label: 'Carton (पेटी)' },
];

/**
 * Calculates exact quantity to deduct from inventory (always in product.unit)
 * so cross-unit billing (e.g. Oil sold in kg, biscuits sold in dozen/patti) never causes stock imbalance.
 */
function calculateStockEquivalent(
  saleQty: number,
  saleUnit: UnitType,
  product: Product
): { stockQty: number; note: string } {
  const masterUnit = product.unit;
  if (!isFinite(saleQty) || saleQty <= 0) {
    return { stockQty: 0, note: '' };
  }

  const round3 = (n: number) => Math.round(n * 10000) / 10000;

  if (saleUnit === masterUnit) {
    return { stockQty: round3(saleQty), note: '' };
  }

  // Weight <-> Weight
  if (masterUnit === 'kg' && saleUnit === 'g') {
    return { stockQty: round3(saleQty / 1000), note: '1000g = 1 kg' };
  }
  if (masterUnit === 'g' && saleUnit === 'kg') {
    return { stockQty: round3(saleQty * 1000), note: '1 kg = 1000g' };
  }

  // Volume <-> Volume
  if (masterUnit === 'litre' && saleUnit === 'ml') {
    return { stockQty: round3(saleQty / 1000), note: '1000ml = 1 litre' };
  }
  if (masterUnit === 'ml' && saleUnit === 'litre') {
    return { stockQty: round3(saleQty * 1000), note: '1 litre = 1000ml' };
  }

  // Oil / Liquid Weight <-> Volume (e.g. Oil stocked in litre, sold in kg or gm)
  if (masterUnit === 'litre' && saleUnit === 'kg') {
    return { stockQty: round3(saleQty), note: 'Oil kg → litre (1:1 editable)' };
  }
  if (masterUnit === 'litre' && saleUnit === 'g') {
    return { stockQty: round3(saleQty / 1000), note: 'Oil gm → litre (editable)' };
  }
  if (masterUnit === 'kg' && saleUnit === 'litre') {
    return { stockQty: round3(saleQty), note: 'Litre → kg (1:1 editable)' };
  }
  if (masterUnit === 'kg' && saleUnit === 'ml') {
    return { stockQty: round3(saleQty / 1000), note: 'ml → kg (editable)' };
  }

  // Multipacks <-> Single Units
  const countUnits: UnitType[] = ['piece', 'packet', 'bottle'];
  if (countUnits.includes(masterUnit) && saleUnit === 'dozen') {
    return { stockQty: round3(saleQty * 12), note: '1 dozen = 12 pcs' };
  }
  if (masterUnit === 'dozen' && countUnits.includes(saleUnit)) {
    return { stockQty: round3(saleQty / 12), note: '12 pcs = 1 dozen' };
  }
  if (countUnits.includes(masterUnit) && saleUnit === 'patti') {
    const packCnt = product.packSize || 12;
    return { stockQty: round3(saleQty * packCnt), note: `1 patti = ${packCnt} ${masterUnit}` };
  }
  if (masterUnit === 'patti' && countUnits.includes(saleUnit)) {
    const packCnt = product.packSize || 12;
    return { stockQty: round3(saleQty / packCnt), note: `${packCnt} ${saleUnit} = 1 patti` };
  }
  if (countUnits.includes(masterUnit) && saleUnit === 'pack4') {
    const packCnt = product.packSize || 4;
    return { stockQty: round3(saleQty * packCnt), note: `1 pack = ${packCnt} ${masterUnit}` };
  }
  if (masterUnit === 'pack4' && countUnits.includes(saleUnit)) {
    const packCnt = product.packSize || 4;
    return { stockQty: round3(saleQty / packCnt), note: `${packCnt} ${saleUnit} = 1 pack` };
  }
  if (countUnits.includes(masterUnit) && (saleUnit === 'box' || saleUnit === 'carton')) {
    const packCnt = product.packSize || 1;
    return {
      stockQty: round3(saleQty * packCnt),
      note: packCnt > 1 ? `1 ${saleUnit} = ${packCnt} ${masterUnit}` : 'Check stock deduct below',
    };
  }

  return { stockQty: round3(saleQty), note: 'Check stock deduct below' };
}

function inferInitialSaleUnitAndQty(item: CartItem): {
  unit: UnitType;
  qty: number;
  rate: number;
} {
  const masterUnit = item.product.unit;
  const label = (item.subUnitLabel || '').trim().toLowerCase();

  // Try matching an existing subUnitLabel like "500g", "1 kg", "2 patti", "1 dozen"
  const match = label.match(/^(\d+(?:\.\d+)?)\s*([a-z]+)/i);
  if (match) {
    const parsedNum = parseFloat(match[1]);
    const rawUnit = match[2];
    const unitAliasMap: Record<string, UnitType> = {
      g: 'g',
      gm: 'g',
      gram: 'g',
      grams: 'g',
      kg: 'kg',
      kgs: 'kg',
      ml: 'ml',
      l: 'litre',
      litre: 'litre',
      litres: 'litre',
      pkt: 'packet',
      packet: 'packet',
      packets: 'packet',
      pc: 'piece',
      pcs: 'piece',
      piece: 'piece',
      pieces: 'piece',
      dozen: 'dozen',
      dz: 'dozen',
      patti: 'patti',
      pack4: 'pack4',
      box: 'box',
      bottle: 'bottle',
      carton: 'carton',
    };
    const mappedUnit = unitAliasMap[rawUnit];
    if (mappedUnit && !isNaN(parsedNum) && parsedNum > 0) {
      const rateInUnit = Math.round((item.total / parsedNum) * 100) / 100;
      return {
        unit: mappedUnit,
        qty: parsedNum,
        rate: isFinite(rateInUnit) && rateInUnit > 0 ? rateInUnit : item.unitPrice,
      };
    }
  }

  if (masterUnit === 'kg' && item.quantity < 1) {
    const gm = Math.round(item.quantity * 1000);
    return { unit: 'g', qty: gm, rate: Math.round((item.unitPrice / 1000) * 1000) / 1000 };
  }
  if (masterUnit === 'litre' && item.quantity < 1) {
    const ml = Math.round(item.quantity * 1000);
    return { unit: 'ml', qty: ml, rate: Math.round((item.unitPrice / 1000) * 1000) / 1000 };
  }

  return { unit: masterUnit, qty: item.quantity, rate: item.unitPrice };
}

function formatReadableUnitLabel(qty: number, unit: UnitType): string {
  const cleanQty = Math.round(qty * 1000) / 1000;
  if (unit === 'g') return `${Math.round(cleanQty)}g`;
  if (unit === 'ml') return `${Math.round(cleanQty)}ml`;
  if (unit === 'litre') return `${cleanQty} L`;
  return `${cleanQty} ${unit}`;
}

export const WeightPriceAdjustModal: React.FC<Props> = ({
  isOpen,
  onClose,
  item,
  savedShortcuts = [],
  onRemoveShortcut,
  onSave,
}) => {
  const [saleUnit, setSaleUnit] = useState<UnitType>('kg');
  const [saleQtyInput, setSaleQtyInput] = useState<string>('1');
  const [ratePerSaleUnitInput, setRatePerSaleUnitInput] = useState<string>('0');
  const [directTotalInput, setDirectTotalInput] = useState<string>('0');
  const [stockDeductInput, setStockDeductInput] = useState<string>('1');
  const [conversionNote, setConversionNote] = useState<string>('');
  const [lockWeightOnTotalEdit, setLockWeightOnTotalEdit] = useState<boolean>(false);
  const [rememberShortcut, setRememberShortcut] = useState<boolean>(true);
  const [updateCatalogPrice, setUpdateCatalogPrice] = useState<boolean>(false);

  useEffect(() => {
    if (!item || !isOpen) return;
    const inferred = inferInitialSaleUnitAndQty(item);
    setSaleUnit(inferred.unit);
    setSaleQtyInput(String(inferred.qty));

    // Show user-friendly per-kg or per-litre rate when in g/ml so daily rate is easy to read
    const displayRate =
      inferred.unit === 'g' || inferred.unit === 'ml'
        ? Math.round(inferred.rate * 1000 * 100) / 100
        : inferred.rate;

    setRatePerSaleUnitInput(String(displayRate));
    setDirectTotalInput(String(Math.round(item.total * 100) / 100));

    const eq = calculateStockEquivalent(inferred.qty, inferred.unit, item.product);
    setStockDeductInput(String(item.quantity > 0 ? item.quantity : eq.stockQty));
    setConversionNote(eq.note);
    setLockWeightOnTotalEdit(false);
    setRememberShortcut(true);
    setUpdateCatalogPrice(false);
  }, [item, isOpen]);

  if (!isOpen || !item) return null;

  const masterUnit = item.product.unit;
  const isRatePerBase1000 = saleUnit === 'g' || saleUnit === 'ml';
  const rateUnitDisplayLabel =
    saleUnit === 'g' ? 'kg' : saleUnit === 'ml' ? 'litre' : saleUnit;

  const computeTotalFromQtyAndRate = (qtyVal: number, unit: UnitType, rateVal: number) => {
    const effectiveRate = unit === 'g' || unit === 'ml' ? rateVal / 1000 : rateVal;
    return Math.max(0, Math.round((qtyVal * effectiveRate - item.discount) * 100) / 100);
  };

  // Handle changing sale quantity/weight
  const handleSaleQtyChange = (valStr: string) => {
    setSaleQtyInput(valStr);
    const num = parseFloat(valStr);
    if (!isNaN(num) && num > 0) {
      const eq = calculateStockEquivalent(num, saleUnit, item.product);
      setStockDeductInput(String(eq.stockQty));
      setConversionNote(eq.note);

      const rateVal = parseFloat(ratePerSaleUnitInput) || 0;
      setDirectTotalInput(String(computeTotalFromQtyAndRate(num, saleUnit, rateVal)));
    }
  };

  // Handle switching Sale Unit (kg, g, litre, ml, dozen, patti, packet, piece, etc.)
  const getRateForSaleUnit = (targetUnit: UnitType, fallbackRate: number): number => {
    const baseSelling = item.product.sellingPrice;
    const packCnt = item.product.packSize || (masterUnit === 'pack4' ? 4 : 12);
    const packRate = item.product.packPrice && item.product.packPrice > 0 ? item.product.packPrice : baseSelling;

    if (targetUnit === masterUnit) {
      return masterUnit === 'dozen' || masterUnit === 'patti' || masterUnit === 'pack4' ? packRate : baseSelling;
    }
    if ((masterUnit === 'kg' && targetUnit === 'g') || (masterUnit === 'litre' && targetUnit === 'ml')) {
      return baseSelling; // Display rate stays per kg / per litre
    }
    if (targetUnit === 'dozen' && ['piece', 'packet'].includes(masterUnit)) {
      return Math.round((item.product.packPrice || baseSelling * 12) * 100) / 100;
    }
    if (targetUnit === 'patti' && ['piece', 'packet'].includes(masterUnit)) {
      return Math.round((item.product.packPrice || baseSelling * packCnt) * 100) / 100;
    }
    if (targetUnit === 'pack4' && ['piece', 'packet'].includes(masterUnit)) {
      return Math.round((item.product.packPrice || baseSelling * packCnt) * 100) / 100;
    }
    if (['dozen', 'patti', 'pack4'].includes(masterUnit) && ['piece', 'packet', 'bottle'].includes(targetUnit)) {
      if (item.product.packPrice && baseSelling < packRate / 2) {
        return baseSelling;
      }
      return Math.round((packRate / packCnt) * 100) / 100;
    }
    return fallbackRate;
  };

  const handleSaleUnitChange = (nextUnit: UnitType) => {
    const curQty = parseFloat(saleQtyInput) || 1;
    const curRate = parseFloat(ratePerSaleUnitInput) || item.product.sellingPrice;

    let nextQty = curQty;
    let nextRate = getRateForSaleUnit(nextUnit, curRate);

    // Smart seamless conversion when toggling kg <-> g, litre <-> ml, or pack <-> pieces
    if ((saleUnit === 'kg' && nextUnit === 'g') || (saleUnit === 'litre' && nextUnit === 'ml')) {
      nextQty = Math.round(curQty * 1000);
      nextRate = curRate;
    } else if ((saleUnit === 'g' && nextUnit === 'kg') || (saleUnit === 'ml' && nextUnit === 'litre')) {
      nextQty = Math.round((curQty / 1000) * 10000) / 10000;
      nextRate = curRate;
    } else if (nextUnit === 'dozen' && ['piece', 'packet'].includes(masterUnit)) {
      nextQty = 1;
    } else if (nextUnit === 'patti' && ['piece', 'packet'].includes(masterUnit)) {
      nextQty = 1;
    } else if (nextUnit === 'pack4' && ['piece', 'packet'].includes(masterUnit)) {
      nextQty = 1;
    } else if (['dozen', 'patti', 'pack4'].includes(masterUnit) && ['piece', 'packet', 'bottle'].includes(nextUnit)) {
      const cnt = item.product.packSize || (masterUnit === 'pack4' ? 4 : 12);
      nextQty = Math.max(1, Math.round((parseFloat(stockDeductInput) || 1) * (['dozen', 'patti', 'pack4'].includes(saleUnit) ? cnt : 1)));
    } else if (['dozen', 'patti', 'pack4'].includes(masterUnit) && nextUnit === masterUnit && ['piece', 'packet', 'bottle'].includes(saleUnit)) {
      const cnt = item.product.packSize || (masterUnit === 'pack4' ? 4 : 12);
      nextQty = Math.max(0.25, Math.round((curQty / cnt) * 10000) / 10000);
    }

    setSaleUnit(nextUnit);
    setSaleQtyInput(String(nextQty));
    setRatePerSaleUnitInput(String(nextRate));

    const eq = calculateStockEquivalent(nextQty, nextUnit, item.product);
    setStockDeductInput(String(eq.stockQty));
    setConversionNote(eq.note);
    setDirectTotalInput(String(computeTotalFromQtyAndRate(nextQty, nextUnit, nextRate)));
  };

  // Handle changing Today's Rate
  const handleRateChange = (valStr: string) => {
    setRatePerSaleUnitInput(valStr);
    const rateVal = parseFloat(valStr);
    const qtyVal = parseFloat(saleQtyInput) || 0;
    if (!isNaN(rateVal) && rateVal >= 0 && qtyVal > 0) {
      setDirectTotalInput(String(computeTotalFromQtyAndRate(qtyVal, saleUnit, rateVal)));
    }
  };

  // Handle direct Price (₹) entry (e.g. "₹50 ki Cheeni do" OR negotiated price)
  const handleDirectTotalChange = (valStr: string) => {
    setDirectTotalInput(valStr);
    const targetRs = parseFloat(valStr);
    const rateVal = parseFloat(ratePerSaleUnitInput) || 0;

    if (!isNaN(targetRs) && targetRs > 0 && !lockWeightOnTotalEdit && rateVal > 0) {
      const effectiveRate = isRatePerBase1000 ? rateVal / 1000 : rateVal;
      const calcQty = Math.round((targetRs / effectiveRate) * 10000) / 10000;
      if (calcQty > 0) {
        const displayQty = isRatePerBase1000 ? Math.round(calcQty) : calcQty;
        setSaleQtyInput(String(displayQty));
        const eq = calculateStockEquivalent(displayQty, saleUnit, item.product);
        setStockDeductInput(String(eq.stockQty));
        setConversionNote(eq.note);
      }
    }
  };

  // Quick weight / qty preset button clicked
  const applyPreset = (qty: number, unit: UnitType) => {
    const currentRate = parseFloat(ratePerSaleUnitInput) || item.product.sellingPrice;
    const isSameGroup =
      unit === saleUnit ||
      ((unit === 'kg' || unit === 'g') && (saleUnit === 'kg' || saleUnit === 'g')) ||
      ((unit === 'litre' || unit === 'ml') && (saleUnit === 'litre' || saleUnit === 'ml'));
    const nextRate = isSameGroup ? currentRate : getRateForSaleUnit(unit, currentRate);

    setSaleUnit(unit);
    setSaleQtyInput(String(qty));
    setRatePerSaleUnitInput(String(nextRate));
    const eq = calculateStockEquivalent(qty, unit, item.product);
    setStockDeductInput(String(eq.stockQty));
    setConversionNote(eq.note);
    setDirectTotalInput(String(computeTotalFromQtyAndRate(qty, unit, nextRate)));
  };

  // Build quick buttons appropriate for this product (including Oil kg quick switch & Dozen/Patti piece quick picks!)
  const quickButtons: { label: string; qty: number; unit: UnitType }[] = (() => {
    const nameLower = item.product.name.toLowerCase();
    const isOilOrLiquid =
      masterUnit === 'litre' ||
      masterUnit === 'ml' ||
      nameLower.includes('oil') ||
      nameLower.includes('tel') ||
      nameLower.includes('ghee');

    if (masterUnit === 'kg' || masterUnit === 'g') {
      return [
        { label: '100g', qty: 100, unit: 'g' },
        { label: '250g', qty: 250, unit: 'g' },
        { label: '500g', qty: 500, unit: 'g' },
        { label: '1 kg', qty: 1, unit: 'kg' },
        { label: '2 kg', qty: 2, unit: 'kg' },
        { label: '5 kg', qty: 5, unit: 'kg' },
      ];
    }
    if (isOilOrLiquid) {
      return [
        { label: '250 ml', qty: 250, unit: 'ml' },
        { label: '500 ml', qty: 500, unit: 'ml' },
        { label: '1 L', qty: 1, unit: 'litre' },
        { label: '250 gm', qty: 250, unit: 'g' },
        { label: '500 gm', qty: 500, unit: 'g' },
        { label: '1 kg', qty: 1, unit: 'kg' },
      ];
    }
    if (masterUnit === 'dozen') {
      return [
        { label: '1 Pc', qty: 1, unit: 'piece' },
        { label: '4 Pc', qty: 4, unit: 'piece' },
        { label: '5 Pc', qty: 5, unit: 'piece' },
        { label: '6 Pc', qty: 6, unit: 'piece' },
        { label: '1 Dozen', qty: 1, unit: 'dozen' },
        { label: '2 Dozen', qty: 2, unit: 'dozen' },
      ];
    }
    if (masterUnit === 'patti') {
      return [
        { label: '1 Pkt', qty: 1, unit: 'packet' },
        { label: '4 Pkt', qty: 4, unit: 'packet' },
        { label: '6 Pkt', qty: 6, unit: 'packet' },
        { label: '1 Patti', qty: 1, unit: 'patti' },
        { label: '2 Patti', qty: 2, unit: 'patti' },
        { label: '5 Patti', qty: 5, unit: 'patti' },
      ];
    }
    if (masterUnit === 'pack4') {
      return [
        { label: '1 Pc', qty: 1, unit: 'piece' },
        { label: '2 Pc', qty: 2, unit: 'piece' },
        { label: '3 Pc', qty: 3, unit: 'piece' },
        { label: '1 Pack (4)', qty: 1, unit: 'pack4' },
        { label: '2 Pack', qty: 2, unit: 'pack4' },
        { label: '5 Pack', qty: 5, unit: 'pack4' },
      ];
    }
    return [
      { label: `1 ${masterUnit}`, qty: 1, unit: masterUnit },
      { label: `2 ${masterUnit}`, qty: 2, unit: masterUnit },
      { label: `5 ${masterUnit}`, qty: 5, unit: masterUnit },
      { label: '1 Dozen', qty: 1, unit: 'dozen' },
      { label: '1 Patti', qty: 1, unit: 'patti' },
      { label: '1 kg', qty: 1, unit: 'kg' },
    ];
  })();

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();

    const parsedSaleQty = parseFloat(saleQtyInput);
    if (isNaN(parsedSaleQty) || parsedSaleQty <= 0) {
      alert('Please enter a valid quantity or weight.');
      return;
    }

    const parsedStockDeduct = parseFloat(stockDeductInput);
    if (isNaN(parsedStockDeduct) || parsedStockDeduct <= 0) {
      alert('Please enter a valid stock deduction quantity.');
      return;
    }

    if (parsedStockDeduct > item.product.stockQuantity + 0.0005) {
      alert(
        `Entered stock deduction (${parsedStockDeduct} ${masterUnit}) exceeds available stock (${formatQuantityWithSubUnit(item.product.stockQuantity, masterUnit)}).`
      );
      return;
    }
    const clampedStockDeduct = Math.min(parsedStockDeduct, item.product.stockQuantity);

    const parsedTotal = parseFloat(directTotalInput);
    const finalTotal =
      !isNaN(parsedTotal) && parsedTotal >= 0
        ? Math.round(parsedTotal * 100) / 100
        : item.total;

    // Derive unitPrice strictly per masterUnit so stockQty * unitPrice === finalTotal everywhere
    const effectiveMasterUnitPrice =
      Math.round((finalTotal / clampedStockDeduct) * 100) / 100;

    const subLabel = formatReadableUnitLabel(parsedSaleQty, saleUnit);
    const isPriceChanged =
      Math.abs(effectiveMasterUnitPrice - item.product.sellingPrice) > 0.05 ||
      saleUnit !== masterUnit;

    const updatedItem: CartItem = {
      ...item,
      quantity: Math.round(clampedStockDeduct * 10000) / 10000,
      unitPrice: effectiveMasterUnitPrice,
      total: Math.max(0, finalTotal),
      subUnitLabel: subLabel,
      isCustomPrice: isPriceChanged,
    };

    onSave(updatedItem, { rememberShortcut, updateCatalogPrice });
    onClose();
  };

  const applySavedShortcutImmediately = (sc: ProductQuickShortcut) => {
    if (sc.quantity > item.product.stockQuantity) {
      alert(
        `Saved qty (${sc.quantity} ${masterUnit}) exceeds available stock (${item.product.stockQuantity} ${masterUnit}).`
      );
      return;
    }
    const updatedItem: CartItem = {
      ...item,
      quantity: sc.quantity,
      unitPrice: sc.unitPrice,
      total: Math.max(0, sc.total),
      subUnitLabel: sc.subUnitLabel,
      isCustomPrice: sc.isCustomPrice,
    };
    onSave(updatedItem, { rememberShortcut: true, updateCatalogPrice: false });
    onClose();
  };

  const previewTotalNum = Math.max(0, parseFloat(directTotalInput) || 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between bg-gradient-to-r from-[#003820] to-[#0f5132] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Scale className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm leading-tight truncate">
                {item.product.name}
              </h3>
              <p className="text-[11px] text-emerald-200">
                Stock: <strong>{item.product.stockQuantity} {masterUnit}</strong> • Default: {formatINR(item.product.sellingPrice)}/{masterUnit}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-4 space-y-3.5 overflow-y-auto text-xs flex-1">
          {/* Remembered 1-Tap Shortcuts */}
          {savedShortcuts.length > 0 && (
            <div className="p-2.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1.5">
              <span className="text-[10.5px] font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-600" />
                <span>Recent Saved Rates / Weights (1-Tap):</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {savedShortcuts.map((sc) => (
                  <div
                    key={sc.id}
                    className="inline-flex items-center rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => applySavedShortcutImmediately(sc)}
                      className="px-2.5 py-1 text-[11px] font-extrabold text-slate-800 dark:text-white hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer flex items-center gap-1"
                    >
                      <span>{formatQuantityWithSubUnit(sc.quantity, masterUnit, sc.subUnitLabel)}</span>
                      <span className="text-emerald-700 dark:text-emerald-400">• {formatINR(sc.total)}</span>
                    </button>
                    {onRemoveShortcut && (
                      <button
                        type="button"
                        onClick={() => onRemoveShortcut(item.product.id!, sc.id)}
                        className="px-1.5 py-1 text-slate-400 hover:text-red-600 border-l border-amber-200 dark:border-amber-800 cursor-pointer"
                        title="Remove shortcut"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Weight / Unit Presets */}
          <div>
            <span className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
              Quick Pick (1-Tap Weight / Unit)
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {quickButtons.map((btn) => {
                const isSelected =
                  saleUnit === btn.unit && Math.abs((parseFloat(saleQtyInput) || 0) - btn.qty) < 0.001;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => applyPreset(btn.qty, btn.unit)}
                    className={`py-2 px-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#003820] text-white border-[#003820] shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-700/70 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-600 hover:border-emerald-500'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Connected 3 Inputs: Weight + Unit | Today Rate | Final Price ₹ */}
          <div className="grid grid-cols-2 gap-2.5">
            {/* Box 1: Qty / Weight + Unit Selector */}
            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-300 dark:border-slate-600 focus-within:border-emerald-600">
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="text-[10.5px] font-bold text-slate-500">Qty / Weight</label>
                <select
                  value={saleUnit}
                  onChange={(e) => handleSaleUnitChange(e.target.value as UnitType)}
                  className="text-[11px] font-extrabold bg-white dark:bg-slate-800 text-[#003820] dark:text-emerald-300 border border-slate-300 dark:border-slate-600 rounded-lg px-1.5 py-0.5 outline-none cursor-pointer"
                >
                  {ALL_SALE_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="number"
                step="any"
                min="0.001"
                value={saleQtyInput}
                onChange={(e) => handleSaleQtyChange(e.target.value)}
                className="w-full bg-transparent text-xl font-black text-[#003820] dark:text-white outline-none"
              />
            </div>

            {/* Box 2: Today's Rate */}
            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-300 dark:border-slate-600 focus-within:border-emerald-600">
              <label className="text-[10.5px] font-bold text-slate-500 block mb-1">
                Today Rate (₹/{rateUnitDisplayLabel})
              </label>
              <div className="flex items-center gap-1">
                <IndianRupee className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={ratePerSaleUnitInput}
                  onChange={(e) => handleRateChange(e.target.value)}
                  className="w-full bg-transparent text-xl font-black text-slate-900 dark:text-white outline-none"
                />
              </div>
            </div>

            {/* Box 3: Final Price ₹ (Full width highlight) */}
            <div className="col-span-2 p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border-2 border-emerald-500/60">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[11px] font-extrabold text-emerald-900 dark:text-emerald-200">
                  Final Price ₹ (Type ₹ directly for &ldquo;₹50 ka do&rdquo;)
                </label>
                <button
                  type="button"
                  onClick={() => setLockWeightOnTotalEdit((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer ${
                    lockWeightOnTotalEdit
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-white text-emerald-800 border-emerald-300'
                  }`}
                  title="Toggle whether changing ₹ auto-calculates weight or keeps weight fixed"
                >
                  {lockWeightOnTotalEdit ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  <span>{lockWeightOnTotalEdit ? 'Weight Locked' : 'Auto Weight'}</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <IndianRupee className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={directTotalInput}
                  onChange={(e) => handleDirectTotalChange(e.target.value)}
                  className="w-full bg-transparent text-2xl font-black text-[#003820] dark:text-emerald-300 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Transparent Stock Deduction Box (Prevents Stock Imbalance!) */}
          <div className="p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <Package className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <div>
                <span className="font-bold">Stock Deduct:</span>
                {conversionNote && (
                  <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                    ({conversionNote})
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                step="any"
                min="0.001"
                value={stockDeductInput}
                onChange={(e) => setStockDeductInput(e.target.value)}
                className="w-20 px-2 py-1 text-right rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-extrabold text-xs text-slate-900 dark:text-white"
              />
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {masterUnit}
              </span>
            </div>
          </div>

          {/* Memory Checkboxes */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberShortcut}
                onChange={(e) => setRememberShortcut(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                Remember this rate &amp; weight shortcut for next bills
              </span>
            </label>

            {saleUnit === masterUnit && (
              <label className="flex items-center gap-2 px-2 py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateCatalogPrice}
                  onChange={(e) => setUpdateCatalogPrice(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500"
                />
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Also save as new default rate in Inventory ({formatINR(parseFloat(ratePerSaleUnitInput) || item.product.sellingPrice)}/{masterUnit})
                </span>
              </label>
            )}
          </div>

          {/* Save Button */}
          <button
            type="submit"
            className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#003820] to-[#059669] hover:from-[#002816] hover:to-[#047857] text-white font-black text-sm shadow-lg shadow-emerald-900/20 active:scale-[0.99] transition-all cursor-pointer"
          >
            ✅ Add to Bill — {formatINR(previewTotalNum)}
          </button>
        </form>
      </div>
    </div>
  );
};
