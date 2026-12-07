import React from 'react';
import { Loader2, Plus, Save } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';

export interface CalculatorPricingFooterProps {
  totalCost: number;
  profit: number;
  profitPercentage: number | string;
  sellPrice: number | string;
  isCalculatingEstimate: boolean;
  isSavingEstimate: boolean;
  isProcessingAttachments?: boolean;
  isEditing: boolean;
  isWorkOrderContext: boolean;
  onPercentageChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSellPriceChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSaveClick: (asNew: boolean) => void;
}

export const CalculatorPricingFooter: React.FC<CalculatorPricingFooterProps> = ({
  totalCost,
  profit,
  profitPercentage,
  sellPrice,
  isCalculatingEstimate,
  isSavingEstimate,
  isProcessingAttachments = false,
  isEditing,
  isWorkOrderContext,
  onPercentageChange,
  onSellPriceChange,
  onSaveClick,
}) => {
  const isBusy = isSavingEstimate || isProcessingAttachments;
  return (
    <div className="bg-slate-800 p-6 rounded-xl text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6">
      <div className="flex gap-8 border-b md:border-b-0 md:border-e border-slate-600 pb-4 md:pb-0 md:pe-8 w-full md:w-auto items-center">
        <div>
          <div className="text-slate-400 text-sm mb-1 flex items-center gap-1.5">
            إجمالي التكلفة{' '}
            {isCalculatingEstimate && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />}
          </div>
          <div className="text-2xl font-bold text-red-400 dir-ltr tabular-nums">
            {formatCurrency(totalCost)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 text-sm mb-1">صافي الربح</div>
          <div className="text-2xl font-bold text-green-400 dir-ltr tabular-nums">
            {formatCurrency(profit)}
          </div>
        </div>
      </div>

      <div className="flex flex-col md:flex-row items-center gap-4 w-full md:w-auto">
        <div className="w-full md:w-32">
          <label className="text-slate-400 text-xs block mb-1">نسبة الربح %</label>
          <div className="relative">
            <input
              type="number"
              step="any"
              className="w-full p-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white font-bold outline-none text-center text-lg pe-6 tabular-nums"
              value={profitPercentage}
              onChange={onPercentageChange}
            />
            <span className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">%</span>
          </div>
        </div>
        <div className="w-full md:w-48">
          <label className="text-slate-400 text-xs block mb-1">سعر البيع المقترح</label>
          <input
            type="number"
            step="any"
            className="w-full p-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white font-bold outline-none text-center text-lg tabular-nums"
            value={sellPrice}
            onChange={onSellPriceChange}
          />
        </div>

        {isEditing ? (
          <div className="flex flex-col gap-2 w-full md:w-auto">
            {isWorkOrderContext ? (
              <button
                disabled={isBusy}
                onClick={() => onSaveClick(false)}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white px-8 py-3 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2"
              >
                {isBusy ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Save className="w-5 h-5" />
                )}{' '}
                {isSavingEstimate ? 'جاري التحقق والحفظ...' : isProcessingAttachments ? 'جاري رفع المرفقات...' : 'حفظ التعديلات'}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  disabled={isBusy}
                  onClick={() => onSaveClick(false)}
                  className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white px-6 py-3 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2"
                >
                  {isBusy ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Save className="w-5 h-5" />
                  )}{' '}
                  حفظ
                </button>
                <button
                  disabled={isBusy}
                  onClick={() => onSaveClick(true)}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white px-6 py-3 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2"
                  title="لتجنب التكرار يرجى تغيير أحد المواصفات أو الوصف أو الملاحظات"
                >
                  <Plus className="w-5 h-5" /> حفظ كجديد
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            disabled={isBusy}
            onClick={() => onSaveClick(false)}
            className="w-full md:w-auto bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white px-8 py-3 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2"
          >
            {isBusy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Save className="w-5 h-5" />
            )}{' '}
            {isSavingEstimate ? 'جاري التحقق والحفظ...' : isProcessingAttachments ? 'جاري رفع المرفقات...' : 'حفظ التقدير'}
          </button>
        )}
      </div>
    </div>
  );
};
