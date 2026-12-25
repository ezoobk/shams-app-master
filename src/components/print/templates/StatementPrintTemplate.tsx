import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency } from '../../../utils/formatters';
import type { AppSettings } from '../../../types/index';
import type { PartyStatement } from '../../../api/paymentsApi';
import { localDateISO } from '../../../utils/localDate';

export interface StatementPrintData {
  statement: PartyStatement;
}

export interface StatementPrintTemplateProps {
  data: StatementPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
}

const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('ar-LY') : '—');

export const StatementPrintTemplate: React.FC<StatementPrintTemplateProps> = ({ data, appSettings, excludedPages }) => {
  const st = data.statement;
  const partyLabel = st.partyType === 'customer' ? 'العميل:' : st.partyType === 'supplier' ? 'المورد:' : 'الحساب:';
  const owedLabel =
    st.partyType === 'customer' ? 'المستحق على العميل:' : st.partyType === 'supplier' ? 'المستحق للمورد:' : 'رصيد مدين:';
  return (
    <PrintPageWrapper id="party-statement" title="كشف حساب" isExcluded={excludedPages.includes('party-statement')}>
      <CompanyPrintHeader className="pb-4 mb-4" appSettings={appSettings} mode="compact" />

      <div className="text-center mb-6">
        <h1 className="text-2xl font-black text-slate-900 mb-1 underline">
          كشف حساب {st.partyType === 'customer' ? 'عميل' : st.partyType === 'supplier' ? 'مورد' : 'عام'}
        </h1>
        <div className="text-slate-600 text-sm">
          الفترة: من {fmtDate(st.from)} إلى {st.to ? fmtDate(st.to) : fmtDate(localDateISO())}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-300">
        <div>
          <div className="text-xs text-slate-500 font-bold mb-1">{partyLabel}</div>
          <div className="font-bold text-slate-800 text-lg">{st.partyName}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 font-bold mb-1">الرصيد المرحّل:</div>
          <div className="font-bold text-slate-800 font-mono text-base dir-ltr text-right">{formatCurrency(st.broughtForward)}</div>
        </div>
      </div>

      <table className="w-full text-right border-collapse mb-6 text-sm">
        <thead>
          <tr className="bg-slate-200 border-y border-slate-800">
            <th className="p-2 border-l border-slate-400 text-center w-24">التاريخ</th>
            <th className="p-2 border-l border-slate-400 w-40">المرجع</th>
            <th className="p-2 border-l border-slate-400">البيان</th>
            <th className="p-2 border-l border-slate-400 text-center w-28">{st.isCash ? 'مبيعات' : 'مدين'}</th>
            <th className="p-2 border-l border-slate-400 text-center w-28">{st.isCash ? 'مقبوض' : 'دائن'}</th>
            <th className="p-2 text-center w-28">الرصيد</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-300 bg-slate-50">
            <td className="p-2 border-l border-slate-300 text-center">{fmtDate(st.from)}</td>
            <td className="p-2 border-l border-slate-300">—</td>
            <td className="p-2 border-l border-slate-300 font-bold">رصيد مرحّل</td>
            <td className="p-2 border-l border-slate-300" />
            <td className="p-2 border-l border-slate-300" />
            <td className="p-2 text-center font-mono font-bold dir-ltr">{formatCurrency(st.broughtForward)}</td>
          </tr>
          {st.lines.map((line, i) => (
            <tr key={`${line.ref}-${i}`} className="border-b border-slate-300">
              <td className="p-2 border-l border-slate-300 text-center">{fmtDate(line.date)}</td>
              <td className="p-2 border-l border-slate-300 font-mono text-xs break-all">{line.ref}</td>
              <td className="p-2 border-l border-slate-300 whitespace-pre-line">{line.description}</td>
              <td className="p-2 border-l border-slate-300 text-center font-mono dir-ltr">{line.debit ? formatCurrency(line.debit) : ''}</td>
              <td className="p-2 border-l border-slate-300 text-center font-mono dir-ltr">{line.credit ? formatCurrency(line.credit) : ''}</td>
              <td className="p-2 text-center font-mono font-bold dir-ltr">{formatCurrency(line.balance)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 border-t-2 border-slate-800 font-bold">
            <td colSpan={3} className="p-2 border-l border-slate-300">الإجمالي</td>
            <td className="p-2 border-l border-slate-300 text-center font-mono dir-ltr">{formatCurrency(st.totalDebit)}</td>
            <td className="p-2 border-l border-slate-300 text-center font-mono dir-ltr">{formatCurrency(st.totalCredit)}</td>
            <td className="p-2 text-center font-mono font-black text-indigo-700 dir-ltr">{formatCurrency(st.closingBalance)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="flex justify-end">
        <div className="w-72 bg-slate-100 p-4 border border-slate-300 rounded-lg">
          <div className="flex justify-between items-center text-base">
            <span className="font-black text-slate-800">
              {st.closingBalance >= 0 ? owedLabel : 'رصيد دائن:'}
            </span>
            <span className="font-black font-mono text-indigo-700 dir-ltr">{formatCurrency(Math.abs(st.closingBalance))}</span>
          </div>
        </div>
      </div>
    </PrintPageWrapper>
  );
};
