export interface InvoiceCalculationItem {
  sellPrice?: number;
  requestedQty?: number;
  desc?: string;
  serialNumber?: string;
}

export interface InvoiceCalculationResult {
  subtotal: number;
  discount: number;
  netTotal: number;
  tafqeet: string;
}

export function numberToArabicWords(number: number | string | null | undefined): string {
  if (number === 0 || number === '0') return 'صفر دينار ليبي';
  if (number === null || number === undefined || isNaN(Number(number))) return '';

  const numVal = Number(number);
  if (numVal === 0) return 'صفر دينار ليبي';

  const isNegative = numVal < 0;
  const absVal = Math.abs(numVal);

  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const tens = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  const teens = ['', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];

  const convertGroup = (num: number): string => {
    let str = '';
    const h = Math.floor(num / 100);
    const t = Math.floor((num % 100) / 10);
    const o = num % 10;

    if (h > 0) str += hundreds[h] + ' و';

    if (t === 1) {
      if (o === 0) {
        str += tens[1] + ' و';
      } else {
        str += teens[o] + ' و';
      }
    } else {
      if (o > 0) str += ones[o] + ' و';
      if (t > 1) str += tens[t] + ' و';
    }

    return str.endsWith(' و') ? str.slice(0, -2) : str;
  };

  const convertNumber = (numInt: number): string => {
    if (numInt === 0) return '';
    if (numInt < 1000) return convertGroup(numInt);

    if (numInt < 1000000) {
      const th = Math.floor(numInt / 1000);
      const rem = numInt % 1000;
      let thStr = '';
      if (th === 1) thStr = 'ألف';
      else if (th === 2) thStr = 'ألفان';
      else if (th >= 3 && th <= 10) thStr = convertGroup(th) + ' آلاف';
      else thStr = convertNumber(th) + ' ألف';

      return thStr + (rem > 0 ? ' و' + convertGroup(rem) : '');
    }

    if (numInt < 1000000000) {
      const m = Math.floor(numInt / 1000000);
      const rem = numInt % 1000000;
      let mStr = '';
      if (m === 1) mStr = 'مليون';
      else if (m === 2) mStr = 'مليونان';
      else if (m >= 3 && m <= 10) mStr = convertGroup(m) + ' ملايين';
      else mStr = convertNumber(m) + ' مليون';

      return mStr + (rem > 0 ? ' و' + convertNumber(rem) : '');
    }

    const b = Math.floor(numInt / 1000000000);
    const rem = numInt % 1000000000;
    let bStr = '';
    if (b === 1) bStr = 'مليار';
    else if (b === 2) bStr = 'ملياران';
    else if (b >= 3 && b <= 10) bStr = convertGroup(b) + ' مليارات';
    else bStr = convertNumber(b) + ' مليار';

    return bStr + (rem > 0 ? ' و' + convertNumber(rem) : '');
  };

  const [intPart, decPart] = absVal.toFixed(3).split('.');
  const numInt = parseInt(intPart, 10);
  const numDec = parseInt(decPart, 10);

  const intWords = convertNumber(numInt);
  let decWords = '';
  if (numDec > 0) {
    decWords = convertNumber(numDec) + ' درهم';
  }

  let fullWords = '';
  if (intWords && decWords) {
    fullWords = `${intWords} دينار ليبي و${decWords}`;
  } else if (intWords) {
    fullWords = `${intWords} دينار ليبي`;
  } else if (decWords) {
    fullWords = decWords;
  } else {
    fullWords = 'صفر دينار ليبي';
  }

  const prefix = isNegative ? 'سالب ' : '';
  return `فقط ${prefix}${fullWords.trim()} لا غير`.replace(/\s+/g, ' ');
}

export interface CalculateInvoiceTotalsParams {
  items: InvoiceCalculationItem[];
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
}

export function calculateInvoiceTotals({
  items,
  discountType = 'fixed',
  discountValue = 0,
}: CalculateInvoiceTotalsParams): InvoiceCalculationResult {
  const subtotal = Math.round(
    items.reduce((sum, item) => sum + (Number(item.sellPrice || 0) * Number(item.requestedQty || 1)), 0) * 1000
  ) / 1000;

  const rawDiscount = discountType === 'percent'
    ? (subtotal * (Number(discountValue) || 0)) / 100
    : Number(discountValue) || 0;

  const discount = Math.round(Math.min(subtotal, Math.max(0, rawDiscount)) * 1000) / 1000;
  const netTotal = Math.round(Math.max(0, subtotal - discount) * 1000) / 1000;
  const tafqeet = numberToArabicWords(netTotal);

  return {
    subtotal,
    discount,
    netTotal,
    tafqeet,
  };
}
