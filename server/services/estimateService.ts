export interface EstimateMaterialItem {
  price?: number;
  qty?: number;
  itemName?: string;
  name?: string;
  unit?: string;
  worksOf?: string;
}

export interface EstimatePricingResult {
  totalCost: number;
  profit: number;
  profitPercentage: number;
  sellPrice: number;
}

export function calculateEstimateCost(materials: EstimateMaterialItem[]): number {
  const sum = materials.reduce(
    (acc, mat) => acc + (Number(mat.qty || 0) * Number(mat.price || 0)),
    0
  );
  return Math.round(sum * 1000) / 1000;
}

export interface CalculateEstimatePricingParams {
  materials: EstimateMaterialItem[];
  profitPercentage?: number;
  sellPrice?: number;
}

export function calculateEstimatePricing({
  materials,
  profitPercentage,
  sellPrice,
}: CalculateEstimatePricingParams): EstimatePricingResult {
  const totalCost = calculateEstimateCost(materials);

  let finalSellPrice = 0;
  let finalProfit = 0;
  let finalProfitPercentage = 0;

  if (profitPercentage !== undefined && profitPercentage !== null && !isNaN(Number(profitPercentage))) {
    finalProfitPercentage = Number(profitPercentage);
    finalSellPrice = Math.round(totalCost * (1 + finalProfitPercentage / 100) * 1000) / 1000;
    finalProfit = Math.round((finalSellPrice - totalCost) * 1000) / 1000;
  } else if (sellPrice !== undefined && sellPrice !== null && !isNaN(Number(sellPrice))) {
    finalSellPrice = Math.round(Number(sellPrice) * 1000) / 1000;
    finalProfit = Math.round((finalSellPrice - totalCost) * 1000) / 1000;
    finalProfitPercentage = totalCost > 0
      ? Math.round(((finalSellPrice - totalCost) / totalCost) * 100 * 100) / 100
      : 0;
  } else {
    finalSellPrice = totalCost;
    finalProfit = 0;
    finalProfitPercentage = 0;
  }

  return {
    totalCost,
    profit: finalProfit,
    profitPercentage: finalProfitPercentage,
    sellPrice: finalSellPrice,
  };
}
